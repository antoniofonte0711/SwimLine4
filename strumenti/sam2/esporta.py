# Esporta SAM 2.1 tiny (pesi Meta, Apache 2.0) in 4 modelli ONNX adatti al browser.
# Uso: python esporta.py <cartella di uscita> <lato: 512> <sam2.1_hiera_tiny.pt>   (vedi LEGGIMI.md)
import sys, json, math
sys.path.insert(0, 'sam2')  # codice ufficiale: git clone https://github.com/facebookresearch/sam2
import torch, torch.nn as nn, torch.nn.functional as F
from sam2.build_sam import build_sam2
OUT = sys.argv[1]; SZ = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; G = SZ // 16
model = build_sam2('configs/sam2.1/sam2.1_hiera_t.yaml', ckpt_path=None, device='cpu', mode='eval', hydra_overrides_extra=[f'++model.image_size={SZ}'])
CKPT = sys.argv[3] if len(sys.argv) > 3 else 'sam2.1_hiera_tiny.pt'
sd = torch.load(CKPT, map_location='cpu', weights_only=True)['model']
print(model.load_state_dict(sd, strict=True))
model.eval()

MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1) * 255
STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1) * 255

class Enc(nn.Module):
    def __init__(s): super().__init__(); s.m = model
    def forward(s, img):  # (1,3,1024,1024) RGB 0..255
        out = s.m.forward_image((img - MEAN) / STD)
        f0, f1, f2 = out['backbone_fpn']
        return f0, f1, f2, out['vision_pos_enc'][2]

class Dec(nn.Module):
    def __init__(s): super().__init__(); s.m = model
    def forward(s, emb, f0, f1, coords, labels):
        pe = s.m.sam_prompt_encoder
        sparse, dense = pe(points=(coords, labels), boxes=None, masks=None)
        masks, iou, tokens, obj = s.m.sam_mask_decoder.predict_masks(
            image_embeddings=emb, image_pe=pe.get_dense_pe(), sparse_prompt_embeddings=sparse,
            dense_prompt_embeddings=dense, repeat_image=False, high_res_features=[f0, f1])
        ptrs = s.m.obj_ptr_proj(tokens)
        return masks, iou, ptrs, obj

class MemEnc(nn.Module):
    def __init__(s): super().__init__(); s.m = model
    def forward(s, f2, low, obj):  # low (1,1,256,256) logits; obj (1,1)
        appear = (obj > 0).float()
        low = torch.where(obj.view(1, 1, 1, 1) > 0, low, torch.full_like(low, -1024.0))
        hi = F.interpolate(low, size=(SZ, SZ), mode='bilinear', align_corners=False)
        mask = torch.sigmoid(hi) * 20.0 - 10.0
        out = s.m.memory_encoder(f2, mask, skip_mask_sigmoid=True)
        feat = out['vision_features'] + (1 - appear).view(1, 1, 1, 1) * s.m.no_obj_embed_spatial.view(1, -1, 1, 1)
        return feat, out['vision_pos_enc'][0]

# RoPE con numeri reali (il browser non conosce i complessi)
def axial(dim, n=G, theta=10000.0):
    fx = 1.0 / (theta ** (torch.arange(0, dim, 4)[: dim // 4].float() / dim))
    t = torch.arange(n * n, dtype=torch.float32); tx = t % n; ty = torch.div(t, n, rounding_mode='floor')
    a = torch.cat([torch.outer(tx, fx), torch.outer(ty, fx)], -1)  # (4096, dim/2)
    return a.cos(), a.sin()

class MemAttn(nn.Module):
    def __init__(s):
        super().__init__(); s.ma = model.memory_attention
        c, si = axial(256); s.register_buffer('cos', c); s.register_buffer('sin', si)
    def rope(s, x):  # (B,N,256) con N multiplo di 4096
        B = x.shape[0]
        x = x.reshape(B, -1, G * G, 128, 2)
        a, b = x[..., 0], x[..., 1]
        return torch.stack([a * s.cos - b * s.sin, a * s.sin + b * s.cos], -1).reshape(B, -1, 256)
    def attn(s, m, q, ksp, vsp, kp=None, vp=None):
        q = s.rope(m.q_proj(q)); k = s.rope(m.k_proj(ksp)); v = m.v_proj(vsp)
        if kp is not None:
            k = torch.cat([k, m.k_proj(kp)], 1); v = torch.cat([v, m.v_proj(vp)], 1)
        # una sola testa (num_heads=1)
        o = F.scaled_dot_product_attention(q[:, None], k[:, None], v[:, None])[:, 0]
        return m.out_proj(o)
    def forward(s, curr, curr_pos, mem_sp, pos_sp, mem_ptr, pos_ptr):
        # tutto "seq-first" come in SAM 2: (N,1,C)
        x = (curr + 0.1 * curr_pos).transpose(0, 1)
        msp = mem_sp.transpose(0, 1); psp = pos_sp.transpose(0, 1)
        mp = mem_ptr.transpose(0, 1); pp = pos_ptr.transpose(0, 1)
        for L in s.ma.layers:
            t2 = L.norm1(x); x = x + s.attn(L.self_attn, t2, t2, t2)
            t2 = L.norm2(x); x = x + s.attn(L.cross_attn_image, t2, msp + psp, msp, mp + pp, mp)
            t2 = L.norm3(x); x = x + L.linear2(F.relu(L.linear1(t2)))
        return s.ma.norm(x).transpose(0, 1)

def exp(mod, args, names, outs, dyn, fn):
    torch.onnx.export(mod, args, f'{OUT}/{fn}', input_names=names, output_names=outs, dynamic_axes=dyn, opset_version=17, dynamo=False)
    print('ok', fn)

with torch.no_grad():
    img = torch.rand(1, 3, SZ, SZ) * 255
    f0, f1, f2, pos2 = Enc()(img)
    exp(Enc(), (img,), ['image'], ['f0', 'f1', 'f2', 'pos'], None, 'encoder.onnx')
    exp(Dec(), (f2, f0, f1, torch.rand(1, 2, 2) * SZ, torch.tensor([[2, 3]], dtype=torch.int32)),
        ['emb', 'f0', 'f1', 'coords', 'labels'], ['masks', 'iou', 'ptrs', 'obj'],
        {'coords': {1: 'n'}, 'labels': {1: 'n'}}, 'decoder.onnx')
    exp(MemEnc(), (f2, torch.randn(1, 1, SZ // 4, SZ // 4), torch.ones(1, 1)), ['f2', 'low', 'obj'], ['feat', 'pos'], None, 'memenc.onnx')
    exp(MemAttn(), (torch.randn(G*G, 1, 256), torch.randn(G*G, 1, 256), torch.randn(2*G*G, 1, 64), torch.randn(2*G*G, 1, 64), torch.randn(8, 1, 64), torch.randn(8, 1, 64)),
        ['curr', 'curr_pos', 'mem_sp', 'pos_sp', 'mem_ptr', 'pos_ptr'], ['out'],
        {'mem_sp': {0: 'ns'}, 'pos_sp': {0: 'ns'}, 'mem_ptr': {0: 'np'}, 'pos_ptr': {0: 'np'}}, 'memattn.onnx')
    # verifica RoPE reale contro il modulo originale
    ma = MemAttn().eval(); c = torch.randn(G*G, 1, 256); cp = torch.randn(G*G, 1, 256); ms = torch.randn(2*G*G, 1, 64); ps = torch.randn(2*G*G, 1, 64); mp = torch.randn(8, 1, 64); pp = torch.randn(8, 1, 64)
    a = ma(c, cp, ms, ps, mp, pp)
    b = model.memory_attention(curr=c, curr_pos=cp, memory=torch.cat([ms, mp]), memory_pos=torch.cat([ps, pp]), num_obj_ptr_tokens=8)
    print('memattn diff', float((a - b).abs().max()))
    print('image_size', model.image_size, model.sam_image_embedding_size)
    # costanti
    W = model.obj_ptr_tpos_proj
    const = dict(no_mem_embed=model.no_mem_embed.flatten().tolist(), no_obj_ptr=model.no_obj_ptr.flatten().tolist(),
                 maskmem_tpos_enc=model.maskmem_tpos_enc.reshape(7, 64).tolist(),
                 tpos_w=W.weight.tolist(), tpos_b=W.bias.tolist())
    json.dump(const, open(f'{OUT}/costanti.json', 'w'))
