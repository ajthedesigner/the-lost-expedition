# The macaw, step 1. Blender: low cages -> subdivision surface -> sculpt brushes -> baked occlusion.
# Blender --factory-startup -b -P 1_sculpt.py -- <workdir>
# Space is the game's: x right, y up, z forward (beak at +z). Units: the bird is about 1.25 long, tail included.
import bpy, sys, numpy as np
from math import pi, sin, cos
from mathutils import Vector
from mathutils.bvhtree import BVHTree
W = sys.argv[sys.argv.index('--') + 1]

def cage(name, rings, level, uv_v=None, cap0=True, cap1=True):
    """rings: list of (n,3) arrays, one closed ring each. Returns subdivided verts, quads, uv per corner."""
    n = len(rings[0]); V = [tuple(p) for r in rings for p in r]; F = []; UV = []; m = len(rings); vv = uv_v if uv_v is not None else np.linspace(0, 1, m)
    for k in range(m - 1):
        for j in range(n):
            a, b = k * n + j, k * n + (j + 1) % n; F.append((a, b, b + n, a + n)); UV += [(j / n, vv[k]), ((j + 1) / n, vv[k]), ((j + 1) / n, vv[k + 1]), (j / n, vv[k + 1])]
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.array(UV, 'f').ravel()); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); s = o.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = level; s.uv_smooth = 'NONE'; s.boundary_smooth = 'ALL'
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); nv = len(q.vertices); P = np.empty(nv * 3, 'f'); q.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    nl = len(q.loops); vi = np.empty(nl, 'i'); q.loops.foreach_get('vertex_index', vi); uv = np.empty(nl * 2, 'f'); q.uv_layers[0].data.foreach_get('uv', uv)
    assert all(p.loop_total == 4 for p in q.polygons); return P.astype('d'), vi.reshape(-1, 4), uv.reshape(-1, 4, 2).astype('d')

def normals(P, Q):
    a, b, c, d = (P[Q[:, i]] for i in range(4)); fn = np.cross(c - a, d - b); N = np.zeros_like(P)
    for i in range(4): np.add.at(N, Q[:, i], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]

def smooth(P, Q, k, it=1):
    for _ in range(it):
        S = np.zeros_like(P); C = np.zeros(len(P))
        for i in range(4):
            for j in (1, 3): np.add.at(S, Q[:, i], P[Q[:, (i + j) % 4]]); np.add.at(C, Q[:, i], 1)
        P = P + (S / C[:, None] - P) * k
    return P

def brush(P, N, at, r, d, both=True, squash=(1, 1, 1)):
    """One dab of clay: push along the normal, soft edge, mirrored."""
    out = P.copy()
    for s in ((1, -1) if both else (1,)):
        c = np.array([at[0] * s, at[1], at[2]]); q = (P - c) / np.array(squash); w = np.exp(-(q ** 2).sum(1) / (r * r) * 1.4); out += N * (w * d)[:, None]
    return out

# ---------- body: z, middle y, half width, height above, height below, squareness ----------
B = [(-.345, .020, .014, .010, .010, 1), (-.31, .018, .030, .020, .020, 1), (-.26, .014, .050, .036, .040, 1), (-.19, .008, .071, .054, .066, 1.02), (-.11, .002, .087, .067, .090, 1.05), (-.03, .000, .094, .073, .102, 1.05), (.04, .002, .092, .073, .100, 1.03), (.095, .008, .080, .066, .086, 1.0),
     (.140, .017, .066, .058, .068, 1.0), (.178, .026, .058, .053, .058, 1.0), (.208, .032, .0565, .053, .054, 1.0), (.234, .036, .0570, .054, .053, 1.02), (.258, .038, .0575, .054, .060, 1.04), (.281, .037, .0545, .051, .060, 1.05), (.302, .033, .0485, .047, .055, 1.05), (.320, .028, .0395, .041, .047, 1.0), (.334, .022, .0285, .031, .031, 1), (.342, .017, .0120, .013, .013, 1)]
def ring(z, y, w, t, b, e, n=16):
    o = []
    for j in range(n):
        a = -pi / 2 + 2 * pi * j / n; c, s = cos(a), sin(a); c = np.sign(c) * abs(c) ** (1 / e); s = np.sign(s) * abs(s) ** (1 / e); o.append((w * c, y + (t if s > 0 else b) * s, z))
    return np.array(o)
P, Q, U = cage('body', [ring(*r) for r in B], 2)
# sculpt
N = normals(P, Q); D = lambda *a, **k: brush(P, N, *a, **k)
for a, r, d, q in [((.052, .046, .288), .0155, -.0062, (1, 1, 1.1)), ((.046, .064, .286), .013, .0042, (1, .7, 1.7)), ((.050, .014, .286), .022, .0050, (1, 1, 1)), ((.046, .030, .318), .012, -.0030, (1, 1, 1)), ((.040, -.018, .270), .020, .0030, (1, 1, 1)), ((.050, .028, .222), .024, .0025, (1, 1.3, 1)),
                   ((.075, .040, .080), .040, .010, (1, 1, 1)), ((.055, -.075, -.040), .040, .013, (1, 1, 1.3)), ((.030, -.090, .050), .040, .006, (1, 1, 1.4))]: P = brush(P, N, a, r, d, True, q); N = normals(P, Q)
for a, r, d, q in [((0, -.100, .01), .024, .007, (.6, 1, 4)), ((0, .088, .285), .02, .0025, (1, 1, 2)), ((0, -.024, .232), .026, -.005, (1.2, 1, 1)), ((0, .070, .02), .02, -.004, (.6, 1, 4))]: P = brush(P, N, a, r, d, False, q); N = normals(P, Q)
P = smooth(P, Q, .35, 2)

# ---------- bill: middle line in the y-z plane, half width, above, below (measured across the line) ----------
def horn(path, n, ridge, flat):
    path = np.array(path); c = path[:, :2]; T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; R = []
    for (y, z, w, t, b), (ty, tz) in zip(path, T):
        up = np.array([tz, -ty]); o = []
        for j in range(n):
            a = -pi / 2 + 2 * pi * j / n; ca, sa = cos(a), sin(a); x = w * ca * (1 - ridge * max(0, sa) ** 2); h = t * sa if sa > 0 else b * (-abs(sa) ** flat); p = np.array([y, z]) + up * h; o.append((x, p[0], p[1]))
        R.append(np.array(o))
    return R
maxi = [(.034, .294, .0335, .036, .034), (.034, .318, .0335, .0365, .036), (.032, .340, .0320, .0350, .035), (.024, .361, .0290, .0310, .032), (.009, .377, .0245, .0255, .027), (-.009, .385, .0185, .0195, .0205), (-.028, .385, .0122, .0135, .0140), (-.046, .378, .0064, .0075, .0078), (-.060, .368, .0016, .0018, .0018)]
mand = [(.006, .272, .0260, .014, .020), (.001, .294, .0295, .020, .031), (-.004, .314, .0285, .020, .031), (-.008, .333, .0235, .018, .024), (-.006, .349, .0155, .013, .014), (.001, .359, .0040, .004, .004)]
PM, QM, UM = cage('maxilla', horn(maxi, 12, .30, .7), 2); PL, QL, UL = cage('mandible', horn(mand, 12, .05, 1), 2)
# the cutting edge has a step half way, and the culmen a faint keel
for p in (PM,): p[:, 1] += -.0045 * np.exp(-((p[:, 2] - .352) / .010) ** 2) * (p[:, 1] < .010) * (np.abs(p[:, 0]) > .010)

# ---------- eyes ----------
EYE = np.array([.0505, .0465, .2885]); ax = np.array([.955, .10, .28]); ax /= np.linalg.norm(ax); ER = .0112
s1 = np.cross([0, 1, 0], ax); s1 /= np.linalg.norm(s1); s2 = np.cross(ax, s1)
bv = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(map(int, q)) for q in Q]); hit = bv.ray_cast(Vector(EYE + ax * .05), Vector(-ax)); surf = np.array(hit[0]); C = surf - ax * (ER * .44)
def eye():
    n, m = 24, 12; p = [];
    for k in range(m + 1):
        th = (k / m) * pi * .62 + 1e-4; th = max(th, 1e-3)
        for j in range(n + 1): f = 2 * pi * j / n; p.append(C + ER * (ax * cos(th) + (s1 * cos(f) + s2 * sin(f)) * sin(th)))
    q = [(k * (n + 1) + j, (k + 1) * (n + 1) + j, (k + 1) * (n + 1) + j + 1, k * (n + 1) + j + 1) for k in range(m) for j in range(n)]
    uv = [[(.5 + .5 * (i // (n + 1)) / m * cos(2 * pi * (i % (n + 1)) / n), .5 + .5 * (i // (n + 1)) / m * sin(2 * pi * (i % (n + 1)) / n)) for i in f] for f in q]; return np.array(p), np.array(q), np.array(uv)
PE, QE, UE = eye()
def lid():
    R = []
    for r, h in [(1.28, -.30), (1.20, .10), (1.06, .33), (.93, .36), (.86, .26), (.90, .02)]:
        R.append(np.array([C + ER * (ax * (.50 + h) + (s1 * cos(2 * pi * j / 16) * r + s2 * sin(2 * pi * j / 16) * r * (.90 if r < 1.1 else 1))) for j in range(16)]))
    return cage('lid', R, 2)
PK, QK, UK = lid()

# ---------- feet: two toes forward, two back, knuckles, claws ----------
def tube(path, rad, n=8, lev=1):
    path = np.array(path, 'd'); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; X = np.array([1., 0, 0]); R = []
    for p, t, r in zip(path, T, rad): x = X - t * X.dot(t); x /= np.linalg.norm(x); y = np.cross(t, x); X = x; R.append(np.array([p + (x * cos(2 * pi * j / n) + y * sin(2 * pi * j / n)) * r for j in range(n)]))
    return cage('toe', R, lev)
feet = []; J = np.array([.040, -.172, .004])
feet.append((tube([(.036, -.100, -.020), (.039, -.128, -.006), (.041, -.150, .008), (.0405, -.166, .006), J], [.013, .0105, .0088, .0092, .0095]), 0))
for x, z, L in [(-.013, .052, 1), (.017, .046, .9), (-.014, -.036, .85), (.016, -.032, .8)]:
    d = np.array([x, 0, z]); a = [J + (0, -.001, 0), J + d * .22 + (0, .002, 0), J + d * .45 + (0, -.001, 0), J + d * .62 + (0, .000, 0), J + d * .84 + (0, -.006, 0), J + d * 1.0 + (0, -.013, 0)]; feet.append((tube(a, [.0085, .0080, .0066, .0074, .0060, .0050]), 0))
    e = J + d * 1.0 + (0, -.013, 0); u = d / np.linalg.norm(d); feet.append((tube([e - u * .002 + (0, .002, 0), e + u * .006 + (0, .000, 0), e + u * .011 - (0, .007, 0), e + u * .010 - (0, .016, 0)], [.0046, .0040, .0026, .0005], 6), 1))
def join(L):
    P, Q, U, K, o = [], [], [], [], 0
    for (p, q, u), k in L: P.append(p); Q.append(q + o); U.append(u); K.append(np.full(len(p), k)); o += len(p)
    return np.concatenate(P), np.concatenate(Q), np.concatenate(U), np.concatenate(K)
PF, QF, UF, KF = join(feet)

# ---------- occlusion: rays over the hemisphere against everything solid ----------
flip = lambda p: p * np.array([-1, 1, 1]); allP, allQ, o = [], [], 0
for p, q in [(P, Q), (PM, QM), (PL, QL), (PE, QE), (flip(PE), QE), (PK, QK), (flip(PK), QK)]: allP.append(p); allQ.append(q + o); o += len(p)
allP = np.concatenate(allP); allQ = np.concatenate(allQ); bv = BVHTree.FromPolygons([Vector(p) for p in allP], [tuple(map(int, q)) for q in allQ])
rng = np.random.default_rng(4); H = rng.normal(size=(64, 3)); H /= np.linalg.norm(H, axis=1)[:, None]
def occ(p, n, far=.09):
    a = np.empty(len(p))
    for i in range(len(p)):
        h = H * np.where((H @ n[i]) < 0, -1, 1)[:, None]; w = h @ n[i]; k = 0; o = Vector(p[i] + n[i] * .0012)
        for d, ww in zip(h, w):
            r = bv.ray_cast(o, Vector(d), far)
            if r[0] is not None: k += ww * (1 - r[3] / far)
        a[i] = 1 - k / w.sum()
    return a
out = {}
for n, p, q, u in [('body', P, Q, U), ('maxilla', PM, QM, UM), ('mandible', PL, QL, UL), ('eye', PE, QE, UE), ('lid', PK, QK, UK), ('feet', PF, QF, UF)]:
    nr = normals(p, q)
    if n == 'eye': nr = p - C; nr /= np.linalg.norm(nr, axis=1)[:, None]; q = q if (np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]]) * nr[q[:, 0]]).sum() > 0 else q
    c = p.mean(0) if n in ('body', 'maxilla', 'mandible') else None
    a, b, cc, d = (p[q[:, i]] for i in range(4)); sgn = 1
    if n in ('body', 'maxilla', 'mandible'): vol = (a * np.cross(b, cc)).sum() + (a * np.cross(cc, d)).sum(); sgn = np.sign(vol)
    if n == 'feet': v0 = (a * np.cross(b, cc)).sum() + (a * np.cross(cc, d)).sum(); sgn = np.sign(v0)
    if n == 'lid': sgn = np.sign((np.cross(cc - a, d - b) @ ax).sum())
    if n == 'eye': sgn = np.sign((np.cross(cc - a, d - b) @ ax).sum())
    if sgn < 0: q = q[:, ::-1]; u = u[:, ::-1]
    if n != 'eye': nr = nr * sgn
    out.update({n + '_p': p, n + '_n': nr, n + '_q': q, n + '_u': u, n + '_o': occ(p, nr) if n != 'feet' else np.ones(len(p))}); print(n, len(p), 'verts', len(q), 'quads', 'occ', out[n + '_o'].min().round(2))
np.savez(W + '/sculpt.npz', eye_c=C, eye_ax=ax, eye_r=ER, feet_k=KF, stations=np.array([b[0] for b in B]), **out)
