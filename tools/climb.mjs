// Left and right while holding on, as seen on screen with the real camera: right must go right on trunks, vine walls and ledges, from in front and from behind. node tools/climb.mjs
import { buildLevel, Player } from './lib.mjs'; const THREE = await import('three'); const { Cam } = await import('../src/camera.js');
const dt = 1 / 120, L = buildLevel(); let bad = 0, n = 0; const say = (ok, s) => { n++; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', s); };
const go = (p, c, x, y, sec, look) => { let d = 0; for (let t = 0; t < sec; t += dt) { const f = c.yaw, o = p.p.clone(), i = { wx: Math.sin(f) * y - Math.cos(f) * x, wz: Math.cos(f) * y + Math.sin(f) * x, mx: x, my: y, jumpPressed: false, jumpHeld: false, slidePressed: false, slideHeld: false }; p.update(dt, i); p.events.length = 0; if (look) c.idle = 0; c.update(p, p.p, dt); d += (p.p.x - o.x) * -Math.cos(f) + (p.p.z - o.z) * Math.sin(f); } return d; };
for (const s of L.world.shapes.filter(s => s.climb)) for (const a of s.type === 'cyl' ? [0, 1.57, 3.14, 4.71] : [0]) for (const off of [0, .8, 3.14]) for (const x of [1, -1]) {
  const p = new Player(L), y = Math.min(s.climb[1] - 2.5, s.climb[0] + 3); 
  if (s.type === 'cyl') p.reset(p.p.clone().set(s.x + Math.sin(a) * (s.r + .5), y, s.z + Math.cos(a) * (s.r + .5)), 0); else p.reset(p.p.clone().set(s.x, y, s.z + s.hz + .5), 0);
  const f = L.world.faces(p.p, 1.2, []).find(q => q.shape === s); if (!f) { console.log('no face', s.type, s.kind, JSON.stringify(s).slice(0, 200)); bad++; break; }
  p.startClimb(f); const c = new Cam(new THREE.PerspectiveCamera(), L.world); c.snap(p); c.yaw = Math.atan2(-p.n.x, -p.n.z) + off; go(p, c, 0, 0, .1, true); const d = go(p, c, x, 0, .35, true);
  say(p.state === 'climb' && d * x > .15, `${s.kind || s.type} side ${a} camera ${off} press ${x > 0 ? 'right' : 'left'}: ${p.state} moved ${d.toFixed(2)}`);
}
for (const x of [1, -1]) { const p = new Player(L); p.reset(p.p.clone().set(3, .2, -56), Math.PI); const c = new Cam(new THREE.PerspectiveCamera(), L.world); c.snap(p); for (let t = 0; t < 1.5 && p.state !== 'hang'; t += dt) { p.update(dt, { wx: 0, wz: -1, mx: 0, my: 1, jumpPressed: t > .3 && t < .3 + dt, jumpHeld: true, slidePressed: false, slideHeld: false }); c.update(p, p.p, dt); } go(p, c, 0, 0, .3); const d = go(p, c, x, 0, .4); say(p.state === 'hang' && d * x > .15, `terrace ledge press ${x > 0 ? 'right' : 'left'}: ${p.state} moved ${d.toFixed(2)}`); }
console.log(bad ? `${bad} of ${n} WRONG` : `all ${n} ok`); process.exit(bad ? 1 : 0);
