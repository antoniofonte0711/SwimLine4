"""SwimTrack - prototipo di analisi gara da video (budget zero).

Pipeline:
  1. legge il video a FPS fissi (default 10 immagini/s)
  2. segue il nuotatore con SAM 2 (basta un rettangolo sul primo fotogramma utile)
  3. stima il movimento della telecamera (flusso ottico sullo sfondo)
  4. trova la virata (inversione del movimento della camera) e la fine gara
  5. trova le bandierine del dorso (5 m da ogni muro) e quando la testa le passa
  6. frequenza di bracciata dagli spruzzi intorno al nuotatore (FFT)
  7. fasi subacquee (pochi spruzzi) dopo partenza e virata
  8. distanza/velocita' per interpolazione tra punti noti, ampiezza = velocita'/frequenza
  9. video con sovrimpressione + CSV + JSON

Strumenti: OpenCV, NumPy, Ultralytics (SAM 2). Tutto gratis, gira su Colab.
"""
import json
import os
import subprocess

import cv2
import numpy as np


# ---------------------------------------------------------------- video
def read_frames(path, fps=10, crop=None, start=0.0, end=None):
    """Legge il video a `fps` immagini al secondo. crop = (x, y, w, h)."""
    cap = cv2.VideoCapture(path)
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frames, t = [], start
    while end is None or t <= end + 1e-6:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, f = cap.read()
        if not ok:
            break
        if crop:
            x, y, w, h = crop
            f = f[y:y + h, x:x + w]
        frames.append(f)
        t += 1.0 / fps
    cap.release()
    return frames, src_fps


def write_video(frames, path, fps):
    h, w = frames[0].shape[:2]
    tmp = path + ".tmp.mp4"
    vw = cv2.VideoWriter(tmp, cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    for f in frames:
        vw.write(f)
    vw.release()
    # ricodifica H.264 per vederlo ovunque (se ffmpeg c'e')
    try:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-c:v", "libx264",
                        "-pix_fmt", "yuv420p", "-crf", "20", path], check=True)
        os.remove(tmp)
    except Exception:
        os.replace(tmp, path)


# ---------------------------------------------------------------- tracking
def track_sam2(frames, init_idx, init_box, fps=10, model="sam2.1_b.pt", workdir="."):
    """Segue il nuotatore con SAM 2 avanti e indietro dal fotogramma init_idx.
    Restituisce una lista di box [x1,y1,x2,y2] o None (perso)."""
    from ultralytics.models.sam import SAM2VideoPredictor

    def run(seq, name):
        p = os.path.join(workdir, name)
        write_video(seq, p, fps)
        pred = SAM2VideoPredictor(overrides=dict(conf=0.25, task="segment", mode="predict",
                                                 imgsz=1024 if "_b" in model or "_l" in model else 640,
                                                 model=model, verbose=False, save=False))
        out = []
        for r in pred(source=p, bboxes=[list(map(float, init_box))], stream=True):
            b = r.boxes.xyxy.tolist() if r.boxes is not None and len(r.boxes) else []
            out.append(b[0] if b else None)
        return out

    fwd = run(frames[init_idx:], "_fwd.mp4")
    boxes = [None] * len(frames)
    for k, b in enumerate(fwd):
        if init_idx + k < len(frames):
            boxes[init_idx + k] = b
    if init_idx > 0:
        bwd = run(frames[:init_idx + 1][::-1], "_bwd.mp4")
        for k, b in enumerate(bwd):
            i = init_idx - k
            if i >= 0 and boxes[i] is None:
                boxes[i] = b
    return clean_boxes(boxes)


def clean_boxes(boxes, max_jump=0.35):
    """Scarta salti impossibili (box che salta su un altro oggetto) e box enormi."""
    out = list(boxes)
    last = None
    for i, b in enumerate(out):
        if b is None:
            continue
        cx = (b[0] + b[2]) / 2
        w = b[2] - b[0]
        if last is not None:
            lcx, lw = last
            if abs(cx - lcx) > max_jump * 600 or w > 3.5 * max(lw, 30):
                out[i] = None
                continue
        last = (cx, w)
    return out


def fill_gaps(boxes):
    """Interpola linearmente i buchi (nuotatore sott'acqua non visibile)."""
    idx = [i for i, b in enumerate(boxes) if b is not None]
    out = list(boxes)
    est = [b is None for b in boxes]
    if not idx:
        return out, est
    arr = np.array([boxes[i] for i in idx], float)
    for i in range(len(boxes)):
        if boxes[i] is None and idx[0] < i < idx[-1]:
            out[i] = [float(np.interp(i, idx, arr[:, j])) for j in range(4)]
    return out, est


# ---------------------------------------------------------------- camera
def camera_motion(frames, boxes=None, ui_mask=None):
    """Spostamento mediano dello sfondo (px) tra un fotogramma e il successivo."""
    dx = [0.0]
    prev = cv2.cvtColor(frames[0], cv2.COLOR_BGR2GRAY)
    for i in range(1, len(frames)):
        g = cv2.cvtColor(frames[i], cv2.COLOR_BGR2GRAY)
        m = np.full(g.shape, 255, np.uint8)
        if ui_mask is not None:
            m[ui_mask == 0] = 0
        b = boxes[i - 1] if boxes else None
        if b is not None:
            x1, y1, x2, y2 = map(int, b)
            m[max(0, y1 - 20):y2 + 20, max(0, x1 - 40):x2 + 40] = 0
        p0 = cv2.goodFeaturesToTrack(prev, 600, 0.01, 6, mask=m)
        if p0 is None:
            dx.append(dx[-1]); prev = g; continue
        p1, st, _ = cv2.calcOpticalFlowPyrLK(prev, g, p0, None, winSize=(25, 25), maxLevel=4)
        ok = st[:, 0] == 1
        d = (p1 - p0)[ok][:, 0, :]
        dx.append(float(np.median(d[:, 0])) if len(d) else dx[-1])
        prev = g
    return np.array(dx)


def smooth(x, n):
    if n <= 1:
        return np.asarray(x, float)
    k = np.ones(n) / n
    return np.convolve(np.pad(x, (n // 2, n - 1 - n // 2), mode="edge"), k, "valid")


def find_turns(cam_dx, fps, min_gap_s=8.0):
    """Virata = la camera inverte il senso del movimento (segue il nuotatore)."""
    s = smooth(cam_dx, int(fps))
    sign = np.sign(s)
    turns = []
    for i in range(1, len(s)):
        if sign[i] != 0 and sign[i - 1] != 0 and sign[i] != sign[i - 1]:
            if not turns or (i - turns[-1]) / fps > min_gap_s:
                # cerca l'istante con movimento minimo vicino al cambio di segno
                turns.append(i)
    return turns


# ---------------------------------------------------------------- landmarks
def detect_flag_line(frame, ui_mask=None):
    """Bandierine del dorso: triangoli scuri allineati e a passo regolare.
    Restituisce (punto, direzione) della retta oppure None."""
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    dark = (hsv[..., 2] < 70).astype(np.uint8) * 255
    if ui_mask is not None:
        dark[ui_mask == 0] = 0
    n, lab, st, cen = cv2.connectedComponentsWithStats(dark)
    cand = []
    for k in range(1, n):
        x, y, w, h, a = st[k]
        if not (25 < a < 1500 and h >= 6 and h >= 0.8 * w and a / (w * h) > 0.3):
            continue
        blob = lab[y:y + h, x:x + w] == k
        top, bot = blob[: h // 2].sum(), blob[h // 2:].sum()
        if top < 1.15 * bot:          # una bandierina e' piu' larga in alto (punta in basso)
            continue
        cand.append((cen[k][0], cen[k][1], a))
    if len(cand) < 4:
        return None
    c = np.array(cand)
    rng = np.random.default_rng(0)
    best = None
    for _ in range(300):
        a, b = c[rng.choice(len(c), 2, replace=False), :2]
        d = b - a
        L = np.linalg.norm(d)
        if L < 40:
            continue
        nrm = np.array([-d[1], d[0]]) / L
        inl = np.abs((c[:, :2] - a) @ nrm) < 4
        if inl.sum() < 4:
            continue
        pts = c[inl]
        # passo regolare tra bandierine consecutive
        proj = np.sort((pts[:, :2] - a) @ (d / L))
        gaps = np.diff(proj)
        if len(gaps) >= 3 and np.std(gaps) / (np.mean(gaps) + 1e-6) > 0.6:
            continue
        # dimensioni simili
        if np.std(pts[:, 2]) / (np.mean(pts[:, 2]) + 1e-6) > 0.8:
            continue
        if best is None or inl.sum() > best[0]:
            best = (int(inl.sum()), pts)
    if best is None:
        return None
    vx, vy, x0, y0 = cv2.fitLine(np.float32(best[1][:, :2]), cv2.DIST_L2, 0, 0.01, 0.01).ravel()
    return np.array([x0, y0]), np.array([vx, vy])


def head_point(box, moving_right):
    x1, y1, x2, y2 = box
    return np.array([x2 if moving_right else x1, (y1 + y2) / 2])


def flag_crossings(frames, boxes, est, cam_dx, fps, ui_mask=None):
    """Istanti in cui la testa passa la linea delle bandierine (interpolati)."""
    sd = []
    s_cam = smooth(cam_dx, int(fps))
    for i, f in enumerate(frames):
        b = boxes[i]
        line = detect_flag_line(f, ui_mask)
        if b is None or line is None:
            sd.append(None); continue
        p, d = line
        n = np.array([-d[1], d[0]])
        if n[0] < 0:
            n = -n               # normale orientata verso destra nell'immagine
        moving_right = s_cam[i] < 0   # lo sfondo va a sinistra => nuotatore va a destra
        h = head_point(b, moving_right)
        s = float((h - p) @ n)
        sd.append(s if moving_right else -s)   # positivo = bandierine superate
    out = []
    for i in range(1, len(sd)):
        a, b = sd[i - 1], sd[i]
        if a is not None and b is not None and a < 0 <= b and abs(a - b) < 80:
            out.append((i - 1 + (-a) / (b - a)) / fps)
    # tieni un solo passaggio per gruppo (entro 1.5 s)
    merged = []
    for t in out:
        if not merged or t - merged[-1] > 1.5:
            merged.append(t)
    return merged, sd



def detect_markers(frame, ui_mask=None):
    """Segni sulle corsie a pelo d'acqua: galleggianti gialli e fine dei tratti rossi."""
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    out = []
    y = ((H > 15) & (H < 38) & (S > 110) & (V > 120)).astype(np.uint8)
    if ui_mask is not None:
        y[ui_mask == 0] = 0
    n, _, s, c = cv2.connectedComponentsWithStats(y)
    out += [("giallo", c[j][0], c[j][1]) for j in range(1, n) if s[j][4] >= 6]
    r = (((H < 8) | (H > 172)) & (S > 90) & (V > 50)).astype(np.uint8)
    if ui_mask is not None:
        r[ui_mask == 0] = 0
    r = cv2.morphologyEx(r, cv2.MORPH_CLOSE, np.ones((3, 9), np.uint8))
    n, lab, s, c = cv2.connectedComponentsWithStats(r)
    W = frame.shape[1]
    for j in range(1, n):
        x, yy, w, h, a = s[j]
        if w < 40 or a < 60 or h > 0.5 * w:
            continue
        ys, xs = np.where(lab == j)
        for ex in (xs.min(), xs.max()):
            if 3 < ex < W - 4:
                out.append(("rosso", float(ex), float(ys[xs == ex].mean())))
    return out


def marker_crossings(frames, boxes, cam_dx, fps, ui_mask=None, max_dy=70):
    """Istanti in cui la testa passa un segno della corsia accanto (stessa x nell'immagine).
    I segni sono fermi nella vasca: tra due fotogrammi si spostano come lo sfondo."""
    M = [detect_markers(f, ui_mask) for f in frames]
    s_cam = smooth(cam_dx, int(fps))
    ev = []
    for i in range(1, len(frames)):
        b0, b1 = boxes[i - 1], boxes[i]
        if b0 is None or b1 is None:
            continue
        mr = s_cam[i] < 0
        h0, h1 = head_point(b0, mr), head_point(b1, mr)
        for ty, x, y in M[i]:
            if abs(y - h1[1]) > max_dy:
                continue
            for ty0, x0, y0 in M[i - 1]:
                if ty0 != ty or abs(x0 + cam_dx[i] - x) > 15 or abs(y0 - y) > 12:
                    continue
                a, b = x0 - h0[0], x - h1[0]
                if a * b < 0:
                    ev.append(((i - 1 + abs(a) / (abs(a) + abs(b))) / fps, ty))
                break
    ev.sort()
    merged = []
    for t, ty in ev:
        if merged and merged[-1][1] == ty and t - merged[-1][0] < 1.0:
            continue
        merged.append((t, ty))
    return merged

# ---------------------------------------------------------------- strokes / underwater
def splash_signal(frames, boxes, win=(180, 90)):
    """Frazione di pixel bianchi (schiuma) in una finestra intorno al nuotatore."""
    out = []
    for f, b in zip(frames, boxes):
        h, w = f.shape[:2]
        if b is None:
            cx, cy = w // 2, h // 2
        else:
            cx, cy = int((b[0] + b[2]) / 2), int((b[1] + b[3]) / 2)
        r = f[max(0, cy - win[1] // 2):cy + win[1] // 2, max(0, cx - win[0] // 2):cx + win[0] // 2]
        hsv = cv2.cvtColor(r, cv2.COLOR_BGR2HSV)
        out.append(float(((hsv[..., 1] < 50) & (hsv[..., 2] > 170)).mean()))
    return np.array(out)


def stroke_rate(sig, fps, t0, t1, fmin=0.6, fmax=1.6):
    """Frequenza dominante (Hz) degli spruzzi tra t0 e t1 -> cicli/min.
    Nello stile libero il segnale ha periodo = 1 ciclo (2 bracciate)."""
    a, b = int(t0 * fps), int(t1 * fps)
    s = sig[a:b]
    if len(s) < 2 * fps:
        return None
    s = s - smooth(s, int(fps) - 1 if int(fps) % 2 == 0 else int(fps))
    n = len(s)
    F = np.abs(np.fft.rfft(s * np.hanning(n), n * 8))
    fr = np.fft.rfftfreq(n * 8, 1 / fps)
    m = (fr > fmin) & (fr < fmax)
    return float(fr[m][F[m].argmax()] * 60)


def breakout_time(sig, fps, t_from, max_s=6.0, k=0.5):
    """Uscita dalla subacquea: primo istante dopo t_from in cui gli spruzzi tornano
    stabilmente sopra la soglia (meta' strada tra subacquea e nuoto)."""
    a = int(t_from * fps)
    b = min(len(sig), int((t_from + max_s + 4) * fps))
    s = smooth(sig, 3)[a:b]
    if len(s) < fps:
        return None
    lo = np.percentile(s[: int(max_s * fps)], 10)
    hi = np.percentile(s, 80)
    thr = lo + k * (hi - lo)
    start = int(0.8 * fps)                # salta gli spruzzi del tuffo / della virata
    below = np.where(s[start:] < thr)[0]
    if not len(below):
        return None
    j0 = start + below[0]
    above = np.where(s[j0:] >= thr)[0]
    return None if not len(above) else (a + j0 + above[0]) / fps


# ---------------------------------------------------------------- metrics
def distance_curve(times, known):
    """known = lista di (t, metri). Interpolazione lineare a tratti."""
    k = sorted(known)
    kt = np.array([t for t, _ in k]); kd = np.array([d for _, d in k])
    return np.interp(times, kt, kd, left=np.nan, right=np.nan)


def analyze(video, init_box, init_time, fps=10, crop=None, start=0.0, end=None,
            pool=25, race=50, t_start=0.0, t_finish=None, model="sam2.1_b.pt",
            ui_rects=(), out_dir="out", boxes=None, segni=None):
    """segni: distanze (m dal muro di partenza della vasca) di ogni tipo di segno.
    Default: galleggianti gialli a 10 e 15 m (come nel video di prova).
    Bandierine e tratti rossi vanno misurati nella propria piscina prima di usarli,
    es. segni={"giallo": [10, 15], "rosso": [5, 20], "bandierine": [5, 20]}."""
    if segni is None:
        segni = {"giallo": [10, 15]}
    """Analisi completa. Tempi in secondi dall'inizio del pezzo letto (start)."""
    os.makedirs(out_dir, exist_ok=True)
    frames, _ = read_frames(video, fps, crop, start, end)
    h, w = frames[0].shape[:2]
    ui = np.full((h, w), 255, np.uint8)
    for (x, y, rw, rh) in ui_rects:
        ui[y:y + rh, x:x + rw] = 0
    init_idx = int(round(init_time * fps))
    if boxes is None:
        boxes = track_sam2(frames, init_idx, init_box, fps, model, out_dir)
    boxes = clean_boxes(boxes)
    filled, est = fill_gaps(boxes)
    cam = camera_motion(frames, filled, ui)
    turns = [t / fps for t in find_turns(cam, fps)]
    cross, _ = flag_crossings(frames, filled, est, cam, fps, ui)
    events = marker_crossings(frames, filled, cam, fps, ui) + [(t, "bandierine") for t in cross]
    sig = splash_signal(frames, filled)
    times = np.arange(len(frames)) / fps

    # --- punti noti: partenza, bandierine, virate, arrivo
    n_laps = race // pool
    walls = [t_start] + turns[: n_laps - 1]
    if t_finish is None:
        t_finish = (len(frames) - 1) / fps
    walls.append(t_finish)
    known = [(t_start, 0.0)]
    for lap in range(n_laps):
        a, b = walls[lap], walls[lap + 1]
        base = lap * pool
        for t, ty in events:
            if not (a < t < b) or ty not in segni:
                continue
            guess = (t - a) / (b - a) * pool          # distanza prevista a velocita' costante
            # i segni sono simmetrici: in vasca 2 valgono le stesse distanze dal muro di virata
            d = min(segni[ty], key=lambda x: abs(x - guess))
            if abs(d - guess) < 6 and all(abs(base + d - kd) > 0.1 for _, kd in known):
                known.append((t, base + d))
        if lap + 1 < n_laps:
            known.append((b, base + pool))
    known.append((t_finish, float(race)))
    dist = distance_curve(times, known)
    speed = np.gradient(dist, times)

    # --- per vasca: subacquea, frequenza, ampiezza
    laps = []
    for lap in range(n_laps):
        a, b = walls[lap], walls[lap + 1]
        bo = breakout_time(sig, fps, a)
        swim_a = (bo or a + 3) + 0.5
        swim_b = b - 1.5
        rate = stroke_rate(sig, fps, swim_a, swim_b)
        v = None
        if swim_b > swim_a:
            d0, d1 = np.interp([swim_a, swim_b], times, dist)
            v = (d1 - d0) / (swim_b - swim_a)
        laps.append(dict(
            vasca=lap + 1, inizio_s=round(a, 2), fine_s=round(b, 2),
            uscita_subacquea_s=None if bo is None else round(bo, 2),
            subacquea_durata_s=None if bo is None else round(bo - a, 2),
            subacquea_m=None if bo is None else round(float(np.interp(bo, times, dist)) - lap * pool, 1),
            velocita_nuoto_ms=None if v is None else round(v, 2),
            frequenza_cicli_min=None if rate is None else round(rate, 1),
            ampiezza_m_ciclo=None if (v is None or not rate) else round(v / (rate / 60), 2)))

    splits = []
    for d in range(5, race + 1, 5):
        ok = ~np.isnan(dist)
        if ok.any() and np.nanmax(dist) >= d:
            splits.append((d, round(float(np.interp(d, dist[ok], times[ok])), 2)))

    # formato letto dall'app (pagina Analisi video > Vasche > Carica il tracciamento): i tempi sono in secondi
    # dall'inizio del pezzo letto; inizio_video_s dice a che secondo del video corrisponde lo zero
    res = dict(formato="swimline-tracciamento/1", inizio_video_s=round(float(start), 3), vasca_m=pool, gara_m=race,
               fps=fps, punti_noti=[(round(t, 2), d) for t, d in sorted(known)],
               virate_s=[round(t, 2) for t in turns], bandierine_s=[round(t, 2) for t in cross],
               segni_passati=[(round(t, 2), ty) for t, ty in events],
               vasche=laps, passaggi_5m=splits, tempo_finale_s=round(t_finish - t_start, 2))
    json.dump(res, open(os.path.join(out_dir, "risultati.json"), "w"), indent=1, ensure_ascii=False)
    with open(os.path.join(out_dir, "per_fotogramma.csv"), "w") as fh:
        fh.write("t_s,x1,y1,x2,y2,stimato,distanza_m,velocita_ms,spruzzi\n")
        for i in range(len(frames)):
            b = filled[i] or [np.nan] * 4
            fh.write(f"{times[i]:.2f},{b[0]:.0f},{b[1]:.0f},{b[2]:.0f},{b[3]:.0f},{int(est[i])},"
                     f"{dist[i]:.2f},{speed[i]:.2f},{sig[i]:.4f}\n")
    render(frames, filled, est, dist, speed, res, fps, os.path.join(out_dir, "analisi.mp4"))
    return res


def render(frames, boxes, est, dist, speed, res, fps, path):
    out = []
    for i, f in enumerate(frames):
        g = f.copy()
        b = boxes[i]
        if b is not None:
            cx, cy = int((b[0] + b[2]) / 2), int((b[1] + b[3]) / 2)
            col = (0, 200, 255) if est[i] else (0, 255, 0)
            cv2.circle(g, (cx, cy), 14, col, 2)
            if est[i]:
                cv2.putText(g, "stimato", (cx - 25, cy - 18), 0, 0.4, col, 1)
        t = i / fps
        txt = f"t {t:5.2f}s"
        if not np.isnan(dist[i]):
            txt += f"  d {dist[i]:4.1f} m  v {speed[i]:4.2f} m/s"
        cv2.rectangle(g, (0, g.shape[0] - 24), (g.shape[1], g.shape[0]), (0, 0, 0), -1)
        cv2.putText(g, txt, (6, g.shape[0] - 7), 0, 0.5, (255, 255, 255), 1)
        out.append(g)
    write_video(out, path, fps)
