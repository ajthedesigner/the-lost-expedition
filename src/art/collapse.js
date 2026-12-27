// The temple comes apart once the idol is lifted: blocks shear off, bounce down the tiers and throw dust.
import * as THREE from 'three';
import { M, C } from './materials.js'; import { rng } from './kit.js';
export class Collapse {
  constructor(scene, L, fx) {
    this.fx = fx; this.W = L.world; const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - .09 * (Math.abs(x) + Math.abs(y) + Math.abs(z) - .5) + Math.sin(x * 9 + y * 7 + z * 5) * .03; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    this.z = L.zip; const n = this.n = 110; this.im = new THREE.InstancedMesh(g, M.sunstone, n); this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; const R = this.R = rng(77), a = C('#dcb06a'), b = C('#f4d492'); for (let i = 0; i < n; i++) this.im.setColorAt(i, a.clone().lerp(b, R())); this.b = Array.from({ length: n }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), at: 0, n: 0 })); this.o = new THREE.Object3D(); scene.add(this.im); this.reset();
  }
  reset() { this.on = false; this.t = 0; this.b.forEach(b => { b.on = false; b.n = 0; }); this.im.visible = false; }
  start() { this.reset(); this.on = true; this.im.visible = true; const R = this.R; this.b.forEach((b, i) => { // the way to the zipline stays clear; everything else is fair game
    const far = i % 3 === 0; let x, y, z; if (far) { x = (R() < .5 ? -1 : 1) * (8.8 + R() * 1.6); z = -243 - Math.floor(R() * 3) * 7; y = 24 + R() * 3; } else { const s = R(); x = s < .5 ? -5 - R() * 6 : (R() - .5) * 12; z = s < .5 ? -266 - R() * 24 : -266 - R() * 7; y = 27 + R() * 5; } if (i > 63) { const q = .05 + R() * .6, Z = this.z, k = 5 + R() * 9; x = Z.a.x + (Z.b.x - Z.a.x) * q - k * .96; z = Z.a.z + (Z.b.z - Z.a.z) * q + k * .28; y = Z.a.y + (Z.b.y - Z.a.y) * q + 9 + R() * 9; } b.p.set(x, y, z); b.v.set((R() - .5) * 3, 0, 1 + R() * 3); b.w.set(R() * 5 - 2.5, R() * 3 - 1.5, R() * 5 - 2.5); b.r.set(R(), R(), R()); b.s.set(.6 + R() * .8, .5 + R() * .5, .6 + R() * .8); b.at = i > 63 ? .7 + i % 23 * .16 + R() * .5 : .1 + R() * 3.5; if (i > 63) { b.s.multiplyScalar(1.35); b.v.set(4 + R() * 3, -4, 3 + R() * 5); } }); }
  update(dt, cam) {
    if (!this.on) return; this.t += dt; let hit = 0; const o = this.o; this.b.forEach((b, i) => {
      if (this.t < b.at) { o.scale.setScalar(.0001); o.updateMatrix(); this.im.setMatrixAt(i, o.matrix); return; }
      if (!b.on) { b.on = true; this.fx.dust(b.p, 3, 'stone', 1.6); } if (b.n < 5) {
        b.v.y -= 26 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); const g = this.W.support(b.p.x, b.p.z, b.p.y + .4).y + b.s.y * .42;
        if (b.p.y < g && b.v.y < 0) { b.p.y = g; const k = -b.v.y; b.v.y = k > 3 ? k * .28 : 0; b.v.x *= .6; b.v.z = b.v.z * .6 + .8; b.w.multiplyScalar(.55); b.n++; if (k > 4) { this.fx.dust(b.p, 4, 'stone', 1.5); hit = Math.max(hit, Math.min(1, k / 14) * Math.max(0, 1 - b.p.distanceTo(cam) / 34)); } } }
      o.position.copy(b.p); o.rotation.set(b.r.x, b.r.y, b.r.z); o.scale.copy(b.s); o.updateMatrix(); this.im.setMatrixAt(i, o.matrix); }); this.im.instanceMatrix.needsUpdate = true; if (this.t > 14) this.on = false; return hit;
  }
}
