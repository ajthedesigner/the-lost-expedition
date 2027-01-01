// Iko's movement. Pure simulation: no rendering, no DOM. Position is always the feet.
import { V, clamp, lerp, smooth, damp, angleDelta } from './collide.js';
import { KILL_GORGE } from './level.js';

export const T = {
  up: 25, down: 34, jump: 10.15, coyote: .12, buffer: .14, slideBuffer: .2, run: 8.4, flowRun: 2.8, accel: 46, stop: 34, air: 24, airMax: 8.6,
  r: .32, h: 1.68, step: .5, reach: 1.82, rollDrop: 3.2, climb: 3.4, climbSide: 3.2,
};
const STEEP = .42; // ground whose normal points up less than this cannot be stood on
export const multOf = f => 1 + (f >= .2) + (f >= .42) + (f >= .66) + (f >= .9);
const ease = t => t * t * (3 - 2 * t), easeOut = t => 1 - (1 - t) * (1 - t);

export class Player {
  constructor(level) {
    this.L = level; this.W = level.world; this.p = V(0, 0, 4); this.v = V(); this.up = V(0, 1, 0); this.n = V(0, 0, 1); this.gn = V(0, 1, 0); this.events = [];
    this.faceList = []; this.walls = []; this.flow = 0; this.score = 0; this.chain = []; this.combo = 0; this.comboT = 0;
    this.reset(V(0, this.W.height(0, 4), 4), Math.PI);
  }
  reset(p, yaw) {
    this.p.copy(p); this.v.set(0, 0, 0); this.yaw = yaw; this.state = 'air'; this.t = 0; this.up.set(0, 1, 0); this.buf = this.sbuf = 0; this.coy = 0; this.apex = p.y; this.lock = 0;
    this.crouch = false; this.roll = 0; this.hard = 0; this.ref = null; this.block = null; this.blockT = 0; this.kicks = 0; this.kickT = 9; this.turn = 0; this.skid = 0; this.idle = 0; this.glide = 0; this.home = null; this.aid = null; this.wallT = 0; this.zipped = p.x > 18 && p.y < -4; this.brake = 0; this.stunt = null; this.flipQ = 0; this.jy = p.y; this.move = null; this.surface = 'dirt'; this.dead = false; this.phase = 0; this.flow *= .4; this.stun = false; this.hurt = 0;
  }
  get speed() { return Math.hypot(this.v.x, this.v.z); }
  get maxSpeed() { return T.run + this.flow * T.flowRun; }
  emit(type, data = {}) { this.events.push({ type, p: this.p.clone(), ...data }); }

  /** Style: different moves in a row fill Flow; repeats barely count. */
  trick(name, pts) {
    const fresh = !this.chain.includes(name); this.chain.push(name); if (this.chain.length > 4) this.chain.shift();
    this.flow = clamp(this.flow + (fresh ? .125 : .018), 0, 1); this.combo++; this.comboT = 3.2;
    const mult = multOf(this.flow); this.score += pts * mult; this.emit('trick', { name, pts: pts * mult, mult, fresh });
  }
  /** Seconds until the ground, if nothing else gets in the way. */
  airTime() { let x = this.p.x, y = this.p.y, z = this.p.z, u = this.v.y, t = 0; const h = .04; while (t < 1.6) { u -= (u > 0 ? T.up : T.down) * h; x += this.v.x * h; y += u * h; z += this.v.z * h; t += h; if (u < 0 && y <= this.W.support(x, z, y + .6).y) return t; } return t; }
  /** A flip or a dive, timed to land with her. */
  doStunt(kind, left = this.airTime()) { this.stunt = { kind, t: 0, T: clamp(left * .94, kind === 'dive' ? .3 : .38, kind === 'back' ? .72 : .82) }; this.emit('flip', { kind }); }
  /** Jump again in the air: somersault, or a backflip when standing still. Slide in the air: dive, and roll out of it. */
  airTrick(inp) {
    if (inp.jumpPressed) this.flipQ = .14; else this.flipQ -= 1 / 120; if (this.stunt || this.stun || this.t < .1 || this.cling) return; let left = this.airTime(); const ask = this.flipQ > 0;
    // two quick taps cut the first jump short: the second gives back what was cut, up to the height of a full jump
    if (ask && left < .56 && this.t < .3 && this.jumped && this.cut && !this.kicks) { const v = Math.sqrt(Math.max(0, 2 * T.up * (this.jy + T.jump ** 2 / 2 / T.up - this.p.y))); if (v > this.v.y) { this.v.y = v; this.jumped = false; left = this.airTime(); } }
    if (ask && left > .37) { const back = this.speed < 2.5; this.doStunt(back ? 'back' : 'front', left); this.trick(back ? 'backflip' : 'somersault', 60); this.flipQ = 0; }
    else if (inp.slidePressed && left > .22 && this.speed > 4) { this.sbuf = 0; this.doStunt('dive', left); } // too low for that: it becomes a slide on landing
  }
  set(state, extra) { this.aid = null; if (state !== 'air') this.stun = false; this.low = state === 'air' && this.state === 'slide'; if (state !== 'air') this.lastStunt = this.stunt, this.stunt = null; this.prev = this.state; this.state = state; this.t = 0; if (extra) Object.assign(this, extra); }

  update(dt, inp) {
    if (this.dead) return;
    this.t += dt; this.hurt -= dt; this.blockT -= dt; this.lock -= dt; this.comboT -= dt; if (this.comboT < 0) this.combo = 0;
    this.sbuf = inp.slidePressed ? T.slideBuffer : this.sbuf - dt; this.inp = inp;
    this.buf = inp.jumpPressed ? T.buffer : ['vault', 'mantle', 'exit'].includes(this.state) || this.hard > .12 ? this.buf : this.buf - dt; // a press during a move that cannot be broken off waits for its end
    const w = this.wish || (this.wish = V()); w.set(inp.wx, 0, inp.wz); this.mag = Math.min(1, w.length()); if (this.mag > .01) w.normalize(); else this.mag = 0;
    const fast = this.speed > 5.5 || !['ground', 'air'].includes(this.state); this.flow = clamp(this.flow - dt * (fast ? .022 + .055 * this.flow : .26), 0, 1);
    const y0 = this.yaw;
    this[this.state](dt, inp); this.fence(dt);
    this.turn = damp(this.turn, angleDelta(y0, this.yaw) / dt, 10, dt);
    if (this.p.y < KILL_GORGE && this.inWater()) this.die('water');
    else if (this.p.z < -197 && this.p.z > -226 && this.p.x > -17 && this.p.y < -3.9) this.die('water');
    else if (this.p.y < -40) this.die('fall');
  }
  /** Soft edges: the undergrowth gets too thick to push through. */
  fence(dt) {
    if (!['ground', 'air', 'slide'].includes(this.state)) return; const p = this.p, v = this.v, [x0, x1, z0, z1] = this.zipped ? [-34, 58, -299, 11] : this.L.bound(p.x, p.z), k = Math.min(1, 14 * dt), c = d => clamp(d * k, -7 * dt, 7 * dt);
    if (p.x < x0) { p.x += c(x0 - p.x); v.x = Math.max(v.x, 0); } else if (p.x > x1) { p.x += c(x1 - p.x); v.x = Math.min(v.x, 0); } if (p.z < z0) { p.z += c(z0 - p.z); v.z = Math.max(v.z, 0); } else if (p.z > z1) { p.z += c(z1 - p.z); v.z = Math.min(v.z, 0); }
  }
  /** Terrain as steep as a wall is a wall: she is pushed out of it, not lifted on top of it or let through behind it. */
  cliff(ox, oz, up) {
    const p = this.p, v = this.v, g = this.gn; let hit = false;
    for (let i = 0; i < 4; i++) {
      const over = this.W.height(p.x, p.z) - p.y; if (over <= .01) break; this.W.slope(p.x, p.z, g); const l = Math.hypot(g.x, g.z); if (g.y > STEEP && over <= up) break; if (l < .05) { p.x = ox; p.z = oz; break; }
      const nx = g.x / l, nz = g.z / l, k = Math.min(.3, over * g.y / l + .01), d = v.x * nx + v.z * nz; p.x += nx * k; p.z += nz * k; if (d < 0) { v.x -= nx * d; v.z -= nz * d; } hit = true;
    }
    if (hit && this.W.height(p.x, p.z) - p.y > up) { p.x = ox; p.z = oz; } return hit;
  }
  inWater() { return this.W.height(this.p.x, this.p.z) < -13.9; }
  /** Something heavy hits her: off her feet, sideways, with nothing to say about it until she lands. */
  knock(x, z = 0, k = 6.2) { if (this.dead || this.hurt > 0) return; this.set('air', { kicks: 0, jumped: false, stun: true, hurt: 1.5, coy: 0, lock: .7, wallT: 0, glide: 0, home: null, roll: 0, skid: 0, buf: 0, sbuf: 0, flow: 0, combo: 0 }); this.low = false; this.v.set(x * k, 4.4, z * k); this.apex = this.p.y; this.emit('hit', { x, z }); }
  die(how) { if (this.dead) return; this.dead = true; this.flow = 0; this.combo = 0; this.emit('die', { how }); }

  face(x, z, k, dt) { if (x * x + z * z > 1e-4) this.yaw += angleDelta(this.yaw, Math.atan2(x, z)) * (1 - Math.exp(-k * dt)); }
  fx() { return Math.sin(this.yaw); } fz() { return Math.cos(this.yaw); }

  // --- ground -------------------------------------------------------------------------------------
  ground(dt, inp) {
    const v = this.v, w = this.wish; let sp = this.speed;
    const top = this.maxSpeed * (this.hard > 0 ? .45 : 1) * (this.surface === 'water' ? .8 : 1); this.hard -= dt; this.roll -= dt; this.brake = this.mag ? 0 : this.brake - dt;
    if (this.mag) {
      const want = Math.atan2(w.x, w.z), have = sp > .6 ? Math.atan2(v.x, v.z) : this.yaw, d = angleDelta(have, want);
      if (sp > 5.5 && Math.abs(d) > 2.2 && this.skid <= 0 && this.roll <= 0) { this.skid = .2; this.emit('skid'); }
      if (this.skid > 0) { this.skid -= dt; sp = Math.max(0, sp - 58 * dt); const k = sp / (this.speed || 1); v.x *= k; v.z *= k; this.face(w.x, w.z, 14, dt); if (this.skid <= 0) { v.x = w.x * 4.5; v.z = w.z * 4.5; } }
      else {
        const rate = lerp(26, 9.5, clamp(sp / 9, 0, 1)), a = have + clamp(d, -rate * dt, rate * dt), goal = top * this.mag;
        sp = sp < goal ? Math.min(goal, sp + T.accel * lerp(1, .42, sp / 9) * dt) : Math.max(goal, sp - 9 * dt);
        sp *= 1 - Math.min(.5, Math.abs(d) * .35 * dt * 4);
        v.x = Math.sin(a) * sp; v.z = Math.cos(a) * sp; this.face(v.x, v.z, 18, dt);
      }
    } else { if (sp > 6 && this.brake <= 0 && this.roll <= 0) this.brake = .26; this.skid = 0; const k = Math.max(0, sp - T.stop * dt) / (sp || 1); v.x *= k; v.z *= k; }
    this.idle = this.speed < .3 ? this.idle + dt : 0;

    if (this.buf > 0 && this.hard < .12) return this.doJump();
    if (this.sbuf > 0 && this.speed > 4) return this.startSlide();
    if (this.mag && this.speed > 4 && this.lowGap()) return this.startSlide(true); // miss the button and Iko still ducks, just without the style
    this.push = this.mag && this.speed < 1.2 ? (this.push || 0) + dt : 0; if (this.push > .12 && this.lowGap(w.x, w.z)) { v.x = w.x * 5.2; v.z = w.z * 5.2; return this.startSlide(true); } // walked up to it: duck under from a standstill
    if (this.mag && (this.speed > 1.2 || this.push > .1) && this.obstacle()) return;
    if (this.mag && this.speed < 2.5 && this.t > .15 && this.tryClimb(.5)) return;

    if (this.mag && this.mag < .55 && this.speed < 5) this.careful();
    const ox = this.p.x, oz = this.p.z; this.p.x += v.x * dt; this.p.z += v.z * dt; this.cliff(ox, oz, T.step);
    this.walls.length = 0; this.W.resolve(this.p, T.r, T.h, T.step, this.walls);
    for (const c of this.walls) { const d = v.x * c.x + v.z * c.z; if (d < 0) { v.x -= c.x * d; v.z -= c.z * d; } if (w.x * c.x + w.z * c.z < -.7) { const k = Math.exp(-14 * dt); v.x *= k; v.z *= k; } } // pushing straight at a wall stops you, it does not steer you
    this.stick(dt);
  }
  /** Walking (half stick or less, or the walk key) never steps off a drop: she stops at the edge. Push fully, or jump, to go over. */
  careful() {
    const v = this.v, p = this.p, s = this.speed; if (s < .05) return; const x = v.x / s, z = v.z / s, y = p.y + T.step + .05, drop = d => p.y - this.W.support(p.x + x * d, p.z + z * d, y, .05).y;
    if (drop(.3) > 1.2 || (drop(.3) > .5 && drop(.8) > 1.3)) v.x = v.z = 0;
  }
  /** Follow the ground, or start falling. */
  stick(dt) {
    const g = this.W.support(this.p.x, this.p.z, this.p.y + T.step + .05), dy = g.y - this.p.y;
    if (dy < -.5 || (dy < -.12 && this.v.y > 1)) { this.coy = T.coyote; this.v.y = Math.max(0, Math.min(this.v.y, 1)); this.apex = this.p.y; this.set('air', { kicks: 0, jumped: false }); return false; }
    this.p.y = g.y; this.v.y = 0; this.on = g.shape;
    const b = g.shape; if (b && b.type === 'cap' && this.speed > 2) { // boughs hold you near their middle while you run along them
      const ax = b.dx / b.lxz, az = b.dz / b.lxz, al = Math.abs(this.v.x * ax + this.v.z * az) / this.speed, side = (this.p.x - b.a.x) * az - (this.p.z - b.a.z) * ax;
      if (al > .8 && this.state === 'ground') { const k = side * Math.min(1, 5 * dt); this.p.x -= az * k; this.p.z += ax * k; }
    }
    if (!g.shape) {
      this.W.slope(this.p.x, this.p.z, this.gn);
      if (this.gn.y < .62) { this.v.x += this.gn.x * 34 * dt; this.v.z += this.gn.z * 34 * dt; }
      const wet = this.p.z < -40 && this.p.z > -49 && this.p.y < -.72; this.surface = wet ? 'water' : 'dirt';
    } else { this.gn.set(0, 1, 0); this.surface = ['log', 'bough', 'fallen', 'shelf', 'dock', 'giant'].includes(g.shape.kind) ? 'wood' : 'stone'; }
    return true;
  }
  doJump(k = 1) {
    const cut = this.speed; this.buf = 0; this.coy = 0; this.v.y = T.jump * k; this.apex = this.p.y; this.jumpY = this.p.y;
    if (this.mag && cut < 5) { const k = Math.max(cut, 5.4 * Math.min(1, .35 + this.mag * .8)); this.v.x = this.wish.x * k; this.v.z = this.wish.z * k; } // a light stick makes a small hop
    this.lead = !this.lead; this.set('air', { kicks: 0, jumped: true, cut: false, kickT: 9, jy: this.p.y, flipQ: 0 }); this.emit('jump'); this.aim();
  }
  /** Jump forgiveness. A jump that would miss everything looks for the pillar, ledge or trunk it was roughly meant for (within about 16 degrees of where
   *  the stick points) and is bent just enough to reach it. A jump that already lands well, or meets a wall, is never touched. */
  aim() {
    this.aid = null; const p = this.p, v = this.v, sp = this.speed; if (!this.mag && sp < 3) return; const hx = this.mag ? this.wish.x : v.x / sp, hz = this.mag ? this.wish.z : v.z / sp, s0 = clamp(v.x * hx + v.z * hz, 6, 11);
    let x = p.x, y = p.y, z = p.z, u = v.y, s = s0, g, on; for (let t = 0; t < 1.5; t += .05) { u -= (u > 0 ? T.up : T.down) * .05; s = Math.max(s, Math.min(T.airMax, s + T.air * .05)); x += hx * s * .05; z += hz * s * .05; y += u * .05; on = this.W.support(x, z, y + .5); g = on.y; on = on.shape; if (u < 0 && y <= g) break;
      if (t > .12 && !this.W.free(x, y + .3, z, T.r + .1, 1)) { if (this.W.faces(V(x, y, z), .8, []).some(f => f.shape.climb || f.shape.run || (f.top - y < 2.6 && f.top > y && f.top > p.y - 6)) || (y - g < 3 && g > p.y - 6)) return; g = -99; on = null; break; } // meets something she can hold, or just a sheer wall
      for (const q of this.W.swings) if (Math.abs(y + T.reach - (q.kind === 'bar' ? q.a.y : y + T.reach)) < 1 && Math.hypot(q.kind === 'bar' ? 0 : x - q.a.x, z - q.a.z) < 1.5 && Math.abs(x - q.a.x) < 4 && (q.kind === 'bar' || y + T.reach > q.a.y - q.len)) return; }
    if (on && !(on.type === 'box' && Math.min(on.hx, on.hz) < 1.5)) on = null; // coming down on a pillar: aim for the middle of it, not the far edge
    const safe = !on && y > p.y - 2.2 && g > KILL_GORGE + 1; let best = safe ? .8 : 1; // ground to land on: only a trunk or a pillar pointed at quite clearly counts then
    const rise = v.y * v.y / 2 / T.up, tu = v.y / T.up;
    for (const b of this.tops ||= this.W.shapes.filter(q => (q.type === 'box' && !q.run && !['stair', 'fill', 'post', 'altar'].includes(q.kind)) || (q.type === 'cap' && q.kind === 'bough') || q.climb)) {
      if ((on && b !== on) || (b === this.ref && this.blockT > 0) || (safe && !(b.climb && b.type === 'cyl') && !(b.kind === 'pillar' && b.y1 > p.y + .7))) continue; let qx, qz, top;
      if (b.type === 'box') { const c = (b.x - p.x) * hx + (b.z - p.z) * hz; if (c < -1 - b.hx - b.hz || c > 11 + b.hx + b.hz) continue; const far = clamp(s0 * (tu + .4), 2, 9), dx = p.x + hx * far - b.x, dz = p.z + hz * far - b.z, ix = Math.max(0, b.hx - 1), iz = Math.max(0, b.hz - 1), lx = clamp(dx * b.cos - dz * b.sin, -ix, ix), lz = clamp(dx * b.sin + dz * b.cos, -iz, iz); qx = b.x + lx * b.cos + lz * b.sin; qz = b.z - lx * b.sin + lz * b.cos; top = b.y1; }
      else if (b.type === 'cyl') { qx = b.x; qz = b.z; top = clamp(p.y + rise * .5, b.climb[0], b.climb[1] - 1); }
      else { const w = clamp(((p.x + hx * 5 - b.a.x) * b.dx + (p.z + hz * 5 - b.a.z) * b.dz) / b.len2, .04, .96); qx = b.a.x + b.dx * w; qz = b.a.z + b.dz * w; top = b.a.y + b.dy * w + b.r; }
      const ex = qx - p.x, ez = qz - p.z, D = Math.hypot(ex, ez), off = Math.acos(clamp((ex * hx + ez * hz) / (D || 1), -1, 1)), dy = top - p.y; if (D < 1.8 || D > 10 || off > (b.type === 'cyl' ? .4 : .28) || dy > rise - .1 || dy < -7) continue;
      const need = b.type === 'cyl' && D < 8 ? s0 : D / (tu + Math.sqrt(2 * (rise - dy) / T.down)), cost = off / (b.type === 'cyl' ? .4 : .28) * .6 + Math.abs(need / s0 - 1) * .7; if (need > Math.max(s0, T.airMax) * 1.22 || need < 3 || cost > best) continue; best = cost; this.aid = { x: qx, z: qz, y: top, cyl: b.type === 'cyl', r: b.r };
    }
  }
  /** Follow the bent path; a stick pointed clearly somewhere else, or let go, cancels it. */
  bend(dt) {
    const a = this.aid, v = this.v, ex = a.x - this.p.x, ez = a.z - this.p.z, D = Math.hypot(ex, ez), rise = Math.max(0, v.y) ** 2 / 2 / T.up, H = this.p.y + rise - a.y; if (!this.mag || H < 0 || D < .05 || (D > 1 && (ex * this.wish.x + ez * this.wish.z) / D < .8)) return this.aid = null;
    const t = Math.max(.04, Math.max(0, v.y) / T.up + (Math.sqrt(Math.min(0, v.y) ** 2 + 2 * T.down * H) + Math.min(0, v.y)) / T.down), s = a.cyl ? Math.max(this.speed, 7) : Math.min(D / t, 11.6), dx = ex / D * s - v.x, dz = ez / D * s - v.z, l = Math.hypot(dx, dz), k = Math.min(1, 26 * dt / (l || 1)); v.x += dx * k; v.z += dz * k; this.face(v.x, v.z, 9, dt); return true;
  }
  lowGap(dx, dz) {
    const s = this.speed; if (dx === undefined) { dx = this.v.x / s; dz = this.v.z / s; } for (let d = .5; d < .8 + s * .09; d += .3) { const x = this.p.x + dx * d, z = this.p.z + dz * d; if (!this.W.free(x, this.p.y + .75, z, T.r * .8, .8)) return this.W.free(x, this.p.y + .52, z, T.r * .9, .32); } return false;
  }
  /** Low things in the way: vault the thin ones, step up onto the thick ones. */
  obstacle() {
    const slow = this.speed < 1.2, sp = slow ? 1.2 : this.speed, dx = slow ? this.wish.x : this.v.x / sp, dz = slow ? this.wish.z : this.v.z / sp, reach = T.r + .22 + sp * .085; let best = null;
    for (const f of this.W.faces(this.p, reach, this.faceList)) {
      if (-(dx * f.nx + dz * f.nz) < .55 || f.dist < -.2) continue; const top = f.top - this.p.y; if (top < T.step + .04 || top > 2.35 || f.bottom - this.p.y > 1.2 || f.shape.kind === 'altar') continue; // a shelf overhead is not a step
      if (f.shape.climb && f.shape.type === 'cyl') continue; if (!best || f.dist < best.dist) best = f;
    }
    if (!best) return false;
    const top = best.top, rise = top - this.p.y, thru = best.depth / Math.max(.6, -(dx * best.nx + dz * best.nz));
    if (rise < 1.42 && thru < 1.9 && sp > 4.5) {
      const over = best.dist + thru + .75, ex = this.p.x + dx * over, ez = this.p.z + dz * over, g = this.W.support(ex, ez, this.p.y + .7);
      if (g.y > this.p.y - 6 && this.W.free(ex, Math.max(g.y, this.p.y - .6), ez, T.r, 1.2)) {
        const ey = Math.max(g.y, this.p.y - .55), dur = clamp(over / Math.max(sp, 7.2), .3, .48);
        this.trick('vault', 50); this.emit('vault', { shape: best.shape });
        this.vaultHand = V(this.p.x + dx * (best.dist + thru * .45), top, this.p.z + dz * (best.dist + thru * .45));
        this.set('vault', { path: { a: this.p.clone(), b: V(ex, ey, ez), top: top - .05, dur, sp: Math.max(sp, 7.6), dx, dz }, rise, side: Math.random() < .5 ? -1 : 1 }); return true;
      }
    }
    return this.tryMantle(best, true);
  }
  vault(dt) {
    const m = this.path, t = Math.min(1, this.t / m.dur); this.k = t;
    this.p.x = lerp(m.a.x, m.b.x, t); this.p.z = lerp(m.a.z, m.b.z, t);
    const hump = Math.sin(Math.PI * Math.min(1, t * 1.02)); this.p.y = lerp(m.a.y, m.b.y, ease(t)) + Math.max(0, m.top - lerp(m.a.y, m.b.y, .5) + .12) * hump;
    this.v.set(m.dx * m.sp, 0, m.dz * m.sp); this.face(m.dx, m.dz, 16, dt);
    if (t >= 1) { if (this.buf > 0) return this.doJump(); this.apex = this.p.y; const g = this.W.support(this.p.x, this.p.z, this.p.y + .3); this.set(this.p.y - g.y < .3 ? 'ground' : 'air', { jumped: false }); }
  }
  tryMantle(f, running) {
    const inset = f.shape.type === 'cap' ? f.shape.r + f.dist : f.dist + .42, x = this.p.x - f.nx * inset, z = this.p.z - f.nz * inset;
    if ((f.shape.nograb && Math.abs(f.nx) < .9) || !this.W.free(x, f.top + .02, z, T.r * .8, 1.3)) return false;
    const rise = f.top - this.p.y; if (rise > 1 && !this.W.free(this.p.x, this.p.y + 1.5, this.p.z, T.r * .5, Math.max(.2, rise - .3))) return false; // a floor in between
    const dur = running ? .2 + rise * .12 : .24 + Math.max(0, rise) * .14;
    const sp = running ? Math.max(this.speed * .9, 5) : 5.2; this.n.set(f.nx, 0, f.nz);
    this.trick(running ? 'step up' : 'mantle', 40); this.emit('mantle');
    this.edge = V(this.p.x - f.nx * f.dist, f.top, this.p.z - f.nz * f.dist);
    this.set('mantle', { path: { a: this.p.clone(), b: V(x, f.top, z), dur, sp, run: running }, rise }); this.v.set(0, 0, 0); return true;
  }
  mantle(dt) {
    const m = this.path, t = Math.min(1, this.t / m.dur); this.k = t; const uy = easeOut(clamp(t * 1.35, 0, 1)), ux = ease(clamp((t - .32) / .68, 0, 1));
    this.p.set(lerp(m.a.x, m.b.x, ux), lerp(m.a.y, m.b.y, uy) + Math.sin(ux * Math.PI) * .06, lerp(m.a.z, m.b.z, ux)); this.face(-this.n.x, -this.n.z, 16, dt);
    if (t >= 1) { this.p.copy(m.b); const go = this.mag ? m.sp : 0, wx = this.mag ? this.wish.x : 0, wz = this.mag ? this.wish.z : 0; this.v.set(wx * go, 0, wz * go); if (this.buf > 0) return this.doJump(); this.set('ground'); }
  }
  // --- slide --------------------------------------------------------------------------------------
  startSlide(auto) { this.sbuf = 0; const sp = this.speed, k = auto ? 1 : Math.max(sp + 1.6, 9.6) / sp; this.v.x *= k; this.v.z *= k; if (!auto) this.trick('slide', 40); this.emit('slide'); this.set('slide'); }
  slide(dt, inp) {
    let sp = this.speed; const v = this.v; this.W.slope(this.p.x, this.p.z, this.gn);
    const down = this.on ? 0 : (v.x * this.gn.x + v.z * this.gn.z) / (sp || 1); sp += (down * 26 - (this.t < .3 ? 1 : 7)) * dt;
    if (this.mag) { const a = Math.atan2(v.x, v.z), d = angleDelta(a, Math.atan2(this.wish.x, this.wish.z)), b = a + clamp(d, -1.9 * dt, 1.9 * dt); v.x = Math.sin(b); v.z = Math.cos(b); } else { v.x /= this.speed || 1; v.z /= this.speed || 1; }
    sp = clamp(sp, 0, 14); v.x *= sp; v.z *= sp; this.face(v.x, v.z, 14, dt);
    const ox = this.p.x, oz = this.p.z; this.p.x += v.x * dt; this.p.z += v.z * dt; this.cliff(ox, oz, T.step); this.walls.length = 0; this.W.resolve(this.p, T.r, .82, T.step * .7, this.walls);
    for (const c of this.walls) { const d = v.x * c.x + v.z * c.z; if (d < 0) { v.x -= c.x * d; v.z -= c.z * d; } }
    if (!this.stick(dt)) return;
    const head = this.W.free(this.p.x, this.p.y + .45, this.p.z, T.r * .9, T.h - .45);
    if (!head || (sp < 5 && this.speed > .1 && this.lowGap())) { if (this.speed < 5) { const k = 5 / (this.speed || 1); v.x = (this.speed ? v.x : this.fx()) * k; v.z = (this.speed ? v.z : this.fz()) * k; } return; }
    if (this.buf > 0) { this.trick('slide hop', 60); return this.doJump(1.04); }
    if (sp < 5 || (this.t > .38 && !inp.slideHeld)) this.set('ground');
  }
  // --- air ----------------------------------------------------------------------------------------
  air(dt, inp) { return this.airborne(dt, inp); }
  airborne(dt, inp) {
    const v = this.v, w = this.wish; this.coy -= dt; this.kickT += dt;
    if (this.buf > 0 && this.coy > 0) return this.doJump();
    this.wallT -= dt; if (this.buf > 0 && this.wallT > 0 && this.ref) return this.wallKick();
    if (this.jumped && !this.cut && !inp.jumpHeld && v.y > 3) { v.y *= .52; this.cut = true; }
    v.y -= (v.y > 0 ? T.up : T.down) * dt; v.y = Math.max(v.y, -30);
    this.glide -= dt; if (this.glide > 0 && this.mag && w.x * this.gx + w.z * this.gz < .1) this.glide = 0; // pulling away cancels the assist
    if (this.home) { if (this.glide > 0) { const ex = this.home.x - this.p.x, ez = this.home.z - this.p.z, D = Math.hypot(ex, ez) || 1; this.gx = ex / D; this.gz = ez / D; this.v.x = this.gx * this.homeV; this.v.z = this.gz * this.homeV; } else this.home = null; } // a trunk leap keeps steering at the trunk
    if (this.aid && this.lock <= 0 && this.bend(dt)); else if (this.mag && this.lock <= 0 && !(this.glide > 0)) {
      // steer towards the stick: feed speed along it, bleed off what is sideways. A fresh wall-kick keeps its sideways push.
      const al = v.x * w.x + v.z * w.z, goal = T.airMax * this.mag, add = al < goal ? Math.min(T.air * dt, goal - al) : 0, bleed = 1 - Math.exp(-(this.kickT < .95 ? .15 : 3.2) * dt);
      const px = v.x - w.x * al, pz = v.z - w.z * al; v.x += w.x * add - px * bleed; v.z += w.z * add - pz * bleed;
      if (al > goal && this.mag < .9) { const k = Math.exp(-2.2 * dt); v.x *= k; v.z *= k; } this.face(v.x, v.z, 9, dt);
    } else if (!this.mag && this.lock <= 0 && !(this.glide > 0) && !this.stunt) { const k = Math.exp(-1.6 * dt); v.x *= k; v.z *= k; } // stick let go: she lands a little shorter
    const ox = this.p.x, oy = this.p.y, oz = this.p.z; this.p.addScaledVector(v, dt); this.apex = Math.max(this.apex, this.p.y);
    if (v.y < 0) { const g = this.W.support(this.p.x, this.p.z, oy + .12); if (g.shape && this.p.y < g.y) this.p.y = g.y; } // a fast fall must not end a step inside the thing it lands on, or she is shoved out of its side
    this.cliff(ox, oz, .3); this.p.y = Math.max(this.p.y, Math.min(this.W.height(this.p.x, this.p.z), this.p.y + .3)); // jumping up a bank follows the bank
    this.walls.length = 0; const c = { hit: false }; if (this.low && this.W.free(this.p.x, this.p.y, this.p.z, T.r, T.h)) this.low = false; // slid off an edge with something overhead: stay small until there is room
    this.W.resolve(this.p, T.r, this.low ? .82 : T.h, .1, this.walls, c); if (c.hit && v.y > 0) v.y = 0; if (this.walls.length) this.cliff(ox, oz, .5);

    if (this.trySwing()) return; if (this.tryZip()) return;
    if (v.y < 3 && this.t > .08) for (const s of this.boughs ||= this.W.shapes.filter(q => q.type === 'cap' && q.kind === 'bough')) { // a near miss drifts onto the bough
      const u = ((this.p.x - s.a.x) * s.dx + (this.p.z - s.a.z) * s.dz) / s.len2; if (u < -.03 || u > 1) continue; const y = this.p.y - (s.a.y + s.dy * u + s.r), side = ((this.p.x - s.a.x) * s.dz - (this.p.z - s.a.z) * s.dx) / s.lxz; if (y < -.1 || y > 3.6 || Math.abs(side) > 1.7) continue;
      const k = clamp(side, -4.2 * dt, 4.2 * dt); this.p.x -= s.dz / s.lxz * k; this.p.z += s.dx / s.lxz * k; }
    for (const f of this.W.faces(this.p, T.r + .06, this.faceList)) if (f.shape.run && f.half - Math.abs(f.along) < 1 && v.x * f.nx + v.z * f.nz < -1) { // clip the end of a mural and you slip round it, not down it
      const k = Math.sign(f.along) * 7 * dt; this.p.x += f.nz * k * (f.face < 2 ? -1 : 1); this.p.z += -f.nx * k * (f.face < 2 ? -1 : 1); this.walls.length = 0; }
    if (this.mag && this.kickT > .4 && v.y < 6) for (const f of this.W.faces(this.p, 1.7, this.faceList)) if (f.shape.run && f.dist > T.r + .1 && !(f.shape === this.block && this.blockT > 0) && f.half - Math.abs(f.along) > .8 && this.p.y + 1.8 < f.top && Math.abs(w.x * f.nz - w.z * f.nx) > .7 && w.x * f.nx + w.z * f.nz < .25) { const k = Math.min(3.4 * dt, f.dist - T.r); this.p.x -= f.nx * k; this.p.z -= f.nz * k; } // jumping alongside a mural drifts onto it
    const cling = this.airWalls(dt, inp); if (this.state !== 'air') return;
    for (const q of this.walls) { const d = v.x * q.x + v.z * q.z; if (d < 0) { v.x -= q.x * d; v.z -= q.z * d; } }
    this.cling = cling; if (this.stunt) this.stunt.t += dt; this.airTrick(inp); if (cling && v.y < -3.2) v.y = damp(v.y, -3.2, 14, dt);

    const g = this.W.support(this.p.x, this.p.z, Math.max(oy, this.p.y) + .12);
    if (v.y <= 0 && this.p.y <= g.y + .02 && (g.shape || this.W.slope(this.p.x, this.p.z, this.gn).y > STEEP || this.p.y > oy - .01)) this.land(g); // wedged against a cliff counts as standing
  }
  land(g) {
    const drop = this.apex - g.y, hit = -this.v.y, stun = this.stun; this.p.y = g.y; this.v.y = 0; this.on = g.shape; this.set('ground', { skid: 0, crouch: false }); this.stick(1 / 120); this.emit('land', { hit, drop });
    if (stun) { this.stun = false; this.hard = .55; this.v.x *= .35; this.v.z *= .35; this.emit('hard'); return; }
    if (this.buf > 0) return; if (!this.mag && drop < T.rollDrop) { this.v.x *= .6; this.v.z *= .6; } // no stick on touching down: she plants it
    const st = this.lastStunt, dive = st?.kind === 'dive' && this.speed > 3.5, short = st && st.kind === 'front' && st.t < st.T * .72 && this.speed > 2; // out of a dive, or caught short of a full turn, she rolls
    if (dive || short || (drop > T.rollDrop && this.speed > 4.2 && this.mag)) { this.roll = .52; this.rollKind = dive ? 'dive' : st ? 'flip' : 'roll'; this.trick(dive ? 'dive roll' : 'roll', dive ? 80 : 60); this.emit('roll'); const k = this.speed > 3 ? Math.max(this.speed, 8.2) / this.speed : 1; this.v.x *= k; this.v.z *= k; }
    else if (drop > 5) { this.hard = .38; this.emit('hard'); }
    this.squash = clamp(hit / 22, 0, 1);
  }
  /** Ledges, climbables, wall-runs and wall-kicks, in that order. */
  airWalls(dt, inp) {
    const v = this.v, w = this.wish, sp = this.speed, faces = this.W.faces(this.p, 1.0, this.faceList); let cling = false;
    const hx = this.mag ? w.x : this.fx(), hz = this.mag ? w.z : this.fz();
    let ledge = null, wall = null, climb = null, best = 0;
    for (const f of faces) {
      const into = -(hx * f.nx + hz * f.nz), near = f.dist < T.r + .3, up = f.top - this.p.y; if (f.shape === this.block && this.blockT > 0) continue;
      if (f.shape.climb && near && (into > .25 || f.shape === this.home) && this.p.y + 1 > f.shape.climb[0] && this.p.y + .4 < f.shape.climb[1]) climb = f;
      if (!f.shape.nograb && f.shape.type !== 'cyl' && into > .3 && f.dist < T.r + .34 && v.y < 6.5 && up > .15 && up < T.reach + .48 && Math.abs(f.along) <= f.half + .1) { if (!ledge || f.dist < ledge.dist) ledge = f; }
      if (near && this.p.y + .9 < f.top && this.p.y + .9 > f.bottom && f.face !== -2 && (!wall || f.dist - .3 * into < best)) { wall = f; best = f.dist - .3 * into; } // at a corner, the side she is pushing at
    }
    if (ledge) {
      const up = ledge.top - this.p.y;
      if (up < 1.42 && this.mag && this.tryMantle(ledge, false)) return;
      if (up > T.reach - .4 && v.y < 5) { if (this.grabLedge(ledge)) return; }
    }
    if (climb) return this.startClimb(climb);
    if (!wall) return false;
    const inW = -(v.x * wall.nx + v.z * wall.nz), tx = v.x + wall.nx * inW, tz = v.z + wall.nz * inW, ts = Math.hypot(tx, tz), wantIn = -(hx * wall.nx + hz * wall.nz);
    const low = this.p.y - this.W.support(this.p.x, this.p.z, this.p.y + .1).y;
    if (this.mag && wall.shape.type === 'box' && wall.half > 3.3 && ts > 4.6 && low > .35 && wantIn > -.25 && (w.x * tx + w.z * tz) / ts > .45 && v.y > (wall.shape.run ? -15 : -9) && wall.top - this.p.y > 1.8) {
      this.n.set(wall.nx, 0, wall.nz); const s = Math.max(ts, 8.8) / ts; v.x = tx * s; v.z = tz * s; v.y = clamp(v.y * .35 + 2.4, 2, 4.2); this.trick('wall-run', 80); this.emit('wallrun');
      this.ref = wall.shape; this.side = Math.sign(v.x * wall.nz - v.z * wall.nx) || 1; return this.set('wallrun', { runMax: wall.shape.run ? 1.7 : 1.05 });
    }
    // an eager second press with the edge about to come into reach: let her grab it rather than kick away
    if (this.buf > 0 && !this.kicks && !wall.shape.nograb && wall.shape.type !== 'cyl' && wantIn > .5 && wall.top - this.p.y - Math.max(0, v.y) ** 2 / (2 * T.up) < T.reach + .3) { this.buf = 0; return cling; }
    if (this.buf > 0 && low > .3 && !(this.kickT < .3 && wall.nx * this.n.x + wall.nz * this.n.z > .7)) { // mashing does not walk her up a single wall
      this.buf = 0; const out = 6.9; v.set(wall.nx * out + tx * .55, 9.3, wall.nz * out + tz * .55); this.block = null; this.n.set(wall.nx, 0, wall.nz); this.across(out); this.plantKick(); return false;
    }
    if (wantIn > .4 && this.mag) { cling = true; this.n.set(wall.nx, 0, wall.nz); }
    return cling;
  }
  wallrun(dt, inp) {
    const v = this.v, s = this.ref, n = this.n; v.y -= (this.t < .55 ? 4.2 : s.run ? 6 : 9.5) * dt; this.p.addScaledVector(v, dt);
    const f = this.W.faces(this.p, .9, this.faceList).find(q => q.shape === s && q.nx * n.x + q.nz * n.z > .9);
    if (f) { const pull = f.dist - T.r - .02; this.p.x -= f.nx * pull * Math.min(1, 14 * dt); this.p.z -= f.nz * pull * Math.min(1, 14 * dt); }
    this.face(v.x, v.z, 18, dt); this.apex = Math.max(this.apex, this.p.y);
    const leave = () => { this.block = s; this.blockT = .45; this.apex = this.p.y; this.lock = .12; };
    if (this.buf > 0) { if (this.t > .14) { leave(); return this.wallKick(); } this.buf = 0; v.y = Math.max(v.y, 4.2); } // a press on first contact climbs the wall instead of throwing you off
    const spent = !f || this.t > this.runMax || v.y < -4.5; if (spent) this.wallT = .22; // a kick just past the end of the wall still counts
    if (!f || this.t > this.runMax || v.y < -4.5 || !this.mag || this.wish.x * v.x + this.wish.z * v.z < 0) { leave(); this.jumped = false; this.set('air'); return; }
    this.walls.length = 0; this.W.resolve(this.p, T.r, T.h, .1, this.walls); if (this.walls.some(q => q.x * v.x + q.z * v.z < -4)) { leave(); this.set('air'); return; }
    const g = this.W.support(this.p.x, this.p.z, this.p.y + .1); if (v.y < 0 && this.p.y <= g.y + .02) this.land(g);
  }
  /** Off a wall-run. When another mural faces this one, push hard enough to reach it. */
  wallKick() {
    const n = this.n, v = this.v; let out = 6.6; this.wallT = 0;
    for (const s of this.W.shapes) if (s.run && s !== this.ref) { const D = Math.abs((s.x - this.p.x) * n.x + (s.z - this.p.z) * n.z) - s.hx, fwd = Math.max(0, Math.abs(s.z - this.p.z) - s.hz); if (D > 1 && D < 8 && fwd < 9) out = clamp(D / .62, 6.6, 9.4); }
    this.buf = 0; v.set(n.x * out + v.x * .86, 9.6, n.z * out + v.z * .86); this.block = this.ref; this.blockT = .5; this.plantKick();
  }
  /** Kicking between two facing walls: go straight across and keep clear of their ends, unless the stick asks to leave. */
  across(out) {
    const n = this.n, p = this.p, tx = -n.z, tz = n.x, q = V(); for (let d = 1.2; d < 4.6; d += .5) { q.set(p.x + n.x * d, p.y + .6, p.z + n.z * d); const f = this.W.faces(q, .5, []).find(f => f.nx * n.x + f.nz * n.z < -.9 && f.shape.type === 'box' && f.top > p.y + 1.6 && f.bottom < p.y + 1); if (!f) continue;
      const s = f.shape, c = (s.x - p.x) * tx + (s.z - p.z) * tz, h = Math.max(0, f.half - 1), k = clamp(clamp(0, c - h, c + h) / (d / out + .1), -4, 4), push = this.mag * (this.wish.x * tx + this.wish.z * tz); if (Math.abs(push) > .8) return; const v = this.v.x * n.x + this.v.z * n.z; this.v.x = n.x * v + tx * k; this.v.z = n.z * v + tz * k; return; }
  }
  /** Both boots on the wall for a beat, then out. The velocity is already decided; this only sells it. */
  plantKick() { this.kv = this.v.clone(); this.v.set(0, 0, 0); this.wf = (this.kv.x * this.n.x + this.kv.z * this.n.z) > .86 * Math.hypot(this.kv.x, this.kv.z) && this.openAhead(); this.kicks++; this.yaw = Math.atan2(this.kv.x, this.kv.z); this.set('plant'); this.emit('kick', { n: this.n.clone() }); this.trick('wall-kick', 70); }
  openAhead() { for (let d = 1; d < 6.5; d += .7) if (!this.W.free(this.p.x + this.n.x * d, this.p.y + 1, this.p.z + this.n.z * d, .3, .4)) return false; return true; }
  plant() { if (this.t < .09) return; this.v.copy(this.kv); this.apex = this.p.y; this.jumped = false; this.kickT = 0; this.lock = .12; this.lead = !this.lead; this.set('air'); if (this.wf) { this.lock = .34; this.doStunt('wall'); } }
  // --- hang ---------------------------------------------------------------------------------------
  grabLedge(f) {
    const x = this.p.x - f.nx * (f.dist - T.r - .06), z = this.p.z - f.nz * (f.dist - T.r - .06), y = f.top - T.reach + .04;
    if (this.W.height(x, z) > y - .1 || !this.W.free(x, y + .1, z, T.r * .5, 1.5)) return false;
    this.n.set(f.nx, 0, f.nz); this.ref = f.shape; this.swingIn = clamp(-(this.v.x * f.nx + this.v.z * f.nz) / 9, 0, 1); this.p.set(x, y, z); this.v.set(0, 0, 0); this.apex = y;
    this.emit('grab', { soft: false }); this.trick('ledge grab', 40); this.sv = 0; this.set('hang'); this.yaw = this.yaw + angleDelta(this.yaw, Math.atan2(-f.nx, -f.nz)); return true;
  }
  hang(dt, inp) {
    const f = this.W.faces(this.p, .9, this.faceList).find(q => q.shape === this.ref && q.nx * this.n.x + q.nz * this.n.z > .8); if (!f) return this.drop();
    this.face(-this.n.x, -this.n.z, 20, dt); const tx = -this.n.z, tz = this.n.x, side = this.mag ? this.wish.x * tx + this.wish.z * tz : 0, into = this.mag ? -(this.wish.x * this.n.x + this.wish.z * this.n.z) : 0;
    if (this.t < .1) return;
    if (inp.slidePressed) return this.drop(); if (this.mag && into < .5 && this.p.y - this.W.support(this.p.x, this.p.z, this.p.y + .2).y < .5) return this.drop(); // shimmied to where she can stand
    if (this.buf > 0) { if (into < -.35 || (Math.abs(side) > .75 && Math.abs(f.along) > f.half - .7)) return this.leap(into < -.35 ? this.n : this.wish); if (this.tryMantle(f, false)) return; return this.leap(this.n); }
    if (into > .55 && this.t > .16 && this.tryMantle(f, false)) return;
    this.sv = damp(this.sv, Math.abs(side) > .35 ? Math.sign(side) * 2.7 : 0, 12, dt);
    const nx = this.p.x + tx * this.sv * dt, nz = this.p.z + tz * this.sv * dt; const o = V(nx, this.p.y, nz), g = this.W.faces(o, .9, []).filter(q => Math.abs(q.along) < q.half + .04 && q.nx * this.n.x + q.nz * this.n.z > .9 && Math.abs(q.top - f.top) < .3).sort((a, b) => a.dist - b.dist)[0];
    if (g && this.W.free(nx, this.p.y + .1, nz, T.r * .6, 1.5)) { const k = Math.min(1, 16 * dt), q = g.dist - T.r - .06; this.p.x = nx - g.nx * q * k; this.p.z = nz - g.nz * q * k; this.p.y = damp(this.p.y, g.top - T.reach + .04, 14, dt); this.ref = g.shape; } else this.sv = 0;
    this.phase += this.sv * dt;
  }
  drop() { this.sbuf = 0; this.block = this.ref; this.blockT = .4; this.v.set(this.n.x * 1.2, 0, this.n.z * 1.2); this.jumped = false; this.apex = this.p.y; this.set('air'); }
  leap(d) { this.block = this.ref; this.blockT = .3; this.buf = 0; const l = Math.hypot(d.x, d.z) || 1; this.v.set(d.x / l * 7.8, 9.2, d.z / l * 7.8); this.yaw = Math.atan2(d.x, d.z); this.apex = this.p.y; this.jumped = false; this.lock = .14; this.kicks = 0; this.set('air'); this.emit('jump'); this.trick('leap', 60);
    let b = null, bd = 9; for (const s of this.W.shapes) if (s.type === 'cyl' && s.climb && s !== this.ref) { const ex = s.x - this.p.x, ez = s.z - this.p.z, D = Math.hypot(ex, ez); if (D < bd && ((ex * d.x + ez * d.z) / l / D > .5 || (this.mag && (ex * this.wish.x + ez * this.wish.z) / D > .6)) && this.p.y + 2.4 > s.climb[0]) { bd = D; b = { s, ex: ex / D, ez: ez / D, h: clamp((D - s.r - .4) / .5, 5.5, 10.5) }; } }
    if (b) { this.v.set(b.ex * b.h, 8.8, b.ez * b.h); this.yaw = Math.atan2(b.ex, b.ez); this.glide = .95; this.gx = b.ex; this.gz = b.ez; this.home = b.s; this.homeV = b.h; }
  }
  // --- climb --------------------------------------------------------------------------------------
  tryClimb(reach) {
    for (const f of this.W.faces(this.p, T.r + .2, this.faceList)) if (f.shape.climb && -(this.wish.x * f.nx + this.wish.z * f.nz) > .6 && this.p.y + 1 > f.shape.climb[0] && this.p.y < f.shape.climb[1] - 1) { this.p.y += .3; this.startClimb(f); return true; }
    return false;
  }
  startClimb(f) {
    this.n.set(f.nx, 0, f.nz); this.ref = f.shape; this.cv = V(0, clamp(this.v.y * .4, -1, 3.4), 0); this.v.set(0, 0, 0); this.apex = this.p.y; this.lunge = this.push = 0; this.flip = 1; this.home = null; this.climbFace = f.face; this.emit('grab', { soft: true }); this.trick('climb', 40); this.set('climb');
  }
  climb(dt, inp) {
    const s = this.ref, n = this.n, cyl = s.type === 'cyl'; const tx = -n.z, tz = n.x;
    const up = inp.my; // on a trunk the stick means the trunk, not the camera
    // ...but right is right on the screen: seen from the front, her left. Decided when the push starts, so going round the trunk never turns back on itself
    const push = Math.abs(inp.mx) < .3 ? 0 : Math.sign(inp.mx); if (push && push !== this.push) { const l = inp.mx * inp.mx + inp.my * inp.my, cx = (inp.wx * inp.my + inp.wz * inp.mx) / l, cz = (inp.wz * inp.my - inp.wx * inp.mx) / l; this.flip = cx * n.x + cz * n.z > .2 ? -1 : 1; } this.push = push;
    const side = inp.mx * this.flip;
    this.lunge -= dt; const boost = this.lunge > 0 ? 2.15 : 1;
    this.cv.y = damp(this.cv.y, up * T.climb * boost * (1 + this.flow * .3), 13, dt); this.cv.x = damp(this.cv.x, side * T.climbSide, 12, dt);
    if (this.buf > 0 && this.t > .08) {
      this.buf = 0;
      if (up > .5 && Math.abs(side) < .6) { if (this.lunge < -.14) { this.lunge = .3; this.cv.y = 9; this.emit('lunge'); } }
      else { const wx = this.wish.x, wz = this.wish.z, out = wx * n.x + wz * n.z; const d = this.mag && (Math.abs(side) > .4 || up < -.3) ? { x: wx + n.x * (out < .4 ? .8 : .2), z: wz + n.z * (out < .4 ? .8 : .2) } : n; return this.leap(d); }
    }
    if (inp.slidePressed) return this.drop();
    this.p.y += this.cv.y * dt; const lo = s.climb[0], hi = s.climb[1];
    if (cyl) {
      const a = Math.atan2(n.x, n.z) + this.cv.x / (s.r + .4) * dt; n.set(Math.sin(a), 0, Math.cos(a)); const R = s.r + T.r + .06; this.p.x = damp(this.p.x, s.x + n.x * R, 18, dt); this.p.z = damp(this.p.z, s.z + n.z * R, 18, dt);
      if (this.p.y > hi - 1 && s.exit) { if (up > .2) { const e = s.exit, A = Math.PI + e.a * -1; this.trick('mantle', 40); this.emit('mantle'); return this.set('exit', { path: { a0: a, a1: a + angleDelta(a, A), r0: R, r1: e.r, y0: this.p.y, y1: e.y, s, dur: .62 } }); } this.p.y = hi - 1; }
    } else {
      this.p.x -= tx * this.cv.x * dt; this.p.z -= tz * this.cv.x * dt;
      const f = this.W.faces(this.p, .9, this.faceList).find(q => q.shape === s && q.face === this.climbFace); if (!f) return this.drop();
      const over = Math.abs(f.along) - (f.half - .35); if (over > 0) { this.p.x += tx * this.cv.x * dt; this.p.z += tz * this.cv.x * dt; this.cv.x = 0; }
      this.p.x -= n.x * (f.dist - T.r - .06); this.p.z -= n.z * (f.dist - T.r - .06);
      if (f.top - this.p.y < 1.7 && up > .2) { if (this.tryMantle(f, false)) return; }
      if (this.p.y > f.top - 1.4) this.p.y = damp(this.p.y, f.top - 1.4, 12, dt);
    }
    this.p.y = Math.max(this.p.y, this.W.height(this.p.x, this.p.z)); this.yaw += angleDelta(this.yaw, Math.atan2(-n.x, -n.z)) * (1 - Math.exp(-20 * dt)); this.phase += (Math.abs(this.cv.y) + Math.abs(this.cv.x) * .8) * dt;
    const g = this.W.support(this.p.x, this.p.z, this.p.y + .3); if (this.p.y < g.y + .05 && this.cv.y < 0) { this.p.y = g.y; this.set('ground'); }
  }
  /** Swing round a trunk onto its bough. */
  exit(dt) {
    const m = this.path, t = Math.min(1, this.t / m.dur); this.k = t; const a = lerp(m.a0, m.a1, ease(t)), r = lerp(m.r0, m.r1, ease(clamp(t * 1.2 - .2, 0, 1))), y = lerp(m.y0, m.y1, easeOut(clamp(t * 1.25, 0, 1))) + Math.sin(t * Math.PI) * .25;
    const ox = this.p.x, oz = this.p.z; this.p.set(m.s.x + Math.sin(a) * r, y, m.s.z + Math.cos(a) * r); this.face(this.p.x - ox, this.p.z - oz, 12, dt); this.n.set(Math.sin(a), 0, Math.cos(a));
    if (t >= 1) { this.v.set(this.wish.x * 5 * this.mag, 0, this.wish.z * 5 * this.mag); this.apex = this.p.y; this.set('ground'); if (this.buf > 0) this.doJump(); }
  }
  // --- swing --------------------------------------------------------------------------------------
  trySwing() {
    if (this.v.y > 7.5) return false; const h = V(this.p.x, this.p.y + T.reach, this.p.z);
    for (const s of this.W.swings) {
      if (s === this.block && this.blockT > 0) continue; let q, L;
      if (s.kind === 'bar') { if (Math.abs(h.z - s.a.z) > 1.15 || Math.abs(h.y - s.a.y) > 1.05 || h.x < s.a.x + .3 || h.x > s.b.x - .3) continue; q = V(h.x, s.a.y, s.a.z); L = s.len; }
      else { if (Math.hypot(h.x - s.a.x, h.z - s.a.z) > 1.8 || h.y < s.a.y - s.len - .7 || h.y > s.a.y - 2) continue; L = clamp(s.a.y - h.y, s.len * .55, s.len * .93); q = s.a; }
      this.pivot = q.clone(); this.sw = s; this.ref = s; this.slen = this.hold = L; if (s.kind === 'vine') this.slen = clamp(s.a.y - h.y, 2, s.len); /* caught high or low: her hands slide to where she can hold */ this.queue = false;
      let dx = this.speed > 1 ? this.v.x : this.fx(), dz = this.speed > 1 ? this.v.z : this.fz(); if (s.kind === 'bar') { dx = 0; dz = Math.sign(dz) || -1; } const l = Math.hypot(dx, dz); this.sd = V(dx / l, 0, dz / l);
      // reduce to a pendulum in the plane of travel; small sideways offset decays
      const off = s.kind === 'bar' ? (h.z - s.a.z) * this.sd.z : (h.x - s.a.x) * this.sd.x + (h.z - s.a.z) * this.sd.z; this.lat = s.kind === 'bar' ? 0 : -(h.x - s.a.x) * this.sd.z + (h.z - s.a.z) * this.sd.x;
      this.th = s.kind === 'bar' ? Math.min(-.8, clamp(off / 1.2, -1, .9)) : Math.asin(clamp(off / L, -.6, .6)); const sp = Math.max(this.speed, 7);
      this.om = s.kind === 'bar' ? clamp(sp / 1.6, 4.6, 6.2) : sp / L * 1.15; this.emit('grab', { soft: true }); this.trick(s.kind === 'bar' ? 'bar swing' : 'vine swing', 80); this.set('swing'); this.swings = 0; this.slip = this.p.clone(); this.swingPose(0); this.slip.sub(this.p); this.p.add(this.slip); return true;
    }
    return false;
  }
  swingPose(dt) {
    const s = this.sw, d = this.sd, bar = s.kind === 'bar', sn = Math.sin(this.th), cs = Math.cos(this.th); this.lat = damp(this.lat, 0, 2.2, dt);
    const len = bar ? 0 : this.slen, sx = -d.z * this.lat, sz = d.x * this.lat;
    const hx = this.pivot.x + d.x * sn * len + sx, hy = this.pivot.y - cs * len, hz = this.pivot.z + d.z * sn * len + sz; this.hand = V(hx, hy, hz);
    const k = bar ? 1 : .8 + .35 * Math.abs(sn); this.up.set(-d.x * sn * k, cs, -d.z * sn * k).normalize(); this.p.set(hx, hy, hz).addScaledVector(this.up, -T.reach); if (dt) this.p.addScaledVector(this.slip, Math.exp(-16 * this.t)); // the body catches up with the hands
  }
  swing(dt, inp) {
    const s = this.sw, bar = s.kind === 'bar'; if (this.queue && !(this.om > 0 && this.th > 0)) dt *= 1.9; // asked to let go on the way back: the swing hurries round to where she can
    const d = this.sd, L = bar ? 1.3 : this.slen, g = bar ? 15.5 : 24; const push = this.mag ? this.wish.x * d.x + this.wish.z * d.z : 0;
    this.om += -(g / L) * Math.sin(this.th) * dt; const dir = Math.sign(this.om) || 1; const amp = bar ? 1.38 : .82;
    if (Math.abs(this.th) < amp * .8 && Math.abs(push) > .2) this.om += dir * (bar ? 6 : .55) * dt;
    { const e = 2 * g / L * (Math.cos(this.th) - Math.cos(amp)); if (e <= 0) { this.th = Math.sign(this.th) * Math.min(Math.abs(this.th), amp); if (this.om * this.th > 0) this.om = 0; } else this.om = clamp(this.om, -Math.sqrt(e), Math.sqrt(e)); } if (!push) this.om *= 1 - .35 * dt;
    if (Math.sign(this.om) !== this.lastDir) { this.lastDir = Math.sign(this.om); this.emit('swoosh'); }
    this.th += this.om * dt; this.slen = damp(this.slen, this.hold, 9, dt); this.swingPose(dt); this.face(d.x, d.z, 12, dt);
    this.v.set(d.x * Math.cos(this.th) * this.om * L, Math.sin(this.th) * this.om * L, d.z * Math.cos(this.th) * this.om * L);
    // let go: a press is held until the swing is moving forwards and up, so a slightly early press still launches well
    if (!bar && push < -.6 && Math.abs(this.om) < .4) { d.multiplyScalar(-1); this.th *= -1; this.om *= -1; this.lat *= -1; }
    if (this.buf > 0) { this.queue = true; this.buf = 0; }
    if (this.queue && this.t > (bar ? .4 : .22) && ((this.om > 0 && this.th > (bar ? .5 : .22)) || (this.om > -.5 && this.th > .4))) return this.launch(bar); // a touch late, just past the top, still goes
    if (inp.slidePressed) { this.sbuf = 0; this.up.set(0, 1, 0); this.block = s; this.blockT = .5; this.jumped = false; this.apex = this.p.y; this.v.multiplyScalar(.6); this.set('air'); }
  }
  launch(bar) {
    const d = this.sd, h = clamp(Math.abs(this.om) * (bar ? 3 : this.slen) * Math.cos(this.th) * 1.02, 8.8, 12.5), hand = this.hand, y = hand.y - T.reach + (bar ? .35 : .2);
    this.home = null; this.block = this.sw; this.blockT = .6; let dx = d.x, dz = d.z; if (this.mag) { dx = d.x * .6 + this.wish.x * .4; dz = d.z * .6 + this.wish.z * .4; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    this.p.set(hand.x + d.x * .3, Math.max(y, this.p.y), hand.z + d.z * .3); this.v.set(dx * h, bar ? 8.8 : 8.6, dz * h); this.up.set(0, 1, 0); this.apex = this.p.y; this.jumped = false; this.lock = .1; this.lead = !this.lead; this.set('air'); this.emit('launch'); this.trick('launch', 60); this.assist(); if (bar || this.flow > .5) this.doStunt('front', this.glide > 0 ? this.glide * .9 : undefined);
  }
  /** Bend a launch so it reaches the next bar or vine, when one is roughly where the player is heading. */
  assist() {
    const v = this.v, sp = this.speed, dx = v.x / sp, dz = v.z / sp, hy = this.p.y + T.reach; let best = null, bs = 1e9;
    for (const s of this.W.swings) {
      if (s === this.sw) continue; const q = s.kind === 'bar' ? V(clamp(this.p.x + dx * 6, s.a.x + .7, s.b.x - .7), s.a.y, s.a.z) : V(s.a.x, s.a.y - s.len * .74, s.a.z), ex = q.x - this.p.x, ez = q.z - this.p.z, D = Math.hypot(ex, ez); if (D < 3 || D > 15 || (ex * dx + ez * dz) / D < (this.mag && (ex * this.wish.x + ez * this.wish.z) / D > .84 ? .6 : .84)) continue; if (D < bs) { bs = D; best = { q, ex: ex / D, ez: ez / D, D, slack: s.kind === 'bar' ? 0 : s.len * .2 }; }
    }
    if (!best) return this.aim(); let win = null, err = 1e9;
    for (let h = sp * .84; h <= sp * 1.45; h += .3) for (let u = 7.2; u <= 11.2; u += .3) { const t = best.D / h, tu = u / T.up, y = t < tu ? u * t - T.up * t * t / 2 : u * tu / 2 - T.down * (t - tu) * (t - tu) / 2, miss = Math.abs(hy + y - best.q.y), e = Math.max(0, miss - best.slack) + miss * .05 + Math.abs(h - sp) * .04 + Math.abs(u - v.y) * .05; if (e < err) { err = e; win = { h, u, t }; } }
    if (err > 1) return; v.set(best.ex * win.h, win.u, best.ez * win.h); this.glide = win.t + .08; this.gx = best.ex; this.gz = best.ez;
  }
  // --- zipline ------------------------------------------------------------------------------------
  zipPoint(z, s, out = V()) { out.lerpVectors(z.a, z.b, s); out.y -= Math.sin(s * Math.PI) * z.sag; return out; }
  tryZip() {
    for (const z of this.W.zips) {
      if (z.locked || (z === this.block && this.blockT > 0)) continue; const h = V(this.p.x, this.p.y + T.reach, this.p.z), d = z.b.clone().sub(z.a), s = clamp(h.clone().sub(z.a).dot(d) / d.lengthSq(), 0, .96); if (this.zipPoint(z, s).distanceTo(h) > 1.35) continue;
      this.zip_ = z; this.ref = z; this.zs = s; this.zlen = d.length(); this.zv = Math.max(6, this.speed); this.zipped = true; this.emit('zip'); this.trick('zipline', 120); this.set('zip'); this.slip = this.p.clone(); this.zip(0, {}); this.slip.sub(this.p); this.p.add(this.slip); return true;
    } return false;
  }
  zip(dt, inp) {
    const z = this.zip_; this.zv = Math.min(27, this.zv + 9.5 * dt); this.zs += this.zv / this.zlen * dt; const a = this.zipPoint(z, this.zs), b = this.zipPoint(z, Math.min(1, this.zs + .01)), d = b.sub(a).normalize();
    this.hand = a.clone(); const lag = clamp(this.zv * .012, 0, .32) + Math.sin(this.t * 2.6) * .05, h = Math.hypot(d.x, d.z); this.up.set(d.x / h * lag, 1, d.z / h * lag).normalize(); this.p.copy(a).addScaledVector(this.up, -T.reach); if (dt) this.p.addScaledVector(this.slip, Math.exp(-16 * this.t)); this.face(d.x, d.z, 12, dt); this.v.copy(d).multiplyScalar(this.zv);
    const end = this.zs > .985; if (this.t < .4) this.buf = 0; if (this.buf > 0 || end) { this.buf = 0; this.block = z; this.blockT = 1; const k = end ? .34 : .6; this.v.set(this.v.x * k, end ? 3 : 7, this.v.z * k); this.up.set(0, 1, 0); this.apex = this.p.y; this.jumped = false; this.set('air'); this.emit('launch'); }
  }
}
