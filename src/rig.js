// The Explorer: loads her mesh, maps and motion clips, and poses her skeleton two ways that mix freely.
// 1. A flat pose vector (hips, spine, head, two hands, two feet) solved with two-bone IK, so contacts are exact.
// 2. Recorded motion, stored as each bone's turn away from the rest pose.
// Every bone rests unrotated, so both ways speak the same language and can be blended bone by bone.
import * as THREE from 'three'; import { grab } from './art/library.js'; import { MeshoptDecoder as MD } from '../vendor/meshopt_decoder.mjs';
const V3 = THREE.Vector3, Q = THREE.Quaternion;

export async function loadHero(base = 'assets/explorer/', maps = true) {
  const tex = async (u, srgb) => { const t = new THREE.Texture(await createImageBitmap(await (await grab(base + u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const [def, bin, mo, map, normalMap, surface] = await Promise.all([grab(base + 'explorer.json').then(r => r.json()), grab(base + 'explorer.mesh').then(r => r.arrayBuffer()), grab(base + 'explorer.motion').then(r => r.arrayBuffer()), maps && tex('colour.webp', true), maps && tex('normal.jpg'), maps && tex('surface.jpg'), MD.ready]), n = def.count, g = new THREE.BufferGeometry();
  const dec = k => { const o = new Uint8Array(n * 8); MD.decodeVertexBuffer(o, n, 8, new Uint8Array(bin, ...def.layout[k])); return o; }, q = new Uint16Array(dec('pos').buffer), nu = dec('nu'), ns = new Int8Array(nu.buffer), us = new Uint16Array(nu.buffer), sk = dec('sk'), p = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), w = new Float32Array(n * 4), j = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = def.lo[k] + q[i * 4 + k] / 65535 * (def.hi[k] - def.lo[k]); nr[i * 3 + k] = ns[i * 8 + k] / 127; } uv[i * 2] = us[i * 4 + 2] / 65535; uv[i * 2 + 1] = us[i * 4 + 3] / 65535; let t = 0; for (let k = 0; k < 4; k++) t += sk[i * 8 + 4 + k]; for (let k = 0; k < 4; k++) { j[i * 4 + k] = sk[i * 8 + k]; w[i * 4 + k] = sk[i * 8 + 4 + k] / t; } }
  const ix = new Uint32Array(def.indices); MD.decodeIndexBuffer(new Uint8Array(ix.buffer), def.indices, 4, new Uint8Array(bin, ...def.layout.index));
  for (const [k, a, z] of [['position', p, 3], ['normal', nr, 3], ['uv', uv, 2], ['skinIndex', j, 4], ['skinWeight', w, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, z)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const F = def.frames, B = def.clipBones.length, hips = new Float32Array(F * 3), turn = new Float32Array(F * B * 4), a = new Int16Array(mo); for (let i = 0; i < F * 3; i++) hips[i] = a[i] / 4000; for (let i = 0; i < turn.length; i++) turn[i] = a[F * 3 + i] / 32767;
  return { def, geometry: g, maps: { map, normalMap, surface }, motion: { hips, turn, B, clips: def.clips, bones: def.clipBones } };
}

// pose vector layout
export const I = { hip: 0, hipR: 3, spine: 6, head: 9, hL: 12, hR: 27, fL: 42, fR: 53, curlL: 64, curlR: 65, N: 66 };
// hand: pos3, pole3, space(0 chest,1 root), oriented weight, finger dir3, palm dir3, spare
// foot: pos3, pole3, space(0 hips,1 root), pitch, yaw, toe, spare
// Moves are written for an ankle .095 above the ground and a wrist close to the grip; her boots and hands are bigger.
const ANKLE = .095, GRIP = .035;

const m1 = new THREE.Matrix4(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), e = new V3(), f = new V3(), q1 = new Q(), q2 = new Q(), q3 = new Q(), eu = new THREE.Euler(), X = new V3(1, 0, 0), Z = new V3(0, 0, 1);
function basis(dir, pole, out) { // rotation whose x = dir, y = the part of pole at right angles to it
  a.copy(dir).normalize(); b.copy(pole).addScaledVector(a, -pole.dot(a)); if (b.lengthSq() < 1e-8) b.set(a.y, -a.x, 0.01).addScaledVector(a, -b.dot(a)); b.normalize(); c.crossVectors(a, b); return out.setFromRotationMatrix(m1.makeBasis(a, b, c));
}
export class Rig {
  constructor(hero, material) {
    this.hero = hero; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.bones = {}; this.rest = {}; this.par = {};
    const defs = hero.def.bones, list = defs.map(o => { const n = new THREE.Bone(); n.name = o.name; this.bones[o.name] = n; this.rest[o.name] = new V3(...o.pos); this.par[o.name] = o.parent < 0 ? null : defs[o.parent].name; return n; });
    this.off = {}; defs.forEach((o, i) => { this.off[o.name] = this.rest[o.name].clone(); if (o.parent < 0) { list[i].position.set(...o.pos); this.body.add(list[i]); } else { this.off[o.name].sub(this.rest[defs[o.parent].name]); list[i].position.copy(this.off[o.name]); list[o.parent].add(list[i]); } });
    this.list = list; this.body.updateMatrixWorld(true); this.mesh = new THREE.SkinnedMesh(hero.geometry, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.body.add(this.mesh); this.mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4());
    const R = this.rest; this.len = { ua: R.foreL.distanceTo(R.armL), fa: R.handL.distanceTo(R.foreL), th: R.shinL.distanceTo(R.thighL), sh: R.footL.distanceTo(R.shinL) }; this.lift = (R.footL.y + R.footR.y) / 2 - ANKLE;
    this.rb = {}; this.fa = {}; this.cu = {}; for (const n of ['L', 'R']) {
      const u = R['fore' + n].clone().sub(R['arm' + n]), v = R['hand' + n].clone().sub(R['fore' + n]), H = hero.def.hand[n]; this.rb['a' + n] = basis(u, d.set(0, 0, -1), new Q()).invert(); this.rb['b' + n] = basis(v, d.set(0, 0, -1), new Q()).invert(); this.rb['t' + n] = basis(e.copy(R['shin' + n]).sub(R['thigh' + n]), Z, new Q()).invert(); this.rb['s' + n] = basis(e.copy(R['foot' + n]).sub(R['shin' + n]), Z, new Q()).invert();
      this.rb['h' + n] = basis(new V3(...H.u), new V3(...H.n), new Q()).invert(); this.fa[n] = v.normalize(); this.cu[n] = new V3(...H.u).cross(new V3(...H.n)).normalize();
    }
    this.w = {}; for (const n in this.bones) this.w[n] = { p: new V3(), q: new Q() };   // transforms in body space
    this.pose = new Float32Array(I.N); Rig.neutral(this.pose, this.rest);
    this.mBones = hero.motion.bones.map(n => this.bones[n]); this.mirror = hero.motion.bones.map(n => { const s = /[LR]$/.test(n) ? n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L') : n; return hero.motion.bones.indexOf(s); }); this.was = list.map(() => new Q()); this.wasHip = new V3();
  }
  static neutral(p, R) {
    p.fill(0);
    for (const [n, o, s] of [['L', I.hL, 1], ['R', I.hR, -1]]) { p[o] = s * .235; p[o + 1] = R['hand' + n].y - .08; p[o + 2] = .03; p[o + 3] = s * .35; p[o + 4] = 0; p[o + 5] = -1; p[o + 8] = 0; p[o + 9] = -1; p[o + 10] = .15; p[o + 11] = -s; }
    for (const [n, o, s] of [['L', I.fL, 1], ['R', I.fR, -1]]) { const h = R['foot' + n]; p[o] = h.x; p[o + 1] = ANKLE; p[o + 2] = h.z; p[o + 3] = s * .12; p[o + 5] = 1; p[o + 6] = 1; }
    p[I.curlL] = p[I.curlR] = .35;
  }
  setWorld(name) { const n = this.bones[name], w = this.w[name], p = this.par[name]; if (p) n.quaternion.copy(this.w[p].q).invert().multiply(w.q); else { n.quaternion.copy(w.q); n.position.copy(w.p); } }
  at(name) { const p = this.w[this.par[name]]; return this.w[name].p.copy(this.off[name]).applyQuaternion(p.q).add(p.p); }
  /** Half of the wrist's roll happens along the forearm, as it does in a real arm. */
  twist(n) { const h = this.bones['hand' + n].quaternion, x = this.fa[n], k = h.x * x.x + h.y * x.y + h.z * x.z, s = Math.hypot(k, h.w) || 1, ang = 2 * Math.atan2(k / s, h.w / s), t = ang > Math.PI ? ang - 2 * Math.PI : ang < -Math.PI ? ang + 2 * Math.PI : ang; this.bones['tw' + n].quaternion.setFromAxisAngle(x, t * .55); }
  curl(n, cu) { const x = this.cu[n], B = this.bones; B['fing' + n].quaternion.setFromAxisAngle(x, cu * 1.25); B['tip' + n].quaternion.setFromAxisAngle(x, .10 + cu * 1.35); B['thumb' + n].quaternion.setFromAxisAngle(x, cu * .35); B['thumbt' + n].quaternion.setFromAxisAngle(x, cu * .75); }
  limb(o, n, arm, P) {
    const [A, B2, C, par, L1, L2] = arm ? ['arm' + n, 'fore' + n, 'hand' + n, 'chest', this.len.ua, this.len.fa] : ['thigh' + n, 'shin' + n, 'foot' + n, 'hips', this.len.th, this.len.sh], pw = this.w[par], sg = n === 'L' ? 1 : -1; let l1 = L1, l2 = L2;
    const sp = P[o + 6], T = new V3(P[o], P[o + 1], P[o + 2]), tl = d.copy(T).sub(this.rest[par]).applyQuaternion(pw.q).add(pw.p); if (!arm) T.y += this.lift; else if (P[o + 7] > 0) T.addScaledVector(e.set(P[o + 8], P[o + 9], P[o + 10]).normalize(), -GRIP * P[o + 7]); T.lerp(tl, 1 - sp);
    const pl = e.set(P[o + 3], P[o + 4], P[o + 5]), pole = pl.clone().applyQuaternion(pw.q).lerp(pl, sp).normalize(); let stretch = 1;
    if (arm) { // the collarbone lifts and swings towards a high or far hand before the arm has to reach
      const K = 'cla' + n, kp = this.at(K), kq = this.w[K].q, s0 = c.copy(this.off[A]).applyQuaternion(pw.q).add(kp), g = b.copy(T).sub(s0).applyQuaternion(q3.copy(pw.q).invert()), up = Math.min(1, Math.max(0, g.y / .42)), fw = Math.max(-.6, Math.min(1, g.z / .42)); q3.setFromEuler(eu.set(0, -sg * fw * .16, sg * (up * up * .50), 'YXZ')); kq.copy(pw.q).multiply(q3); this.setWorld(K);
    }
    const s = this.at(A); if (arm) { stretch = Math.min(1.08, Math.max(1, T.distanceTo(s) / ((l1 + l2) * .998))); l1 *= stretch; l2 *= stretch; }
    const v = T.clone().sub(s); let L = v.length(); const max = (l1 + l2) * .9985, min = Math.abs(l1 - l2) + .06; if (L > max) { v.multiplyScalar(max / L); L = max; } else if (L < min) { v.multiplyScalar(min / (L || 1)); L = min; }
    const dir = v.clone().normalize(), ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), pp = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, arm ? -1 : 1); pp.normalize();
    const E = this.w[B2].p.copy(s).addScaledVector(dir, ca * l1).addScaledVector(pp, sa * l1), H = this.w[C].p.copy(s).add(v);
    basis(d.copy(E).sub(s), pp, this.w[A].q).multiply(this.rb[(arm ? 'a' : 't') + n]); basis(d.copy(H).sub(E), pp, this.w[B2].q).multiply(this.rb[(arm ? 'b' : 's') + n]); this.setWorld(A); this.setWorld(B2);
    if (arm) {
      this.bones[B2].position.copy(this.off[B2]).multiplyScalar(stretch); this.bones[C].position.copy(this.off[C]).multiplyScalar(stretch);
      const hq = this.w[C].q.copy(this.w[B2].q), w = P[o + 7]; if (w > .001) { const fd = d.set(P[o + 8], P[o + 9], P[o + 10]).clone(), pd = new V3(P[o + 11], P[o + 12], P[o + 13]), tq = basis(fd, pd, new Q()).multiply(this.rb['h' + n]); q2.copy(pw.q).slerp(q1.identity(), sp); tq.premultiply(q2); hq.slerp(tq, w); }
      this.setWorld(C); this.twist(n); this.curl(n, P[n === 'L' ? I.curlL : I.curlR]);
    } else { eu.set(P[o + 7], P[o + 8], 0, 'YXZ'); const fq = this.w[C].q.setFromEuler(eu); q2.copy(pw.q).slerp(q1.identity(), sp); fq.premultiply(q2); this.setWorld(C); this.bones['toe' + n].quaternion.setFromAxisAngle(X, P[o + 9]); }
  }
  apply(P = this.pose) {
    const W = this.w; W.hips.p.set(P[0], P[1], P[2]).add(this.rest.hips); W.hips.q.setFromEuler(eu.set(P[3], P[4], P[5], 'YXZ')); this.setWorld('hips');
    const h = q1.setFromEuler(eu.set(P[6] / 3, P[7] / 3, P[8] / 3, 'YXZ')).clone(); let up = 'hips'; for (const n of ['waist', 'spine', 'chest']) { this.at(n); W[n].q.copy(W[up].q).multiply(h); this.setWorld(n); up = n; }
    // the head aims in body space; the neck shares the turn
    const hq = new Q().setFromEuler(eu.set(P[9], P[10], P[11], 'YXZ')); this.at('neck'); W.neck.q.copy(W.chest.q).slerp(hq, .45); this.setWorld('neck'); this.at('head'); W.head.q.copy(hq); this.setWorld('head');
    this.limb(I.hL, 'L', true, P); this.limb(I.hR, 'R', true, P); this.limb(I.fL, 'L', false, P); this.limb(I.fR, 'R', false, P);
  }
  /** Mix recorded motion over the current pose. f = frame inside the clip, w = how much. hy, hz replace the clip's own travel. */
  clip(name, fr, w, mir, hx, hy, hz, loop) {
    const M = this.hero.motion, C = M.clips[name], n = C.n; let i, j; if (loop) { fr = (fr % n + n) % n; i = Math.floor(fr); j = (i + 1) % n; } else { fr = Math.min(n - 1.001, Math.max(0, fr)); i = Math.floor(fr); j = i + 1; } const t = fr - i, B = M.B, A = (C.at + i) * B * 4, Z2 = (C.at + j) * B * 4, sx = mir ? -1 : 1;
    for (let k = 0; k < B; k++) { const s = (mir ? this.mirror[k] : k) * 4, u = A + s, v = Z2 + s, T = M.turn; q1.set(T[u], T[u + 1], T[u + 2], T[u + 3]); q2.set(T[v], T[v + 1], T[v + 2], T[v + 3]); q1.slerp(q2, t); if (mir) { q1.y *= -1; q1.z *= -1; } this.mBones[k].quaternion.slerp(q1, w); }
    const H = this.bones.hips.position; H.x += (this.rest.hips.x + sx * hx - H.x) * w; H.y += (this.rest.hips.y + hy - H.y) * w; H.z += (this.rest.hips.z + hz - H.z) * w;
    for (const s of ['L', 'R']) { for (const k of ['fore', 'hand']) this.bones[k + s].position.lerp(this.off[k + s], w); this.twist(s); }
  }
  hipAt(name, fr, out) { const M = this.hero.motion, C = M.clips[name]; fr = Math.min(C.n - 1.001, Math.max(0, fr)); const i = Math.floor(fr), t = fr - i, o = (C.at + i) * 3; for (let k = 0; k < 3; k++) out[k] = M.hips[o + k] * (1 - t) + M.hips[o + 3 + k] * t; return out; }
  /** Remember the pose on screen, and fade away from it later. */
  keep() { this.list.forEach((n, i) => this.was[i].copy(n.quaternion)); this.wasHip.copy(this.bones.hips.position); }
  fade(w) { this.list.forEach((n, i) => n.quaternion.slerp(this.was[i], w)); this.bones.hips.position.lerp(this.wasHip, w); }
  /** Body-space place of a bone, from the pose as it stands now. */
  fk(name, p, q) { const ch = []; for (let n = name; n; n = this.par[n]) ch.push(n); p.set(0, 0, 0); q.identity(); for (let i = ch.length - 1; i >= 0; i--) { const n = this.bones[ch[i]]; p.add(d.copy(n.position).applyQuaternion(q)); q.multiply(n.quaternion); } return p; }
  /** Pull a wrist or ankle to a point in body space, bending the limb the way it already bends. */
  pin(n, arm, T, w) {
    if (w < .002) return; const [A, B, C] = arm ? ['arm' + n, 'fore' + n, 'hand' + n] : ['thigh' + n, 'shin' + n, 'foot' + n], s = new V3(), E = new V3(), H = new V3(), qa = new Q(), qb = new Q(), qc = new Q(); this.fk(A, s, qa); this.fk(B, E, qb); this.fk(C, H, qc);
    const l1 = E.distanceTo(s), l2 = H.distanceTo(E), G = H.clone().lerp(T, w), v = G.clone().sub(s); let L = v.length(); const mx = (l1 + l2) * .998; if (L > mx) { v.multiplyScalar(mx / L); L = mx; G.copy(s).add(v); } const dir = v.clone().normalize(), pp = E.clone().sub(s); pp.addScaledVector(dir, -pp.dot(dir)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, arm ? -1 : 1); pp.normalize();
    const ca = Math.min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)), E2 = s.clone().addScaledVector(dir, ca * l1).addScaledVector(pp, Math.sqrt(1 - ca * ca) * l1), pa = new Q(), t = new V3(); this.fk(this.par[A], t, pa);
    const na = q1.setFromUnitVectors(E.clone().sub(s).normalize(), E2.clone().sub(s).normalize()).clone().multiply(qa), nb = q1.setFromUnitVectors(H.clone().sub(E).normalize(), G.clone().sub(E2).normalize()).clone().multiply(qb);
    this.bones[A].quaternion.copy(pa.invert()).multiply(na); this.bones[B].quaternion.copy(na).invert().multiply(nb); this.bones[C].quaternion.copy(nb).invert().multiply(qc);
  }
}
