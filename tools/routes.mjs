// Checks every side route and mask can actually be reached. node tools/routes.mjs
import { buildLevel, pathX, Player } from './lib.mjs';
const L = buildLevel(), dt = 1 / 120, C = (q) => { const s = L.checks.filter(c => c.name === q); return s; };
const R = {
  'mask 1 (fallen trunk)': { from: [pathX(-34) - 9.2, 1, -27], pts: [[pathX(-34) - 9.2, -31.6, .8, 'j'], ['up', pathX(-34) - 9.2, -33.2, 3.2]], mask: 0 },
  'mask 2 (second tree)': { from: [-7.6, 3.2, -88], pts: [[-7.6, -92.2, 1, 'j'], ['up', -7.6, -94, 11.2], [-6, -94.4, .7]], mask: 1 },
  'second tree to the bough': { from: [-6, 12, -94.4], pts: [[-5.4, -95.2, .4], [1.0, -100.5, .9], [2.0, -97.5, .8], [2.25, -100.8, .8, 'j'], [1.6, -107, 1.4]], y: 13 },
  'low line': { from: [-7, 3.2, -106], pts: [[-7.4, -111.5, .8, 'j'], [-8.6, -116.6, .9, 'j'], [-11.2, -122.2, .9, 'j'], [-8.4, -128, .9, 'j'], [-10.9, -133.6, .9, 'j'], [-8.6, -139.4, .9, 'j'], [-11.4, -145, .9, 'j'], [-9.4, -150.8, .9, 'j'], [-8, -156.6, .9, 'j'], [-8.0, -162.2, .9, 'j'], ['up', -7.8, -170, 8.9]], y: 8.9 },
  'mask 3 (river rock)': { from: [-11.4, 2.5, -144.4], pts: [[-12.2, -143.8, .5, 'j'], [-19.2, -139.3, .8, 'j'], [-24.6, -140, .8, 'j'], [-29, -140, .8]], mask: 2 },
  'slow causeway + mask 4': { from: [-2.5, 9.2, -194], pts: [[-3.8, -196.3, .6, 'j'], [-8.0, -202.2, .8, 'j'], [-10, -208, .8, 'j'], [-9.8, -214.4, .8, 'j'], [-10.2, -220.6, .8, 'j'], [-8, -228, 1.2]], y: 9, mask: 3 },
  'vine wall beside the shaft': { from: [9.3, 9.2, -231], pts: [[9.3, -234.6, .8, 'j'], ['up', 9.3, -237, 18]], y: 18 },
  'high line (court tree to temple roof)': { from: [-7.4, 18.2, -249], pts: [[-7.4, -252.6, .9, 'j'], ['up', -7.4, -255, 27.2], [-6.4, -258, 1], [-2.6, -273.5, 1], [0, -278, 1]], y: 27.9 },
  'mask 5 (behind the altar)': { from: [2.4, 28.1, -281], pts: [[0, -291, .7]], mask: 4 },
  'Sun Court on the ground': { from: [0, 18.2, -240], pts: [[5.2, -248, 1], [5.2, -259, 1], [0, -262.5, 1], [0, -276, 1.2]], y: 27.5 },
};
for (const [name, r] of Object.entries(R)) {
  const p = new Player(L), inp = { wx: 0, wz: 0, mx: 0, my: 1 }; p.reset(L.finish.clone().set(...r.from), Math.PI); let i = 0, got = r.mask === undefined, held = 0, cool = 0, t = 0; const log = [];
  for (; t < 40 && !p.dead; t += dt) {
    held -= dt; cool -= dt; inp.jumpPressed = false; inp.jumpHeld = held > 0; const s = r.pts[i]; const press = () => { inp.jumpPressed = inp.jumpHeld = true; held = .5; cool = .5; };
    if (s) { const up = s[0] === 'up', x = up ? s[1] : s[0], z = up ? s[2] : s[1], dx = x - p.p.x, dz = z - p.p.z, l = Math.hypot(dx, dz) || 1; inp.wx = dx / l; inp.wz = dz / l;
      if (up) { if (p.p.y > s[3] && p.state === 'ground') { i++; } } else if (l < s[2]) { if (s[3] === 'j') { if (p.state === 'ground' && cool < 0) { press(); i++; } } else if (p.state === 'ground') i++; } } else { inp.wx = inp.wz = 0; }
    p.update(dt, inp); p.events.length = 0; if (r.mask !== undefined && p.p.clone().setY(p.p.y + .9).distanceTo(L.masks[r.mask]) < 1.5) got = true; const k = p.state + i; if (k !== log.k) { log.k = k; log.push(`${p.state}@${i} ${p.p.toArray().map(v => v.toFixed(1))}`); }
    if (i >= r.pts.length && got && p.state === 'ground' && (!r.y || p.p.y > r.y)) break;
  }
  const ok = i >= r.pts.length && got && !p.dead && (!r.y || p.p.y > r.y); console.log(ok ? 'ok  ' : 'FAIL', name, t.toFixed(1) + 's', ok ? '' : `step ${i} got ${got} dead ${p.dead}\n     ` + log.slice(-6).join(' | '));
}
