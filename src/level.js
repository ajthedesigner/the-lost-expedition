// The course. Everything you can touch is declared here; the art modules read the same list.
import { World, V, smooth, lerp, clamp } from './collide.js';

export const WATER = -14, KILL_GORGE = -13.4;
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(h2(i, j), h2(i + 1, j), a), lerp(h2(i, j + 1), h2(i + 1, j + 1), a), b) * 2 - 1;
}
export const fbm = (x, z) => noise(x, z) * .6 + noise(x * 2.1 + 9, z * 2.1) * .28 + noise(x * 4.3, z * 4.3 + 5) * .12;

/** Centre line of the path. */
export const pathX = z => z > -58 ? 5 * Math.sin(z / 15) * smooth(2, -10, z) * smooth(-58, -48, z) : 0;

/** Which way the course runs from here, for the camera. */
const heading = L => p => { if (p.x > 18 && p.y < -4 && p.z > -170) { const n = SHRINE.find(a => a[1] > p.z + 1.2) || [31, -112]; return Math.atan2(n[0] - p.x, n[1] - p.z); } if (!L.zip.locked && p.z < -262 && p.x < 9) return Math.atan2(L.zip.a.x - p.x, L.zip.a.z - p.z); if (p.x > 25) return Math.atan2(L.finish.x - p.x, L.finish.z + 6 - p.z); return Math.atan2(pathX(p.z - 7) - pathX(p.z), -7); };
/** x and z limits of the playable strip at a point. */
/** The way over the river: the dock, four stones that do not hold, the shrine steps. */
const SHRINE = [[43.6, -142], [39.6, -138], [34.6, -135.4], [30.6, -132], [31, -123]];
const bound = (x, z) => { const c = pathX(z), w = z > -58 ? 14.6 : z > -106 ? 15 : z > -167 ? 0 : z > -230 ? 15.5 : 17.5; return w ? [c - w, c + w, -299, 11] : [-34, 25, -299, 11]; };
/** 1 inside the gorge or the river valley, 0 on the plateaus. */
export function gorge(x, z) {
  const wob = noise(x * .12, 3.3) * 2.2 * smooth(6, 16, Math.abs(x));
  const a = smooth(-110.5 + wob, -113.5 + wob, z) * smooth(-169.5 - wob, -167 - wob, z) * smooth(-40, -35, x + noise(z * .2, 1) * 2);
  const w2 = noise(z * .11, 7.7) * 2.5, b = smooth(-160, -164, z) * smooth(19 + w2, 27 + w2, x);
  return Math.max(a, b);
}
const chasm = (x, z) => smooth(-196.6, -197.6, z) * smooth(-226.4, -225.4, z) * smooth(-17, -13, x);

export function height(x, z) {
  let g = 0;
  g = lerp(g, 3, smooth(-60.6, -61.4, z));
  g = lerp(g, 9, smooth(-160, -167, z));
  g = lerp(g, 18, smooth(-235.6, -236.4, z));
  const far = z < -61 ? 15 : 12, d = Math.abs(x - pathX(z)), n = fbm(x * .06, z * .06);
  // jungle banks close the corridor in on both sides
  const bank = Math.max(smooth(far - 1, far + 13, d + n * 3), smooth(8.5, 22, z + n * 2)) * (9 + n * 5) + Math.max(0, d - far - 12) * .12;
  let y = g + bank + fbm(x * .11, z * .11) * lerp(.28, 1.1, smooth(5, 12, d));
  if (z > -60) { // stream
    const s = z + 44.5 + Math.sin(x * .16) * 1.2; y -= Math.exp(-s * s / 5.2) * 1.55;
  }
  // slabs sit level where ruins need a clean footing
  if (z < -160 && d < 13) y = lerp(y, g - .06, .85);
  y = lerp(y, -5, chasm(x, z) * (1 - smooth(14, 24, x)));
  const go = gorge(x, z);
  if (go > 0) y = lerp(y, -17.5 + fbm(x * .1, z * .1) * 1.2 + smooth(52, 70, x) * 26, go);
  { // a cut through the hill keeps the zipline and its camera clear
    const t = clamp(((x - 7.8) * 37.2 + (z + 284) * 127) / 17512.8, 0, 1), d = Math.hypot(x - 7.8 - 37.2 * t, z + 284 - 127 * t), top = 31.4 - 41 * t - Math.sin(t * Math.PI) * 3.5 - 6.5;
    if (t > .03 && d < 17 && y > top) y = lerp(y, top + fbm(x * .12, z * .12) * .8, smooth(17, 8, d) * smooth(.03, .10, t) * smooth(12, 16, x));
  }
  return y;
}

export function buildLevel() {
  const W = new World(height), L = { world: W, boxes: [], trunks: [], logs: [], bars: [], vines: [], seeds: [], masks: [], checks: [], deco: [], hints: [] };
  const box = (x, y0, z, w, h, d, o = {}) => { const s = W.add({ type: 'box', x, y: y0 + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw: 0, kind: 'stone', ...o }); L.boxes.push(s); return s; };
  const trunk = (x, z, r, y0, y1, o = {}) => { const s = W.add({ type: 'cyl', x, z, r, y0, y1, kind: 'tree', ...o }); L.trunks.push(s); return s; };
  const log = (a, b, r, o = {}) => { const s = W.add({ type: 'cap', a: V(...a), b: V(...b), r, kind: 'log', ...o }); L.logs.push(s); return s; };
  const bar = (x0, x1, y, z, o = {}) => { const s = { kind: 'bar', a: V(x0, y, z), b: V(x1, y, z), len: 1.25, ...o }; W.swings.push(s); L.bars.push(s); return s; };
  const vine = (x, y, z, len, o = {}) => { const s = { kind: 'vine', a: V(x, y, z), len, ...o }; W.swings.push(s); L.vines.push(s); return s; };
  const seed = (...p) => L.seeds.push(V(...p));
  const line = (a, b, n, arc = 0) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; seed(lerp(a[0], b[0], t), lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * arc, lerp(a[2], b[2], t)); } };
  const check = (name, x, y, z, yaw, r = 9) => L.checks.push({ name, p: V(x, y, z), yaw, r });
  const hint = (z0, z1, t, y0 = -99, y1 = 99) => L.hints.push({ z0, z1, t, y0, y1 });
  const px = pathX, H = height;

  // 1. Fern Floor ---------------------------------------------------------------------------------
  check('Fern Floor', 0, H(0, 4), 4, Math.PI);
  { const x = px(-14); log([x - 7, .42, -13.2], [x + 6.5, .5, -14.6], .45); }
  { const x = px(-24); box(x - 1.2, -.3, -24, 5.6, 1.35, 1.1, { yaw: .1 }); box(x + 4.4, -.4, -23.4, 2.4, 2.9, 1.6, { yaw: -.2 }); box(x - 6.3, -.4, -24.4, 2.2, 2.2, 1.7, { yaw: .3 }); }
  { const x = px(-34); log([x - 11, 2.5, -33], [x + 11, 2.15, -35], 1.02, { kind: 'fallen' }); }
  { const x = px(-44); box(x + .2, -2, -44.4, 1.9, 1.95, 1.8, { yaw: .3, kind: 'rock' }); box(x - 4.4, -2, -44.9, 2, 1.85, 1.9, { yaw: .7, kind: 'rock' }); box(x + 4.6, -2, -44.6, 2.1, 1.9, 1.9, { yaw: -.4, kind: 'rock' }); }
  { const x = px(-53); box(x + 1.5, -.4, -53.4, 4.4, 1.75, 3, { yaw: -.08 }); box(x - 6, -.4, -52.4, 3, 3.6, 2.2, { yaw: .25 }); }
  // terrace wall
  for (let i = -3; i <= 3; i++) box(i * 4.6, -.6, -61 + (i % 2) * .12, 4.6, 3.62 + (i === -2 || i === 3 ? .9 : 0), 2.3, { kind: 'wall' });
  box(-3.6, -.4, -58.9, 3, 1.75, 2); // a step for the slower line
  line([0, 1, -3], [px(-9), 1, -9], 4); line([px(-12), 1.5, -12], [px(-16.6), 1.3, -16.6], 3, .8);
  line([px(-28), .75, -28.5], [px(-38), .75, -38.5], 6); line([px(-42), 1.3, -41.6], [px(-47.4), 1.3, -47.4], 5, 1.3); line([1.2, 2.4, -53], [0, 4.4, -61], 4);
  hint(8, -8, 'Hold forward. You vault on your own.'); hint(-64, -72, 'Red bands swing. Time it, or go under with Shift.', -99, 6); hint(-274.5, -279, 'Under it with Shift. The sun is right behind.', 27); hint(-174, -190, 'Red bands swing. Time it, or go under with Shift.', 5); hint(-20, -36, 'Shift: slide under the trunk'); hint(-36, -50, 'Space: jump. Press it again in the air to flip.'); hint(-50, -62, 'Jump at the wall. You will grab the edge.');

  // 2. The Old Giant ------------------------------------------------------------------------------
  check('The Old Giant', 0, 3, -66, Math.PI, 9);
  trunk(-5.4, -82.2, .95, 1.5, 36, { climb: [3, 9.2], kind: 'young' });
  const giant = trunk(0, -84, 1.75, 2, 34, { climb: [7.6, 13.1], exit: { a: Math.PI * .394, r: 2.75, y: 13.72 }, kind: 'giant' });
  log([1.9, 13.0, -84.6], [2.4, 13.6, -101.5], .72, { kind: 'bough' }); W.shapes.at(-1).nocam = true;
  box(2.6, 13.15, -85.4, 2.6, .55, 2.8, { kind: 'shelf', yaw: -.3 });
  trunk(5.6, -110.4, 1.35, 1, 36, { kind: 'giant' });
  log([4.9, 13.2, -109.6], [1.6, 13.3, -108.2], .5, { kind: 'bough' });
  log([2.0, 13.25, -106], [-.2, 13.6, -117.4], .7, { kind: 'bough' });
  box(-10.5, 2.6, -75, 2.6, 1.5, 2.2, { yaw: .4 }); box(6.8, 2.6, -73, 2, 3.8, 2, { yaw: .2 }); box(8, 2.6, -79, 3.6, 1.6, 2.4, { yaw: -.3 });
  trunk(-7.6, -94, 1.15, 1.5, 34, { climb: [3, 11.3], exit: { a: Math.PI * .422, r: 1.75, y: 11.9 } });
  box(-6, 11.4, -94.4, 2.3, .5, 2.4, { kind: 'shelf', yaw: .2 });
  log([-5.4, 11.35, -95], [1.3, 13.1, -100.8], .58, { kind: 'bough' });
  line([-3.2, 3.9, -73], [-4.8, 3.9, -77.6], 3); line([-5.4, 5.2, -80.6], [-5.4, 8.4, -80.6], 4); line([-4, 9.6, -80.9], [-2.4, 9.9, -81.6], 3, .5); line([-1.5, 10.8, -82], [-1.2, 12.6, -81.9], 3); line([2, 14.9, -88], [2.3, 15.3, -99.5], 7); line([2.2, 15.9, -103], [1.9, 15.2, -106.4], 3, .5); line([1.2, 15, -109], [0, 15.4, -116], 5);
  hint(-66, -84, 'Jump onto the marigold wraps to climb. Take the smaller tree first.', -99, 6); hint(-78, -84, 'Hold D and press Space: leap to the Old Giant', 6, 9.4); hint(-78, -88, 'W climbs. Space lunges upwards.', 9.4, 13.4); hint(-84, -108, 'Follow the bough', 12);

  // 3. The Gorge ----------------------------------------------------------------------------------
  check('The Gorge', .4, 14.2, -112, Math.PI, 7); L.checks.at(-1).minY = 11;
  L.checks.push({ name: 'The Gorge', p: V(-7, 3.05, -106), yaw: Math.PI, r: 6, quiet: true, maxY: 8 });
  bar(-3.2, 3.2, 17.5, -122); bar(-3.2, 3.2, 17.9, -128);
  vine(0, 31, -137.5, 14.6); vine(.3, 31, -149, 15.2); vine(0, 30, -160, 15.6);
  line([-.1, 16.8, -119], [0, 18.1, -120.4], 2); line([0, 18.7, -124], [0, 19, -126], 2); line([0, 18.6, -131], [0, 17.6, -134], 3); line([0, 16.6, -142], [.2, 16.6, -145], 3); line([.2, 15.6, -153.5], [0, 15.4, -156.5], 3); line([0, 14.4, -164.5], [0, 10.6, -170], 4);
  // low line: river pillars
  [[-8.6, 1.2, -116], [-11.2, 1.9, -121.6], [-8.4, 1.4, -127.4], [-10.9, 2.3, -133], [-8.6, 1.5, -138.8], [-11.4, 2.4, -144.4], [-9.4, 1.8, -150.2], [-8, 2.5, -156], [-8.2, 1.9, -161.6]].forEach(([x, y, z], i) => { box(x, -19, z, 2.7, y + 19, 2.7, { yaw: i * .37, kind: 'pillar' }); seed(x, y + 1, z); });
  for (let i = -4; i <= 3; i++) box(i * 4.4 + 1, -20, -168.4 + Math.abs(i % 2) * .3, 4.4, 29.06, 4, { kind: 'cliff', climb: i === -2 ? [0, 9.1] : null });
  hint(-106, -122, 'Run off the end, press Space, grab the bar', 11); hint(-122, -130, 'Space lets go on the upswing', 10); hint(-130, -164, 'Swing, then Space to launch', 6); hint(-108, -164, 'The low line is slower, but it holds', -5, 7);

  // 4. Broken Causeway ----------------------------------------------------------------------------
  check('Broken Causeway', 0, 9.05, -174, Math.PI, 9);
  box(-5, 8.6, -180, 1.6, 4.6, 1.6, { kind: 'pillar' }); box(5, 8.6, -180, 1.6, 6.4, 1.6, { kind: 'pillar' }); box(-5, 8.6, -188, 1.6, 6, 1.6, { kind: 'pillar' }); box(5, 8.6, -188, 1.6, 3.2, 1.6, { kind: 'pillar' });
  log([-5, 9.35, -183.6], [6.5, 9.5, -184.4], .5, { kind: 'column' });
  box(0, 0, -194.6, 9, 9.12, 4.6, { kind: 'slab' });
  box(4.8, -6, -205.2, 2.2, 24.6, 17.6, { kind: 'wall', run: true });
  box(-3.4, -6, -217.8, 2.2, 24.2, 14, { kind: 'wall', run: true });
  // slow line through the same gap
  box(-7.6, -6, -201.4, 2.6, 14.6, 2.6, { kind: 'pillar' }); box(-10, -6, -207.2, 2.6, 15.6, 2.6, { kind: 'pillar', yaw: .3 }); box(-9.8, -6, -213.6, 2.6, 15, 2.6, { kind: 'pillar', yaw: .1 }); box(-10.2, -6, -220, 2.6, 15.8, 2.6, { kind: 'pillar', yaw: .5 });
  box(0, -6, -229.6, 22, 15.1, 7.4, { kind: 'slab' });
  // chimney, then the long face with a vine curtain
  box(-3.0, 9, -232.4, 2.4, 11.2, 6.4, { kind: 'wall' }); box(3.0, 9, -232.4, 2.4, 11.2, 6.4, { kind: 'wall' });
  box(0, 6, -236.5, 3.8, 12.08, 2.2, { kind: 'wall' });
  box(-9.3, 6, -236.5, 10.2, 12.08, 2.2, { kind: 'wall' }); box(9.3, 6, -236.5, 10.2, 12.08, 2.2, { kind: 'wall', climb: [9, 18.1] });
  for (const q of [-1, 1]) W.add({ type: 'box', x: q * 3.05, y: 12, z: -236.5, hx: 1.16, hy: 6.02, hz: 1.1, yaw: 0, kind: 'fill', nograb: true, nocam: true }); // cracks behind the chimney walls: a fall in there had no way out
  line([2.7, 11.8, -201], [2.8, 11.6, -211], 5, 1); line([1.2, 12.4, -213], [-1.4, 12.4, -216], 3, .5); line([-1.6, 11.9, -218.5], [-1.6, 11.4, -222], 3); [11.6, 13.2, 14.8, 16.4, 18].forEach((y, i) => seed(i % 2 ? .9 : -.9, y, -232.6));
  hint(-190, -214, 'Jump at the turquoise mural to run along it. Space kicks off.', 5); hint(-226, -236, 'Kick between the walls, or climb the vines on the right', 5, 17);

  // 5. Sun Court ----------------------------------------------------------------------------------
  check('Sun Court', 0, 18.1, -239.5, Math.PI, 6); L.checks.at(-1).minY = 17;
  [[0, 1.3, -245], [2.4, 2.3, -250.8], [-.2, 3.1, -256.6]].forEach(([x, y, z], i) => { box(x, 17, z, 2.6, y + 1, 2.6, { kind: 'pillar', yaw: i * .3 }); seed(x, 18 + y + 1, z); });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(s * 9.6, 17.5, -243 - i * 7, 1.7, 5 + ((i * 7 + s) % 3) * 1.3, 1.7, { kind: 'pillar' });
  for (let i = 0; i < 5; i++) { const w = 24 - i * 4, z0 = -264 - i * 2.7, z1 = -294 + i * 2.2; box(0, i ? 18 + i * 2 : 17.5, (z0 + z1) / 2, w, i ? 2 : 2.5, z0 - z1, { kind: 'temple', tier: i }); }
  for (let i = 0; i < 24; i++) { const y = 18 + (i + 1) * 10 / 24; box(0, 17.5, -261.2 - i * .56 - .28, 6.4, y - 17.5, .57, { kind: 'stair', nograb: true }); }
  box(0, 28, -283.6, 1.3, 1.15, 1.3, { kind: 'altar' });
  L.idol = V(0, 30.0, -283.6);
  // the high line: up a tree, along its bough, straight onto the temple roof
  trunk(-7.4, -255, 1.0, 16, 48, { climb: [18, 26.6], exit: { a: Math.PI * .186, r: 1.6, y: 27.32 }, kind: 'young' }); log([-6.9, 26.65, -255.3], [-2.4, 26.95, -274.4], .62, { kind: 'bough' }); W.shapes.at(-1).nocam = true;
  line([-7.4, 20, -253.4], [-7.4, 25.4, -253.4], 4); line([-6, 28.2, -259], [-3.2, 28.5, -271], 5);
  line([0, 20, -264.5], [0, 28.4, -274], 6);
  hint(-240, -262, 'Hop the pillars, or climb the tree on the left', 17, 25); hint(-262, -283, 'Take the Sun Idol', 17);

  // 6. Way out ------------------------------------------------------------------------------------
  const zip = { a: V(7.8, 31.4, -284), b: V(45, -9.6, -157), sag: 3.5, locked: true }; W.zips.push(zip); L.zip = zip;
  box(6.3, 27.6, -284, 4.8, .4, 4.2, { kind: 'dock' }); box(8.1, 20, -286.4, .5, 12, .5, { kind: 'post' }); box(8.1, 20, -281.4, .4, 7.8, .4, { kind: 'post' }); box(45.6, -14, -154.6, .55, 5, .55, { kind: 'post' });
  box(45, -15, -152, 5.4, 1.7, 11, { kind: 'dock' });

  // 7. The Drowned Shrine: over the river on stones that go down under her, to the door the sun came from
  L.dockCheck = { name: 'Drowned Shrine', p: V(45, -13.3, -155), yaw: 0, r: 5, maxY: 0 };
  L.sinks = [[43.6, -12.75, -142, .2], [39.6, -12.2, -138, .7], [34.6, -11.7, -135.4, 1.2], [30.6, -11.2, -132, .4]].map(([x, y, z, yaw]) => { const s = box(x, -21, z, 2.8, y + 21, 2.8, { yaw, kind: 'sink' }); return Object.assign(s, { top: y, t: -1, vy: 0 }); });
  box(31, -19, -120.5, 14, 8.4, 14, { kind: 'slab' }); box(31, -10.7, -114.4, 9.4, 6.6, 1.6, { kind: 'wall' });
  for (const [x, h] of [[25.2, 6.2], [36.8, 3.1]]) for (const z of [-125.8, -119.6]) box(x, -10.7, z, 1.5, z < -122 ? h : 6.6 - h * .3, 1.5, { kind: 'pillar' });
  L.finish = V(31, -10.6, -122.4);
  L.hints.push({ z0: -140, z1: -158, y0: -20, y1: -4, t: 'The stones will not hold. Do not stop', late: true });

  // the journal of the first expedition: six pages, each a step or two off the fast line
  L.pages = [[pathX(-9) + 3.4, -9, 9], [-4.2, -68, 9], [2.9, -97.6, 18], [3.2, -176.2, 12], [-4.6, -240.2, 21], [46.7, -149, 0]].map(([x, z, y]) => V(x, W.support(x, z, y).y + .95, z));

  // Jade masks, off the fast line
  L.masks = [V(px(-34) - 9.2, 4.6, -33.2), V(-6, 13, -94.4), V(-29, -9.6, -140), V(-10.2, 11, -220), V(0, 23.4, -290.8)];
  box(-29, -19, -140, 4, 8.2, 4, { kind: 'rock', yaw: .4 }); box(-18.6, -19, -139, 2.8, 17.6, 2.8, { kind: 'pillar', yaw: .2 }); box(-24, -19, -140, 2.6, 12.4, 2.6, { kind: 'pillar', yaw: .5 });

  // Background giants: solid where they can be reached
  const rnd = (i => () => (i = (i * 16807) % 2147483647) / 2147483647)(4711);
  for (let i = 0; i < 620 && L.deco.length < 118; i++) {
    const z = 22 - rnd() * 330, x = (rnd() - .5) * 120, d = Math.abs(x - px(z)); if (d < 15.5 || gorge(x, z) > .02 || (z < -196 && z > -227 && x > -16) || (z < -236 && d < 19)) continue;
    { const dx = zip.b.x - zip.a.x, dz = zip.b.z - zip.a.z, t = clamp(((x - zip.a.x) * dx + (z - zip.a.z) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - zip.a.x - dx * t, z - zip.a.z - dz * t) < 11) continue; }
    if (L.deco.some(t => Math.hypot(t.x - x, t.z - z) < 7)) continue;
    const r = .7 + rnd() * .95, y = H(x, z); L.deco.push({ x, z, r, y }); W.add({ type: 'cyl', x, z, r, y0: y - 2, y1: y + 40, kind: 'deco' });
  }
  /** Stones on the river: each one starts to go a moment after she lands on it, and the ones behind her go anyway. */
  L.sink = (dt, p, hit) => { L.sinks.forEach((s, i) => { const on = p.state === 'ground' && p.p.y < s.y1 + .3 && p.p.y > s.y1 - .3 && Math.hypot(p.p.x - s.x, p.p.z - s.z) < 2.1; if (on && s.t < 0) { s.t = 0; hit?.(s, 'crack'); for (let k = 0; k < i; k++) if (L.sinks[k].t < 0) L.sinks[k].t = .9; } if (s.t < 0) return; s.t += dt; if (s.t > 1.4 && s.y1 > -17) { if (!s.vy) hit?.(s, 'go'); s.vy = Math.min(5, s.vy + 1.3 * dt); const d = s.vy * dt; s.y -= d; s.y0 -= d; s.y1 -= d; if (on) p.p.y -= d; } }); };
  L.unsink = () => L.sinks.forEach(s => { const d = s.top - s.y1; s.y += d; s.y0 += d; s.y1 = s.top; s.t = -1; s.vy = 0; });
  // Swinging logs. Somebody did not want the sun to leave. Each hangs level on two ropes, low enough to hit her standing and high enough to slide under
  const RAM = { len: 4.4, r: .42, low: 1.35 }; L.ramT = 0;
  L.rams = [[0, -70.5, 3.5, 0], [0, -179.6, 3.0, .4], [0, -189.4, 3.0, 2.3], [0, -277.7, 3.2, 1.2, 3.5, 2.3]].map(([x, z, T, ph, w = 3.75, amp = 2.55, half = .95]) => { // the last one guards the idol. Not on the stairs: she cannot slide uphill there
    const y = W.support(x, z, 40).y + RAM.low; for (const s of [-1, 1]) box(x + s * w, Math.min(H(x + s * w, z), y) - .6, z, .42, y + RAM.len - Math.min(H(x + s * w, z), y) + .9, .42, { kind: 'post', nograb: true, nocam: true }); return { x, z, y, T, ph, w, amp, half, len: RAM.len, lx: x, ly: y, a: 0, side: 0, near: 9 }; });
  /** Where log r is at time t: offset to the side, height, rope angle. */
  L.ramAt = (r, t, o) => { const s = r.amp * Math.sin(t / r.T * Math.PI * 2 + r.ph); o.a = Math.asin(s / r.len); o.half = r.half; o.lx = r.x + s; o.ly = r.y + r.len * (1 - Math.cos(o.a)); return o; };
  /** Would it touch somebody h tall at x, y, dz away from it? */
  L.ramHits = (q, x, y, dz, h) => { const dx = Math.max(0, Math.abs(x - q.lx) - (q.half || .95)), dy = Math.max(0, q.ly - (y + h - .3), y + .3 - q.ly); return dx * dx + dy * dy + dz * dz < (RAM.r + .24) ** 2; };
  L.ram = (dt, p, on) => {
    L.ramT += dt; for (const r of L.rams) {
      const was = r.lx; L.ramAt(r, L.ramT, r); const dir = Math.sign(r.lx - was) || 1, dz = p.p.z - r.z; if ((was - r.x) * (r.lx - r.x) < 0 && Math.abs(dz) < 16) on?.('pass', r);
      const free = ['ground', 'air', 'slide'].includes(p.state), h = p.state === 'slide' || p.low ? .82 : 1.68; if (free && !p.dead && !(p.hurt > 0) && Math.abs(dz) < .8 && L.ramHits(r, p.p.x, p.p.y, dz, h)) { p.knock(dir, Math.sign(dz) * .35 || .35); r.near = 9; on?.('hit', r); }
      const side = Math.sign(dz); if (side && r.side && side !== r.side && Math.abs(dz) < 1 && free && !(p.hurt > 0) && side < 0 && Math.abs(p.p.x - r.lx) < 1.9 && p.p.y < r.y + 1) on?.('close', r); r.side = side;
    } };
  L.bound = bound; L.heading = heading(L); return L;
}
