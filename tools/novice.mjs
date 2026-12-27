// What a first-time player might do, with the real camera steering "forward". node tools/novice.mjs
import { buildLevel, Player } from './lib.mjs'; const THREE = await import('three'); const { Cam } = await import('../src/camera.js');
const dt = 1 / 120, run = (name, fn, { from, sec = 40, yaw = Math.PI } = {}) => {
  const L = buildLevel(), p = new Player(L), c = new Cam(new THREE.PerspectiveCamera(), L.world), k = { x: 0, y: 0 }; if (from) p.reset(p.p.clone().set(...from), yaw); c.snap(p); const log = []; let worst = 0;
  for (let t = 0; t < sec; t += dt) { const i = { jumpPressed: false, slidePressed: false, jumpHeld: true, slideHeld: false }; k.x = k.y = 0; fn(t, k, i, p); const f = c.yaw; i.wx = Math.sin(f) * k.y - Math.cos(f) * k.x; i.wz = Math.cos(f) * k.y + Math.sin(f) * k.x; i.mx = k.x; i.my = k.y; p.update(dt, i); p.events.length = 0; c.update(p, p.p, dt); worst = Math.max(worst, Math.abs(p.p.x)); if (p.dead) { log.push(`DEAD ${t.toFixed(1)}`); break; } if (Math.floor(t / (sec / 8)) !== Math.floor((t - dt) / (sec / 8))) log.push(`${p.state} ${p.p.toArray().map(v => v.toFixed(1))} view ${((c.yaw - Math.PI) * 57.3).toFixed(0)}°`); }
  console.log(name, `max|x| ${worst.toFixed(1)}\n   ` + log.join('\n   '));
};
run('hold W only', (t, k) => { k.y = 1; }); run('hold S', (t, k) => { k.y = -1; }, { sec: 10 }); run('hold A', (t, k) => { k.x = -1; }, { sec: 10 }); run('hold D', (t, k) => { k.x = 1; }, { sec: 10 });
run('W, jump every second', (t, k, i) => { k.y = 1; i.jumpPressed = t % 1 < dt; }, { sec: 60 });
run('W on a bar, no second press', (t, k, i, p) => { k.y = 1; i.jumpPressed = !p.jj && p.p.z < -115.6 && (p.jj = 1) > 0; }, { from: [0, 14.4, -109.5], sec: 6 });
run('hang on the terrace and shimmy right', (t, k, i, p) => { if (p.state === 'hang' || p.state === 'climb') k.x = 1; else { k.y = 1; i.jumpPressed = t > .3 && t < .3 + dt; } }, { from: [3, .2, -56], sec: 9 });
