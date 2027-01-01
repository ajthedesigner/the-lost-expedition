// Autopilot. Drives the same inputs a player has, so finishing the course proves it can be finished.
// It also powers the title-screen demo.
import { V } from './collide.js';
// [x, z, reach, action, minY]
export const FAST = [
  [0, -4, 2], [-2.6, -14, 1.6], [-5, -22, 1.6], [-3.9, -29.4, 1.2, 'slide'], [-3.2, -38.5, 1.4], [-1.6, -41.8, .9, 'jump'], [0, -47.5, 1.6], [.4, -51, 1.2], [.6, -57.4, 1.1, 'jump'],
  [0, -64, 2], [-3.4, -73.5, 1.4], [-5.2, -78.6, .8, 'jump'], ['leap'], ['climb'], [2, -92, 1.4], [2.3, -100.2, .9, 'jump'], [1.7, -106, 1.3], [0, -115.9, .9, 'jump'], ['swing'], ['swing'], ['swing'], ['swing'], ['swing'],
  [0, -178, 2], [0, -184, 1.6], [1.6, -192, 1.4], [2.7, -196, .7, 'jump'], ['wall', -209.5], ['wall', -222.4], [0, -227, 1.4], [.55, -230.4, .8, 'jump'], ['shaft'],
  [0, -239.9, 1.0, 'jump'], [.1, -245.2, 1, 'jump'], [2.2, -250.9, 1, 'jump'], [0, -256.8, .9, 'jump'], [0, -264, 1.6], [0, -276, 1.6], [0, -280.6, 1, 'idol'], [4.4, -281.6, 1], [6.6, -283.4, 1.0, 'jump'], ['zip'], [44.6, -147.5, .9, 'jump'], [43.6, -142.2, .9, 'jump'], [39.6, -138.1, .9, 'jump'], [34.7, -135.4, .9, 'jump'], [30.7, -131.6, .9, 'jump'], [31, -123.4, 1.4],
];
const TMP = {};
export class Bot {
  constructor(route = FAST) { this.route = route; this.i = 0; this.wait = 0; this.held = 0; this.shaftX = 1; }
  drive(pl, dt, inp) {
    this.steer(pl, dt, inp); const L = pl.L; if (!L.rams || pl.state !== 'ground' && pl.state !== 'slide') return; // a log that would meet her: go under it
    for (const r of L.rams) { const d = pl.p.z - r.z; if (d < -.9 || d > 2.4) continue; if (pl.state === 'slide') { inp.slideHeld = true; inp.jumpPressed = false; continue; } const sp = Math.max(4, pl.speed); let hit = false; for (let t = Math.max(0, (d - .7) / sp - .14); t < (d + .7) / sp + .14; t += .03) hit ||= L.ramHits(L.ramAt(r, L.ramT + t, TMP), pl.p.x + pl.v.x * t, pl.p.y, 0, 1.68); if (hit && d > -.2) { inp.slidePressed = inp.slideHeld = true; inp.jumpPressed = false; } }
  }
  steer(pl, dt, inp) {
    inp.jumpPressed = inp.slidePressed = false; this.wait -= dt; this.held -= dt; inp.jumpHeld = this.held > 0; inp.slideHeld = this.sl > 0; this.sl -= dt; inp.my = 1; inp.mx = 0;
    this.idle = pl.state === 'ground' && pl.speed < .6 ? (this.idle || 0) + dt : 0; // knocked into a corner: hop out of it
    const s = this.route[this.i], press = () => { inp.jumpPressed = inp.jumpHeld = true; this.held = .5; this.wait = .25; };
    if (!s) { inp.wx = inp.wz = 0; inp.my = 0; return; }
    const aim = (x, z) => { const dx = x - pl.p.x, dz = z - pl.p.z, l = Math.hypot(dx, dz) || 1; inp.wx = dx / l; inp.wz = dz / l; return l; };
    if (s[0] === 'climb') { aim(pl.p.x - (pl.n?.x || 0), pl.p.z - (pl.n?.z || 0)); if (pl.state === 'climb') { this.on = true; if (pl.t > .5 && this.wait < 0 && pl.p.y < 10) { press(); this.wait = .6; } } if (this.on && pl.state === 'ground') { this.i++; this.on = false; } else if (!this.on) aim(0, -84); return; }
    if (s[0] === 'leap') { aim(-5.4, -82.2); if (pl.state === 'climb') { this.on = true; if (pl.ref.kind === 'giant') { this.on = false; this.i++; return; } if (pl.p.y < 5.4 && pl.t > .4 && this.wait < 0) { press(); this.wait = .7; } if (pl.p.y > 7.3) { inp.mx = 1; inp.my = 0; inp.wx = 1; inp.wz = 0; if (this.wait < 0) press(); } } else if (this.on) { inp.wx = 1; inp.wz = -.2; if (pl.state === 'ground') this.on = false; } return; }
    if (s[0] === 'swing') { inp.wx = 0; inp.wz = -1; if (pl.state === 'swing') { if (!this.on && pl.t > .05) { this.on = true; } if (this.on && this.wait < 0 && pl.om > 0 && pl.th > (pl.sw.kind === 'bar' ? .3 : .55)) press(); } else if (this.on) { this.on = false; this.i++; } return; }
    if (s[0] === 'wall') { inp.wx = 0; inp.wz = -1; if (pl.state === 'wallrun') { this.on = true; if (pl.p.z < s[1] && this.wait < 0) press(); } else { if (!this.on) inp.wx = pl.p.x > 0 && s[1] > -215 ? .35 : -.45; if (this.on) { this.on = false; this.i++; } } return; }
    if (s[0] === 'shaft') { inp.wx = 0; inp.wz = -.4; if (pl.p.y > 17.8 && pl.state === 'ground') { this.i++; return; } if (pl.state === 'air') { const sg = pl.kicks % 2 ? -1 : 1; inp.wx = sg; inp.wz = pl.p.y > 15.7 ? -1.5 : 0; const f = pl.W.faces(pl.p, .55, []).find(q => q.nx * sg < -.5 && q.top > pl.p.y + 1); if (f && this.wait < 0 && pl.v.y < 5 && pl.p.y < 16.6) { press(); this.wait = .15; } } else if (pl.state === 'ground' && pl.t > .4) press(); else if (pl.state === 'hang' || pl.state === 'climb') { inp.wx = 0; inp.wz = -1; } return; }
    if (s[0] === 'zip') { aim(7.8, -284); if (pl.state === 'zip') { this.on = true; aim(45, -150); } else if (this.on) { this.on = false; this.i++; } else if (pl.state === 'ground' && pl.t > .5) press(); return; }
    const l = aim(s[0], s[1]);
    if (this.idle > .7 && this.wait < 0) { press(); this.idle = 0; }
    if (l < s[2]) { if (s[3] === 'jump') { if (pl.state === 'ground') { press(); this.i++; } } else { if (s[3] === 'slide') { inp.slidePressed = true; this.sl = .75; } this.i++; } }
  }
}
