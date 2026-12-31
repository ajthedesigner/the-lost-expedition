// Every place has its own light. Each mood is a set of numbers for the sun, the bounced light, the air and the final grade;
// they fade into each other by where she stands, and the way out of the temple has one of its own.
import * as THREE from 'three';
import { smooth, damp } from './collide.js';
const C = h => new THREE.Color(h), A = (a, b, c) => new THREE.Vector3(a, b, c);
//           sun colour, power   sky bounce, ground bounce, power  room light   mist, density, god rays   shadows tint        highlights tint      contrast, colour, exposure
const mood = (sun, sp, sky, gnd, hp, env, mist, dens, vol, lo, hi, con, sat, exp) => ({ sun: C(sun), sky: C(sky), gnd: C(gnd), mist: C(mist), lo: A(...lo), hi: A(...hi), n: [sp, hp, env, dens, vol, con, sat, exp] });
export const MOODS = {
  floor:  mood('#ffd9a4', 10.5, '#8fb7a4', '#4f5a26', .62, .74, '#7f9c8c', .0082, .0128, [.90, 1.03, 1.02], [1.06, 1.01, .90], 1.10, 1.06, 1.03), // deep green shade, gold shafts
  giant:  mood('#ffcf90', 11.0, '#a9c08e', '#6b5a2a', .66, .74, '#a3a784', .0076, .0120, [.93, 1.02, .97], [1.08, 1.0, .86], 1.09, 1.07, 1.03), // warm light high in the leaves
  gorge:  mood('#fff0d2', 9.2, '#a8d0e4', '#4b6f6c', .78, .92, '#a9c6cc', .0052, .0062, [.88, 1.01, 1.09], [1.03, 1.01, .95], 1.07, 1.04, 1.0), // open, wet and blue
  cause:  mood('#ffe0b0', 9.4, '#9fc0b8', '#5c5f3c', .64, .80, '#9db3a4', .0062, .0074, [.90, 1.0, 1.04], [1.05, 1.0, .92], 1.12, 1.0, .99), // cold stone, hard shadow
  court:  mood('#ffcb82', 10.8, '#e0c090', '#8a5f2c', .88, .98, '#dcb884', .0048, .0056, [.98, .98, .95], [1.08, 1.0, .84], 1.06, 1.08, 1.02), // honey
  escape: mood('#ffb274', 9.6, '#c39a78', '#5a3a26', .76, .82, '#ab8c70', .0068, .0066, [.98, .95, .98], [1.07, .985, .86], 1.13, 1.0, .99), // dust and fire
  shrine: mood('#ffb27a', 8.8, '#86a8c8', '#3e6668', .78, .84, '#b59a9a', .0068, .0070, [.88, .97, 1.12], [1.10, .98, .86], 1.10, 1.08, 1.0), // evening on the river
};
const NAMES = Object.keys(MOODS), W = Object.fromEntries(NAMES.map(n => [n, 0]));
/** How much of each mood applies at a point; always adds up to one. */
export function weigh(p, taken) {
  const z = p.z, st = [['floor', 1], ['giant', smooth(-54, -76, z)], ['gorge', smooth(-104, -120, z)], ['cause', smooth(-166, -180, z)], ['court', smooth(-228, -250, z)]];
  for (const n of NAMES) W[n] = 0; let rest = 1; for (let i = st.length - 1; i >= 0; i--) { const w = rest * st[i][1]; W[st[i][0]] = w; rest -= w; }
  if (taken) { const e = smooth(18, 38, p.x); for (const n of NAMES) W[n] = 0; W.escape = 1 - e; W.shrine = e; } return W;
}
const now = MOODS.floor, cur = { sun: now.sun.clone(), sky: now.sky.clone(), gnd: now.gnd.clone(), mist: now.mist.clone(), lo: now.lo.clone(), hi: now.hi.clone(), n: now.n.slice() }, tmp = { c: C('#000'), v: A(0, 0, 0) };
export function mix(p, taken, dt, k = 1.6) {
  const w = weigh(p, taken), a = 1 - Math.exp(-k * dt);
  for (const f of ['sun', 'sky', 'gnd', 'mist']) { const c = tmp.c.setRGB(0, 0, 0); for (const n of NAMES) if (w[n]) { const m = MOODS[n][f]; c.r += m.r * w[n]; c.g += m.g * w[n]; c.b += m.b * w[n]; } cur[f].lerp(c, a); }
  for (const f of ['lo', 'hi']) { const v = tmp.v.set(0, 0, 0); for (const n of NAMES) if (w[n]) v.addScaledVector(MOODS[n][f], w[n]); cur[f].lerp(v, a); }
  cur.n.forEach((x, i) => { let s = 0; for (const n of NAMES) s += MOODS[n].n[i] * w[n]; cur.n[i] = damp(x, s, k, dt); }); return cur;
}
