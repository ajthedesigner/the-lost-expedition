import * as THREE from 'three';
import { height, pathX, gorge, fbm, noise, WATER } from '../level.js';
import { smooth, clamp } from '../collide.js';
import { M, C } from './materials.js'; import { tidy } from './kit.js';

const GR = C('#477a3a'), GR2 = C('#769648'), DK = C('#22523c'), DIRT = C('#a68d64'), DIRT2 = C('#7d6646'), ROCK = C('#7f8a78'), ROCK2 = C('#4d635c'), SAND = C('#c9b27c'), WET = C('#3f5d52');
export function buildTerrain(scene, L) {
  // finer near the course, coarser on the flanks
  const xs = [], zs = []; for (let x = -92; x < -26; x += 2.4) xs.push(x); for (let x = -26; x < 26; x += .72) xs.push(x); for (let x = 26; x <= 100; x += 2.4) xs.push(x); for (let z = 40; z >= -345; z -= .85) zs.push(z);
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), mat = new Float32Array(nx * nz * 4), idx = [], n = new THREE.Vector3(), c = new THREE.Color(), t = new THREE.Color(), W = L.world;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], y = height(x, z), k = (j * nx + i) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; W.slope(x, z, n);
    const d = Math.abs(x - pathX(z)), f = fbm(x * .16, z * .16), g = noise(x * .45, z * .45);
    c.copy(GR).lerp(GR2, clamp(.5 + f * .9, 0, 1)).lerp(DK, smooth(9, 24, d) * .7);
    const path = smooth(3.2, 1.0, d + f * 1.6 + g * .5) * (z > -108 ? 1 : z < -166 && z > -262 ? .75 : 0) * (z < 14 ? 1 : 0); t.copy(DIRT).lerp(DIRT2, clamp(.5 + g, 0, 1)); c.lerp(t, path * .9);
    const st = smooth(.80, .60, n.y); c.multiplyScalar(.88 + .24 * clamp(.5 + noise(x * 1.7, z * 1.7), 0, 1)); t.copy(ROCK).lerp(ROCK2, clamp(.5 + noise(x * .2, y * .9 + z * .1) * .8, 0, 1)); c.lerp(t, st);
    if (y < WATER + 2.2) { t.copy(SAND).lerp(WET, smooth(WATER + .6, WATER - .8, y)); c.lerp(t, smooth(WATER + 2.2, WATER + .7, y) * (1 - st * .5)); }
    if (z < -39 && z > -50) { t.copy(SAND).lerp(WET, .5); c.lerp(t, smooth(-.35, -.9, y) * .85); }
    if (z < -196 && z > -227 && y < 4) c.lerp(WET, smooth(4, -3, y) * .8);
    // sit things on the ground: darken the soil next to anything solid
    let ao = 1; for (const s of W.near(x, z)) { let q = 9; if (s.type === 'cyl') q = Math.hypot(x - s.x, z - s.z) - s.r; else if (s.type === 'box') { if (s.y0 > y + 1.5 || s.y1 < y + .1) continue; const dx = x - s.x, dz = z - s.z; q = Math.hypot(Math.max(0, Math.abs(dx * s.cos - dz * s.sin) - s.hx), Math.max(0, Math.abs(dx * s.sin + dz * s.cos) - s.hz)); } else if (s.y0 < y + 1.6) { const u = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / (s.len2 || 1), 0, 1); q = Math.hypot(x - s.a.x - s.dx * u, z - s.a.z - s.dz * u) - s.r; } ao = Math.min(ao, .42 + .58 * smooth(-.2, 1.7, q)); }
    let wet = smooth(WATER + 1.6, WATER + .2, y); if (z < -38 && z > -51) wet = Math.max(wet, smooth(-.1, -.7, y)); if (z < -196 && z > -227 && y < 4) wet = Math.max(wet, smooth(4, -3, y) * .8); const K4 = (j * nx + i) * 4; mat[K4] = path; mat[K4 + 1] = clamp(.45 + smooth(5, 13, d) * .45 + f * .6, 0, 1); mat[K4 + 2] = wet; mat[K4 + 3] = ao;
    if (i < nx - 1 && j < nz - 1) { const a = j * nx + i, b = a + 1, e = a + nx, h = e + 1; idx.push(a, b, e, b, h, e); }
  }
  // split into slabs for culling
  const rows = 64; for (let j0 = 0; j0 < nz - 1; j0 += rows) {
    const j1 = Math.min(nz - 1, j0 + rows), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.slice(j0 * nx * 3, (j1 + 1) * nx * 3), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat.slice(j0 * nx * 4, (j1 + 1) * nx * 4), 4));
    const nor = new Float32Array((j1 - j0 + 1) * nx * 3); for (let j = j0; j <= j1; j++) for (let i = 0; i < nx; i++) { W.slope(xs[i], zs[j], n); const k = ((j - j0) * nx + i) * 3; nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z; } g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const id = []; for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, e = a + nx, h = e + 1; id.push(a, b, e, b, h, e); } g.setIndex(id); const m = new THREE.Mesh(tidy(g), M.terrain); m.receiveShadow = true; m.castShadow = false; m.renderOrder = .5; /* after everything that stands on it: less of its costly surface is drawn and then covered */ scene.add(m);
  }
}
