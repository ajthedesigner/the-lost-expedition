// Small mesh builder: accumulates coloured, swayable geometry, plus chunked instancing.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from '../../vendor/meshopt_simplifier.js'; import { MeshoptEncoder as ME } from '../../vendor/meshopt_encoder.js';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';
const V3 = THREE.Vector3;
export const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, c, s = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.s.push(s); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); } quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Tube along points; r and colour may vary with (t, angle). */
  tube(pts, r, sides, col, { sway = 0, cap = false, close = false } = {}) {
    const base = this.count, N = pts.length, up = new V3(0, 1, 0), T = new V3(), X = new V3(), Y = new V3(), P = new V3(), nn = new V3(); let pX = null;
    for (let k = 0; k < N; k++) {
      T.copy(pts[Math.min(N - 1, k + 1)]).sub(pts[Math.max(0, k - 1)]).normalize(); if (!pX) { X.crossVectors(Math.abs(T.y) > .9 ? new V3(1, 0, 0) : up, T).normalize(); } else X.copy(pX).addScaledVector(T, -pX.dot(T)).normalize(); pX = X.clone(); Y.crossVectors(T, X);
      const t = k / (N - 1); for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2, R = typeof r === 'function' ? r(t, a, k) : r; nn.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)); P.copy(pts[k]).addScaledVector(nn, R); this.v(P, nn, typeof col === 'function' ? col(t, a, P, nn) : col, typeof sway === 'function' ? sway(t) : sway); }
    }
    for (let k = 0; k < N - 1; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j, b = a + sides + 1; this.quad(a, a + 1, b + 1, b); }
    if (cap) for (const e of [0, N - 1]) { T.copy(pts[e]).sub(pts[e ? e - 1 : 1]).normalize(); const cc = typeof cap === 'object' ? cap : typeof col === 'function' ? col(e ? 1 : 0, 0, pts[e], T) : col, m = this.v(pts[e], T, cc, 0), ring = []; for (let j = 0; j <= sides; j++) { const o = (base + e * (sides + 1) + j) * 3; P.set(this.p[o], this.p[o + 1], this.p[o + 2]); ring.push(this.v(P, T, cc, 0)); } for (let j = 0; j < sides; j++) e ? this.tri(m, ring[j], ring[j + 1]) : this.tri(m, ring[j + 1], ring[j]); }
    return this;
  }
  /** One leaf: a folded blade from base along dir, drooping. */
  leaf(o, dir, up, len, wid, c0, c1, { seg = 4, droop = .5, fold = .25, sway = 1, soft = .6, tip = 1.0, s0 = 0 } = {}) {
    const d = dir.clone().normalize(), side = new V3().crossVectors(d, up).normalize(), u = new V3().crossVectors(side, d).normalize(), p = o.clone(), step = len / seg, rows = [], cc = new THREE.Color(), n = new V3(), q = new V3();
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, .72) * .93 + .05)), .8) * (k === seg ? 0 : 1); cc.copy(c0).lerp(c1, t); n.copy(u).lerp(up, soft).normalize(); const s = s0 + sway * t;
      const m = this.v(p, n, cc.clone().multiplyScalar(.82), s), l = this.v(q.copy(p).addScaledVector(side, -w).addScaledVector(u, w * fold), n.clone().addScaledVector(side, .35).normalize(), cc, s), r = this.v(q.copy(p).addScaledVector(side, w).addScaledVector(u, w * fold), n.clone().addScaledVector(side, -.35).normalize(), cc, s); rows.push([l, m, r]);
      if (k < seg) { d.y -= droop / seg * (1 + t); d.normalize(); side.crossVectors(d, up).normalize(); if (side.lengthSq() < .1) side.set(1, 0, 0); u.crossVectors(side, d).normalize(); p.addScaledVector(d, step); }
    }
    for (let k = 0; k < seg; k++) { const [a, b, c] = rows[k], [e, f, g] = rows[k + 1]; this.quad(a, b, f, e); this.quad(b, c, g, f); } return p;
  }
  /** The cheapest leaf: four triangles, folded down the middle. */
  blade(o, dir, up, len, wid, c0, c1, s0 = 0, s1 = 1) {
    const d = dir.clone().normalize(), side = new V3().crossVectors(d, up).normalize(), n = up.clone().normalize(), m = o.clone().addScaledVector(d, len * .42), tip = o.clone().addScaledVector(d, len).addScaledVector(up, -len * .16), cm = c0.clone().lerp(c1, .5), sm = (s0 + s1) / 2;
    const a = this.v(o, n, c0, s0), b = this.v(m.clone().addScaledVector(side, wid).addScaledVector(n, wid * .25), n.clone().addScaledVector(side, .4).normalize(), c1, sm), c = this.v(m, n, cm, sm), e = this.v(m.clone().addScaledVector(side, -wid).addScaledVector(n, wid * .25), n.clone().addScaledVector(side, -.4).normalize(), c1, sm), t = this.v(tip, n, c1, s1); this.tri(a, c, b); this.tri(a, e, c); this.tri(c, t, b); this.tri(e, t, c);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); return g; }
  mesh(mat, cast = true, recv = true) { const m = new THREE.Mesh(tidy(this.geo()), mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
}
/** Leaf cards: bent strips that show one sheet of the foliage array. Normals can lean away from a centre so a clump shades as a volume. */
export class Cards {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.t = []; this.i = []; }
  card(o, dir, up, len, wid, layer, { seg = 2, cols = 1, droop = 0, fold = 0, curl = 0, s0 = 0, s1 = 1, a0 = 1, a1 = 1, w1 = 1, puff = null, pk = .75, lift = .4, u = [0, 1], v = [0, 1], tint = null } = {}) {
    const d = dir.clone().normalize(), side = new V3().crossVectors(d, up).normalize(), h = new V3().crossVectors(side, d).normalize(), p = o.clone(), st = len / seg, b = this.p.length / 3, q = new V3(), n = new V3(), e = new V3(), W = cols + 1;
    for (let k = 0; k <= seg; k++) { const t = k / seg; for (let c = 0; c <= cols; c++) { const x = c / cols - .5; q.copy(p).addScaledVector(side, x * wid * (1 + (w1 - 1) * t * t)).addScaledVector(h, Math.abs(x) * wid * fold); n.copy(h).addScaledVector(side, -Math.sign(x) * fold * .7).lerp(UPV, lift).normalize(); if (puff) n.lerp(e.copy(q).sub(puff).normalize(), pk).normalize(); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); const a = a0 + (a1 - a0) * t; tint ? this.c.push(a * tint.r, a * tint.g, a * tint.b) : this.c.push(a, a, a); this.s.push(s0 + (s1 - s0) * t); this.t.push(u[0] + (u[1] - u[0]) * (c / cols), v[0] + (v[1] - v[0]) * t, layer); }
      if (k < seg) { d.y -= droop / seg * (1 + t); if (curl) d.addScaledVector(side, curl / seg); d.normalize(); side.crossVectors(d, up); if (side.lengthSq() < .02) side.set(1, 0, 0); side.normalize(); h.crossVectors(side, d).normalize(); p.addScaledVector(d, st); } }
    for (let k = 0; k < seg; k++) for (let c = 0; c < cols; c++) { const a = b + k * W + c; this.i.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); } return p;
  }
  geo() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aSway', this.s, 1); f('aUv', this.t, 3); g.setIndex(this.i); return g; }
}
const UPV = new V3(0, 1, 0); await Promise.all([MS.ready, ME.ready]);
/** meshoptimizer: reorder triangles and vertices so the GPU's caches hit more often. Same shape, fewer vertex runs. */
export function tidy(g) { if (!g.index || g.userData.tidy) return g; const ix = new Uint32Array(g.index.array), n = g.attributes.position.count, [map, uniq] = ME.reorderMesh(ix, true, true); for (const k in g.attributes) { const a = g.attributes[k], z = a.itemSize, o = new a.array.constructor(uniq * z); for (let i = 0; i < n; i++) { const j = map[i]; if (j === 0xffffffff) continue; for (let c = 0; c < z; c++) o[j * z + c] = a.array[i * z + c]; } g.setAttribute(k, new THREE.BufferAttribute(o, z, a.normalized)); } g.setIndex(new THREE.BufferAttribute(uniq < 65536 ? new Uint16Array(ix) : ix, 1)); g.userData.tidy = true; return g; }
/** meshoptimizer: the same vertices with fewer triangles, for far away. */
export function simpler(g, ratio, err = .03) { const p = g.attributes.position.array, ix = new Uint32Array(g.index ? g.index.array : Array.from({ length: p.length / 3 }, (_, i) => i)), [o] = MS.simplify(ix, new Float32Array(p), 3, Math.floor(ix.length * ratio / 3) * 3, err, ['LockBorder']), q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(o), 1)); q.userData.tidy = true; return q; }
/** Pieces of a group that share a material and never move against each other become one mesh: same picture, one draw call each instead of many. */
export function fuse(group) {
  const by = new Map(); for (const m of group.children) if (m.isMesh && !m.isInstancedMesh && m.visible) { const k = m.material.uuid + m.castShadow + m.receiveShadow; by.has(k) ? by.get(k).push(m) : by.set(k, [m]); }
  for (const l of by.values()) {
    if (l.length < 2) continue; const names = new Map(); for (const m of l) for (const [k, a] of Object.entries(m.geometry.attributes)) if (k !== 'uv') names.set(k, a.itemSize);
    const g = mergeGeometries(l.map(m => { m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix), n = g.attributes.position.count; g.deleteAttribute('uv'); g.userData = {}; if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); for (const [k, z] of names) if (!g.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * z).fill(k === 'color' ? 1 : 0), z)); return g; }));
    const q = new THREE.Mesh(g, l[0].material); q.castShadow = l[0].castShadow; q.receiveShadow = l[0].receiveShadow; group.remove(...l); group.add(q);
  } return group;
}
export const LODS = [];
/** Runs a few times a second: thin out, swap to the light mesh, stop casting, then vanish into the mist. */
/** Phones get the light versions sooner: their screens are small and their chips are too. */
export const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches; const NEAR = PHONE ? 2.2 : 1;
export function updateLods(cam) { for (const o of LODS) { const im = o.im, d = Math.max(0, cam.distanceTo(im.boundingSphere.center) - im.boundingSphere.radius); im.visible = d < o.far * (PHONE && o.far < 200 ? .75 : 1); if (!im.visible) continue; const k = o.thin ? 1 - (1 - o.thin[2]) * Math.min(1, Math.max(0, (d * NEAR - o.thin[0]) / (o.thin[1] - o.thin[0]))) : 1; im.count = Math.max(1, Math.ceil(o.n * k)); if (o.low) im.geometry = d * NEAR > o.swap ? o.low : o.hi; if (o.cast) im.castShadow = d < (PHONE ? 14 : 34); } }
/** Instances split into slabs along the course so far-away ones are culled. */
export function scatter(scene, geo, mat, list, { cast = false, recv = true, chunk = 36, far = 400, thin = null, low = null, swap = 30 } = {}) {
  if (geo.index) tidy(geo); if (low === true) low = simpler(geo, .22); const by = new Map(); for (const it of list) { const k = Math.floor(it.z / chunk) * 100 + Math.floor(it.x / 40); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), s = new V3(), out = [];
  for (const a of by.values()) {
    const im = new THREE.InstancedMesh(geo, mat, a.length); a.forEach((it, i) => { e.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); q.setFromEuler(e); if (it.q) q.premultiply(it.q); p.set(it.x, it.y, it.z); s.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1); im.setMatrixAt(i, m.compose(p, q, s)); im.setColorAt(i, it.c || WHITE); });
    im.castShadow = cast; im.receiveShadow = recv; if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; im.computeBoundingSphere(); im.matrixAutoUpdate = false; scene.add(im); out.push(im); LODS.push({ im, n: a.length, far, thin, low, hi: geo, swap, cast });
  } return out;
}
const WHITE = new THREE.Color(1, 1, 1);
export { mergeGeometries, V3 };
