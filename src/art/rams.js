// The swinging logs that guard the way to the sun: a timber frame, two ropes and a trunk with red bands. Where they are and whom they hit is worked out in level.js.
import * as THREE from 'three';
import { M, C } from './materials.js'; import { Kit, V3 } from './kit.js';
export class Rams {
  constructor(scene, L) {
    this.L = L; const f = new Kit(), wood = (t, a) => C('#6e5233').lerp(C('#a07c4c'), .5 + .5 * Math.sin(a * 3 + t * 5));
    // the frames never move: one mesh for all of them. Posts are drawn with the rest of the timber
    for (const r of L.rams) { const y = r.y + r.len, k = r.w, rx = .6 * r.half / .95; f.tube([new V3(r.x - k - .32, y + .04, r.z), new V3(r.x, y - .03, r.z), new V3(r.x + k + .32, y + .02, r.z)], .17, 10, wood, { cap: true }); for (const s of [-1, 1]) { f.tube([new V3(r.x + s * k, y - 1.25, r.z), new V3(r.x + s * (k - 1.2), y - .08, r.z)], .085, 8, wood, { cap: true }); for (const q of [-.09, 0, .09]) f.tube([-1, -.5, 0, .5, 1].map(u => new V3(r.x + s * k + q + Math.sin(u * 3.1) * .02, y + Math.cos(u * Math.PI) * .24, r.z + Math.sin(u * Math.PI) * .27)), .035, 6, C('#c9a162')); for (const q of [-rx, rx]) if (s > 0) f.tube([0, .25, .5, .75, 1].map(u => new V3(r.x + q, y + Math.cos(u * 6.283) * .2, r.z + Math.sin(u * 6.283) * .2)), .045, 6, C('#c9a162')); } }
    scene.add(Object.assign(f.mesh(M.wood), { castShadow: true, receiveShadow: true }));
    const k = new Kit(), N = 22, pts = Array.from({ length: N + 1 }, (_, i) => new V3(-.95 + 1.9 * i / N, 0, 0)), red = C('#b5281a'), red2 = C('#d8432a');
    k.tube(pts, (t, a) => .41 * (1 + .035 * Math.sin(a * 5 + t * 2) + .02 * Math.sin(a * 13)) * (t < .035 || t > .965 ? .86 : 1) + (Math.abs(Math.abs(t - .5) - .34) < .075 ? .022 : 0), 22, (t, a) => Math.abs(Math.abs(t - .5) - .34) < .075 ? red.clone().lerp(red2, .5 + .5 * Math.sin(a * 7)) : wood(t, a).multiplyScalar(.8), { cap: C('#c99a5e') });
    for (const x of [-.6, .6]) for (const q of [-.055, .055]) k.tube(Array.from({ length: 13 }, (_, i) => new V3(x * .35 / .35 + q, Math.cos(i / 12 * 6.283) * .45, Math.sin(i / 12 * 6.283) * .45)), .045, 6, C('#c9a162'));
    const rope = new Kit(); rope.tube([new V3(0, 0, 0), new V3(0, -1, 0)], .038, 7, (t, a) => C('#c9a162').multiplyScalar(.8 + .2 * Math.sin(a * 3))); const rg = rope.geo(), lg = k.geo();
    this.all = L.rams.map(r => { const g = new THREE.Group(), log = new THREE.Mesh(lg, M.wood), rp = [-.6, .6].map(u => u * r.half / .95).map(x => { const m = new THREE.Mesh(rg, M.wood); m.position.set(r.x + x, r.y + r.len, r.z); m.scale.y = r.len - .42; m.castShadow = true; g.add(m); return m; }); log.scale.x = r.half / .95; log.castShadow = log.receiveShadow = true; g.add(log); scene.add(g); return { r, g, log, rp }; }); this.update(V3tmp);
  }
  update(p) { for (const q of this.all) { const r = q.r; q.g.visible = Math.hypot(p.x - r.x, p.z - r.z) < 75; if (!q.g.visible) continue; q.log.position.set(r.lx, r.ly, r.z); q.log.rotation.x = Math.sin(r.a * 1.7) * .05; for (const m of q.rp) m.rotation.z = r.a; } }
}
const V3tmp = new V3(0, 0, 0);
