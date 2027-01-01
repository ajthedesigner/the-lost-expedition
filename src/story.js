// The first expedition's journal, the shots that frame the big moments, and the causeway coming down behind her.
import * as THREE from 'three';
import { M } from './art/materials.js';
import { block } from './art/ruins.js';
import { smooth } from './collide.js';
export const PAGES = [
  ['Day 3', 'The porters turned back at the ferns. A scarlet macaw has followed us since dawn. When we stop, it waits.'],
  ['Day 9', 'Somebody cut holds into the great tree, longer ago than I can guess. They meant to come back up.'],
  ['Day 12', 'We lost the rope bridge and most of the food. Ines says swing. Ines has been right so far.'],
  ['Day 15', 'The birds painted on the wall all run one way. We ran with them, and the floor went down behind us.'],
  ['Day 17', 'The sun in the temple is not treasure. It was taken from a door on the river, and the hill has not been quiet since.'],
  ['Day 21', 'We could not carry it down. If you have it now, the door is across these stones. The bird knows the way.'],
];
export const ending = n => n >= PAGES.length ? 'The sun is back in its door. Ines and the others never made it this far, but now you know their names, and where to tell people to look.' : n ? 'The sun is back in its door, and the hill has gone quiet. The rest of the journal is still out there.' : 'The sun is back in its door, and the hill has gone quiet. Someone left a journal along the way. You ran straight past it.';
const e = t => t * t * (3 - 2 * t);
/** Camera shots. Each one eases out of the game camera and back into it; `hold` ones ask for her controls, and any press gives them back. */
export class Shots {
  constructor() { this.s = null; this.t = 0; this.k = 0; this.bars = 0; this.p = new THREE.Vector3(); this.l = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4(); this.up = new THREE.Vector3(0, 1, 0); }
  play(s) { this.s = { in: .7, out: .9, fov: 46, ...s }; this.t = 0; }
  skip() { if (this.s && this.t < this.s.d - this.s.out && this.t > .25) this.t = this.s.d - this.s.out; }
  clear() { this.s = null; this.bars = 0; }
  get holding() { return !!this.s?.hold && this.t < this.s.d - this.s.out * .8; }
  update(cam, dt) {
    const s = this.s; this.bars += ((s && this.t < s.d - s.out ? 1 : 0) - this.bars) * (1 - Math.exp(-5 * dt)); if (this.bars < .01) this.bars = 0; if (!s) return; this.t += dt; if (this.t >= s.d) { this.s = null; return; } if (s.soft) return;
    const k = Math.min(s.in ? e(Math.min(1, this.t / s.in)) : 1, e(Math.min(1, (s.d - this.t) / s.out))), u = e(Math.min(1, this.t / s.d)); this.p.lerpVectors(s.a, s.b, u); this.l.lerpVectors(s.la, s.lb || s.la, u); this.m.lookAt(this.p, this.l, this.up); this.q.setFromRotationMatrix(this.m); cam.position.lerp(this.p, k); cam.quaternion.slerp(this.q, k); cam.fov += ((cam.aspect < 1 ? s.fov * 1.35 : s.fov) - cam.fov) * k; cam.updateProjectionMatrix();
  }
}
/** The causeway lets go behind her: cornices and paving break off just after she has passed, and drop into the chasm. Then rock comes off the river cliffs while she crosses the stones. */
export class Fall {
  constructor(scene, L, fx) {
    this.L = L; this.fx = fx; const n = this.n = 46; this.im = new THREE.InstancedMesh(block(81, { W: 1, H: .8, D: 1, seg: [3, 3, 3], wear: .14, chips: 7 }), M.falling, n); this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; this.im.visible = false; scene.add(this.im); this.b = Array.from({ length: n }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 1, wet: false })); this.o = new THREE.Object3D(); this.i = 0; for (let i = 0; i < n; i++) this.im.setColorAt(i, new THREE.Color('#a39f8c').multiplyScalar(.8 + Math.random() * .4)); this.reset();
    this.cue = [[-188, 0, 9, -186.5, 4], [-194, 3.6, 9, -192.6, 4], [-199, 4.6, 18.4, -196.5, 5], [-205, 4.4, 18.4, -201.5, 5], [-211, 4.2, 18.4, -206, 5], [-216, -3.0, 18, -211.8, 5], [-222, -2.8, 18, -217, 5], [-227.5, 0, 9, -224.6, 5]];
  }
  reset() { this.at = 0; this.aim = 1.1; this.t = 0; this.next = 0; this.b.forEach(b => b.on = false); this.im.visible = false; }
  drop(x, y, z, s, vx = 0, vz = 0) { const b = this.b[this.i = (this.i + 1) % this.n], R = Math.random; b.on = true; b.wet = false; b.hot = null; b.p.set(x, y, z); b.v.set(vx + (R() - .5) * 1.6, R() * -.6, vz + (R() - .5) * 1.6); b.r.set(R() * 3, R() * 3, R() * 3); b.w.set(R() * 4 - 2, R() * 3 - 1.5, R() * 4 - 2); b.s = s; this.im.visible = true; return b; }
  update(dt, p, run, out, on, pl) {
    if (run && !out) while (this.at < this.cue.length && p.z < this.cue[this.at][0] && p.z > -232) { const [, x, y, z, n] = this.cue[this.at++], q = { x, y, z }; for (let i = 0; i < n; i++) this.drop(x + (Math.random() - .5) * 2.2, y + Math.random() * .6, z + Math.random() * 2.4, .45 + Math.random() * .8, -Math.sign(x) * 1.4); this.fx.dust(q, 12, 'stone', 2.4); on('crack', q); }
    if (run && out && p.x > 18 && p.z > -147 && p.z < -126 && (this.next -= dt) < 0) { this.next = .22 + Math.random() * .3; const a = Math.random() * 6.283, d = 5 + Math.random() * 9; this.drop(p.x + Math.cos(a) * d, p.y + 17 + Math.random() * 6, p.z - 2 + Math.sin(a) * d * .7, .6 + Math.random() * 1.2); }
    // every so often one is meant for her: a red ring where she stands and a trickle of dust, then the rock. Keep moving and it misses
    if (run && out && pl && !pl.dead && p.x > 18 && p.z > -147 && p.z < -126 && pl.state === 'ground' && (this.aim -= dt) < 0) { this.aim = 1.7; const b = this.drop(p.x, p.y + 17, p.z, 1.15); b.v.set(0, 0, 0); b.hot = p.clone(); for (let i = 0; i < 3; i++) this.fx.add({ x: p.x, y: p.y + .07, z: p.z, kind: 3, s0: 3.2 - i * .3, s1: .9, a: .95, r: 1, gr: .26, b: .1, max: 1.22, flat: 1 }); this.fx.burst({ x: p.x, y: p.y + 6, z: p.z }, 8, { r: .72, gr: .68, b: .58, s0: .1, s1: .3, a: .5, g: -9, drag: .5, max: .9 }, .5, .2); on('warn', p); }
    if (!this.im.visible) return; const o = this.o; let any = false; this.b.forEach((b, i) => { if (b.on) { any = true; b.v.y -= 21 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); if (b.hot && b.p.y < b.hot.y + .5) { const h = b.hot; b.on = false; this.fx.dust(h, 14, 'stone', 1.8); for (let j = 0; j < 4; j++) { const a = j * 1.57 + Math.random(), c = this.drop(h.x, h.y + .5, h.z, .3 + Math.random() * .25); c.v.set(Math.cos(a) * 3.4, 4 + Math.random() * 2, Math.sin(a) * 3.4); } on('rock', h); if (pl && !pl.dead && Math.hypot(pl.p.x - h.x, pl.p.z - h.z) < .95 && Math.abs(pl.p.y - h.y) < 1.2) { const a = Math.random() * 6.283; pl.knock(Math.sin(a), Math.cos(a), 4.6); } } else if (!b.wet && b.p.y < -14 && this.L.world.height(b.p.x, b.p.z) < -14.2) { b.wet = true; b.v.multiplyScalar(.2); this.fx.burst(b.p, 16, { kind: 4, r: .85, gr: 1, b: .96, s0: .12, s1: .03, a: .9, g: -11, drag: .3, max: .9 }, 2.6, 6 + b.s * 2); this.fx.ring({ x: b.p.x, y: -13.95, z: b.p.z }, 3.5, [.8, 1, .95]); on('splash', b.p); } if (b.p.y < Math.max(this.L.world.height(b.p.x, b.p.z), -20) - 1) { if (!b.wet) this.fx.dust({ x: b.p.x, y: b.p.y + 1, z: b.p.z }, 5, 'stone', 2); b.on = false; } } o.position.copy(b.p); o.rotation.set(b.r.x, b.r.y, b.r.z); o.scale.setScalar(b.on ? b.s : .0001); o.updateMatrix(); this.im.setMatrixAt(i, o.matrix); }); this.im.instanceMatrix.needsUpdate = true; if (!any) this.im.visible = false;
  }
}
