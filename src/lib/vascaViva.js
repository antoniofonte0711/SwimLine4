// Vasca "viva": lo sfondo d'ingresso disegnato dalla scheda grafica del telefono.
// Due scene: 'alto' (vasca vista dall'alto) e 'sotto' (sott'acqua, lungo le corsie).
//
// Perché non pesi sui telefoni:
// - le parti ferme (piastrelle, linee, corde) si disegnano UNA volta sola, in alta qualità, e restano in memoria;
// - a ogni fotogramma si muove solo l'acqua (riflessi, onde, bolle), 30 volte al secondo;
// - se il telefono non ce la fa si abbassa la qualità da solo, e al limite la scena resta ferma;
// - chi ha chiesto "meno animazioni" vede un'immagine ferma;
// - non si scarica nessuna foto o video: è tutto calcolato sul posto.

const VERTICE = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'

const COMUNE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;      // grandezza della tela in pixel
uniform float uScala;   // pixel della tela per ogni pixel dello schermo
float caso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 caso2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// da pixel (con la y verso il basso) a coordinate di un'immagine in memoria
vec2 uvDa(vec2 px) { return vec2(px.x / uRes.x, 1.0 - px.y / uRes.y); }
// le luci fortissime si arrotondano invece di "bruciare" (senza questo diventano gialle)
vec3 morbide(vec3 c) { vec3 sopra = max(c - 0.78, 0.0); return min(c, vec3(0.78)) + sopra / (1.0 + sopra * 4.6); }
`

// Reticolo di luce sul fondo (i "riflessi" della piscina), ripetibile senza cuciture
const RETICOLO = COMUNE + `
float celle(vec2 uv, float n) {
  vec2 g = uv * n;
  vec2 i = floor(g);
  vec2 f = fract(g);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 c = mod(i + o, n);
      vec2 p = o + 0.12 + 0.76 * caso2(c + n * 7.0) - f;
      float d = length(p);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return d2 - d1;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float T = 6.2831853;
  vec2 w = uv + 0.040 * vec2(
    sin(T * (2.0 * uv.y + uv.x)) + 0.45 * sin(T * (5.0 * uv.y - 3.0 * uv.x)),
    cos(T * (2.0 * uv.x - uv.y)) + 0.45 * cos(T * (4.0 * uv.x + 3.0 * uv.y)));
  float a = celle(w, 5.0);
  float b = celle(w + vec2(0.37, 0.61), 8.0);
  float grandi = pow(max(0.0, 1.0 - a / 0.34), 2.6);
  float piccoli = pow(max(0.0, 1.0 - b / 0.30), 3.0);
  gl_FragColor = vec4(grandi, piccoli, clamp(grandi + piccoli * 0.35, 0.0, 1.0), 1.0);
}
`

// ───────────────────────────── SCENA "ALTO" ─────────────────────────────

const ALTO_GEOMETRIA = `
uniform float uCorsia;  // larghezza di una corsia in pixel
uniform float uRaggio;  // mezza larghezza di una corda in pixel
// sugli schermi larghi la vasca si gira: le corsie corrono da sinistra a destra, sempre quattro corde
vec2 gira(vec2 v) { return uRes.x > uRes.y ? v.yx : v; }
`

// fondo fermo: piastrelle, linee nere con la T, profondità
const ALTO_FONDO = COMUNE + ALTO_GEOMETRIA + `
vec3 fondo(vec2 px) {
  vec2 p = gira(px) / uCorsia;            // in "corsie": x attraverso, y lungo
  float alt = gira(uRes).y / uCorsia;
  vec2 q = p * 8.0;                       // 8 piastrelle per corsia
  vec2 id = floor(q);
  vec2 f = fract(q);
  float spess = max(0.045, 1.0 * uScala * 8.0 / uCorsia);
  float fuga = 1.0 - step(spess, f.x) * step(spess, f.y);
  float v = caso(id);
  vec3 col = vec3(0.36, 0.76, 0.87) + (v - 0.5) * 0.075;
  col *= 0.965 + 0.05 * (f.x + f.y) * 0.5; // ogni piastrella prende un filo di luce di lato
  vec3 colFuga = vec3(0.23, 0.60, 0.76);

  // linea nera al centro di ogni corsia, con la T prima delle due pareti
  float cx = (fract(p.x) - 0.5);
  float yAlto = min(0.80, alt * 0.075);   // la T quasi sul bordo: in mezzo allo schermo sembravano lettere
  float yBasso = alt - yAlto;
  float linea = step(abs(cx), 0.055) * step(yAlto, p.y) * step(p.y, yBasso);
  float barra = step(abs(cx), 0.20) * (step(abs(p.y - yAlto), 0.05) + step(abs(p.y - yBasso), 0.05));
  float nero = clamp(linea + barra, 0.0, 1.0);
  vec3 colNero = vec3(0.045, 0.16, 0.36) + (v - 0.5) * 0.03;
  col = mix(col, colNero, nero);
  colFuga = mix(colFuga, vec3(0.08, 0.22, 0.40), nero);
  col = mix(col, colFuga, fuga * 0.75);

  // l'acqua assorbe il rosso: il fondo diventa azzurro intenso, più cupo lontano dal sole
  vec2 n = px / uRes;
  float sole = 1.0 - smoothstep(0.0, 1.25, length((n - vec2(0.28, 0.12)) * vec2(0.9, 1.0)));
  col *= mix(vec3(0.10, 0.50, 0.86), vec3(0.34, 0.80, 1.0), sole);
  col += vec3(0.0, 0.035, 0.12);
  // chiazze di profondità, per non avere un colore piatto
  col *= 0.94 + 0.08 * sin(p.x * 1.7 + sin(p.y * 0.9)) * sin(p.y * 1.3 + 1.0);
  return col;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 c = fondo(px + vec2(-0.25, -0.375)) + fondo(px + vec2(0.375, -0.25))
         + fondo(px + vec2(0.25, 0.375)) + fondo(px + vec2(-0.375, 0.25));
  gl_FragColor = vec4(c * 0.25, 1.0);
}
`

// corde ferme: file di dischi galleggianti, rossi vicino alle pareti, poi tratti bianchi e blu
const ALTO_CORDE = COMUNE + ALTO_GEOMETRIA + `
vec4 corda(vec2 px) {
  vec4 esce = vec4(0.0);
  float lungo = uRaggio * 1.02;                   // spessore di un disco
  vec2 v = gira(px);
  for (int k = 1; k <= 4; k++) {
    float xc = float(k) * uCorsia;
    float dx = v.x - xc;
    if (abs(dx) > uRaggio * 1.15) continue;
    float y = v.y + float(k) * 3.7 * uScala;
    float idx = floor(y / lungo);
    float f = fract(y / lungo);
    float s = (f - 0.44) / 0.44;                  // -1 .. 1 lungo il disco
    // cavo d'acciaio tra un disco e l'altro
    if (f > 0.88) {
      if (abs(dx) < uRaggio * 0.30) {
        float l = 0.35 + 0.5 * max(0.0, 1.0 - abs(dx + uRaggio * 0.1) / (uRaggio * 0.2));
        esce = vec4(vec3(0.55, 0.66, 0.75) * l, 1.0);
      }
      continue;
    }
    float largo = uRaggio * (1.0 - 0.16 * pow(abs(s), 4.0));
    if (abs(dx) > largo) continue;
    float nx = dx / largo;
    float ny = s * s * s * 0.75;
    vec3 N = normalize(vec3(nx, ny, sqrt(max(0.03, 1.0 - nx * nx))));
    N = vec3(gira(N.xy), N.z);                    // il sole resta in alto a sinistra anche a vasca girata
    float centro = (idx + 0.5) * lungo / gira(uRes).y;  // dove sta il disco, da 0 a 1
    vec3 base;
    float rosso = step(centro, 0.17) + step(0.83, centro);
    if (rosso > 0.5) base = vec3(0.86, 0.075, 0.055);
    else {
      float tratto = mod(floor((centro - 0.17) / 0.11), 2.0);
      base = tratto < 0.5 ? vec3(0.92, 0.945, 0.97) : vec3(0.035, 0.24, 0.82);
    }
    vec3 L = normalize(vec3(-0.55, -0.50, 0.68));
    float diff = max(0.0, dot(N, L));
    float lucido = pow(max(0.0, dot(reflect(-L, N), vec3(0.0, 0.0, 1.0))), 22.0);
    vec3 col = base * (0.30 + 0.86 * diff);
    col *= 0.93 + 0.07 * cos(f * 6.2831853 * 2.0);        // scanalature del galleggiante
    col += vec3(0.0, 0.14, 0.24) * (1.0 - N.z) * 0.75;    // l'azzurro dell'acqua che si riflette sui fianchi
    col += lucido * 0.75;
    col *= 1.0 - 0.28 * smoothstep(0.80, 1.0, abs(nx));   // la parte immersa
    esce = vec4(col, 1.0);
  }
  return esce;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 c = corda(px + vec2(-0.25, -0.375)) + corda(px + vec2(0.375, -0.25))
         + corda(px + vec2(0.25, 0.375)) + corda(px + vec2(-0.375, 0.25));
  gl_FragColor = c * 0.25;
}
`

const ALTO_VIVA = COMUNE + ALTO_GEOMETRIA + `
uniform float uTempo;
uniform sampler2D uUno;       // il fondo
uniform sampler2D uDue;       // le corde
uniform sampler2D uReticolo;
// pendenza della superficie: somma di onde di diverse grandezze
vec2 onde(vec2 p, float t) {
  p += 0.13 * vec2(sin(p.y * 2.3 + t * 0.6), sin(p.x * 2.9 - t * 0.5));
  vec2 g = vec2(0.0);
  vec2 d;
  d = vec2(0.86, 0.51);   g += d * cos(dot(d, p) * 4.3 + t * 1.15) * 0.34;
  d = vec2(-0.57, 0.82);  g += d * cos(dot(d, p) * 6.1 + t * 1.45) * 0.27;
  d = vec2(0.20, -0.98);  g += d * cos(dot(d, p) * 9.4 + t * 2.05) * 0.18;
  d = vec2(-0.96, -0.29); g += d * cos(dot(d, p) * 14.0 + t * 2.7) * 0.12;
  d = vec2(0.74, -0.67);  g += d * cos(dot(d, p) * 2.7 + t * 0.85) * 0.30;
  return g;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = px / uCorsia;
  float t = uTempo;
  vec2 g = onde(p, t);
  vec2 rifr = g * min(uCorsia * 0.050, 9.0 * uScala);   // quanto l'acqua "piega" quello che si vede

  vec3 col = texture2D(uUno, uvDa(px + rifr)).rgb;

  // ombra delle corde sul fondo (il sole viene da in alto a sinistra)
  vec2 dove = px + rifr * 1.5 - vec2(uRaggio * 1.7, uRaggio * 2.6);
  vec2 lato = vec2(uRaggio * 0.85, 0.0);
  vec2 lungo = vec2(0.0, uRaggio * 0.80);
  float ombra = (texture2D(uDue, uvDa(dove)).a * 2.0
    + texture2D(uDue, uvDa(dove + lato + lungo)).a + texture2D(uDue, uvDa(dove - lato + lungo)).a
    + texture2D(uDue, uvDa(dove + lato - lungo)).a + texture2D(uDue, uvDa(dove - lato - lungo)).a) / 6.0;
  col *= 1.0 - ombra * 0.44;

  // reticoli di luce sul fondo: una rete principale, piegata dalle onde, e una più fine sotto
  float passo = min(1.0, 135.0 * uScala / uCorsia);     // sugli schermi grandi i riflessi non diventano giganti
  vec2 q = (p + g * 0.105) / passo;
  float a = texture2D(uReticolo, q * 0.36 + vec2(t * 0.017, t * 0.025)).r;
  float b = texture2D(uReticolo, q * 0.29 - vec2(t * 0.022, t * 0.012) + 0.43).r;
  float fine = texture2D(uReticolo, q * 0.55 - vec2(t * 0.006, -t * 0.012) + g * 0.02).g;
  float luce = a * (0.50 + 0.75 * b) + b * 0.22 + fine * 0.10;
  vec2 n = px / uRes;
  float forza = 0.55 + 0.45 * (1.0 - smoothstep(0.0, 1.1, length(n - vec2(0.28, 0.12))));
  col += vec3(0.46, 0.88, 1.0) * luce * forza * 0.40 * (1.0 - ombra * 0.75);

  // la superficie: riflesso del cielo sulle onde e qualche scintilla di sole
  vec3 N = normalize(vec3(-g * 0.55, 1.0));
  float cielo = pow(1.0 - N.z, 1.0);
  col = mix(col, vec3(0.62, 0.85, 1.0), clamp(cielo * 0.55, 0.0, 0.22));
  vec3 H = normalize(vec3(-0.30, -0.34, 0.89));
  float scintilla = pow(max(0.0, dot(N, H)), 160.0);
  float grana = texture2D(uReticolo, p * 0.9 / passo + vec2(t * 0.05, -t * 0.03)).g;
  col += scintilla * grana * 1.1;

  // le corde galleggiano e ondeggiano appena
  vec2 v = gira(p);
  float dondola = (sin(v.y * 2.2 + t * 1.35 + floor(v.x + 0.5) * 1.9) * 0.55
    + sin(v.y * 5.3 - t * 2.1) * 0.18) * uRaggio * 0.34;
  // un filo d'acqua più chiara attorno ai galleggianti
  float attorno = texture2D(uDue, uvDa(px + gira(vec2(dondola + uRaggio * 0.75, 0.0)))).a
    + texture2D(uDue, uvDa(px + gira(vec2(dondola - uRaggio * 0.75, 0.0)))).a;
  col += vec3(0.30, 0.55, 0.65) * attorno * 0.10 * (0.6 + 0.4 * sin(v.y * 19.0 + t * 4.0));
  vec4 c = texture2D(uDue, uvDa(px + gira(vec2(dondola, 0.0))));
  col = c.rgb + col * (1.0 - c.a);

  // il bagliore del sole sull'acqua, in alto a sinistra
  vec2 s = (n - vec2(0.20, 0.07) + g * 0.022) * vec2(2.6 * max(1.0, uRes.x / uRes.y), 3.4);
  col += vec3(0.45, 0.75, 0.90) * exp(-dot(s, s)) * (0.20 + 0.10 * sin(g.x * 9.0 + g.y * 7.0));

  // più scuro al centro, dove stanno le scritte, e ai bordi
  vec2 m = (n - vec2(0.5, 0.52)) * vec2(1.35, 2.1);
  col *= 1.0 - 0.30 * exp(-dot(m, m) * 1.6);
  vec2 bordi = (n - 0.5) * vec2(1.1, 0.95);
  col *= 1.0 - 0.55 * smoothstep(0.28, 0.80, dot(bordi, bordi) * 1.7);
  col = morbide(col);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);  // un filo di contrasto
  col += (caso(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`

// ───────────────────────────── SCENA "SOTTO" ─────────────────────────────

// telecamera sott'acqua: la superficie è 1 metro sopra, il fondo poco più di 1 metro sotto
const SOTTO_GEOMETRIA = `
uniform float uOrizzonte; // altezza dell'orizzonte in pixel (dall'alto)
uniform float uFocale;    // "zoom" della telecamera in pixel
uniform float uLarga;     // larghezza di una corsia in metri
const float SOPRA = 1.0;
const float SOTTOF = 1.12;
vec3 raggioDi(vec2 px) { return vec3((px.x - uRes.x * 0.5) / uFocale, (uOrizzonte - px.y) / uFocale, 1.0); }
// il colore dell'acqua guardando in una direzione (quello che resta quando tutto è lontano)
vec3 acqua(vec3 d) {
  float su = d.y / length(d);
  vec3 c = vec3(0.006, 0.150, 0.390);
  c = mix(c, vec3(0.004, 0.115, 0.345), smoothstep(0.05, 0.55, su));
  c = mix(c, vec3(0.003, 0.070, 0.230), smoothstep(0.0, 0.65, -su));
  float chiaro = exp(-abs(su - 0.04) * 7.0) * exp(-d.x * d.x * 3.2);
  return c + vec3(0.015, 0.20, 0.34) * chiaro;
}
vec3 nebbia(vec3 col, vec3 d, float lontano) {
  vec3 resta = exp(-lontano * vec3(0.21, 0.125, 0.095));
  return col * resta + acqua(d) * (1.0 - resta);
}
`

const SOTTO_FERMA = COMUNE + SOTTO_GEOMETRIA + `
uniform float uQuattro;   // distanza a cui è dipinto il "4" sul fondo

float segmento(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
float scatola(vec2 p, vec2 c, vec2 m) {
  vec2 q = abs(p - c) - m;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
float quattro(vec2 q) {                        // il "4": x da -0.5 a 0.5, y da 0 (vicino) a 1 (lontano)
  q.x -= (q.y - 0.5) * 0.14;
  float gamba = scatola(q, vec2(0.15, 0.5), vec2(0.115, 0.5));
  float sbarra = scatola(q, vec2(0.0, 0.30), vec2(0.46, 0.085));
  float obliqua = max(segmento(q, vec2(-0.35, 0.33), vec2(0.09, 0.97)) - 0.105, q.y - 1.0);
  return min(gamba, min(sbarra, obliqua));
}

vec3 fondoVasca(vec3 d) {
  float z = SOTTOF / max(0.0005, -d.y);
  float x = d.x * z;
  float lontano = z * length(d);
  float lato = 0.19;
  vec2 q = vec2(x, z) / lato;
  vec2 f = fract(q);
  float v = caso(floor(q));
  float vicino = clamp(1.0 - z / 7.5, 0.0, 1.0);
  vec3 col = vec3(0.17, 0.62, 0.86) + (v - 0.5) * 0.09 * vicino;
  float fuga = 1.0 - step(0.055, f.x) * step(0.055, f.y);

  float k = floor(x / uLarga + 0.5);
  float dx = x - k * uLarga;
  float nero = step(abs(dx), 0.115) * step(abs(k), 2.5);
  // il "4" davanti, al posto della linea centrale
  float alto4 = uQuattro * 0.40;
  vec2 g = vec2(x / 0.50, (z - uQuattro) / alto4);
  if (z < uQuattro + alto4 * 1.30 && abs(k) < 0.5) nero = 0.0;
  nero = max(nero, step(quattro(g), 0.0));
  nero = max(nero, step(abs(x), 0.34) * step(abs(z - (uQuattro + alto4 * 1.36)), alto4 * 0.075)); // la T della corsia
  col = mix(col, vec3(0.012, 0.060, 0.180), nero);
  col = mix(col, mix(vec3(0.07, 0.34, 0.55), vec3(0.04, 0.13, 0.28), nero), fuga * 0.80 * vicino);
  col *= 0.72 + 0.34 * exp(-x * x * 0.16);
  return nebbia(col, d, lontano);
}

const float R = 0.112;          // raggio dei galleggianti
const float PASSO = 0.118;      // distanza tra un disco e l'altro
const float PIENO = 0.70;       // quanto di quella distanza è disco

// i colori in fila, come nelle vasche vere: il primo pezzo è rosso
vec3 tinta(float z) {
  vec3 rosso = vec3(0.98, 0.070, 0.055);
  vec3 bianco = vec3(0.95, 0.98, 1.0);
  vec3 blu = vec3(0.035, 0.28, 0.98);
  if (z < 2.25) return rosso;
  if (z < 3.20) return bianco;
  if (z < 4.15) return blu;
  if (z < 5.10) return rosso;
  return mod(floor((z - 5.1) / 1.4), 2.0) < 0.5 ? blu : bianco;
}

// le quattro corde: dischi in fila a pelo d'acqua. Ritorna il colore (alfa 0 = non toccata)
vec4 corde(vec3 d) {
  float yc = SOPRA - R * 0.55;
  float migliore = 1000.0;
  vec3 fuoriCol = vec3(0.0);
  vec3 rd = normalize(d);
  float a = dot(d.xy, d.xy);
  for (int i = 0; i < 4; i++) {
    float xc = (float(i) - 1.5) * uLarga;
    vec2 centro = vec2(xc, yc);
    float b = -2.0 * dot(d.xy, centro);
    float c = dot(centro, centro) - R * R;
    float disc = b * b - 4.0 * a * c;
    if (disc < 0.0) continue;
    float radq = sqrt(disc);
    float t0 = (-b - radq) / (2.0 * a);     // dove il raggio entra
    float t1 = (-b + radq) / (2.0 * a);     // dove esce
    if (t0 < 0.25 || t0 > 45.0 || t0 >= migliore) continue;
    float k = floor(t0 / PASSO);
    float f = t0 / PASSO - k;
    float t = t0;
    float cavo = 0.0;
    float anello = 1.0;
    vec3 N;
    if (f < PIENO) {                        // il fianco di un disco, con i bordi arrotondati
      float s = f / PIENO * 2.0 - 1.0;
      N = normalize(vec3(normalize(d.xy * t - centro), s * s * s * 0.85));
    } else {                                // tra due dischi: la faccia di quello dopo, oppure il cavo
      float tf = (k + 1.0) * PASSO;
      float di = b * b - 4.0 * a * (dot(centro, centro) - R * R * 0.12);
      float ti = di > 0.0 ? (-b - sqrt(di)) / (2.0 * a) : 1000.0;
      if (ti > t0 && ti < tf) {
        t = ti;
        N = normalize(vec3(d.xy * t - centro, 0.0));
        cavo = 1.0;
      } else if (tf < t1) {
        t = tf;
        k += 1.0;
        vec2 dal = d.xy * t - centro;
        float quanto = length(dal) / R;
        N = normalize(vec3(dal / R * pow(quanto, 4.0) * 1.3, -1.0));
        anello = (0.46 + 0.22 * smoothstep(-0.6, 0.6, cos(quanto * 11.0))) + 0.30 * smoothstep(0.82, 1.0, quanto);
      } else continue;
    }
    vec3 base = tinta((k + 0.5) * PASSO + (float(i) - 1.5) * 0.04);
    float verso = sign(xc);
    vec3 L = normalize(vec3(-0.45 * verso, -0.58, -0.68));          // luce di rimbalzo dal fondo chiaro
    float diff = max(0.0, dot(N, L));
    float dallAlto = pow(max(0.0, N.y * 0.8 - N.x * verso * 0.6), 2.0); // il bordo in alto prende il sole
    float lucido = pow(max(0.0, dot(reflect(rd, N), normalize(vec3(-0.55 * verso, -0.62, -0.20)))), 26.0);
    float lucido2 = pow(max(0.0, dot(reflect(rd, N), normalize(vec3(0.10 * verso, 0.90, 0.30)))), 12.0);
    vec3 col = base * (0.32 + 0.84 * diff) * anello + base * vec3(0.55, 0.80, 1.0) * dallAlto * 0.45;
    col += vec3(0.80, 0.94, 1.0) * (lucido * 0.60 + lucido2 * 0.28);
    col += vec3(0.04, 0.24, 0.48) * pow(1.0 - max(0.0, dot(N, -rd)), 3.0) * 0.60;
    if (cavo > 0.5) col = vec3(0.05, 0.12, 0.20) + vec3(0.4, 0.6, 0.7) * lucido;
    // lontano i dischi sono più piccoli di un punto: colore medio, se no "friggono"
    col = mix(col, base * 0.70, smoothstep(5.0, 11.0, t));
    fuoriCol = nebbia(col, d, t * length(d) * 0.46);
    migliore = t;
  }
  return vec4(fuoriCol, migliore < 999.0 ? 1.0 : 0.0);
}

// un campione: sotto l'orizzonte il fondo (pieno), sopra solo le corde (con il loro riflesso nello specchio d'acqua)
vec4 campione(vec2 px) {
  vec3 d = raggioDi(px);
  if (d.y < 0.0) return vec4(fondoVasca(d), 1.0);
  vec4 c = corde(d);
  if (c.a > 0.5) return c;
  // riflesso: la superficie vista da sotto fa da specchio, e le onde lo spezzano
  float t = SOPRA / max(0.0005, d.y);
  float x = d.x * t;
  float onda = sin(t * 9.0 + x * 4.0) * 0.020 + sin(t * 17.0 - x * 7.0) * 0.011;
  float yr = SOPRA + R * 0.55;              // la corda specchiata sta appena sopra il pelo d'acqua
  float a = dot(d.xy, d.xy);
  for (int i = 0; i < 4; i++) {
    float xc = (float(i) - 1.5) * uLarga + onda * 1.6;
    float b = -2.0 * (d.x * xc + d.y * yr);
    float disc = b * b - 4.0 * a * (xc * xc + yr * yr - R * R * 1.15);
    if (disc < 0.0) continue;
    float tr = (-b - sqrt(disc)) / (2.0 * a);
    if (tr < 0.3 || tr > 16.0) continue;
    float quanto = clamp(sqrt(disc) / (a * R * 14.0), 0.0, 1.0);    // sfuma ai bordi
    float alfa = 0.26 * quanto * exp(-tr * 0.14) * (0.65 + 0.35 * sin(tr * 15.0 + onda * 120.0));
    vec3 col = nebbia(tinta(tr) * 0.75, d, tr * 0.7);
    return vec4(col * alfa, alfa);
  }
  return vec4(0.0);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 c = campione(px + vec2(-0.25, -0.375)) + campione(px + vec2(0.375, -0.25))
         + campione(px + vec2(0.25, 0.375)) + campione(px + vec2(-0.375, 0.25));
  gl_FragColor = c * 0.25;
}
`

const SOTTO_VIVA = COMUNE + SOTTO_GEOMETRIA + `
uniform float uTempo;
uniform float uTuffo;         // l'entrata in acqua: da 0 (appena entrati) a 1 (finita)
uniform float uBolle;         // forza delle bolle del tuffo (0 sui telefoni che arrancano)
uniform sampler2D uUno;       // fondo e corde
uniform sampler2D uReticolo;

float luceFondo(vec2 q, float t) {
  float a = texture2D(uReticolo, q * 0.56 + vec2(t * 0.020, t * 0.026)).b;
  float b = texture2D(uReticolo, q * 0.47 - vec2(t * 0.022, t * 0.027) + 0.31).b;
  return a * b * 1.8 + min(a, b) * 0.45;
}

// pendenza della superficie vista da sotto; le onde piccole spariscono lontano (se no "friggono")
vec2 onde(vec2 p, float t, float fine) {
  p += 0.10 * vec2(sin(p.y * 2.1 + t * 0.55), sin(p.x * 2.6 - t * 0.45));
  vec2 g = vec2(0.0);
  vec2 d;
  d = vec2(0.80, 0.60);   g += d * cos(dot(d, p) * 4.6 + t * 1.25) * 0.100;
  d = vec2(-0.62, 0.78);  g += d * cos(dot(d, p) * 7.3 + t * 1.70) * 0.085;
  d = vec2(0.16, -0.99);  g += d * cos(dot(d, p) * 11.5 + t * 2.30) * 0.070 * fine;
  d = vec2(-0.95, -0.31); g += d * cos(dot(d, p) * 17.0 + t * 2.90) * 0.050 * fine * fine;
  d = vec2(0.71, -0.70);  g += d * cos(dot(d, p) * 2.4 + t * 0.80) * 0.095;
  return g;
}

vec3 superficie(vec3 d, float t) {
  float z = SOPRA / max(0.0005, d.y);
  float x = d.x * z;
  float lontano = z * length(d);
  float fine = clamp(1.3 - z * 0.28, 0.0, 1.0);
  vec2 g = onde(vec2(x, z), t * 0.72, fine);
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 rd = normalize(d);
  float cosi = dot(rd, N);
  float k = 1.0 - 1.777 * (1.0 - cosi * cosi);   // si vede fuori (cielo) o fa da specchio?
  vec3 R = reflect(rd, N);
  vec3 specchio = mix(vec3(0.004, 0.085, 0.265), vec3(0.020, 0.300, 0.560), smoothstep(0.06, 0.75, -R.y));
  float fuori = smoothstep(-0.02, 0.30, k);
  // da sotto, lontano, la superficie fa da specchio perfetto: ci si vede il fondo capovolto, con le sue linee
  float specchiato = (1.0 - fuori) * smoothstep(2.2, 5.5, z);
  // (con le onde un po' smorzate: lontano le linee capovolte ondeggiano ma restano linee)
  vec3 Rm = reflect(rd, normalize(vec3(-g.x * 0.28, 1.0, -g.y * 0.28)));
  if (Rm.y < -0.01 && specchiato > 0.0) {
    vec3 P = d * z;                                   // il punto della superficie
    float s = (SOPRA + SOTTOF) / -Rm.y;
    vec3 F = P + Rm * s;                              // dove il raggio riflesso tocca il fondo
    vec2 dove = vec2(uRes.x * 0.5 + F.x / F.z * uFocale, uOrizzonte + SOTTOF / F.z * uFocale);
    float dentro = step(0.0, dove.x) * step(dove.x, uRes.x) * step(dove.y, uRes.y);
    vec3 fondo = nebbia(texture2D(uUno, uvDa(dove)).rgb, d, max(0.0, length(P) + s - length(F)));
    specchio = mix(specchio, fondo, 0.70 * dentro * specchiato);
  }
  vec3 T = normalize(1.333 * (rd - cosi * N) + sqrt(max(0.0, k)) * N);
  float sole = pow(max(0.0, dot(T, normalize(vec3(0.10, 0.62, 0.78)))), 24.0);
  vec3 cielo = mix(vec3(0.07, 0.40, 0.74), vec3(0.45, 0.80, 0.98), smoothstep(0.35, 1.0, T.y)) + vec3(0.9, 0.98, 1.0) * sole * 0.75;
  float lume = exp(-x * x * 0.55);               // la luce arriva dal centro
  vec3 col = mix(specchio, cielo, fuori * (0.30 + 0.70 * lume));
  // creste luminose: le righe di luce che corrono sulla superficie
  vec2 q = vec2(x * 0.55, z * 0.85) + g * 0.35;
  float a = texture2D(uReticolo, q * 0.55 + vec2(t * 0.012, t * 0.017)).r;
  float b = texture2D(uReticolo, q * 0.43 - vec2(t * 0.013, t * 0.016) + 0.37).r;
  col += vec3(0.25, 0.72, 1.0) * (a * b * 0.85 + min(a, b) * 0.16) * (0.25 + 0.75 * lume) * (0.35 + 0.65 * fine);
  return nebbia(col, d, lontano * 0.80);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float t = uTempo;
  vec3 d = raggioDi(px);
  vec2 n = px / uRes;
  // tutto quello che si guarda attraverso l'acqua tremola appena
  vec2 trema = vec2(sin(px.y / (26.0 * uScala) + t * 0.9) + 0.5 * sin(px.y / (11.0 * uScala) - t * 1.4),
                    sin(px.x / (31.0 * uScala) + t * 0.75)) * 0.45 * uScala;
  vec3 col;
  if (d.y >= 0.0) {
    col = superficie(d, t);
    float vicinoSopra = clamp(d.y * 2.5, 0.0, 1.0);
    vec4 c = texture2D(uUno, uvDa(px + trema * 1.2 * vicinoSopra));
    col = c.rgb + col * (1.0 - c.a);
  } else {
    float basso = clamp(-d.y * 3.0, 0.0, 1.0);
    col = texture2D(uUno, uvDa(px + trema * 0.9 * basso)).rgb;
    float z = SOTTOF / max(0.0005, -d.y);
    float x = d.x * z;
    vec2 q = vec2(x, z);
    q += 0.05 * vec2(sin(z * 5.0 + t * 0.9), sin(x * 6.0 - t * 0.8));
    vec2 arcobaleno = vec2(0.012, 0.007);
    vec3 luce = vec3(luceFondo(q - arcobaleno, t), luceFondo(q, t), luceFondo(q + arcobaleno, t));
    luce *= exp(-z * 0.27) * (0.45 + 0.55 * exp(-x * x * 0.2));
    col += luce * (col * 1.7 + vec3(0.035, 0.17, 0.24));
  }
  // la linea dell'orizzonte si perde nell'acqua
  float orizz = exp(-abs(px.y - uOrizzonte) / (22.0 * uScala));
  col = mix(col, acqua(vec3(d.x, 0.0, 1.0)), orizz * 0.75);

  // raggi di sole che scendono dalla superficie
  vec2 v = px - vec2(uRes.x * 0.56, -uRes.y * 0.16);
  float ang = atan(v.x, v.y);
  float r1 = 0.5 + 0.5 * sin(ang * 31.0 + t * 0.30);
  float r2 = 0.5 + 0.5 * sin(ang * 19.0 - t * 0.20 + 2.0);
  float r3 = 0.5 + 0.5 * sin(ang * 53.0 + t * 0.50 + 4.0);
  float raggi = pow(r1 * r2, 2.5) * 0.85 + pow(r2 * r3, 4.0) * 0.65 + pow(r1 * r3, 8.0) * 0.5;
  float dove = exp(-length(v) / (uRes.y * 0.50)) * smoothstep(0.95, 0.15, abs(ang));
  col += vec3(0.28, 0.68, 1.0) * raggi * dove * 0.50 * (0.55 + 0.45 * smoothstep(0.0, 0.7, uTuffo));
  // il bagliore del sole in alto
  vec2 s = (n - vec2(0.55, -0.02)) * vec2(2.3 * max(1.0, uRes.x / uRes.y), 4.2);
  col += vec3(0.45, 0.80, 1.0) * exp(-dot(s, s)) * 0.40;

  // pulviscolo in sospensione
  vec2 cella = (px + vec2(sin(t * 0.2) * 7.0, -t * 2.4) * uScala) / (34.0 * uScala);
  vec2 id = floor(cella);
  if (caso(id) > 0.86) {
    vec2 centro = 0.2 + 0.6 * caso2(id + 3.0);
    float dist = length(fract(cella) - centro) * 34.0;
    col += vec3(0.35, 0.62, 0.80) * smoothstep(1.5, 0.2, dist) * 0.35;
  }

  // bollicine che salgono, a gruppi ai lati (si calcolano solo lì: sul telefono conta)
  if (n.x < 0.34 || n.x > 0.78) {
    for (int i = 0; i < 22; i++) {
      float fi = float(i);
      float fase = fract(caso(vec2(fi, 2.0)) + t * (0.050 + 0.040 * caso(vec2(fi, 1.0))));
      float cy = uRes.y * (1.06 - fase * 1.04);
      if (abs(px.y - cy) > 16.0 * uScala) continue;
      float gruppo = mod(fi, 3.0);
      float x0 = gruppo < 0.5 ? 0.12 : (gruppo < 1.5 ? 0.90 : 0.22);
      float r = (2.6 + 10.5 * pow(caso(vec2(fi, 4.0)), 3.0)) * uScala;
      vec2 c = vec2((x0 + 0.11 * (caso(vec2(fi, 3.0)) - 0.5)) * uRes.x + sin(t * 2.1 + fi * 1.7) * 6.0 * uScala, cy);
      vec2 q = (px - c) / r;
      float dd = length(q);
      if (dd < 1.15) {
        float dentro = smoothstep(1.06, 0.94, dd);
        float bordo = dentro * smoothstep(0.55, 1.0, dd);
        float lampo = smoothstep(0.34, 0.08, length(q + vec2(0.34, 0.40)));
        float sotto = smoothstep(0.50, 0.12, length(q - vec2(0.22, 0.48))) * 0.45;
        float svanisce = smoothstep(0.02, 0.22, 1.0 - fase);
        col = mix(col, col * 1.25 + vec3(0.02, 0.07, 0.10), dentro * 0.6 * svanisce);
        col = mix(col, vec3(0.74, 0.94, 1.0), bordo * 0.80 * svanisce);
        col += (lampo * 0.95 + sotto) * dentro * svanisce;
      }
    }
  }

  if (uTuffo < 1.0) {
    for (int i = 0; i < 64; i++) {
      if (uBolle <= 0.0) break;
      float fi = float(i);
      float vicino = pow(caso(vec2(fi, 13.0)), 2.6);              // 0 = lontana e piccola, 1 = vicinissima
      float parte = caso(vec2(fi, 12.0)) * 0.30;
      float u = (uTuffo - parte) / (1.0 - parte);
      if (u <= 0.0 || u >= 1.0) continue;
      float r = mix(3.0, 34.0, vicino) * uScala;
      float sale = 1.0 - pow(1.0 - u, 1.7);                        // parte veloce, poi rallenta
      float cy = uRes.y + r * 1.5 - (uRes.y + r * 3.0) * sale * (0.75 + 0.55 * vicino);
      if (abs(px.y - cy) > r * 1.3) continue;
      float cx = caso(vec2(fi, 11.0)) * uRes.x + sin(u * 9.0 + fi) * r * 0.35;
      vec2 q = (px - vec2(cx, cy)) / r;
      q.x *= 1.0 + 0.10 * sin(u * 23.0 + fi);                      // le bolle grandi tremano mentre salgono
      float dd = length(q);
      float sfoca = mix(0.06, 0.45, vicino);                       // quelle vicine sono fuori fuoco
      float dentro = smoothstep(1.0 + sfoca, 1.0 - sfoca, dd);
      if (dentro <= 0.0) continue;
      float bordo = dentro * smoothstep(0.45, 1.0, dd);
      float lampo = smoothstep(0.36 + sfoca, 0.06, length(q + vec2(0.32, 0.38)));
      float forza = (1.0 - smoothstep(0.65, 1.0, u)) * mix(0.95, 0.70, vicino) * uBolle;
      float macchia = smoothstep(0.35, 0.85, vicino);              // fuori fuoco diventa una macchia di luce
      col = mix(col, col * 1.2 + vec3(0.02, 0.07, 0.10), dentro * 0.5 * forza * (1.0 - macchia));
      col = mix(col, vec3(0.74, 0.94, 1.0), bordo * 0.75 * forza * (1.0 - macchia * 0.75));
      col += vec3(0.40, 0.78, 1.0) * dentro * 0.30 * forza * macchia;
      col += lampo * dentro * 0.85 * forza * (1.0 - macchia * 0.6);
    }
    col *= mix(0.62, 1.0, smoothstep(0.0, 0.55, uTuffo));            // gli occhi si abituano alla luce
  }

  vec2 m = (n - vec2(0.5, 0.53)) * vec2(1.5, 2.3);
  col *= 1.0 - 0.22 * exp(-dot(m, m) * 1.7);
  vec2 w = (n - 0.5) * vec2(1.15, 0.90);
  col *= 1.0 - 0.52 * smoothstep(0.25, 0.80, dot(w, w) * 1.75);
  col = morbide(col);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
  col += (caso(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`

// ───────────────────────────── MOTORE ─────────────────────────────

const SCENE = {
  alto: { ferme: [ALTO_FONDO, ALTO_CORDE], viva: ALTO_VIVA },
  sotto: { ferme: [SOTTO_FERMA], viva: SOTTO_VIVA },
}

// le misure della scena per uno schermo largo w e alto h (in pixel della tela, s = pixel tela per pixel schermo)
export function misureScena(scena, w, h, s) {
  if (scena === 'alto') {
    const corsia = Math.min(w, h) / 5
    return { uCorsia: corsia, uRaggio: Math.min(Math.max(corsia * 0.088, 5.5 * s), 15 * s) }
  }
  const forma = w / h
  const focale = Math.min(0.86 * w, 0.62 * h)
  const orizzonte = h * (forma < 1 ? 0.47 : 0.50)
  const larga = 1.35 * Math.max(1, Math.min(1.65, forma / 0.75))
  const vicinoInBasso = (1.12 * focale) / (h - orizzonte) // la distanza del fondo sul bordo in basso
  return { uOrizzonte: orizzonte, uFocale: focale, uLarga: larga, uQuattro: vicinoInBasso * 1.035 }
}

function costruisci(gl, sorgente) {
  const pezzo = (tipo, testo) => {
    const sh = gl.createShader(tipo)
    gl.shaderSource(sh, testo)
    gl.compileShader(sh)
    return sh
  }
  const p = gl.createProgram()
  const v = pezzo(gl.VERTEX_SHADER, VERTICE)
  const f = pezzo(gl.FRAGMENT_SHADER, sorgente)
  gl.attachShader(p, v)
  gl.attachShader(p, f)
  gl.bindAttribLocation(p, 0, 'a')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`vasca: ${gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)}`)
  }
  const posti = {}
  return {
    usa(valori) {
      gl.useProgram(p)
      for (const [nome, val] of Object.entries(valori)) {
        if (!(nome in posti)) posti[nome] = gl.getUniformLocation(p, nome)
        if (posti[nome] === null) continue
        if (Array.isArray(val)) gl.uniform2f(posti[nome], val[0], val[1])
        else if (nome === 'uUno' || nome === 'uDue' || nome === 'uReticolo') gl.uniform1i(posti[nome], val)
        else gl.uniform1f(posti[nome], val)
      }
    },
  }
}

function immagine(gl, w, h, ripetuta) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  const bordo = ripetuta ? gl.REPEAT : gl.CLAMP_TO_EDGE
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bordo)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, bordo)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const quadro = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, quadro)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  return { tex, quadro }
}

// Crea la vasca dentro "tela". Ritorna null se il telefono non la sa disegnare.
const DURATA_TUFFO = 2800

export function creaVasca(tela, scena, { suGuasto, tuffo: conTuffo = false } = {}) {
  // se il telefono la disegnerebbe senza scheda grafica (lentissimo) meglio lo sfondo di sempre
  const gl = tela.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
  if (!gl) return null
  // i telefoni vecchi senza calcoli precisi disegnerebbero macchie: meglio lo sfondo di sempre
  const precisione = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
  if (!precisione || precisione.precision === 0) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const ricetta = SCENE[scena]
  let reticolo, ferme, viva
  try {
    reticolo = costruisci(gl, RETICOLO)
    ferme = ricetta.ferme.map((s) => costruisci(gl, s))
    viva = costruisci(gl, ricetta.viva)
  } catch (e) {
    console.warn(e)
    return null
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const dipingi = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

  // il reticolo di luce: una volta sola
  const luce = immagine(gl, 512, 512, true)
  gl.viewport(0, 0, 512, 512)
  reticolo.usa({ uRes: [512, 512] })
  dipingi()
  gl.bindTexture(gl.TEXTURE_2D, luce.tex)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)

  let strati = []
  let base = null
  let qualita = 1
  let larghezzaCss = 0
  let altezzaCss = 0

  function prepara(forza) {
    const w = tela.clientWidth
    const h = tela.clientHeight
    if (!w || !h) return false
    // la tastiera o la barra del browser cambiano di poco l'altezza: non si ridisegna
    if (!forza && base && w === larghezzaCss && Math.abs(h - altezzaCss) < altezzaCss * 0.18) return true
    larghezzaCss = w
    altezzaCss = h
    let s = Math.min(window.devicePixelRatio || 1, 1.5) * qualita
    const troppo = Math.sqrt((w * h * s * s) / 1600000) // mai più di 1,6 milioni di punti
    if (troppo > 1) s /= troppo
    tela.width = Math.round(w * s)
    tela.height = Math.round(h * s)
    const res = [tela.width, tela.height]
    base = { uRes: res, uScala: s, ...misureScena(scena, tela.width, tela.height, s) }
    strati.forEach((x) => { gl.deleteTexture(x.tex); gl.deleteFramebuffer(x.quadro) })
    gl.activeTexture(gl.TEXTURE0)
    strati = ferme.map((programma) => {
      const x = immagine(gl, res[0], res[1], false)
      gl.viewport(0, 0, res[0], res[1])
      programma.usa(base)
      dipingi()
      return x
    })
    return true
  }

  function disegna(t) {
    if (!base) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, tela.width, tela.height)
    strati.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.tex) })
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, luce.tex)
    viva.usa({ ...base, uTempo: t, uTuffo: tuffo, uBolle: bolle, uUno: 0, uDue: 1, uReticolo: 2 })
    dipingi()
  }

  const fermo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let giro = 0
  let ultimo = 0
  let tempo = 6 // si parte con l'acqua già mossa
  let intervalli = []
  let somma = 0
  let congelata = false
  // il tuffo: alla prima entrata la scena si apre con una nuvola di bolle (mai per chi chiede meno animazioni)
  let tuffo = conTuffo && !fermo ? 0 : 1
  let inizioTuffo = 0
  // mentre si scrive in un modulo l'acqua rallenta e si disegna meno spesso: non distrae e consuma meno
  let calma = false
  let velocita = 1
  const scrive = () => !!document.activeElement?.matches?.('input, textarea, select')
  // se il telefono arranca già nei primi fotogrammi, niente bolle del tuffo (l'avvicinamento resta)
  let provaTuffo = 0
  let sommaTuffo = 0
  let bolle = 1
  let spegniBolle = 0

  function fotogramma(ora) {
    giro = requestAnimationFrame(fotogramma)
    calma = scrive()
    const passato = ora - ultimo
    if (passato < (calma ? 48 : 28)) return // circa 30 al secondo (20 mentre si scrive)
    ultimo = ora
    velocita += ((calma ? 0.3 : 1) - velocita) * Math.min(1, passato / 700)
    tempo += (Math.min(passato, 250) / 1000) * velocita
    if (tuffo < 1) {
      if (!inizioTuffo) inizioTuffo = ora
      tuffo = Math.min(1, (ora - inizioTuffo) / DURATA_TUFFO)
      if (provaTuffo < 6) {
        provaTuffo++
        sommaTuffo += passato
        if (provaTuffo === 6 && sommaTuffo / 6 > 50) spegniBolle = ora
      }
      if (spegniBolle) bolle = Math.max(0, 1 - (ora - spegniBolle) / 450) // sfumano, senza sparire di colpo
    }
    disegna(tempo)
    // in pausa (app in secondo piano) o rallentata apposta: non vuol dire che il telefono arranca
    if (passato > 1000 || calma) return
    intervalli.push(passato)
    somma += passato
    if (somma < 2500) return
    // ogni due secondi e mezzo: il telefono arranca (meno di 24 al secondo)? meno punti; se non basta, immagine ferma
    const medio = intervalli.sort((x, y) => x - y)[intervalli.length >> 1]
    intervalli = []
    somma = 0
    if (medio <= 42) return
    if (qualita > 0.5) {
      qualita *= 0.7
      prepara(true)
      disegna(tempo) // subito, se no la tela appena rimpicciolita lampeggia nera
    } else {
      congelata = true
      tuffo = 1
      bolle = 0
      disegna(tempo)
      ferma()
    }
  }

  function ferma() {
    cancelAnimationFrame(giro)
    giro = 0
  }
  function avvia() {
    if (!prepara(false)) return
    const primaVolta = tuffo === 0 && !inizioTuffo && !tela.style.transition
    if (primaVolta) {
      // la telecamera "scende" in acqua: parte un filo più vicina e sfumata, poi si assesta
      tela.style.transformOrigin = '50% 47%'
      tela.style.transform = 'scale(1.09)'
      tela.style.opacity = '0'
    }
    disegna(tempo)
    if (primaVolta) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        tela.style.transition = `transform ${DURATA_TUFFO}ms cubic-bezier(.17,.84,.26,1), opacity 700ms ease-out`
        tela.style.transform = 'none'
        tela.style.opacity = '1'
      }))
    }
    if (!fermo && !congelata && !giro) { ultimo = performance.now(); intervalli = []; somma = 0; giro = requestAnimationFrame(fotogramma) }
  }

  const occhio = new ResizeObserver(() => { if (prepara(false)) disegna(tempo) })
  occhio.observe(tela)
  tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ferma(); suGuasto?.() })

  return {
    avvia,
    ferma,
    // per le prove e le registrazioni: disegna un istante preciso
    disegnaIstante(t, momentoTuffo = 1) {
      ferma()
      prepara(false)
      const prima = tuffo
      tuffo = momentoTuffo
      disegna(t)
      tuffo = prima
    },
    distruggi() {
      ferma()
      occhio.disconnect()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
