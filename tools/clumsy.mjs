// A clumsy player: late presses, wandering steering. Shows where people would fall. node tools/clumsy.mjs [runs] [wobble]
import { buildLevel, Player, Bot, FAST } from './lib.mjs'; const N = +process.argv[2] || 30, WOB = +process.argv[3] || .16, L = buildLevel(), dt = 1 / 120, fails = {}, times = []; let falls = 0;
const back = { 'Fern Floor': 0, 'The Old Giant': 9, 'The Gorge': 17, 'Broken Causeway': 23, 'Sun Court': 32 };
for (let n = 0; n < N; n++) {
  let sd = 77 + n * 913; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, p = new Player(L), b = new Bot(), inp = { wx: 0, wz: 0, mx: 0, my: 0 }; let q = [], ck = 0, best = 0, stuck = 0, t = 0, f = 0; L.zip.locked = true;
  for (; t < 400; t += dt) {
    b.drive(p, dt, inp); if (p.state === 'ground' && p.speed < 1 && stuck > 1.2 && R() < .02) inp.jumpPressed = true; if (inp.jumpPressed) { inp.jumpPressed = false; q.push(t + R() * .17); } if (q.length && q[0] <= t) { q.shift(); inp.jumpPressed = inp.jumpHeld = true; }
    const a = Math.sin(t * 1.7 + n) * WOB + Math.sin(t * 4.3 + n * 2) * WOB * .6, c = Math.cos(a), s = Math.sin(a), x = inp.wx, z = inp.wz; inp.wx = x * c - z * s; inp.wz = x * s + z * c;
    p.update(dt, inp); p.events.length = 0; if (b.route[b.i - 1]?.[3] === 'idol') L.zip.locked = false; if (b.i >= b.route.length || (b.i > 41 && p.state === 'ground' && p.p.distanceTo(L.finish) < 3.2)) break;
    for (let i = ck + 1; i < L.checks.length; i++) { const k = L.checks[i]; if (k.quiet) continue; if (Math.hypot(p.p.x - k.p.x, p.p.z - k.p.z) < k.r && (k.minY === undefined || p.p.y > k.minY) && p.state === 'ground') ck = i; }
    if (b.i > best) { best = b.i; stuck = 0; } else stuck += dt;
    if (process.env.T) { (globalThis.tr ||= []).push([p.state, ...p.p.toArray().map(v => +v.toFixed(2)), +p.v.y.toFixed(1), inp.jumpPressed ? 'J' : '']); if (tr.length > 500) tr.shift(); }
    if (p.dead || stuck > 10) { if (process.env.T == b.i && (globalThis.c = (globalThis.c || 0) + 1) < 4) { console.log('---', n); let l = ''; tr.forEach((r, i) => { if (r[0] !== l || r[5] || i % 40 === 0) console.log(r.join(' ')); l = r[0]; }); } const key = `${b.i} ${JSON.stringify(b.route[b.i - 1])}→${JSON.stringify(b.route[b.i])} ${p.dead ? 'fell' : 'lost'}`; fails[key] = (fails[key] || 0) + 1; f++; p.reset(L.checks[ck].p, L.checks[ck].yaw); b.i = back[L.checks[ck].name]; b.on = false; best = b.i; stuck = 0; q = []; }
  } falls += f; times.push(t);
} times.sort((a, b) => a - b); console.log(`${N} runs, falls per run ${(falls / N).toFixed(2)}, median ${times[N >> 1].toFixed(1)}s, best ${times[0].toFixed(1)}, worst ${times.at(-1).toFixed(1)}`); for (const [k, v] of Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(v, k);
