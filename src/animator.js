// Turns controller state into poses. Two layers:
// contact moves (ledges, climbing, swinging, landing) are functions that fill a pose vector for the IK rig;
// flips, vaults, rolls, slides and the sprint are recorded motion, fitted to the time and space the game gives them.
// Either way, a change of move keeps the pose on screen and lets it fade, so nothing pops.
import * as THREE from 'three';
import { Rig, I } from './rig.js';
import { clamp, lerp, smooth, damp, angleDelta } from './collide.js';
const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2, S = Math.sin, C = Math.cos;
const saw = x => x - Math.floor(x), ease = t => t * t * (3 - 2 * t);
/** Key-framed scalar: k = [t0,v0,t1,v1,...], smooth between keys, loops when asked. */
const key = (t, k) => { if (t <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (t <= k[i]) return lerp(k[i - 1], k[i + 1], ease((t - k[i - 2]) / (k[i] - k[i - 2]))); return k[k.length - 1]; };

/** Recorded moves. f: frames [first, last, tail end]; tail: how the end plays on; hands: [side, from, to] in 0..1, planted on what she vaults. */
const MV = {
  kong: { clip: 'kong', f: [4, 21, 27], fade: .07, hands: [['L', .28, .74], ['R', .28, .74]], top: .52 }, lazy: { clip: 'lazy', f: [9, 24, 31], fade: .07, hands: [['R', .16, .72]], top: .52 }, hurdle: { clip: 'hurdle', f: [3, 16, 22], fade: .07, hands: [], top: .62 },
  front: { clip: 'fliproll', f: [34, 58, 60], fade: .10 }, back: { clip: 'back', f: [20, 42, 46], fade: .10 }, wall: { clip: 'wallflip', f: [19, 41, 45], fade: .05 }, dive: { clip: 'dive', f: [19, 34, 36], fade: .10 },
  roll: { clip: 'roll', f: [10, 32, 36], fade: .07, dur: .60 }, rolldive: { clip: 'dive', f: [35, 60, 64], fade: .07, dur: .74 }, rollflip: { clip: 'fliproll', f: [61, 88, 92], fade: .09, dur: .74 }, slide: { clip: 'slide', f: [6, 14.6, 16.6], fade: .09, dur: .26 }, slideout: { clip: 'slide', f: [36, 46, 50], fade: .10, dur: .24 },
};
export class Animator {
  constructor(rig, world) {
    this.rig = rig; this.W = world; this.P = new Float32Array(I.N); this.out = new Float32Array(I.N); this.off = new Float32Array(I.N); this.T = 1; this.dur = .2; this.clip = ''; this.phase = 0; this.time = 0; this.spin = 0; this.lean = 0; this.pos = new V3(); this.shift = new V3(); this.last = new V3(); this.q = new THREE.Quaternion(); this.first = true; this.load = { x: 0, z: 0, vx: 0, vz: 0 }; this.mv = null; this.fadeT = 0; this.fadeD = .1; this.vk = 0; this.gw = 0; this.study(); this.footY = [0, 0]; this.look = 0; this.air = 0; this.squash = 0; this.spinV = 0; this.flipT = 0; this.steps = []; this.inv = new THREE.Matrix4();
    Rig.neutral(this.out, rig.rest);
  }
  /** For each clip: the sway left once its overall travel is taken out, and for jumps the wobble around the arc. */
  study() {
    const M = this.rig.hero.motion; this.sway = {}; for (const n in M.clips) { const { at, n: N } = M.clips[n], g = (i, k) => i < 0 ? 2 * M.hips[at * 3 + k] - M.hips[(at + Math.min(N - 1, -i)) * 3 + k] : i >= N ? 2 * M.hips[(at + N - 1) * 3 + k] - M.hips[(at + Math.max(0, 2 * N - 2 - i)) * 3 + k] : M.hips[(at + i) * 3 + k], o = new Float32Array(N * 2); for (let i = 0; i < N; i++) for (const [q, k] of [[0, 0], [1, 2]]) { let t = 0; for (let j = -9; j <= 9; j++) t += g(i + j, k); o[i * 2 + q] = g(i, k) - t / 19; } this.sway[n] = o; }
    this.arc = {}; for (const n of ['front', 'back', 'wall', 'dive']) { const { clip, f: [a, b] } = MV[n], h = [], v = [0, 0, 0]; for (let i = a; i <= b; i++) h.push(this.rig.hipAt(clip, i, v)[1]); let p = 0, q = 0; const m = h.length - 1; h.forEach((y, i) => { const u = i / m, B = u * (1 - u); p += (y - lerp(h[0], h[m], u)) * B; q += B * B; }); this.arc[n] = h.map((y, i) => { const u = i / m; return y - p / q * u * (1 - u); }); }
    this.grip = {}; const P = new V3(), Q = new THREE.Quaternion(); for (const n of ['kong', 'lazy', 'hurdle']) { const m = MV[n]; let lo = 9; for (const [s, a, b] of m.hands) for (let k = a; k <= b; k += .06) { const f = lerp(m.f[0], m.f[1], k), h = this.rig.hipAt(m.clip, f, [0, 0, 0]); this.rig.clip(m.clip, f, 1, false, 0, h[1], 0); lo = Math.min(lo, this.rig.fk('hand' + s, P, Q).y); } this.grip[n] = lo < 9 ? lo : 0; } this.rig.list.forEach(b => b.quaternion.identity());
  }
  /** Begin a recorded move, from whatever pose is on screen. */
  play(name, mir = false, extra = {}) { this.rig.keep(); this.fadeT = 1; this.fadeD = MV[name].fade; this.mv = { ...MV[name], name, mir, t: 0, u: 0, fr: MV[name].f[0], held: true, ...extra }; }
  stop(d = .16) { if (!this.mv) return; this.rig.keep(); this.fadeT = 1; this.fadeD = d; this.mv = null; }
  // --- pose building blocks ---
  hips(x, y, z, px = 0, yw = 0, rl = 0) { const p = this.P; p[0] = x; p[1] = y; p[2] = z; p[3] = px; p[4] = yw; p[5] = rl; }
  jolt(hit) { const k = clamp((hit - 9) / 11, 0, 1); if (k > .05) { this.jk = Math.max(this.jk || 0, k); this.jt = 0; this.js = this.js === 1 ? -1 : 1; } }
  spine(px, yw = 0, rl = 0) { const p = this.P; p[6] = px; p[7] = yw; p[8] = rl; }
  head(px, yw = 0, rl = 0) { const p = this.P; p[9] = px; p[10] = yw; p[11] = rl; }
  /** Arm by joint angles: swing forward, out to the side, elbow bend, and how far the forearm crosses in. */
  arm(n, swing, out, bend, cross = 0) {
    const s = n === 'L' ? 1 : -1, p = this.P, o = n === 'L' ? I.hL : I.hR, R = this.rig.rest['arm' + n], { ua, fa } = this.rig.len, co = C(out), a2 = swing + bend;
    const ex = s * S(out) * ua, ey = -C(swing) * co * ua, ez = S(swing) * co * ua; let fx = s * (S(out) - cross), fy = -C(a2) * co, fz = S(a2) * co; const l = Math.hypot(fx, fy, fz); fx *= fa / l; fy *= fa / l; fz *= fa / l;
    p[o] = R.x + ex + fx; p[o + 1] = R.y + ey + fy; p[o + 2] = R.z + ez + fz; const mx = (ex + fx) / 2, my = (ey + fy) / 2, mz = (ez + fz) / 2; p[o + 3] = (ex - mx) * 8 + s * .25; p[o + 4] = (ey - my) * 8 - .05; p[o + 5] = (ez - mz) * 8 - .12; p[o + 6] = 0; p[o + 7] = 0;
  }
  /** Hand at a point. sp: 1 = body space, 0 = follows the chest. */
  hand(n, x, y, z, pole, sp = 1, fing, palm) { const p = this.P, o = n === 'L' ? I.hL : I.hR; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = pole[0]; p[o + 4] = pole[1]; p[o + 5] = pole[2]; p[o + 6] = sp; p[o + 7] = fing ? 1 : 0; if (fing) { p.set(fing, o + 8); p.set(palm, o + 11); } }
  /** Leg by joint angles, hung from the hips. */
  leg(n, swing, bend, out = .06, foot = 0) {
    const s = n === 'L' ? 1 : -1, p = this.P, o = n === 'L' ? I.fL : I.fR, R = this.rig.rest['thigh' + n], { th, sh } = this.rig.len, a = swing - bend;
    p[o] = R.x + s * S(out) * (th + sh * .6); p[o + 1] = R.y - C(swing) * th - C(a) * sh; p[o + 2] = R.z + S(swing) * th + S(a) * sh; p[o + 3] = s * .15; p[o + 4] = .15 + S(swing) * .5; p[o + 5] = 1; p[o + 6] = 0; p[o + 7] = foot - a * .75; p[o + 8] = s * .08; p[o + 9] = 0;
  }
  foot(n, x, y, z, pitch = 0, toe = 0, yaw = .1, sp = 1, pole) { const s = n === 'L' ? 1 : -1, p = this.P, o = n === 'L' ? I.fL : I.fR; p[o] = x; p[o + 1] = y; p[o + 2] = z; if (pole) { p[o + 3] = pole[0]; p[o + 4] = pole[1]; p[o + 5] = pole[2]; } else { p[o + 3] = s * .14; p[o + 4] = .2; p[o + 5] = 1; } p[o + 6] = sp; p[o + 7] = pitch; p[o + 8] = s * yaw; p[o + 9] = toe; }
  curl(l, r = l) { this.P[I.curlL] = l; this.P[I.curlR] = r; }
  toBody(w, out) { return out.copy(w).applyMatrix4(this.inv); }

  // --- moves ---
  idle() {
    const t = this.time, b = S(t * 1.9), w = S(t * .55), pl = this.pl; this.hips(.022 * w, -.022 + .006 * b, 0, .02, .05 * w, .028 * w); this.spine(.03 + .02 * b, -.04 * w, -.05 * w); const lk = clamp(S(t * .37) * 1.4 + S(t * .83) * .5, -1, 1) * smooth(1.2, 3, pl.idle); this.head(-.02 + .02 * b, lk * .75, .03 * w);
    this.arm('L', .1 + .03 * b, .2, .34, .1); this.arm('R', .04 + .03 * b, .22, .42, .12); this.foot('L', .125, .095, .03, 0, 0, .28); this.foot('R', -.12, .095, -.04, 0, 0, .3); this.curl(.4, .45);
  }
  /** Title pose: weight on one leg, a hand on the hip, watching the bird. */
  hero() {
    const t = this.time, b = S(t * 1.9), w = S(t * .5); this.hips(-.055 + .008 * w, -.024 + .005 * b, 0, -.02, -.10, -.085); this.spine(.02 + .02 * b, .16, .12); this.head(-.05 + .02 * b, .10 + .16 * S(t * .41), -.05 + .02 * w);
    this.foot('R', -.10, .095, -.03, 0, 0, .22); this.foot('L', .19, .095, .10, 0, 0, .42); this.hand('L', .215, .905 + .005 * b, .045, [1, .12, -.75], 1, [-.55, -.45, .70], [-.85, .1, -.35]); this.arm('R', .06 + .03 * b, .17, .3, .12); this.curl(.3, .42);
  }
  /** One cyclic gait from a stroll to a flat-out sprint. */
  gait(v) {
    const run = smooth(2.6, 6.2, v), spr = smooth(8, 11.2, v), ph = this.phase, cyc = 1.05 + .325 * v, duty = lerp(.62, lerp(.33, .27, spr), run), half = cyc * duty / 2, k = Math.min(1, v / 1.5), p2 = ph * TAU, low = this.pl.surface === 'water' ? .06 : 0;
    const bob = C(p2 * 2 + lerp(.4, -.25, run) * 2), tw = S(p2 + .35);
    this.hips(.018 * S(p2) * (1 - run), lerp(-.03, -.068, run) + bob * lerp(.016, .038, run) - low, lerp(0, .02, run), lerp(.03, .27 + .12 * spr, run), -tw * lerp(.12, .26, run), -.05 * S(p2 + .5) * k);
    this.spine(lerp(.04, .17 + .07 * spr, run) + .035 * bob * run, tw * lerp(.24, .5, run), .05 * S(p2 + .5)); this.head(lerp(.0, .03, run) - .02 * bob, clamp(this.pl.turn * .09, -.5, .5), -this.lean * .5);
    for (const [n, s, o] of [['L', 1, 0], ['R', -1, .5]]) {
      const u = saw(ph + o); let z, y, pitch, toe = 0;                       // u: 0 = foot strikes in front
      if (u < duty) { const q = u / duty; z = lerp(half, -half, q) + lerp(0, -.05, run); y = .095 + smooth(.55, 1, q) * lerp(.075, .13, run); pitch = key(q, [0, lerp(-.28, -.06, run), .16, 0, .55, .04, 1, lerp(.62, .95, run)]); toe = -smooth(.5, 1, q) * lerp(.5, .7, run); }
      else {
        const q = (u - duty) / (1 - duty), hi = lerp(.17, lerp(.52, .62, spr), run); z = lerp(-half - .05 * run, half - .05 * run, ease(clamp(q * 1.06, 0, 1))) + S(q * PI) * lerp(.02, .06, run) - S(q * TAU) * lerp(0, .07, run);
        y = .095 + lerp(.075, .13, run) * (1 - q) * (1 - q) + key(q, [0, 0, .34, hi, .62, lerp(.13, .36, run), .88, lerp(.05, .10, run), 1, 0]); pitch = key(q, [0, lerp(.62, .95, run), .3, lerp(.7, 1.3, run), .68, lerp(-.05, .25, run), 1, lerp(-.28, -.06, run)]); toe = -.2 * (1 - q);
      }
      const st = u < duty ? 1 : .25; this.foot(n, s * lerp(.1, .062, run), y, z * k + lerp(0, .04, run), pitch * k, toe * k, .07); this.P[(n === 'L' ? I.fL : I.fR) + 10] = st;
      const a = C((ph + o) * TAU - .35), sw = -a;                             // arms go against the legs
      this.arm(n, lerp(.02 + sw * .42, -.12 + sw * lerp(.95, 1.15, spr), run) * k + .04, lerp(.16, .2, run), lerp(.32 + .12 * sw, 1.62 + .22 * sw, run), lerp(.08, .3 + .22 * sw, run));
    }
    this.curl(lerp(.4, .82, run));
  }
  skid() { this.hips(0, -.24, -.06, -.3, .35, 0); this.spine(.3, .2, .05); this.head(.05, .1); this.foot('L', .13, .095, .42, -.15, 0, .1); this.foot('R', -.14, .1, -.05, .2, -.2, .5); this.arm('L', .9, .7, .7); this.arm('R', -.4, .9, .5); this.curl(.1); }
  /** One braking step: weight back, front heel down, then settle. */
  brake() {
    const k = clamp(this.pl.brake / .26, 0, 1), q = S(k * PI) * .6 + k * .5; this.hips(0, -.16 * q - .02, -.10 * q, -.26 * q, .22 * q, 0); this.spine(.16 * q + .03, -.3 * q, 0); this.head(.08 * q, 0); this.foot('L', .11, .1, .36 * q, -.32 * q, 0, .12); this.foot('R', -.12, .1, -.10 - .1 * q, .3 * q, -.25 * q, .35); this.arm('L', .55 * q, .35 + .3 * q, .6); this.arm('R', -.5 * q, .35 + .4 * q, .7); this.curl(.3);
  }
  airborne() {
    const pl = this.pl, l = pl.lead ? 'L' : 'R', r = pl.lead ? 'R' : 'L', sL = l === 'L' ? 1 : -1, sp = smooth(1.5, 7, pl.speed), t = this.time, reach = this.reachUp || 0, fall = smooth(-8, -15, pl.v.y);
    // u runs 0 at take-off, .5 at the top, 1 on the way back down: drive the knee, split wide, reach for the ground
    const u = smooth(9.5, -9.5, pl.v.y), top = S(u * PI), flap = S(t * 13) * .75 * fall, flap2 = C(t * 13) * .75 * fall, tread = S(t * 11) * .55 * fall;
    this.hips(0, .02 * top, 0, lerp(.24, .06, u) * sp - .16 * top * sp - .12 * fall, sL * lerp(-.25, .12, u) * sp, sL * .07 * top); this.spine(lerp(.02, .3, u) - .12 * top + .12 * fall, sL * lerp(.42, -.18, u) * sp, 0); this.head(lerp(-.16, .24, u), 0);
    this.leg(l, key(u, [0, 1.55, .5, 1.3, 1, .72]) * lerp(.55, 1, sp) + tread, lerp(key(u, [0, 1.75, .5, .75, 1, .55]), 1.1, fall), .08 + .1 * top, lerp(.35, -.05, u)); this.leg(r, key(u, [0, -.62, .5, -.72, 1, .22]) * lerp(.4, 1, sp) - tread, lerp(key(u, [0, .15, .5, .85, 1, 1.25]), .9, fall), .08 + .1 * top, .7);
    this.arm(r, key(u, [0, 1.35, .5, 1.15, 1, .75]) + 1.1 * fall + flap, lerp(.25, .75, top) + .7 * fall + flap2 * .3, key(u, [0, 1.35, .5, .55, 1, .75])); this.arm(l, key(u, [0, -.85, .5, -.35, 1, .5]) + 1.7 * fall - flap, lerp(.3, 1.05, top) + .7 * fall - flap2 * .3, key(u, [0, 1.3, .5, .5, 1, .85])); this.curl(.25);
    if (pl.kickT < .34 && pl.prev === 'plant') { // the push: one leg still driving off the stone, chest and opposite arm thrown long
      const k = smooth(.34, .1, pl.kickT); const o = r === 'L' ? I.fL : I.fR, q = l === 'L' ? I.fL : I.fR, P = this.P, c = P.slice(q, q + 11), e = P.slice(o, o + 11); this.leg(r, -1.0, .05, .1, 1.1); this.leg(l, 1.75, 2.0, .12, .2); for (let i = 0; i < 11; i++) { P[o + i] = lerp(e[i], P[o + i], k); P[q + i] = lerp(c[i], P[q + i], k); } P[3] += .3 * k; P[6] += .2 * k; P[9] -= .3 * k; }
    if (reach > 0) for (const [n, s] of [['L', 1], ['R', -1]]) { const o = n === 'L' ? I.hL : I.hR, p = this.P, y = reach * .9; p[o] = lerp(p[o], s * .19, y); p[o + 1] = lerp(p[o + 1], 1.66, y); p[o + 2] = lerp(p[o + 2], .24, y); p[o + 3] = lerp(p[o + 3], s * .6, y); p[o + 4] = lerp(p[o + 4], -.3, y); p[o + 5] = lerp(p[o + 5], -.2, y); }
  }
  /** Coiled on the wall: both boots flat against it, knees loaded, chest already turned the way out. */
  plant() {
    const pl = this.pl, k = smooth(0, .06, pl.t), n = pl.n, w = this.v1.set(-n.x, 0, -n.z).transformDirection(this.inv), tx = w.z, tz = -w.x; this.hips(-w.x * .14, -.20 * k - .04, -w.z * .14, .42 * k, 0, w.x * .35); this.spine(.45 * k, 0, 0); this.head(-.45 * k, 0);
    for (const [q, s, y] of [['L', 1, .52], ['R', -1, .30]]) { const d = .33; this.foot(q, w.x * d + tx * s * .13, y, w.z * d + tz * s * .13, .9, -.25, .1, 1, [w.x * -.6 + s * .5, .35, -w.z * .9 + .2]); this.arm(q, -.75, .5, 1.1); } this.curl(.5);
  }
  slide() {
    const t = Math.min(1, this.pl.t / .2), w = S(this.time * 21) * .012; this.hips(0, lerp(-.2, -.63, ease(t)) + w, -.02, -.92, .3, .14); this.spine(.62, -.12, -.08); this.head(.02, .05); this.foot('L', .1, .13 + w, .74, -.55, 0, .05); this.foot('R', -.2, .12, .27, .1, 0, .3, 1, [-.55, .9, .45]);
    this.hand('R', -.36, .13, -.34, [-.5, .5, -.6], 1, [-.2, -.5, -.85], [0, -1, .2]); this.arm('L', .9, .75, .6); this.curl(.1, .05);
  }
  vault() {
    const pl = this.pl, t = pl.k || 0, s = pl.side, a = s > 0 ? 'L' : 'R', b = s > 0 ? 'R' : 'L', h = this.toBody(pl.vaultHand, this.v1), on = smooth(0, .12, t) * smooth(.72, .52, t);
    // one hand plants beside the hip, the hips lift and both legs sweep past on the other side
    const up = S(clamp(t * 1.08, 0, 1) * PI); this.hips(-s * .08 * up, -.30 * up - .02, -.02, .42 - .3 * t + .22 * up, -s * .35 * on, s * .52 * up); this.spine(.34 * (1 - t) + .12 + .28 * up, s * .2 * on, s * .10 * up); this.head(-.12, s * .15, -s * .2 * up);
    this.hand(a, s * .30, clamp(h.y, .1, 1.1) + .03, clamp(h.z, -.4, .5), [s * .9, .1, -.5], 1, [s * .3, -.1, .95], [0, -1, 0]); this.arm(b, lerp(1.25, -.3, t), .75 + .3 * up, .7);
    const lead = key(t, [0, .5, .45, 1.55, .8, 1.05, 1, .5]), trail = key(t, [0, -.6, .5, 1.2, .85, .75, 1, -.1]); this.leg(b, lead + .45 * up, key(t, [0, 1.1, .4, .9, .8, .35, 1, .2]), .12 + .35 * up, .3); this.leg(a, trail + .75 * up, key(t, [0, .5, .45, 1.9, .85, 1.5, 1, .8]), .04 - .2 * up, .5); this.curl(s > 0 ? .05 : .6, s > 0 ? .6 : .05);
  }
  mantle() {
    const pl = this.pl, t = pl.k || 0, e = this.toBody(pl.edge || pl.p, this.v1), ey = e.y, ez = e.z, k = smooth(.45, 1, t), press = smooth(.1, .5, t), tall = smooth(.7, 1.6, pl.rise);
    this.hips(0, -.1 - .12 * (1 - k) * smooth(.2, .5, t), -.04, .25 + .5 * press * (1 - k), .12 * press * (1 - k), 0); this.spine(.25 + .55 * press * (1 - k), 0, 0); this.head(-.25 * (1 - press) + .1, 0);
    for (const [n, s] of [['L', 1], ['R', -1]]) this.hand(n, s * .22, clamp(ey + .03, .2, 1.95), clamp(ez + .08, -.3, .55), [s * .8, lerp(-.6, .5, press), -.6], 1, [s * -.15, .1, 1], [0, -1, .1]);
    if (t > .62) { const q = smooth(.62, 1, t); for (const [n, sw] of [['L', .5], ['R', -.3]]) { const o = n === 'L' ? I.hL : I.hR, s = n === 'L' ? 1 : -1, c = this.P.slice(o, o + 7); this.arm(n, sw, .3, 1); for (let i = 0; i < 7; i++) this.P[o + i] = lerp(c[i], this.P[o + i], q); this.P[o + 7] = 1 - q; } }
    this.leg('R', key(t, [0, .1, .4, 1.9, .7, 1.7, 1, .7]), key(t, [0, .5, .4, 2.2, .7, 1.9, 1, .8]), .16, .1); this.leg('L', key(t, [0, -.1, .5, .1, .8, .9, 1, .1]), key(t, [0, .3 + .3 * tall, .5, .5, .8, 1.7, 1, .3]), .06, .5); this.curl(.15);
  }
  /** Alternating limb: returns where along its stride a hand or foot is, and how far it is lifted off. */
  step(u, duty = .6) { u = saw(u); return u < duty ? [lerp(.5, -.5, u / duty), 0] : [lerp(-.5, .5, ease((u - duty) / (1 - duty))), S((u - duty) / (1 - duty) * PI)]; }
  hang() {
    const pl = this.pl, m = clamp(Math.abs(pl.sv) / 2.7, 0, 1), dir = Math.sign(pl.sv) || 1, sw = Math.exp(-pl.t * 3.2) * S(pl.t * 8.5) * (.35 + pl.swingIn * .5), b = S(this.time * 1.8), top = 1.79, ph = pl.phase / .72;
    // local +x is the hero's left; moving along the wall's tangent to the right is -x
    this.hips(-dir * m * .05, -.02 + .01 * b, -.05 - sw * .25, .06 - sw * .5, 0, -dir * .1 * m); this.spine(-.05 - sw * .2, 0, dir * .12 * m); this.head(-.28, -dir * .7 * m);
    for (const [n, s, o] of [['L', 1, 0], ['R', -1, .5]]) { const [x, l] = this.step(ph * 1 + o + (dir > 0 ? .1 : .4), .55); this.hand(n, s * .19 - dir * x * .4 * m, top + l * .09 * m, .34 - l * .06 * m, [s * .75, -.5, -.35], 1, [0, .35, 1], [0, -1, .4]); const [fx] = this.step(ph + o + .5, .55); this.foot(n, s * .12 - dir * fx * .3 * m, (n === 'L' ? .30 : .20) + .02 * b, .2 - sw * .75, -.35, 0, .1, 1, [s * .5, .3, 1]); }
    this.curl(.75);
  }
  climb() {
    const pl = this.pl, cyl = pl.ref?.type === 'cyl', v = clamp(Math.abs(pl.cv.y) / 3, 0, 1), h = clamp(Math.abs(pl.cv.x) / 2.6, 0, 1), up = Math.sign(pl.cv.y) || 1, sd = Math.sign(pl.cv.x) || 1, ph = pl.phase / 1.02 * (up < 0 ? -1 : 1), z = .36, lunge = clamp(pl.lunge / .3, 0, 1), hug = cyl ? Math.min(.16, .1 / Math.max(.4, pl.ref.r)) : 0, b = S(this.time * 1.7) * .01;
    const w = S(ph * TAU); this.hips(.03 * w * v, -.07 + b - .04 * Math.abs(w) * v, -.03, .04, 0, .1 * w * v - .08 * sd * h); this.spine(.02, .1 * w * v, -.12 * w * v); this.head(-.3 * (up > 0 ? 1 : -.8) * Math.max(v, .35), -.5 * sd * h * (1 - v));
    for (const [n, s, o] of [['L', 1, 0], ['R', -1, .5]]) {
      const [y, l] = this.step(ph + o, .58), [x, lx] = this.step(ph * 1.1 + o, .58), li = Math.max(l * v, lx * h);
      this.hand(n, s * (.2 + .02 * v) + sd * -x * .3 * h, 1.42 + (n === 'L' ? .08 : -.04) * (1 - v) + y * .52 * v + lunge * .28, z - li * .09 + (cyl ? -.01 : 0), [s * .8, -.6, -.45], 1, [s * -.35 * (cyl ? 1 : 0), 1, .1], [s * -hug * 2.4, 0, 1]);
      const [fy, fl] = this.step(ph + o + .5, .58); this.foot(n, s * (.135 + hug * .2) + sd * -x * .22 * h, .3 + (n === 'L' ? -.06 : .1) * (1 - v) + fy * .44 * v - lunge * .16, z - .13 - fl * .07 * v, -.55, .3, .35, 1, [s * .75, .55, .75]);
    } this.curl(cyl ? .35 : .7);
  }
  wallrun() {
    const pl = this.pl, sd = pl.side, cr = this.wallSide, ph = this.phase, sL = cr; this.gait(9.5); const p = this.P; // lean the whole runner into the wall, trail one hand on it
    p[0] += -cr * .02; p[1] -= .02; p[5] += cr * -.02; p[8] += cr * -.12; p[11] = cr * .3; p[10] = cr * -.15; p[I.fL] = sL * .12 + .05; p[I.fR] = sL * .12 - .05;
    const n = cr > 0 ? 'L' : 'R', o = cr > 0 ? 'R' : 'L'; this.hand(n, cr * .36, 1.28 + .05 * S(ph * TAU * 2), .18, [cr * -.1, -.8, -.6], 1, [0, .45, .9], [cr, 0, 0]); this.arm(o, .3 + S(ph * TAU) * .4, 1.15, .5); this.curl(cr > 0 ? 0 : .3, cr > 0 ? .3 : 0);
  }
  cling() { const c = this.wallN; this.hips(0, -.1, -.05, .1, 0, 0); this.spine(.05, 0, 0); this.head(-.25, .4 * S(this.time * 2)); for (const [n, s] of [['L', 1], ['R', -1]]) { this.hand(n, s * .24, n === 'L' ? 1.5 : 1.3, .33, [s * .8, -.6, -.4], 1, [0, 1, .1], [0, 0, 1]); this.foot(n, s * .13, n === 'L' ? .42 : .2, .16, -.6, 0, .2, 1, [s * .7, .4, .8]); } this.curl(.1); }
  swing() {
    const pl = this.pl, bar = pl.sw.kind === 'bar', a = pl.th, fw = clamp(pl.om / 3, -1, 1), k = clamp(a / (bar ? 1.2 : .75), -1, 1); const pump = fw > 0 ? smooth(-.7, .6, k) : -.4 * smooth(.6, -.6, k);
    // legs trail behind on the way down, then kick through on the way up
    this.hips(0, .0, .02 + .1 * pump, -.42 * pump, 0, 0); this.spine(.12 - .3 * pump, bar ? 0 : .12, 0); this.head(.1 + .15 * pump - a * .35, 0);
    this.leg('L', -.3 + 1.25 * pump, .55 - .35 * pump, .05, .6); this.leg('R', -.42 + 1.0 * pump, .75 - .2 * pump, .04, .6);
    if (bar) for (const [n, s] of [['L', 1], ['R', -1]]) this.hand(n, s * .2, 1.77, .0, [s * .5, -.3, -.8], 1, [0, .8, .5], [0, .4, 1]);
    else { this.hand('L', .035, 1.76, .02, [.7, -.4, -.5], 1, [-.9, .3, .3], [-.2, 0, 1]); this.hand('R', -.035, 1.6, .02, [-.7, -.4, -.5], 1, [.9, .3, .3], [.2, 0, 1]); } this.curl(.95);
  }
  zip() { const t = this.time, w = S(t * 3.1) * .05; this.hips(0, .0, -.02, -.3, w, w); this.spine(-.05, w * -1, 0); this.head(.12, .25 * S(t * .9)); this.leg('L', .85 + w, .75, .06, .4); this.leg('R', .35 - w, .55, .05, .5); for (const [n, s] of [['L', 1], ['R', -1]]) this.hand(n, s * .13, 1.77, .02, [s * .8, -.3, -.4], 1, [0, .7, .7], [0, .5, .8]); this.curl(.95); }
  cheer() { const t = this.time, b = Math.abs(S(t * 5)); this.hips(0, -.05 + b * .05, 0, 0, 0, 0); this.spine(-.12, 0, 0); this.head(-.2, .1 * S(t * 2)); this.foot('L', .16, .095, .02, 0, 0, .3); this.foot('R', -.16, .095, -.02, 0, 0, .3); this.arm('R', 2.75 + .1 * b, .2, .15); this.hand('L', .215, .87 + b * .05, .045, [1, .12, -.75], 1, [-.55, -.45, .70], [-.85, .1, -.35]); this.curl(.3, .9); } // left shoulder kept clear: the macaw sits there

  // --- choose, blend, place ---
  start(name, dur) { if (name === this.clip) return; this.clip = name; this.dur = dur; this.fresh = true; }
  update(pl, dt, view) {
    this.pl = pl; this.time += dt; this.v1 ??= new V3(); this.v2 ??= new V3(); const st = pl.state, root = this.rig.root, sp = pl.speed;
    // visual root: absorb snaps (grabs, steps, stairs) so the body glides
    if (this.first || view.distanceTo(this.last) > 6) { this.shift.set(0, 0, 0); this.first = false; } else if (st !== this.pst || st === 'ground' || st === 'slide') { const jump = this.v2.copy(view).sub(this.last).addScaledVector(pl.v, -dt); if (st !== this.pst) { if (jump.length() > .05) this.shift.sub(jump); } else if (Math.abs(jump.y) > .02) this.shift.y -= jump.y; }
    this.last.copy(view); { const g = st === 'swing' || st === 'zip' || st === 'plant'; if (g) this.shift.clampLength(0, .5); this.shift.multiplyScalar(Math.exp((g ? -30 : -13) * dt)); } this.shift.clampLength(0, 1.6);
    if (st !== this.pst) { if (this.pst === 'ground' && st === 'air' && pl.jumped) this.squash = -.5; this.pst = st; }
    // a lean into turns; the wall-run tips the body off the wall
    const t2 = st === 'wallrun' ? 0 : clamp(-pl.turn * sp * .0085, -.34, .34) * (st === 'ground' || st === 'slide' ? 1 : .3); this.lean = damp(this.lean, t2, 9, dt);
    let tilt = this.lean; if (st === 'wallrun') { const rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw); this.wallSide = -(pl.n.x * rx + pl.n.z * rz) > 0 ? 1 : -1; tilt = this.wt = damp(this.wt || 0, this.wallSide * .34, 14, dt); } else { this.wt = damp(this.wt || 0, 0, 12, dt); tilt += this.wt; }
    root.position.copy(view).add(this.shift); const q = this.q.setFromUnitVectors(this.v2.set(0, 1, 0), this.up ? this.up.lerp(pl.up, 1 - Math.exp(-(st === 'swing' || st === 'zip' ? 30 : 9) * dt)).normalize() : (this.up = pl.up.clone())); root.quaternion.setFromAxisAngle(this.v2.set(0, 1, 0), pl.yaw).premultiply(q); root.rotateZ(tilt); root.scale.setScalar(1); root.updateMatrixWorld(true); this.inv.copy(root.matrixWorld).invert();

    this.phaseStep(pl, dt, sp); let clip = st, d = .16;
    if (st === 'ground') clip = this.win ? 'cheer' : pl.hard > .1 ? 'crouch' : pl.skid > 0 ? 'skid' : pl.brake > 0 ? 'brake' : sp > .35 ? 'gait' : this.posed ? 'hero' : 'idle'; if (st === 'air') clip = pl.cling && pl.v.y < 1 ? 'cling' : 'air'; if (st === 'exit') clip = pl.k < .5 ? 'climb2' : 'exit'; if (st === 'ground') d = .2; if (clip === 'air') d = .13; if (clip === 'swing' || clip === 'hang') d = .2; if (clip === 'plant') d = .03; if (clip === 'vault') d = .055; if (clip === 'mantle') d = .1; if (clip === 'brake') d = .09;
    this.start(clip, d); this.wallN = pl.n;
    // look ahead for something to grab, so the arms go up before the hands arrive
    let want = 0; if (st === 'air' && pl.t > .08) { const hx = pl.p.x + pl.v.x * .16, hy = pl.p.y + 2 + pl.v.y * .12, hz = pl.p.z + pl.v.z * .16; for (const s of pl.W.swings) { if (s === pl.block && pl.blockT > 0) continue; if (Math.abs(hz - s.a.z) < 1.7 && (s.kind === 'bar' ? Math.abs(hy - s.a.y) < 1.6 : Math.hypot(hx - s.a.x, hz - s.a.z) < 2)) want = 1; } if (!want && sp > 2) { for (const f of pl.W.faces(this.v2.set(pl.p.x, pl.p.y, pl.p.z), 1.5, this.fl || (this.fl = []))) if (-(f.nx * pl.v.x + f.nz * pl.v.z) / sp > .5 && f.top - pl.p.y > 1.1 && (f.top - pl.p.y < 3 || f.shape.climb)) { want = 1; break; } } } this.reachUp = damp(this.reachUp || 0, want, 13, dt);

    const P = this.P; P[I.fL + 10] = P[I.fR + 10] = 0;
    switch (clip) {
      case 'idle': this.idle(); break; case 'hero': this.hero(); break; case 'gait': this.gait(Math.max(sp, .8)); break; case 'skid': this.skid(); break; case 'brake': this.brake(); break; case 'plant': this.plant(); break; case 'cheer': this.cheer(); break;
      case 'crouch': { const c = smooth(0, .3, pl.hard); this.idle(); this.hips(0, -.38 * c, -.04, .55 * c, 0, 0); this.spine(.4 * c, 0, 0); this.foot('L', .17, .095, .12, 0, 0, .3); this.foot('R', -.17, .095, -.16, .2, -.2, .3); this.arm('L', .7, .6, .7); this.hand('R', -.2, lerp(.8, .16, c), .34, [-.8, .3, -.3], 1, [0, -.4, 1], [0, -1, 0]); break; }
      case 'air': this.airborne(); break; case 'cling': this.cling(); break; case 'slide': this.slide(); break; case 'vault': this.vault(); break; case 'mantle': this.mantle(); break; case 'hang': this.hang(); break; case 'climb': case 'climb2': this.climb(); break;
      case 'exit': { const k = pl.k; pl.v.y = 0; this.airborne(); this.arm('L', 1.2 - k, .7, .6); this.arm('R', 1.6 - k * 2, .8, .4); break; }
      case 'wallrun': this.wallrun(); break; case 'swing': this.swing(); break; case 'zip': this.zip(); break;
    }
    if (this.glance > .01 && (clip === 'idle' || clip === 'cheer')) { P[9] = lerp(P[9], -.10, this.glance); P[10] = lerp(P[10], .62, this.glance); P[11] = lerp(P[11], -.08, this.glance); } // a look at the macaw as it lands on her shoulder
    // landing give, then ground each planted foot on whatever is really under it
    if (pl.squash > .02) { this.squash = pl.squash; pl.squash = 0; } this.squash = damp(this.squash, 0, 9, dt); if (st === 'ground' || st === 'slide') { P[1] -= Math.max(0, this.squash) * .24; P[6] += Math.max(0, this.squash) * .35; }
    if ((clip === 'idle' || clip === 'gait' || clip === 'skid' || clip === 'brake' || clip === 'cheer' || clip === 'hero') && this.shift.length() < .5) {
      let drop = 0; [I.fL, I.fR].forEach((o, i) => { const w = this.v2.set(P[o], 0, P[o + 2]).applyMatrix4(root.matrixWorld), g = pl.W.support(w.x, w.z, pl.p.y + .5, .02).y; let h = g - root.position.y; if (Math.abs(h) > .5) h = 0; this.footY[i] = damp(this.footY[i], h, 20, dt); drop = Math.min(drop, this.footY[i]); }); P[I.fL + 1] += this.footY[0]; P[I.fR + 1] += this.footY[1]; P[1] += drop * .8;
    }
    // a heavy landing at speed is not clean: she pitches forward, catches it over the next two steps and rolls her shoulders back into the run
    if (this.jk > .01) { this.jt += dt; this.jk *= Math.exp(-3.4 * dt); if (st === 'ground') { const w = this.jt * 11, k = this.jk; P[6] += k * .42 * Math.cos(w * .5) ** 2; P[7] += k * .22 * Math.sin(w) * this.js; P[8] += k * .20 * Math.sin(w + .6) * this.js; P[0] += k * .05 * Math.sin(w) * this.js; P[1] -= k * .06; } }
    // inertial blend
    if (this.fresh) { for (let i = 0; i < I.N; i++) this.off[i] = this.out[i] - P[i]; this.T = 0; this.fresh = false; }
    this.T = Math.min(1, this.T + dt / (this.dur * 1.7)); const f = (1 - this.T) ** 3 * (1 + 3 * this.T); for (let i = 0; i < I.N; i++) this.out[i] = P[i] + this.off[i] * f;
    if (st === 'swing' || st === 'zip') { // hands go to the grip itself, in the world, almost at once
      const k = smooth(0, .055, pl.t), h = this.v1.copy(pl.hand).applyMatrix4(this.inv), bar = st === 'swing' && pl.sw.kind === 'bar', w = bar ? .2 : st === 'zip' ? .13 : .035; for (const [o, s] of [[I.hL, 1], [I.hR, -1]]) { const y = st === 'swing' && !bar && s < 0 ? -.16 : 0; this.out[o] = lerp(this.out[o], h.x + s * w, k); this.out[o + 1] = lerp(this.out[o + 1], h.y - .035 + y, k); this.out[o + 2] = lerp(this.out[o + 2], h.z, k); this.out[o + 6] = 1; } }
    this.rig.apply(this.out); this.recorded(pl, dt, st, clip, sp);
    // the pack shifts on her back
    const b = this.load, ax = clamp((pl.v.x * S(pl.yaw) + pl.v.z * C(pl.yaw)) * .004, -.05, .05) + clamp(pl.v.y * .006, -.09, .09), az = clamp(pl.turn * -.02, -.08, .08); b.vx += ((ax - b.x) * 260 - b.vx * 13) * dt; b.vz += ((az - b.z) * 260 - b.vz * 13) * dt; b.x = clamp(b.x + b.vx * dt, -.09, .10); b.z = clamp(b.z + b.vz * dt, -.09, .09); this.rig.bones.pack.rotation.set(b.x, 0, b.z);
    root.updateMatrixWorld(true);
  }
  /** The recorded layer, over the IK pose. */
  recorded(pl, dt, st, clip, sp) {
    const R = this.rig, H = this.hv ||= [0, 0, 0], was = this.rst; this.rst = st;
    // sprint: her stride takes over from the drawn one as she speeds up
    const run = clip === 'gait' && !this.mv ? smooth(4.6, 7.4, sp) : 0; this.gw = damp(this.gw, run, run > this.gw ? 9 : 14, dt); if (this.gw > .01) { const f = this.phase * 18 + 8.2, sw = this.sway.sprint, i = Math.floor((f % 18 + 18) % 18) * 2; R.hipAt('sprint', (f % 18 + 18) % 18, H); R.clip('sprint', f, this.gw, false, sw[i], H[1] - .015, sw[i + 1] * .4, true); }
    // what should be playing?
    let m = this.mv; const roll = pl.roll > 0 && !(this.rolled > 0) && st === 'ground'; this.rolled = pl.roll;
    if (st === 'vault' && was !== 'vault') { const rise = pl.rise, n = rise < .78 && sp > 7 ? 'hurdle' : ['lazy', 'kong'][this.vk++ % 2]; this.play(n, pl.side > 0); }
    else if (st === 'slide' && was !== 'slide') this.play('slide', pl.lead);
    else if (roll) this.play({ dive: 'rolldive', flip: 'rollflip' }[pl.rollKind] || 'roll', pl.lead && pl.rollKind === 'roll');
    else if (pl.stunt && this.stunt !== pl.stunt) this.play(pl.stunt.kind, pl.lead);
    this.stunt = pl.stunt; m = this.mv;
    if (m) {
      const [a, b, e] = m.f, air = m.name in this.arc, v = m.name in this.grip; m.t += dt; let u;
      if (v) u = st === 'vault' ? pl.k || 0 : 1 + (m.t2 = (m.t2 || 0) + dt) * 30 * 1.15 / (b - a); else if (air) u = st === 'air' && pl.stunt ? pl.stunt.t / pl.stunt.T : 9; else u = m.t / m.dur;
      m.u = u; let f = lerp(a, b, u), end = f >= e;
      if (m.name === 'slide') { if (st === 'slide') { f = u < 1 ? lerp(a, b, ease(u)) : b + .8 + S(this.time * 4) * .8; end = false; } else if (st === 'ground') { this.play('slideout', m.mir); m = this.mv; f = m.f[0]; } else end = true; }
      if (air && (st !== 'air' || u > 1.02)) end = true; if (v && st !== 'vault' && st !== 'ground') end = true; if (/^roll|slideout/.test(m.name) && st !== 'ground') end = true;
      if (end) this.stop(st === 'air' ? .13 : /^roll/.test(m.name) ? .2 : .15);
      else {
        f = clamp(f, 0, R.hero.motion.clips[m.clip].n - 1.01); R.hipAt(m.clip, f, H); const i = Math.floor(f) * 2, sw = this.sway[m.clip]; let y = H[1];
        if (air) { const q = this.arc[m.name], k = clamp(f - a, 0, q.length - 1.001), z = Math.floor(k); y = lerp(q[z], q[z + 1], k - z); y += .04; }
        if (v) { const g = pl.path, t = Math.min(1, u), line = st === 'vault' ? lerp(g.a.y, g.b.y, t) - pl.p.y : 0, bump = m.hands.length ? g.top + .05 - lerp(g.a.y, g.b.y, .5) - this.grip[m.name] + .10 : .05; y += line + bump * S(PI * clamp(t, 0, 1)); }
        R.clip(m.clip, f, 1, m.mir, sw[i], y, clamp(sw[i + 1], -.3, .3)); for (const n of ['L', 'R']) R.curl(n, air ? .5 : v ? .15 : .3);
        if (v && st === 'vault') for (const [n0, h0, h1] of m.hands) { const n = m.mir ? (n0 === 'L' ? 'R' : 'L') : n0, w = smooth(h0 - .1, h0, u) * smooth(h1 + .12, h1, u), T = this.toBody(pl.vaultHand, this.v1); T.x += (n === 'L' ? 1 : -1) * (m.hands.length > 1 ? .20 : .24); T.y += .115; R.pin(n, true, T, w); }
        if (m.name === 'wall') { const k = 1 - ease(clamp((u - .45) / .5, 0, 1)); R.body.rotation.y = PI * k; }
      }
    }
    if (this.mv?.name !== 'wall') R.body.rotation.y = 0;
    if (this.fadeT > 0) { this.fadeT = Math.max(0, this.fadeT - dt / this.fadeD); R.fade(ease(this.fadeT)); }
  }
  phaseStep(pl, dt, sp) {
    const on = (pl.state === 'ground' && sp > .35) || pl.state === 'wallrun'; if (!on) { this.phase = saw(this.phase); return; } const v = pl.state === 'wallrun' ? Math.max(9, sp) : Math.max(sp, .8), o = this.phase; this.phase += v / (1.05 + .325 * v) * dt;
    if (pl.roll <= 0) for (const [s, k] of [[0, 1], [.5, -1]]) if (Math.floor(this.phase + s) !== Math.floor(o + s)) this.steps.push({ side: k, v });
  }
}

/** Her braid: a chain that swings, drags behind her and lies on the pack, wrapped in three plaited strands. */
export class Braid {
  constructor(material) {
    const n = this.n = 13, RI = this.RI = 78, SD = 8, VC = 3 * RI * SD; this.len = .60; this.p = Array.from({ length: n }, () => new V3()); this.o = this.p.map(v => v.clone()); this.pos = new Float32Array(VC * 3 + 0); this.nor = new Float32Array(VC * 3); this.loc = new Float32Array(VC * 6); this.fr = new Float32Array(RI * 12);
    const col = new Float32Array(VC * 3), uv = new Float32Array(VC * 2), idx = [], hair = new THREE.Color('#7a4a30'), tip = new THREE.Color('#8d5a3a'), tie = new THREE.Color('#1f6f66'), c = new THREE.Color(), PER = .165, L = this.len;
    for (let k = 0; k < 3; k++) for (let i = 0; i < RI; i++) {
      const s = i / (RI - 1), y = s * L, th = y / PER * TAU + k * TAU / 3, knot = Math.exp(-(((s - .865) / .022) ** 2)), wide = lerp(.72, 1, smooth(0, .12, s)) * lerp(1, .60, smooth(.2, .86, s)), tail = smooth(.87, .90, s), end = 1 - smooth(.93, 1, s) * .93;
      const A = .0205 * wide * (1 - .75 * knot) * (1 - .45 * tail) * end, B = .0105 * wide * (1 - .8 * knot), r = (.0200 * wide * (1 - .30 * knot) * lerp(1, .95, tail)) * end + .0008, cx = A * S(th), cz = B * S(2 * th), dx = A * C(th) * TAU / PER, dz = B * 2 * C(2 * th) * TAU / PER, t = new V3(dx, dz, 1).normalize(), X = new V3(1, 0, 0).addScaledVector(t, -t.x).normalize(), Y = new V3().crossVectors(t, X);
      for (let j = 0; j < SD; j++) {
        const a = j / SD * TAU, nx = X.x * C(a) + Y.x * S(a), ny = X.y * C(a) + Y.y * S(a), nz = X.z * C(a) + Y.z * S(a), q = (k * RI + i) * SD + j; this.loc.set([cx + nx * r, cz + ny * r, nz * r, nx, ny, nz], q * 6); const out = Math.hypot(cx + nx * r, (cz + ny * r) * 1.35) / (A + r + 1e-4); c.copy(hair).lerp(tip, s); if (Math.abs(s - .865) < .024) c.copy(tie); c.multiplyScalar(lerp(.22, 1.08, smooth(.30, .98, out))); col.set([c.r, c.g, c.b], q * 3); uv.set([j / SD, y * 6 + k * .37], q * 2);
        if (i < RI - 1) { const e = q, f = q - j + (j + 1) % SD, g = e + SD, h = f + SD; idx.push(e, f, g, f, h, g); }
      }
    }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.t = 0; for (const k of ['a', 'w', 'x', 'y', 'z', 'c', 'q']) this[k] = new V3(); this.im = new THREE.Matrix4(); this.fresh = true;
  }
  update(rig, pl, dt) {
    this.t += dt; const B = rig.bones, H = B.head.matrixWorld, a = this.a.set(-.012, .150, -.128).applyMatrix4(H), out = this.y.set(-.25, -.35, -.9).transformDirection(H), p = this.p, o = this.o, n = this.n, seg = this.len / (n - 1), w = this.w; if (this.fresh || p[0].distanceTo(a) > 2.5) { p.forEach((v, i) => { v.set(-.03 - Math.min(i, 4) * .035, .150 - seg * i, -.135 - Math.min(i, 3) * .012).applyMatrix4(H); o[i].copy(v); }); this.fresh = false; }
    const steps = 4, h = Math.min(dt, .04) / steps, sp = pl.v.length(), hips = B.hips.matrixWorld, pack = B.pack.matrixWorld, inv = this.im.copy(pack).invert(), q = this.q, side = this.x.set(-1, 0, 0).transformDirection(B.chest.matrixWorld);
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < n; i++) { const v = p[i], u = o[i], t = i / n, dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z; u.copy(v); const k = Math.exp(-3.4 * h), gust = S(this.t * 7 - i * .5) * (.5 + sp * .35) * t; v.x += dx * k + side.x * (gust + 1.6) * h * h; v.y += dy * k + (-15 + Math.min(3, sp * .28)) * h * h; v.z += dz * k + side.z * (gust + 1.6) * h * h; }
      for (let it = 0; it < 7; it++) {
        p[0].copy(a); p[1].lerp(w.copy(a).addScaledVector(out, seg), .55);
        for (let i = 1; i < n; i++) { const A = p[i - 1], P = p[i]; w.copy(P).sub(A); const l = w.length() || 1e-5, d = (l - seg) / l; if (i === 1) P.addScaledVector(w, -d); else { A.addScaledVector(w, d * .5); P.addScaledVector(w, -d * .5); } }
        for (let i = 2; i < n; i++) { const A = p[i - 2], P = p[i]; w.copy(P).sub(A); const l = w.length() || 1e-5, m = seg * 1.88; if (l < m) { const d = (l - m) / l * .4; if (i > 2) A.addScaledVector(w, d * .5); P.addScaledVector(w, -d * .5); } }
        for (let i = 1; i < n; i++) { const v = p[i]; // skull, then pack and torso as one rounded box, then hips
          q.set(0, .115, .012).applyMatrix4(H); w.copy(v).sub(q); let l = w.length(), r = .150; if (l < r) v.addScaledVector(w, (r - l) / (l || 1));
          q.copy(v).applyMatrix4(inv); const X = .165, Y0 = -.42, Y1 = .05, Z0 = -.215, Z1 = .16; if (q.x > -X && q.x < X && q.y > Y0 && q.y < Y1 && q.z > Z0 && q.z < Z1) { const l1 = q.x + X, l2 = X - q.x, l3 = Y1 - q.y, l4 = q.z - Z0, m = Math.min(l1, l2, l3, l4); if (m === l1) q.x = -X; else if (m === l2) q.x = X; else if (m === l3) q.y = Y1; else q.z = Z0; v.lerp(q.applyMatrix4(pack), .8); }
          q.set(0, .02, -.01).applyMatrix4(hips); w.copy(v).sub(q); l = w.length(); r = .20; if (l < r) v.addScaledVector(w, (r - l) / (l || 1)); }
      }
    }
    // a smooth curve through the chain, a frame at each ring, and the strands laid along it
    const F = this.fr, RI = this.RI, T = this.z, Xx = this.c; const X0 = w.set(1, 0, 0).transformDirection(H); let px = X0.x, py = X0.y, pz = X0.z;
    for (let i = 0; i < RI; i++) {
      const u = i / (RI - 1) * (n - 1), k = Math.min(n - 2, Math.floor(u)), t = u - k, A = p[Math.max(0, k - 1)], P = p[k], D = p[k + 1], E = p[Math.min(n - 1, k + 2)], t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3), g = (a, b, c, d) => .5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t2);
      T.set(g(A.x, P.x, D.x, E.x), g(A.y, P.y, D.y, E.y), g(A.z, P.z, D.z, E.z)).normalize(); Xx.set(px, py, pz); Xx.addScaledVector(T, -Xx.dot(T)).normalize(); px = Xx.x; py = Xx.y; pz = Xx.z; const j = i * 12; F[j] = f(A.x, P.x, D.x, E.x); F[j + 1] = f(A.y, P.y, D.y, E.y); F[j + 2] = f(A.z, P.z, D.z, E.z); F[j + 3] = Xx.x; F[j + 4] = Xx.y; F[j + 5] = Xx.z; F[j + 6] = T.y * Xx.z - T.z * Xx.y; F[j + 7] = T.z * Xx.x - T.x * Xx.z; F[j + 8] = T.x * Xx.y - T.y * Xx.x; F[j + 9] = T.x; F[j + 10] = T.y; F[j + 11] = T.z;
    }
    const L = this.loc, VC = L.length / 6, SD = VC / 3 / RI, PO = this.pos, NO = this.nor; for (let v = 0; v < VC; v++) { const j = (Math.floor(v / SD) % RI) * 12, l = v * 6, x = L[l], y = L[l + 1], z = L[l + 2], nx = L[l + 3], ny = L[l + 4], nz = L[l + 5]; for (let c = 0; c < 3; c++) { PO[v * 3 + c] = F[j + c] + F[j + 3 + c] * x + F[j + 6 + c] * y + F[j + 9 + c] * z; NO[v * 3 + c] = F[j + 3 + c] * nx + F[j + 6 + c] * ny + F[j + 9 + c] * nz; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
