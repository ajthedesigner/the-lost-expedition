# The macaw, step 2. Paints every feather into one sheet (colour + cut-out, slope + roughness), then lays feather cards over the sculpt.
# python3 2_feathers.py <workdir>      needs numpy, scipy, pillow
import sys, json, numpy as np
from math import pi, sin, cos, radians
from scipy.ndimage import map_coordinates, gaussian_filter as blur, distance_transform_edt
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
W = sys.argv[1]; D = np.load(W + '/sculpt.npz'); R = np.random.default_rng(7); S = 2048
rgb = np.zeros((S, S, 3), 'f'); alp = np.ones((S, S), 'f'); hgt = np.zeros((S, S), 'f'); rou = np.full((S, S), .6, 'f')
hx = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f'); mix = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
# value noise in 3-d, and a 1-d table for barbs
G = R.random((32, 32, 32)).astype('f')
def noise(p, f, o=3):
    r = 0; a = 1; t = 0
    for k in range(o): r = r + a * map_coordinates(G, [(p[..., i] * f * 2 ** k + 7.3 * k) % 32 for i in range(3)], order=1, mode='grid-wrap'); t += a; a *= .5
    return r / t
L1 = R.random(4096).astype('f'); L1 = blur(L1, .8, mode='wrap'); L1 = (L1 - L1.min()) / np.ptp(L1); streak = lambda x: map_coordinates(L1, [x % 4096], order=1, mode='grid-wrap')
RED, DEEP, ORANGE = hx('#cf1d0c'), hx('#a3100c'), hx('#e0420f'); SKY, BLUE, NAVY, TEAL, YEL, GOLD, GREEN = hx('#5aa6d8'), hx('#1f5fb4'), hx('#122f6e'), hx('#1f8a86'), hx('#f2b416'), hx('#b0701c'), hx('#4d8a2c')

# ---------- the sculpt as smooth functions of (u, v) ----------
def grid(n, q=None):
    p, qd, uv, oc, nr = D[n + '_p'], D[n + '_q'], D[n + '_u'], D[n + '_o'], D[n + '_n']; us = np.unique(uv[..., 0].round(5)); vs = np.unique(uv[..., 1].round(5)); nu, nv = len(us) - 1, len(vs) - 1; g = np.zeros((nv + 1, nu + 1, 7)); i = np.searchsorted(vs, uv[..., 1].round(5) - 1e-6), np.searchsorted(us, uv[..., 0].round(5) - 1e-6)
    g[i[0], i[1], :3] = p[qd]; g[i[0], i[1], 3:6] = nr[qd]; g[i[0], i[1], 6] = oc[qd]; return g
class Surf:
    def __init__(s, n): g = s.g = grid(n); s.nv, s.nu = g.shape[0] - 1, g.shape[1] - 1; s.pad = np.concatenate([g[:, -5:-1], g, g[:, 1:5]], 1)
    def __call__(s, u, v, k=slice(0, 3), order=3): u = np.asarray(u, 'd') % 1; v = np.clip(v, 0, 1); c = [v * s.nv, u * s.nu + 4]; r = np.stack([map_coordinates(s.pad[..., i], c, order=order, mode='nearest') for i in range(*k.indices(7))], -1); return r
    def n(s, u, v): r = s(u, v, slice(3, 6), 1); return r / np.linalg.norm(r, axis=-1, keepdims=True)
    def ao(s, u, v): return s(u, v, slice(6, 7), 1)[..., 0]
body = Surf('body'); zs = body(np.full(2000, .25), np.linspace(0, 1, 2000))[:, 2]; vz = lambda z: np.interp(z, zs, np.linspace(0, 1, 2000))
def met(u, v, e=2e-3): return np.linalg.norm(body(u + e, v) - body(u - e, v), axis=-1) / (2 * e), np.linalg.norm(body(u, v + e) - body(u, v - e), axis=-1) / (2 * e)

# ---------- skin of the body and head: 1536 x 1024 ----------
BW, BH = 1536, 1024; uu, vv = np.meshgrid((np.arange(BW) + .5) / BW, (np.arange(BH) + .5) / BH); P = body(uu, vv); X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
face = [(.352, .050), (.330, .064), (.306, .0715), (.282, .0700), (.264, .0580), (.2555, .040), (.2545, .018), (.262, .000), (.276, -.013), (.296, -.020), (.352, -.024)]
im = Image.new('L', (1000, 1000), 0); ImageDraw.Draw(im).polygon([((z - .2) * 5000, (y + .06) * 5000) for z, y in face], fill=255); fm = blur(np.asarray(im, 'f') / 255, 14)
def bare(p): q = p.copy(); w = map_coordinates(fm, [(q[..., 1] + .06) * 5000, (q[..., 2] - .2) * 5000], order=1); return w * (np.abs(q[..., 0]) > .012)
def plume(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; k = lambda a: a[..., None]; c = mix(RED, ORANGE, k(ss(.30, .20, z) * ss(.05, .15, z) * .60)); c = mix(c, DEEP, k(ss(.285, .325, z) * .85)); c = mix(c, DEEP, k(ss(-.02, -.08, y) * .35)); c = mix(c, ORANGE, k(ss(.03, .07, y) * ss(.13, .02, z) * .35))
    return mix(c, SKY, k(ss(-.12, -.19, z) * ss(-.03, .02, y + .02 * np.sin(x * 90))))
base = plume(P) * .62; col = base.copy(); h = np.zeros((BH, BW), 'f'); ro = np.full((BH, BW), .62, 'f')
pts = [] # roots, spaced by how big the feathers are there
for v0 in np.linspace(0, 1, 1400):
    z = np.interp(v0, np.linspace(0, 1, 2000), zs); s = np.interp(z, [-.3, -.1, .1, .17, .215, .25, .30, .345], [.040, .040, .032, .022, .0135, .0092, .0070, .0052]); mu, mv = met(np.array([.25]), np.array([v0])); gap = s * .34 / mv[0]
    if pts and v0 - pts[-1][0] < gap: continue
    n = int(mu[0] / (s * .50)); pts.append((v0, s, n))
roots = [((j + .5 * (k % 2) + R.uniform(-.28, .28)) / n % 1, v0 + R.uniform(-.25, .25) * s * .3, s * R.uniform(.88, 1.14)) for k, (v0, s, n) in enumerate(pts) for j in range(n)]
ru = np.array([r[0] for r in roots]); rv = np.clip([r[1] for r in roots], 0, 1); rp = body(ru, rv); rc = plume(rp); rb = bare(rp); mu, mv = met(ru, rv)
print('painted body feathers', len(roots))
for i in np.argsort(rv, kind='stable'):
    if rb[i] > .42: continue
    s = roots[i][2]; wu, wl = s * .46, s; du, dv = wu * 1.25 / mu[i], wl * 1.15 / mv[i]; x0, x1 = int((ru[i] - du) * BW), int((ru[i] + du) * BW) + 1; y0, y1 = max(0, int((rv[i] - dv) * BH)), min(BH, int((rv[i] + dv * .1) * BH) + 1)
    if y1 <= y0: continue
    xi = np.arange(x0, x1); a, b = np.meshgrid(((xi + .5) / BW - ru[i]) * mu[i], (rv[i] - (np.arange(y0, y1) + .5) / BH) * mv[i]); an = R.normal(0, .10); a, b = a * cos(an) + b * sin(an), b * cos(an) - a * sin(an); x, y = a / wu, b / wl; ax = np.abs(x)
    bar = streak((ax * .55 - y) * 34 + i * 37.7); fr = streak(x * 26 + i * 11.3); edge = .97 - .10 * fr - .06 * bar; prof = np.sqrt(np.clip(1 - np.clip((y - .42) / .58, 0, 1) ** 2.2, 0, 1)) * np.clip(.62 + y * 1.6, 0, 1); m = ss(1.0, .90, ax / np.maximum(prof * edge, 1e-3)) * (y < 1) * ss(-.10, .0, y); m = m * (.80 + .20 * ss(.2, .6, bar))
    if m.max() <= 0: continue
    t = np.clip(y, 0, 1); lum = (.52 + .52 * t ** .8) * (.86 + .28 * bar) * (1 - .22 * ss(.10, .02, ax) * (1 - t)) * (1 + .10 * ss(.80, .98, y)); c = rc[i] * R.uniform(.90, 1.10) * np.array([1, R.uniform(.78, 1.25) if rc[i][0] > rc[i][2] else 1, 1]); c = c[None, None] * lum[..., None]; c[..., 1] *= 1 + .30 * t * (rc[i][0] > rc[i][2])
    I = np.ix_(np.arange(y0, y1), xi % BW); M = m[..., None]; col[I] = col[I] * (1 - M) + c * M; hh = (.35 + .65 * t) * (1 - .35 * ax ** 2) + .16 * bar; h[I] = h[I] * (1 - m) + hh * s * 60 * m
F = bare(P); F = ss(.40, .60, F + (noise(P, 420, 2) - .5) * .30) # the bare white cheek, with its rows of creases
if True:
    eye = D['eye_c']; q = np.stack([Z - eye[2], Y - eye[1]], -1); rr = np.hypot(q[..., 0], q[..., 1]); th = np.arctan2(q[..., 1], q[..., 0]); wob = (noise(P, 60, 2) - .5) * .008
    cp, r0, k = [], .0105, 0
    while r0 < .078: n = int(2 * pi * r0 / .0040); cp += [(r0 * cos(a) + R.normal(0, .0005), r0 * sin(a) + R.normal(0, .0005), k % 3) for a in np.linspace(0, 2 * pi, n, endpoint=False) + R.random()]; r0 += .0027; k += 1
    cp = np.array(cp); d, near = cKDTree(cp[:, :2]).query(q + wob[..., None] * .7, k=2); cre = ss(.0009, .0001, d[..., 1] - d[..., 0]); o = q - cp[near[..., 0], :2]; o = np.stack([o[..., 0] * np.cos(.5) + o[..., 1] * np.sin(.5), o[..., 1] * np.cos(.5) - o[..., 0] * np.sin(.5)], -1)
    sk = mix(hx('#d2c3b6'), hx('#b99a8c'), noise(P, 45, 3)[..., None] * .8); sk = mix(sk, hx('#7d5449'), (cre * .60)[..., None]); hair = ss(.0005, .0002, np.abs(o[..., 1])) * ss(.0017, .0010, np.abs(o[..., 0])) * (cp[near[..., 0], 2] == 0) * (rr > .019); sk = mix(sk, hx('#8a2018'), (hair * .75)[..., None])
    ln = ss(.0165, .0125, rr); sk = mix(sk, hx('#a88f82'), (ln * .7)[..., None])
    col = mix(col, sk, F[..., None]); h = mix(h, (1 - cre) * .55 + noise(P, 300, 2) * .25, F); ro = mix(ro, .52, F)
ch = ss(.330, .338, Z); col = mix(col, hx('#2a201c'), ch[..., None]); h = h * (1 - ch) # under the bill
rgb[:BH, :BW] = col; hgt[:BH, :BW] = h * 2.2; rou[:BH, :BW] = ro

# ---------- bill, eye, feet ----------
def part(n, x, y, w, hh): s = Surf(n); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(hh) + .5) / hh); return s(u, v), u, v, (slice(y, y + hh), slice(x, x + w))
p, u, v, I = part('maxilla', 1536, 0, 512, 448); n1 = noise(p, 60); n2 = noise(p * [1, 1, 1], 260); gr = streak(v * 420 + n1 * 30) ; lo = noise(np.stack([u * 1.5, v * .10, v * 0], -1), 20, 3)
c = mix(hx('#cdbd9f'), hx('#a98e66'), ss(.35, .75, n1)[..., None]); c = c * (.86 + .20 * lo + .06 * gr)[..., None]; c = mix(c, hx('#6e5638'), (ss(.58, .82, n2) * .45)[..., None])
low = 1 - np.abs(u - .5) * 2 # 0 at the cutting edge, 1 on the ridge
bk = ss(.20, .10, low + .16 * (n1 - .5) + v * .16) * ss(.62, .30, v); bk = np.maximum(bk, ss(.80, .97, v + .16 * (n1 - .5)) * .92); c = mix(c, hx('#1b1716'), bk[..., None]); rgb[I] = c; hgt[I] = (gr * .35 + lo * 1.1 + n2 * .8) * 1.2; rou[I] = .30 + .16 * n1 + .10 * n2
p, u, v, I = part('mandible', 1536, 448, 512, 192); n1 = noise(p, 70); n2 = noise(p, 300); c = mix(hx('#1a1817'), hx('#3b3735'), ss(.4, .8, n1)[..., None]); c = mix(c, hx('#7d746c'), (ss(.66, .85, n2) * .45)[..., None]); rgb[I] = c; hgt[I] = (n2 + streak(v * 160 + n1 * 20) * .4) * 1.6; rou[I] = .36 + .18 * n2
x, y = np.meshgrid((np.arange(256) + .5) / 128 - 1, (np.arange(256) + .5) / 128 - 1); r = np.hypot(x, y); a = np.arctan2(y, x); fib = streak(a / pi * 60 + 500) * .6 + streak(a / pi * 140 + 900) * .4
c = mix(hx('#8f8a2e'), hx('#ead66a'), ss(.16, .33, r)[..., None]) * (.70 + .38 * fib)[..., None]; c = mix(c, hx('#6e6a34'), (ss(.34, .42, r))[..., None]); c = mix(c, hx('#0a0808'), ss(.40, .46, r)[..., None]); c = mix(c, hx('#050404'), ss(.215, .195, r)[..., None]); I = (slice(640, 896), slice(1536, 1792)); rgb[I] = c; hgt[I] = 0; rou[I] = .06
u, v = np.meshgrid((np.arange(256) + .5) / 256, (np.arange(256) + .5) / 256); p = np.stack([np.cos(u * 2 * pi) * .1, np.sin(u * 2 * pi) * .1, v * .5], -1); sc = np.abs(np.sin(v * 24 * pi + np.round(np.sin(u * 2 * pi)) * .8)) ; sc = ss(0, .45, sc) * ss(.0, .25, np.abs(np.sin(u * 6 * pi + np.floor(v * 24) * 1.7))) ; n1 = noise(p, 40); I = (slice(640, 896), slice(1792, 2048)); rgb[I] = mix(hx('#2b2623'), hx('#6c625a'), (sc * (.6 + .6 * n1))[..., None]); hgt[I] = sc * 2.4 + n1; rou[I] = .68 - .12 * sc
u, v = np.meshgrid((np.arange(512) + .5) / 512, (np.arange(128) + .5) / 128); p = np.stack([np.cos(u * 2 * pi) * .1, np.sin(u * 2 * pi) * .1, v * .1], -1); n1 = noise(p, 70); I = (slice(896, 1024), slice(1536, 2048)); wr = streak(u * 90 + n1 * 6); rgb[I] = mix(mix(hx('#b8a598'), hx('#85695e'), (wr * .7)[..., None]), hx('#4a3a34'), (ss(.70, .95, v) * .8)[..., None]); hgt[I] = wr * 1.6; rou[I] = .44

# ---------- eight kinds of feather, top and underside ----------
FW, FH = 256, 512; fx, fy = np.meshgrid((np.arange(FW) + .5) / FW * 2 - 1, (np.arange(FH) + .5) / FH)
def feather(i, skew, tip, base_w, full, down, notch, top, und, shaft, seed):
    """skew: where the shaft runs. tip: how pointed. full: where it is widest. down: fluffy base. notch: splits between barbs."""
    r = np.random.default_rng(seed); y = np.clip((fy - .012) / .976, 0, 1); cx = skew * .55 * (.3 + .7 * y) + .05 * np.sin(y * 3); x = fx - cx; sd = np.sign(x); lim = np.where(x < 0, 1 + cx, 1 - cx) * .95
    w = np.minimum(base_w + (1 - base_w) * ss(0, full, y), np.clip(1 - np.clip((y - full) / (1 - full), 0, 1) ** tip[0], 0, 1) ** tip[1]); q = np.abs(x) / np.maximum(lim * w, 1e-4)
    bend = np.abs(x) * .60 + .10 * np.abs(x) ** 2; along = (y - bend * .42) # which barb a point belongs to
    fine = streak(along * 330 + sd * 900 + seed * 131); mid = streak(along * 70 + sd * 500 + seed * 77); rag = 1 - .035 * fine - .05 * mid
    for _ in range(notch): # barbs come apart here and there
        a0, s0, wd, dp = r.uniform(.18, .92), r.choice([-1, 1]), r.uniform(.004, .013), r.uniform(.25, .7); rag = np.where(sd == s0, np.minimum(rag, 1 - dp * ss(wd, 0, np.abs(along - a0 + (q - 1) * .02)) * 1.0), rag)
    fl = ss(down, down * .35, y); al = ss(1.0, .94, q / np.maximum(rag * mix(1, .75 + .25 * fine, fl), .02)); al = al * mix(1, ss(.30, .60, fine), fl * .7); sw = mix(.030, .008, y); sh = ss(sw * 1.3, sw * .7, np.abs(x)); al = np.maximum(al, sh * (y > .001)) * (fy > .010) * (fy < .992)
    c = np.zeros((FH, FW, 3), 'f'); I = lambda oy: (slice(1024 + oy, 1024 + oy + FH), slice(i * FW, (i + 1) * FW)); lum = (.76 + .30 * fine) * (.88 + .24 * mid) * (1 - .16 * ss(.7, 1, q)) ; hh = (1 - .5 * q ** 2) * 5 + fine * 1.7 + mid * 1.1 + sh * 5
    for oy, f in ((0, top), (512, und)):
        c = f(np.clip(q, 0, 1.2), y, sd, x) * lum[..., None]; c = mix(c, shaft if oy == 0 else mix(shaft, hx('#caa06a'), .5), (sh * .75)[..., None]); J = I(oy); rgb[J] = c; alp[J] = al; hgt[J] = hh; rou[J] = .50 + .16 * (1 - fine) + .10 * fl
K = lambda a: a[..., None]; lay = lambda c: np.broadcast_to(c, (FH, FW, 3)).astype('f')
goldU = lambda q, y, sd, x: mix(mix(lay(hx('#c4501a')), hx('#a9781f'), K(ss(.1, .7, y))), hx('#5d3a1c'), K(ss(.55, 1, q) * .55 + ss(.85, 1, y) * .4))
redU = lambda q, y, sd, x: mix(lay(hx('#b9240e')), hx('#d2571a'), K(ss(.3, 1, y) * .6))
prim = lambda q, y, sd, x: mix(mix(mix(lay(BLUE), SKY, K(ss(.6, 1, q) * (sd < 0) * .55)), NAVY, K(ss(.0, .9, q) * (sd > 0) * .80)), NAVY, K(ss(.80, 1, y) * .7))
seco = lambda q, y, sd, x: mix(mix(mix(lay(BLUE), hx('#2f7fc4'), K(ss(.2, .9, y) * .6)), TEAL, K(ss(.45, .05, y) * .6)), NAVY, K(ss(.6, 1, q) * (sd > 0) * .6))
gcov = lambda q, y, sd, x: mix(mix(lay(GREEN * .9), hx('#2773bf'), K(ss(.25, .62, y))), hx('#3a8fd0'), K(ss(.7, 1, y) * .6))
mcov = lambda q, y, sd, x: mix(mix(lay(hx('#e88a12')), YEL, K(ss(.15, .5, y))), mix(GREEN, hx('#1f7f9a'), .35), K(ss(.90, 1.02, y + .05 * (1 - q)) * .75))
cont = lambda q, y, sd, x: mix(mix(lay(DEEP * .8), RED, K(ss(.1, .55, y))), ORANGE, K(ss(.7, 1, y) * .45))
tail = lambda q, y, sd, x: mix(mix(lay(RED), DEEP, K(ss(.5, 1, q) * .5)), hx('#2b62b0'), K(np.clip(ss(.55, 1, q) * ss(.30, .8, y) * .55 + ss(.90, 1, y) * .45, 0, 1)))
rump = lambda q, y, sd, x: mix(mix(lay(hx('#3f86c2')), SKY, K(ss(.2, .8, y))), hx('#86c4e4'), K(ss(.85, 1, y) * .5))
lcov = lambda q, y, sd, x: mix(mix(lay(DEEP * .85), RED, K(ss(.1, .5, y))), hx('#f08a14'), K(ss(.72, 1, y) * .75))
DK = hx('#1a1a22'); RS = hx('#5a120c')
feather(0, -.42, (2.2, .62), .34, .30, .05, 5, prim, goldU, DK, 11); feather(1, -.22, (3.4, .60), .42, .35, .07, 4, seco, goldU, DK, 12); feather(2, -.10, (2.8, .60), .50, .45, .16, 3, gcov, redU, hx('#20323a'), 13); feather(3, .0, (2.6, .60), .50, .50, .22, 3, mcov, redU, hx('#a8700e'), 14)
feather(4, .0, (2.4, .62), .50, .50, .34, 4, cont, cont, RS, 15); feather(5, -.06, (1.9, .72), .55, .28, .03, 5, tail, redU, hx('#30100c'), 16); feather(6, .0, (2.3, .64), .50, .50, .30, 4, rump, rump, hx('#2a5f8c'), 17); feather(7, .0, (2.6, .60), .52, .50, .28, 3, lcov, cont, RS, 18)
# spread colour past the cut-out so small mips stay clean
sh = slice(1024, 2048)
for i in range(8):
    for oy in (1024, 1536): J = (slice(oy, oy + 512), slice(i * 256, i * 256 + 256)); ix = distance_transform_edt(alp[J] < .5, return_distances=False, return_indices=True); rgb[J] = rgb[J][tuple(ix)]; hgt[J] = hgt[J][tuple(ix)]
gy, gx = np.gradient(hgt); gx = gx.clip(-1.6, 1.6); gy = gy.clip(-1.6, 1.6); k = np.sqrt(1 + gx ** 2 + gy ** 2); slope = np.stack([-gx / k * .5 + .5, -gy / k * .5 + .5, rou], -1)
q8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('u1'); Image.fromarray(np.dstack([q8(rgb), q8(alp)])).save(W + '/colour.webp', quality=88, alpha_quality=92, method=4, exact=True); Image.fromarray(q8(slope)).save(W + '/slope.jpg', quality=74, subsampling=0)

# ---------- meshes ----------
class Mesh:
    def __init__(s): s.p, s.n, s.t, s.o, s.w, s.th, s.i, s.c = [], [], [], [], [], [], [], 0; s.hot = []; s.heat = 1.
    def add(s, p, n, t, ao, tri, wo=0, thin=0):
        p = np.asarray(p, 'd').reshape(-1, 3); k = len(p); n = np.asarray(n, 'd').reshape(-1, 3); n = n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; s.p.append(p); s.n.append(n); s.t.append(np.asarray(t, 'd').reshape(-1, 2)); f = lambda a: np.broadcast_to(np.asarray(a, 'd').ravel(), (k,)) if np.size(a) in (1, k) else 1 / 0
        s.o.append(f(ao)); s.w.append(f(wo)); s.th.append(f(thin)); s.hot.append(f(s.heat)); s.i.append(np.asarray(tri).reshape(-1, 3) + s.c); s.c += k
    def solid(s, n, box, ao=1, uvfix=None, mirror=False, thin=0):
        p, q, uv, oc, nr = D[n + '_p'], D[n + '_q'], D[n + '_u'], D[n + '_o'], D[n + '_n']; key = np.concatenate([q.reshape(-1, 1), (uv.reshape(-1, 2) * 1e4).round()], 1); _, a, b = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = q.reshape(-1)[a]; t = uv.reshape(-1, 2)[a]; b = b.reshape(-1, 4); tri = np.concatenate([b[:, [0, 1, 2]], b[:, [0, 2, 3]]]); P, N = p[vi].copy(), nr[vi].copy()
        if mirror: P[:, 0] *= -1; N[:, 0] *= -1; tri = tri[:, ::-1]
        x, y, w, h = box; t = np.stack([(x + t[:, 0] * w) / S, (y + t[:, 1] * h) / S], 1); s.add(P, N, t, oc[vi] * (ao if np.isscalar(ao) else ao[vi]), tri, 0, thin)
    def card(s, P, N, strip, ao, wo=0, thin=0, flip=False, vr=(0, 1)):
        """P, N: (along, across, 3). Seen from the N side the outline runs root to tip."""
        K, C = P.shape[:2]; a, b = np.meshgrid(np.linspace(0, 1, K), np.linspace(0, 1, C), indexing='ij'); t = np.stack([(strip * 256 + 1.5 + ((1 - b) if flip else b) * 253) / S, (1024 + 1 + (vr[0] + (vr[1] - vr[0]) * a) * 510) / S], -1); g = np.arange(K * C).reshape(K, C); A, B_, C_, D_ = g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]; tri = np.concatenate([np.stack([A, B_, C_], -1).reshape(-1, 3), np.stack([A, C_, D_], -1).reshape(-1, 3)])
        fn = np.cross(P[-1, C // 2] - P[0, C // 2], P[K // 2, -1] - P[K // 2, 0]);
        if np.dot(np.cross(P[1, 0] - P[0, 0], P[0, 1] - P[0, 0]), N[0, C // 2]) > 0: tri = tri[:, ::-1]
        s.add(P, N, t, np.broadcast_to(ao, (K, C)).ravel() if np.ndim(ao) else ao, tri, wo, thin)
    def save(s, name):
        return name, *(np.concatenate(a) for a in (s.p, s.n, s.t, s.o, s.w, s.th, s.i, s.hot))
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def hug(M, u0, v0, L, w, strip, lift0, lift1, ao=1, K=4, C=3, yaw=0., thin=.2, vr=(0, 1), ao0=.62):
    """A feather lying along the body: every point sits on the sculpt, the tip lifted a little."""
    mu, mv = (float(a[0]) for a in met(np.array([u0]), np.array([v0]))); t = np.linspace(0, 1, K)[:, None]; x = np.linspace(-.5, .5, C)[None]; u = u0 + (x * w + t * L * sin(yaw)) / mu; v = v0 - t * L * cos(yaw) / mv + 0 * x; u = np.broadcast_to(u, (K, C)); over = np.maximum(0, -v) * mv; P = body(u, np.clip(v, 0, 1)); N = body.n(u, np.clip(v, .01, 1)); P = P + N * (lift0 + (lift1 - lift0) * t ** 1.4 - np.abs(x) * w * .10)[..., None]; P[..., 2] -= over
    side = unit(P[:, -1:] - P[:, :1]); N2 = unit(N + side * (x[..., None] * .5)); a = (ao0 + (1 - ao0) * t ** .7) * ao; M.card(P, N2, strip, np.broadcast_to(a, (K, C)), 0, thin, vr=vr)

A = Mesh(); A.solid('body', (0, 0, BW, BH)); A.solid('maxilla', (1536, 0, 512, 448)); A.solid('mandible', (1536, 448, 512, 192))
for m in (False, True): A.solid('eye', (1536, 640, 256, 256), mirror=m, ao=1); A.solid('lid', (1536, 896, 512, 128), mirror=m)
# contour feathers over breast, belly, back and neck
v0, cnt = 0., 0; cont0 = mix(RED, ORANGE, .12); z = -.292; row = 0
while z < .240:
    s = np.interp(z, [-.3, -.1, .05, .12, .17, .20, .235], [.066, .066, .058, .046, .032, .022, .012]); v = vz(z); mu, _ = met(np.array([.25]), np.array([v])); n = max(6, int(mu[0] / (s * .50)))
    for j in range(n):
        u = (j + .5 * (row % 2) + R.uniform(-.2, .2)) / n; p = body(np.array([u]), np.array([v]))[0]
        if bare(p[None])[0] > .15: continue
        blue = z < -.13 - .05 * R.random() and p[1] > -.01; k = R.uniform(.86, 1.12); q = plume(p[None])[0]; A.heat = 1 if blue else np.clip((q[1] / q[0]) / (cont0[1] / cont0[0]), .5, 3) * R.uniform(.85, 1.2); hug(A, u % 1, v + R.uniform(-.003, .003), s * 1.12 * k, s * .74 * k, 6 if blue else 4, .0006, .0052 * s / .05, float(body.ao(np.array([u % 1]), np.array([v]))[0]) * R.uniform(.88, 1.1), K=4 if s > .03 else 3, yaw=R.normal(0, .09), vr=(float(np.interp(z, [.14, .21], [0, .42])), 1), ao0=float(np.interp(z, [.14, .21], [.62, .92]))); cnt += 1
    z += s * .36; row += 1
A.heat = 1.; print('body cards', cnt)
# tail: twelve long feathers in steps, blue coverts over the root and under it
def free(M, P0, d, up, L, w, strip, bend=0., K=7, C=3, ao=1., wo=0., thin=.8, cup=.12, flip=False, side_bend=0., ao0=.55, twist=0.):
    d = unit(np.array(d, 'd')); up = np.array(up, 'd'); up = unit(up - d * up.dot(d)); si = np.cross(d, up); t = np.linspace(0, 1, K)[:, None]; x = np.linspace(-.5, .5, C)[None]; ln = P0 + d * (t * L) + up * (bend * L * t ** 2) + si * (side_bend * L * t ** 2); tw = twist * t[..., None]; S_ = si * np.cos(tw) + up * np.sin(tw); U_ = up * np.cos(tw) - si * np.sin(tw); P = ln[:, None] + S_ * (x * w)[..., None] - U_ * (4 * cup * w * x ** 2)[..., None] * 1.; tn = unit(np.gradient(ln, axis=0))[:, None]; N0 = unit(U_ - tn * (U_ * tn).sum(-1, keepdims=True)); N = unit(N0 + S_ * (x * cup * 5)[..., None]); a = (ao0 + (1 - ao0) * ss(0, .35, t)) * ao; M.card(P, N, strip, np.broadcast_to(a, (K, C)), wo, thin, flip)
for i in range(6):
    for s in (-1, 1): L = [.70, .63, .54, .45, .37, .30][i]; an = radians(1.2 + i * 3.6) * s; free(A, np.array([s * (.006 + i * .0045), .030 - i * .0040 - (s > 0) * .0012, -.255]), (sin(an), -.02, -cos(an)), (s * .10 * i * .5, 1, 0), L, .050 - .002 * i, 5, bend=-.05, K=8, ao=R.uniform(.9, 1.05), side_bend=.05 * s, flip=s > 0, ao0=.45)
for k, (z, n, L, w) in enumerate([(-.225, 8, .16, .046), (-.185, 9, .13, .046), (-.255, 6, .19, .040)]):
    for j in range(n): f = (j + .5) / n; hug(A, .27 + .46 * f, vz(z), L * (1 - .45 * abs(f - .5) * 2), w, 6, .003, .010, .95, K=5, yaw=(.5 - f) * -.25, thin=.3)
for z, n, L in [(-.19, 7, .15), (-.24, 6, .17)]:
    for j in range(n): f = (j + .5) / n; hug(A, (-.22 + .44 * f) % 1, vz(z), L * (1 - .4 * abs(f - .5) * 2), .044, 6 if j % 3 else 4, .003, .010, .85, K=5, thin=.3)

# ---------- shut wing (her right side, +x): rows of feathers on a smooth shell over the flank ----------
SH = np.array([(.185, .026, .046, .042), (.150, .017, .061, .053), (.115, .010, .080, .066), (.08, .006, .095, .076), (.03, .004, .1045, .083), (-.04, .003, .1085, .084), (-.12, .006, .100, .078), (-.20, .012, .083, .067), (-.28, .018, .061, .053), (-.36, .022, .045, .043), (-.46, .024, .034, .035), (-.62, .024, .026, .028)])[::-1]
from scipy.interpolate import PchipInterpolator as PC
sy, sw_, sh_ = (PC(SH[:, 0], SH[:, i], extrapolate=True) for i in (1, 2, 3)); inn = PC([-.62, -.30, 0, .10, .18], [.06, .14, .40, .52, .70]); out_ = PC([-.62, -.40, -.20, 0, .10, .18], [.80, 1.15, 1.75, 2.05, 2.05, 1.85])
def shell(s, z): a = inn(z) + (out_(z) - inn(z)) * s; return np.stack([sw_(z) * np.sin(a), sy(z) + sh_(z) * np.cos(a), z], -1)
def shn(s, z, e=2e-3): return unit(np.cross(shell(s + e, z) - shell(s - e, z), shell(s, z - e) - shell(s, z + e)) * 1.)
O = np.array([.05, .06, .13]); F_ = Mesh()
def lie(s0, z0, L, w, strip, l0, l1, K=6, ds=0., ao=1., thin=.3, flip=False, a0=.42, vr=(0, 1)):
    t = np.linspace(0, 1, K)[:, None]; x = np.linspace(-.5, .5, 3)[None]; z = z0 - t * L + 0 * x; wd = (out_(z) - inn(z)) * np.hypot(sw_(z), sh_(z)) / 1.414; s = s0 + ds * t + x * w / wd; P = shell(s, z); N = shn(s, z); N = N * np.sign((N * (P - np.stack([0 * z, sy(z), z], -1))).sum(-1, keepdims=True)); P = P + N * (l0 + (l1 - l0) * t - np.abs(x) * w * .16)[..., None]; sd = unit(P[:, -1:] - P[:, :1]); N = unit(N + sd * (x[..., None] * .7)); a = (a0 + (1 - a0) * ss(0, .6, t)) * ao; F_.card(P - O, N, strip, np.broadcast_to(a, (K, 3)), 0, thin, flip, vr)
for i in range(8): q = i / 7; lie(.30 + .62 * q, -.02 - .012 * i, .50 - .045 * (7 - i) * .6 - .10 * q, .046, 0, -.003 + .0012 * (7 - i) * .5, .001 + .0008 * (7 - i), K=8, ao=R.uniform(.88, 1.06), ds=-.10)
for i in range(10): q = i / 9; lie(.05 + .90 * q, .035, .27 - .05 * q, .052, 1, .003 + .0006 * (9 - i), .005 + .0008 * (9 - i), K=7, ao=R.uniform(.88, 1.06))
for i in range(11): q = i / 10; lie(.04 + .93 * q, .068 + .012 * q, .135, .044, 2, .008 + .0004 * (10 - i), .011 + .0004 * (10 - i), K=5, ao=R.uniform(.9, 1.06))
for r_, (z0, L, n, st) in enumerate([(.076, .100, 9, 3), (.094, .094, 10, 3), (.108, .076, 12, 7), (.121, .066, 12, 4), (.133, .060, 12, 4), (.145, .054, 11, 4), (.157, .050, 10, 4), (.170, .046, 9, 4), (.183, .042, 8, 4)]):
    for i in range(n): q = (i + .5 * (r_ % 2) + R.uniform(-.15, .15)) / (n - .5); lie(.02 + .96 * q, z0 + .012 * q + R.uniform(-.006, .006), L * R.uniform(.9, 1.15), .054 if r_ < 2 else .042, st, [.011, .013, .014, .014, .013, .011, .008, .005, .002][r_], [.014, .016, .018, .018, .018, .017, .015, .012, .009][r_], K=4, ao=R.uniform(.88, 1.08), a0=[.45, .5, .55, .6, .7, .8, .9, .95, .95][r_], vr=([0, 0, .05, .1, .2, .3, .38, .42, .42][r_], 1))

# ---------- open wing (+x side): shoulder at the origin, wrist at x = .32, weights hand over there ----------
V_ = Mesh(); WX = .32; hand = lambda x: float(ss(WX - .06, WX + .05, np.asarray(x))); le = PC([-.03, 0, .16, .32, .45, .58], [.045, .055, .068, .056, .030, -.005]); th_ = PC([-.03, 0, .16, .32, .45, .58], [.024, .023, .018, .012, .007, .003])
def foil(x, c, top=1): t = th_(x); f = np.sqrt(np.clip(c / .016, 0, 1)) * np.exp(-np.clip(c - .016, 0, 1) / .075); return np.stack([x, .004 + (t * f if top > 0 else -t * .62 * f) - .20 * c ** 2 * top ** 0, le(x) - c], -1)
xs = np.linspace(-.03, .57, 15); cs = [(.001, 1), (.006, 1), (.016, 1), (.035, 1), (.060, 1), (.060, -1), (.035, -1), (.016, -1), (.006, -1), (.001, -1)]; P = np.array([[foil(np.array(x), c * (1 if x < .4 else .7), t) for c, t in cs + cs[:1]] for x in xs]); du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); N = unit(np.cross(du, dv)); N *= np.sign((N * (P - P.mean(1, keepdims=True))).sum(-1).mean()); K_, C_ = P.shape[:2]; a, b = np.meshgrid(np.linspace(.36, .52, K_), np.linspace(.04, .20, C_), indexing='ij'); g = np.arange(K_ * C_).reshape(K_, C_); tr = np.concatenate([np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:]], -1).reshape(-1, 3), np.stack([g[:-1, :-1], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 3)])
if (np.cross(P[1, 2] - P[0, 2], P[0, 3] - P[0, 2]) @ N[0, 2]) < 0: tr = tr[:, ::-1]
V_.add(P, N, np.stack([b * BW / S, a * BH / S], -1), .8, tr, [hand(x) for x in xs for _ in range(C_)], 0)
for i in range(10): # primaries, inner to outer
    q = i / 9; an = radians(9 + 71 * q ** .92); x = .345 + .205 * q; L = .295 + .115 * sin(min(1, q * 1.12) * 2.25) - .03 * q; free(V_, np.array([x, .004 - .0016 * i, float(le(x)) - .020 - .012 * (1 - q)]), (sin(an), .02, -cos(an)), (0, 1, 0), L, .062 - .016 * q, 0, bend=-.03 + .07 * q, K=8, ao=R.uniform(.9, 1.08), wo=hand(x), thin=1, cup=.10, side_bend=-.07 * q, twist=.10, ao0=.5)
for i in range(12): # secondaries and the last few by the body
    q = i / 11; x = -.005 + .335 * q; an = radians(-7 + 14 * q); free(V_, np.array([x, .009 - .0011 * i, float(le(x)) - .050]), (sin(an), -.015, -cos(an)), (0, 1, 0), .262 + .030 * sin(q * 3.1) - .03 * (1 - q), .062, 1, bend=-.07, K=7, ao=R.uniform(.9, 1.08), wo=hand(x), thin=1, cup=.12, twist=.08, ao0=.5)
def cover(n, x0, x1, c0, L, w, strip, lf, top=1, fan=(0., 0.), K=4, thin=.12, jit=.22, aok=1.):
    for i in range(n):
        q = (i + R.uniform(-jit, jit)) / max(1, n - 1); x = x0 + (x1 - x0) * q; an = radians(fan[0] + (fan[1] - fan[0]) * np.clip(q, 0, 1) ** 1.4); t = np.linspace(0, 1, K)[:, None]; u = np.linspace(-.5, .5, 3)[None]; Lk = L * R.uniform(.93, 1.07); px = x + sin(an) * t * Lk + cos(an) * u * w; c0j = c0 + R.uniform(-.006, .006) * (c0 > .012); c = c0j + cos(an) * t * Lk - sin(an) * u * w; xx = np.clip(px, -.03, .60); P = foil(xx, np.maximum(c, .0005), top); P[..., 0] = px; P[..., 1] += top * ss(-.004, .030, c) * (lf + .004 * t - np.abs(u) * w * .10 + .0006 * (n - i) / n); P[..., 2] += np.maximum(0, .0005 - c); N = np.zeros_like(P); N[..., 1] = top; N[..., 0] = u * .7; N[..., 2] = .25 * np.exp(-np.maximum(c, 0) / .03); r0 = .76 if L < .07 else .55; a = (r0 + (1 - r0) * ss(0, .6, t)) * R.uniform(.9, 1.07) * aok; V_.card(P, unit(N), strip, np.broadcast_to(a, (K, 3)), hand(x), thin)
cover(13, .0, .33, .045, .150, .046, 2, .004, fan=(-5, 8), K=5); cover(9, .35, .54, .018, .120, .038, 2, .003, fan=(12, 66), K=4)
cover(13, .0, .34, .034, .098, .044, 3, .007, fan=(-5, 9)); cover(13, .01, .35, .022, .078, .042, 3, .009, fan=(-4, 10)); cover(8, .37, .53, .010, .074, .034, 1, .005, fan=(16, 60))
cover(15, -.01, .36, .014, .062, .040, 7, .009, fan=(-3, 12)); cover(17, -.015, .40, .006, .048, .034, 4, .0105, fan=(-2, 20), K=3); cover(20, -.02, .50, .001, .040, .032, 4, .010, fan=(0, 40), K=3); cover(9, .40, .55, .003, .046, .030, 4, .005, fan=(25, 62), K=3)
cover(14, .0, .34, .040, .120, .046, 7, .002, -1, (-5, 9), aok=.9); cover(8, .35, .54, .016, .096, .038, 7, .002, -1, (12, 64), aok=.9); cover(15, -.01, .36, .018, .070, .040, 4, .004, -1, (-3, 12), aok=.9); cover(20, -.02, .52, .002, .046, .034, 4, .005, -1, (0, 45), K=3, aok=.9)

# ---------- feet, with feathered shins ----------
T = Mesh(); ko = np.where(D['feet_k'] == 1, .35, 1.)
for m in (False, True):
    T.solid('feet', (1792, 640, 256, 256), ko, mirror=m); s = -1 if m else 1
    for r_, (y, rad, L) in enumerate([(-.148, .0098, .024), (-.138, .0112, .028), (-.126, .0128, .032), (-.112, .0145, .036), (-.098, .016, .040), (-.084, .018, .044)]):
        c = np.array([np.interp(y, [-.166, -.150, -.128, -.100], [.0405, .041, .039, .036]) * s, y, np.interp(y, [-.166, -.150, -.128, -.100], [.006, .008, -.006, -.020])])
        for j in range(7): a = 2 * pi * (j + .5 * (r_ % 2)) / 7; o = np.array([cos(a), 0, sin(a)]); free(T, c + o * rad * .8, (o[0] * .10, -1, o[2] * .10 + .12), o, L, .020, 4, bend=-.10, K=3, ao=R.uniform(.7, .95), thin=.2, cup=.25)
meta = {'meshes': {}}; buf = {}
for name, p, n, t, o, w, h, i, hot in [A.save('body'), T.save('feet'), F_.save('shut'), V_.save('wing')]:
    meta['meshes'][name] = {'count': len(p), 'indices': int(i.size), 'lo': p.min(0).tolist(), 'hi': p.max(0).tolist()}; lo, hi = p.min(0), p.max(0); v = np.zeros((len(p), 20), 'u1'); q = np.zeros((len(p), 4), '<u2'); q[:, :3] = ((p - lo) / (hi - lo) * 65535).round(); q[:, 3] = (np.clip(w, 0, 1) * 65535).round(); v[:, :8] = q.view('u1').reshape(-1, 8); m = np.zeros((len(p), 4), 'i1'); m[:, :3] = (n * 127).round(); m[:, 3] = (np.clip(h, 0, 1) * 127).round(); v[:, 8:12] = m.view('u1').reshape(-1, 4); v[:, 12:16] = (np.clip(t, 0, 1) * 65535).round().astype('<u2').view('u1').reshape(-1, 4); v[:, 16] = (np.clip(o, 0, 1.25) / 1.25 * 255).round(); v[:, 17] = (t[:, 1] >= .5) * 255; v[:, 18] = (np.clip(hot, 0, 4) / 4 * 255).round(); v.tofile(f'{W}/{name}.vtx'); i.astype('<u4').tofile(f'{W}/{name}.idx'); print(name, len(p), 'verts', i.size // 3, 'tris', p.min(0).round(3), p.max(0).round(3))
json.dump(meta, open(W + '/raw.json', 'w'))
