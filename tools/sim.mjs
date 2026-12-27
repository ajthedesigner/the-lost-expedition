// node sim.mjs : runs the bot through the course without a browser
import { buildLevel, Player, Bot } from "./lib.mjs";
const L = buildLevel(), p = new Player(L), b = new Bot(), inp = { wx: 0, wz: 0, mx: 0, my: 0 }, dt = 1 / 120; const start = +process.argv[2] || 0; let last = '', stuck = 0, best = 0;
const need = 150;
for (let t = 0; t < need; t += dt) {
  b.drive(p, dt, inp); p.update(dt, inp);
  for (const e of p.events) { if (!['trick'].includes(e.type)) process.env.V && console.log('   ', e.type); } p.events.length = 0;
  if (b.route[b.i - 1]?.[3] === 'idol') L.zip.locked = false;
  const k = p.state + b.i; if (k !== last) { console.log(t.toFixed(2).padStart(6), p.state.padEnd(8), 'wp', b.i, JSON.stringify(b.route[b.i] || 'END'), `p ${p.p.x.toFixed(1)} ${p.p.y.toFixed(2)} ${p.p.z.toFixed(1)}  v ${p.speed.toFixed(1)} ${p.v.y.toFixed(1)} flow ${p.flow.toFixed(2)}`); last = k; }
  if (b.i !== best) { best = b.i; stuck = 0; } else stuck += dt;
  if (p.dead) { console.log('DEAD at', p.p.toArray().map(x => x.toFixed(1)).join(), 'wp', b.i); break; } if (stuck > 9) { console.log('STUCK', p.state, p.p.toArray().map(x => x.toFixed(2)).join(), 'wp', b.i); break; } if (b.i >= b.route.length) { console.log('FINISH', t.toFixed(2), 'score', p.score); break; }
}
