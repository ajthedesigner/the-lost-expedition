// Third-person camera: mouse when you want it, follows on its own when you don't.
import * as THREE from 'three';
import { clamp, damp, lerp, angleDelta, smooth } from './collide.js';
export class Cam {
  constructor(cam, world) {
    this.cam = cam; this.W = world; this.yaw = Math.PI; this.pitch = .2; this.dist = 5.6; this.t = new THREE.Vector3(); this.p = new THREE.Vector3(); this.idle = 9; this.fov = 62; this.roll = 0; this.shake = 0; this.kick = 0; this.time = 0; this.d = new THREE.Vector3(); this.r = 5; this.side = 0; this.first = true; this.lift = 0;
    this.follow = 1; this.turnT = 0; this.over = 0; this.dir = new THREE.Vector3(); this.calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -.75, 1.2); this.idle = 0; this.turnT = 0; }
  snap(pl) { this.yaw = pl.yaw; this.pitch = .2; this.first = true; this.over = this.side = this.turnT = this.lift = 0; }
  /** Asked to look ahead: swing round behind her in a third of a second, or to what she is holding on to. */
  centre(pl) { this.turnT = .5; this.turnTo = pl.state === 'swing' ? Math.atan2(pl.sd.x, pl.sd.z) : pl.state === 'climb' || pl.state === 'hang' ? Math.atan2(-pl.n.x, -pl.n.z) : pl.yaw; }
  aim(pitch) { const c = Math.cos(pitch); return this.dir.set(-this.d.x * c, Math.sin(pitch), -this.d.z * c); }
  update(pl, view, dt, auto = true) {
    this.time += dt; this.idle += dt; const st = pl.state, sp = pl.speed, zip = st === 'zip', climb = st === 'climb' || st === 'hang' || st === 'exit', swing = st === 'swing', slide = st === 'slide';
    // drift in behind the direction of travel; gently, and only when the player is not looking around
    let goal = null, k = 0; if (climb && pl.n) { goal = Math.atan2(-pl.n.x, -pl.n.z); k = 1.7; } else if (swing) { goal = Math.atan2(pl.sd.x, pl.sd.z); k = 2.2; } else if (sp > 2) { goal = Math.atan2(pl.v.x, pl.v.z); if (!zip) { const h = pl.L.heading(pl.p), off = angleDelta(h, goal); goal = Math.abs(off) > 2 ? null : h + off * .4; } k = zip ? 2.4 : lerp(.7, 2.1, smooth(3, 9, sp)); }
    if (this.turnT > 0) { this.turnT -= dt; this.yaw += angleDelta(this.yaw, this.turnTo) * (1 - Math.exp(-13 * dt)); this.pitch = damp(this.pitch, .2, 10, dt); }
    else if (goal !== null && auto) { const d = angleDelta(this.yaw, goal), back = Math.abs(d) > 2.3 && !zip ? .15 : 1; this.yaw += d * (1 - Math.exp(-k * back * this.follow * smooth(.5, 1.6, this.idle) * dt)); }
    const wantP = climb ? -.12 : swing ? .1 : zip ? .3 : slide ? .02 : st === 'air' && pl.v.y < -9 ? .42 : .2; if (auto) this.pitch = damp(this.pitch, wantP, (slide ? 7 : 1.4) * this.follow * smooth(.7, 2.2, this.idle), dt); // low in a slide, so it goes under what she goes under
    const wd = zip ? 6.2 : swing ? 6.4 : climb ? 4.9 : st === 'wallrun' ? 5.1 : lerp(4.2, 5.1, smooth(2, 11, sp)); this.dist = damp(this.dist, wd, 2.6, dt);
    // look a little ahead of the hero, softer vertically so jumps stay readable
    const f = this.d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), tx = view.x + pl.v.x * .06, tz = view.z + pl.v.z * .06, ty = view.y + (slide ? .72 : 1.42) + (swing || zip ? .25 : 0); if (this.first) { this.t.set(tx, ty, tz); this.first = false; this.r = this.dist; } this.t.x = damp(this.t.x, tx, 14, dt); this.t.z = damp(this.t.z, tz, 14, dt); this.t.y = damp(this.t.y, ty, slide || Math.abs(ty - this.t.y) > 1.6 ? 13 : 7.5, dt);
    this.side = damp(this.side, st === 'wallrun' ? (pl.n.x * f.z - pl.n.z * f.x) * .9 : zip ? 1.5 : swing ? .7 : 0, 4, dt); const tar = this.p.copy(this.t); if (Math.abs(this.side) > .02) { const g = Math.sign(this.side), w = Math.min(Math.abs(this.side), this.W.ray(tar, this.dir.set(f.z * g, 0, -f.x * g), Math.abs(this.side) + .4, .2, 0) - .15); if (w > 0) { tar.x += f.z * g * w; tar.z -= f.x * g * w; } }
    // back against something: rather than sit in her neck or in the wall, the camera rises and looks down over her
    let hit = this.W.ray(tar, this.aim(clamp(this.pitch + this.over, -.75, 1.35)), this.dist + .2, .28, 0), up = 0; if (!climb && !slide && this.W.ray(tar, this.aim(this.pitch), this.dist + .2, .28) < 1.9) { let best = 1.9; for (const o of [.35, .7, 1.05]) { const h = this.W.ray(tar, this.aim(Math.min(1.35, this.pitch + o)), this.dist + .2, .28); if (h > best + .3) { best = h; up = o; } } } this.over = damp(this.over, up, up > this.over ? 8 : 2.6, dt);
    { const want = smooth(1.5, .5, hit) * 1.05; this.lift = damp(this.lift, want && Math.min(want, this.W.ray(tar, this.dir.set(0, 1, 0), 1.4, .2, 0) - .2), want > this.lift ? 9 : 3, dt); tar.y += this.lift; if (this.lift > .05) hit = this.W.ray(tar, this.aim(clamp(this.pitch + this.over, -.75, 1.35)), this.dist + .2, .28, 0); } // no room at all: look over her head
    const dir = this.aim(clamp(this.pitch + this.over, -.75, 1.35)); this.r = hit < this.r ? damp(this.r, hit, 26, dt) : damp(this.r, Math.min(hit, this.dist), 3.2, dt); this.r = Math.min(this.r, hit + .1);
    this.cam.position.copy(tar).addScaledVector(dir, this.r); const gy = this.W.height(this.cam.position.x, this.cam.position.z) + .35; if (this.cam.position.y < gy) this.cam.position.y = gy;
    this.shake = damp(this.shake, 0, 6, dt); this.kick = damp(this.kick, 0, 5, dt); const s = this.calm ? 0 : this.shake, t = this.time; this.cam.position.x += Math.sin(t * 61) * s * .09; this.cam.position.y += Math.sin(t * 73 + 1) * s * .11 - (this.calm ? 0 : this.kick * .16);
    this.cam.lookAt(tar.x, tar.y + .1, tar.z); this.roll = damp(this.roll, this.calm ? 0 : st === 'wallrun' ? -Math.sign(pl.n.x * f.z - pl.n.z * f.x) * .11 : clamp(pl.turn * .008, -.03, .03), 6, dt); this.cam.rotateZ(this.roll);
    const wf = 60 + smooth(7, 12, sp) * 9 + (zip ? 12 : 0) + (slide ? 5 : 0); this.fov = damp(this.fov, wf, 4, dt); const asp = this.cam.aspect; this.cam.fov = asp < 1 ? Math.min(88, this.fov * 1.28) : this.fov; this.cam.updateProjectionMatrix();
  }
}
