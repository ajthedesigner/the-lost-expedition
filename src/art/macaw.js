// The macaw: sculpted in tools/bake/macaw, loaded, lit and flown here.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp } from '../collide.js';
import { M, U } from './materials.js'; import { grab } from './library.js'; import { MeshoptDecoder as MD } from '../../vendor/meshopt_decoder.mjs';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), XA = new V3(1, 0, 0), EU = new THREE.Euler(), QB = new THREE.Quaternion(), WRIST = .32;

/** Meshes and feather sheets. aK holds occlusion, "has its own underside" how much light comes through, and how orange the red is. */
export async function loadMacaw(size = 2048, base = 'assets/macaw/') {
  const tex = async (u, srgb) => { const t = new THREE.Texture(await createImageBitmap(await (await grab(base + u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' })); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const [def, bin, c, s] = await Promise.all([grab(base + 'macaw.json').then(r => r.json()), grab(base + 'macaw.mesh').then(r => r.arrayBuffer()), tex('colour.webp', true), tex('slope.jpg'), MD.ready]), out = {}; U.uPlume.value = c; U.uVane.value = s;
  for (const k in def.meshes) {
    const { count: n, indices, lo, hi, v, i } = def.meshes[k], q = new Uint8Array(n * 20), ix = new Uint32Array(indices), dv = new DataView(q.buffer); MD.decodeVertexBuffer(q, n, 20, new Uint8Array(bin, ...v)); MD.decodeIndexBuffer(new Uint8Array(ix.buffer), indices, 4, new Uint8Array(bin, ...i));
    const p = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), a = new Float32Array(n * 4), j = new Uint8Array(n * 4), w = new Float32Array(n * 4);
    for (let m = 0; m < n; m++) { const b = m * 20, h = dv.getUint16(b + 6, true) / 65535; for (let d = 0; d < 3; d++) { p[m * 3 + d] = lo[d] + dv.getUint16(b + d * 2, true) / 65535 * (hi[d] - lo[d]); nr[m * 3 + d] = dv.getInt8(b + 8 + d) / 127; } uv[m * 2] = dv.getUint16(b + 12, true) / 65535; uv[m * 2 + 1] = dv.getUint16(b + 14, true) / 65535; a.set([q[b + 16] / 204, q[b + 17] / 255, dv.getInt8(b + 11) / 127, q[b + 18] / 63.75], m * 4); j[m * 4 + 1] = 1; w[m * 4] = 1 - h; w[m * 4 + 1] = h; }
    const g = out[k] = new THREE.BufferGeometry(); for (const [name, arr, z] of [['position', p, 3], ['normal', nr, 3], ['uv', uv, 2], ['aK', a, 4], ...(k === 'wing' ? [['skinIndex', j, 4], ['skinWeight', w, 4]] : [])]) g.setAttribute(name, new THREE.BufferAttribute(arr, z)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  } return out;
}
/** The other side of the bird. */
function mirror(g) { const o = g.clone(); for (const k of ['position', 'normal']) { const a = o.attributes[k].array; for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; } const x = o.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t; } return o; }

/** The guide. Flies ahead along the route, waits when you lag, circles when you stop. */
const angle = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** The macaw's sitting shape: the flying body bent along its own spine, tail down, chest up, neck drawn in, head level. A second shape turns the head. */
const SIT = .62, TILT = 1.0, FOOT = new V3(0, -.185, .012);
function perched(g) {
  const p = g.attributes.position, n = g.attributes.normal, N = p.count, dp = [0, 1].map(() => new Float32Array(N * 3)), dn = [0, 1].map(() => new Float32Array(N * 3)), tilt = z => z < -.2 ? lerp(TILT, 1.32, smooth(-.2, -.34, z)) : lerp(TILT, .04, smooth(.06, .225, z)), at = z => { let y = 0, d = 0; const m = 28, h = z / m; for (let i = 0; i < m; i++) { const q = (i + .5) * h, a = tilt(q), l = h * (1 - .62 * smooth(.07, .12, q) * smooth(.235, .19, q)); y += Math.sin(a) * l; d += Math.cos(a) * l; } return [y, d]; }, neck = at(.15)[1];
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), a = tilt(z), c = Math.cos(a), s = Math.sin(a), [Y, Z] = at(z), Q = [x, Y + y * c, Z - y * s], R = [nx, ny * c + nz * s, nz * c - ny * s], h = .75 * smooth(.11, .225, z), C2 = Math.cos(h), S2 = Math.sin(h), z0 = Q[2] - neck;
    dp[0].set([Q[0] - x, Q[1] - y, Q[2] - z], i * 3); dn[0].set([R[0] - nx, R[1] - ny, R[2] - nz], i * 3); dp[1].set([Q[0] * C2 + z0 * S2 - Q[0], 0, z0 * C2 - Q[0] * S2 - z0], i * 3); dn[1].set([R[0] * C2 + R[2] * S2 - R[0], 0, R[2] * C2 - R[0] * S2 - R[2]], i * 3);
  }
  g.morphTargetsRelative = true; g.morphAttributes.position = dp.map(a => new THREE.BufferAttribute(a, 3)); g.morphAttributes.normal = dn.map(a => new THREE.BufferAttribute(a, 3)); return g;
}
export class Macaw {
  constructor(scene, route, A) {
    const g = this.g = new THREE.Group(), mesh = (geo, parent) => { const m = new THREE.Mesh(geo, M.macaw); m.customDepthMaterial = M.macaw.userData.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
    this.body = mesh(perched(A.body), g); this.feet = mesh(A.feet, g); this.feet.visible = false; const wings = this.wings = new THREE.Group(); g.add(wings);
    this.shut = [-1, 1].map(s => { const m = mesh(s > 0 ? A.shut : mirror(A.shut), wings); m.position.set(s * .05, .06, .13); m.visible = false; return m; });
    // open wings: one skin over two bones, so the wrist bends without a seam
    this.w = [-1, 1].map(s => { const r = new THREE.Bone(), o = new THREE.Bone(), m = new THREE.SkinnedMesh(s > 0 ? A.wing : mirror(A.wing), M.macaw); r.position.set(s * .06, .045, .08); o.position.x = s * WRIST; r.add(o); wings.add(r); r.add(m); m.customDepthMaterial = M.macaw.userData.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.bind(new THREE.Skeleton([r, o], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(-s * WRIST, 0, 0)]), new THREE.Matrix4()); return { r, o, s }; });
    g.scale.setScalar(1.75); scene.add(g); this.p = new V3(1, 3, -2); this.v = new V3(); this.t = 0; this.route = route; this.yaw = Math.PI; this.roll = 0; this.flap = 0;
    this.mode = 0; this.k = this.fold = this.turn = this.sat = this.wait = this.air = 0; this.on = () => {}; this.sp = new V3(); this.sv = new V3(); this.o = new V3(); this.r0 = new V3(); this.v0 = new V3(); this.up = new V3(0, 1, 0); this.lean = new THREE.Quaternion(); this.face = new THREE.Quaternion();
  }
  target(pl) { // a point some way ahead of the hero on the route
    const r = this.route; let b = 0, bd = 1e9; for (let i = 0; i < r.length - 1; i++) { const A = r[i], B = r[i + 1], d = B.clone().sub(A), t = clamp(pl.p.clone().sub(A).dot(d) / d.lengthSq(), 0, 1), q = A.clone().addScaledVector(d, t).distanceTo(pl.p); if (q < bd - .01) { bd = q; b = i + t; } } let i = Math.floor(b), left = 7.5 + pl.speed * .35, p = r[i].clone().lerp(r[Math.min(i + 1, r.length - 1)], b - i); while (left > 0 && i < r.length - 1) { const d = p.distanceTo(r[i + 1]); if (d > left) { p.lerp(r[i + 1], left / d); break; } left -= d; p.copy(r[++i]); } return p;
  }
  /** `at` parks the bird near a point, for the title. `seat` is a shoulder to land on: { p, yaw, up, ok }, where ok = she is steady enough to sit on. */
  update(dt, pl, at, seat) {
    if (seat) {
      const s = this.sp, jump = seat.p.distanceTo(s) > 3; if (jump) this.sv.set(0, 0, 0); else if (dt > 1e-5) this.sv.lerp(this.o.copy(seat.p).sub(s).divideScalar(dt), 1 - Math.exp(-14 * dt)); s.copy(seat.p); if (jump && this.mode) this.mode = 0;
      this.wait = seat.ok ? this.wait + dt : 0;
      this.up.lerp(seat.up, 1 - Math.exp(-12 * dt)).normalize(); this.lean.setFromUnitVectors(UP, this.o.copy(this.up).lerp(UP, .45).normalize()); this.face.setFromEuler(EU.set(0, seat.yaw + .3, -.12, 'YXZ')).premultiply(this.lean); const T = this.o.copy(FOOT).multiplyScalar(-SIT).applyQuaternion(this.face).add(s); // where her body goes when the feet are on the shoulder
      if (!this.mode && this.wait > .12) { this.mode = 1; this.u = 0; this.r0.copy(this.p).sub(T); const l = this.r0.length(); if (l > 11) this.r0.multiplyScalar(11 / l); this.v0.copy(this.v).sub(this.sv).clampLength(0, 9); this.T = clamp(this.r0.length() / 8.5, .8, 1.25); }
      if (this.mode && !seat.ok) this.leave();
      if (this.mode) return this.sit(dt, pl, T, seat);
      if (pl.state !== 'zip') { at = s.clone().addScaledVector(this.sv, .3); at.x += Math.cos(seat.yaw) * .7; at.z -= Math.sin(seat.yaw) * .7; at.y += .85; at.yaw = seat.yaw; }
    } else if (this.mode) this.leave();
    this.fly(dt, pl, at); this.shape(dt, 0, 0);
  }
  leave() { if (this.mode === 2) this.on('flutter'); this.mode = 0; this.sat = 0; this.v.copy(this.sv).addScaledVector(UP, 3.2); }
  /** Coming in to land, then riding along. The approach is flown relative to the shoulder, so it always ends exactly on it. */
  sit(dt, pl, T, seat) {
    this.t += dt; const t = this.t; let f = 0;
    if (this.mode === 1) {
      this.u = Math.min(1, this.u + dt / this.T); const u = this.u, w = 1 - u, h0 = (1 + 2 * u) * w * w, h1 = u * w * w * this.T, h2 = -u * u * w * this.T; this.p.copy(this.r0).multiplyScalar(h0).addScaledVector(this.v0, h1); this.p.y += h2 * -1.5 + Math.sin(Math.PI * u) * w * .7; this.p.add(T); this.v.copy(this.sv);
      const d = this.r0.lengthSq() > .3 ? Math.atan2(-this.r0.x, -this.r0.z) : seat.yaw, side = smooth(.45, .92, u); this.yaw += angle(this.yaw, d) * (1 - side) * Math.min(1, 9 * dt) + angle(this.yaw, seat.yaw + .3) * side * Math.min(1, 14 * dt); this.roll = damp(this.roll, 0, 6, dt);
      this.flap += dt * (15 + 9 * smooth(.5, .9, u)); f = Math.sin(this.flap) * lerp(.75, .95, u); if (u >= 1) { this.mode = 2; this.sat = 0; this.on('land'); }
    } else {
      this.sat += dt; this.p.copy(T); this.v.copy(this.sv); this.yaw = seat.yaw + .3; this.roll = 0; const air = pl.state === 'air' ? 1 : 0; this.flap += dt * 17; f = Math.sin(this.flap) * .55 * (1 - this.fold); this.air = damp(this.air, air, 7, dt);
    }
    const on = this.mode === 2, look = !on ? 0 : this.sat < 2.2 ? -1 : [0, .45, .1, -.4, .3, -1, -1, .15][Math.floor(t * .7) % 8]; this.turn = damp(this.turn, look, 13, dt); // quick looks about, as birds do; the first is at her
    const bob = on ? Math.exp(-this.sat * 5) * Math.sin(this.sat * 17) * .22 : 0; this.g.visible = !this.eye || this.p.distanceTo(this.eye) > .8; this.g.position.copy(this.p); if (on) this.g.quaternion.copy(this.face).multiply(QB.setFromAxisAngle(XA, bob)); else this.g.rotation.set(-.12 * smooth(.3, .8, this.u), this.yaw, this.roll, 'YXZ'), this.g.quaternion.slerp(this.face, smooth(.75, 1, this.u));
    this.beat(f, Math.sin(this.flap - .9) * .7 * (on ? 1 - this.fold : 1)); this.shape(dt, on ? 1 : smooth(.5, .95, this.u), on ? 1 - .55 * this.air : 0);
  }
  /** k: 0 flying, 1 sitting. fold: how far the wings are shut. */
  shape(dt, k, fold) {
    this.k = damp(this.k, k, 12, dt); this.fold = damp(this.fold, fold, fold > this.fold ? 6 : 14, dt); const a = this.k < .002 ? this.k = 0 : this.k, F = this.fold; this.body.morphTargetInfluences[0] = a; this.body.morphTargetInfluences[1] = a * this.turn; this.feet.visible = a > .05; this.feet.scale.setScalar(Math.max(.01, a)); this.wings.rotation.x = -TILT * a; this.g.scale.setScalar(lerp(1.75, SIT, a));
    const open = smooth(.92, .45, F), e = smooth(.35, .8, F); for (const m of this.shut) { m.visible = e > .02; m.scale.set(1, 1, Math.max(.02, e)); }
    for (const w of this.w) { w.r.rotation.z = lerp(w.r.rotation.z, w.s * -.9, F); w.r.scale.x = Math.max(.02, open * (1 - .5 * F)); w.r.visible = open > .02; w.o.rotation.z *= 1 - F; w.o.rotation.y = w.s * 1.2 * F; }
  }
  beat(a, b) { for (const w of this.w) { w.r.rotation.z = w.s * (.12 + a * .85); w.o.rotation.z = w.s * (-.1 + b); } }
  fly(dt, pl, at) {
    this.t += dt; const t = this.t, q = at ? at.clone() : this.target(pl), slow = pl.speed < 1 && pl.state !== 'zip'; if (at) { q.x += Math.sin(t * .9) * .5; q.y += Math.sin(t * 1.7) * .14; q.z += Math.cos(t * .7) * .4; } else q.y += 2.7 + Math.sin(t * 1.3) * .35; if (!at) { q.x += Math.sin(t * .8) * 1.1; const off = ['swing', 'wallrun', 'climb', 'plant', 'zip'].includes(pl.state) || (pl.state === 'air' && pl.p.z < -108) ? 1 : 0; this.off = damp(this.off || 0, off, 3, dt); q.x += (pl.p.x > 1.5 ? -1 : 1) * 3.4 * this.off; q.y += (pl.state === 'zip' ? -.6 : 1.5) * this.off; } if (slow && !at) { q.x += Math.cos(t * 1.5) * 2.2; q.z += Math.sin(t * 1.5) * 2.2; }
    const a = q.sub(this.p); if (a.length() > 45) { this.p.add(a); a.set(0, 0, 0); } const want = a.multiplyScalar(1.9).clampLength(0, 24), dv = want.sub(this.v).multiplyScalar(1 - Math.exp(-3.2 * dt)); this.v.add(dv); this.p.addScaledVector(this.v, dt); const sp = this.v.length(), y = Math.atan2(this.v.x, this.v.z), d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); if (at) this.yaw += angle(this.yaw, at.yaw + Math.sin(t * .6) * .35) * Math.min(1, 2.5 * dt); else this.yaw += d * Math.min(1, 5 * dt); this.roll = damp(this.roll, clamp(-d * 1.4, -.8, .8), 4, dt); const eff = clamp(.35 + this.v.y * .16 + (sp < 4 ? .7 : 0) + .4 * Math.sin(t * .9), .12, 1.1); this.flap += dt * (9 + eff * 7); const f = Math.sin(this.flap) * eff; if (this.eye) { const e = this.p.clone().sub(this.eye), l = e.length(), lim = pl.state === 'zip' ? 7 : 4.2; if (l < lim) { this.p.addScaledVector(e, (lim - l) / (l || 1) * Math.min(1, 12 * dt)); } this.g.visible = l > 1.3; } this.g.position.copy(this.p); this.g.rotation.set(clamp(-this.v.y * .05, -.5, .5), this.yaw, this.roll, 'YXZ'); this.beat(f, Math.sin(this.flap - .9) * eff * .7);
  }
}
