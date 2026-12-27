// node flips.mjs : the bot's run again, but flipping (or diving) in every jump it can. Air tricks must never cost a grab or a landing.
import { buildLevel, Player, Bot } from './lib.mjs';
for (const kind of ['flip', 'dive']) for (const at of [.12, .2, .3, .45]) {
  const L = buildLevel(), p = new Player(L), b = new Bot(), inp = { wx: 0, wz: 0, mx: 0, my: 0 }, dt = 1 / 120, n = {}; let t = 0, stuck = 0, i = 0, end = '';
  for (; t < 90; t += dt) {
    b.drive(p, dt, inp); if (p.state === 'air' && p.prev === 'ground' && !p.stunt && p.t > at && p.t < at + .02) inp[kind === 'flip' ? 'jumpPressed' : 'slidePressed'] = true;
    p.update(dt, inp); for (const e of p.events) if (e.type === 'flip') n[e.kind] = (n[e.kind] || 0) + 1; p.events.length = 0; if (b.route[b.i - 1]?.[3] === 'idol') L.zip.locked = false;
    if (b.i !== i) { i = b.i; stuck = 0; } else stuck += dt; if (p.dead) { end = 'DEAD at ' + p.p.toArray().map(x => x.toFixed(1)); break; } if (stuck > 9) { end = 'STUCK ' + p.state + ' ' + p.p.toArray().map(x => x.toFixed(1)); break; } if (b.i >= b.route.length) { end = 'finish ' + t.toFixed(2); break; }
  }
  console.log(kind, 'at', at, end, JSON.stringify(n), 'score', p.score);
}
