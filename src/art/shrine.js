// The Drowned Shrine: stones that sink, the sun door, lamps on the steps, and the journal pages left along the way.
import * as THREE from 'three';
import { M, C, patch } from './materials.js';
import { Kit, V3, fuse } from './kit.js';
import { block } from './ruins.js';
const TAU = Math.PI * 2, tinted = (g, h) => { const c = C(h), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export class Shrine {
  constructor(world, L) {
    const scene = this.all = new THREE.Group(); world.add(scene);
    this.L = L; this.door = 0; const add = (g, m, h, x, y, z) => { const q = new THREE.Mesh(h ? tinted(g, h) : g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; scene.add(q); return q; };
    // each stone has its own material only so that its surface travels down with it
    const geo = [block(71, { W: 1.4, H: .9, D: 1.4, chips: 7 }), block(72, { W: 1.4, H: .9, D: 1.4, chips: 6 }), block(73, { W: 1.4, H: .9, D: 1.4, chips: 8 })];
    this.sinks = L.sinks.map((s, i) => { const u = { uDrop: { value: 0 } }, m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { uniforms: u, drop: 1, fpars: 'uniform float uDrop;', pbr: { l: 4, s: .36, own: 0, drop: 1, tint: .75, k: 2.5, moss: .7, n: 1.2, b: 1.35 } }), g = new THREE.Group(); for (let k = 0; k < 5; k++) { const q = new THREE.Mesh(geo[(i + k) % 3], m), w = k ? 2.35 - (k % 2) * .15 : 2.8; q.scale.set(w, k ? .98 : .62, w); q.position.y = k ? -.62 - (k - .5) * .98 : -.31; q.rotation.y = k * 1.7 % .12; q.castShadow = q.receiveShadow = true; g.add(q); } fuse(g); g.position.set(s.x, s.y1, s.z); g.rotation.y = s.yaw; scene.add(g); return { s, g, u }; });
    // the sun door: rings of cut stone, a socket the shape of the idol, rays that light when it is brought home
    const x = L.finish.x, y = -7.2, z = -115.32; add(new THREE.TorusGeometry(2.35, .2, 10, 56), M.sunstone, '#d9b677', x, y, z); add(new THREE.CylinderGeometry(2.25, 2.25, .12, 56).rotateX(Math.PI / 2), M.jade, '#127f77', x, y, z + .06); add(new THREE.TorusGeometry(1.12, .11, 10, 44), M.gold, '#ffb52a', x, y, z - .04); add(new THREE.CylinderGeometry(.78, .78, .1, 40).rotateX(Math.PI / 2), M.sunstone, '#7d6236', x, y, z - .01);
    this.glow = new THREE.MeshStandardMaterial({ color: '#c98a2c', emissive: '#ffa028', emissiveIntensity: .1, metalness: .7, roughness: .4 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, g = new THREE.ConeGeometry(.13, i % 2 ? .62 : .84, 4); g.translate(0, 1.62, 0); g.rotateZ(a); const q = new THREE.Mesh(g, this.glow); q.position.set(x, y, z - .06); scene.add(q); }
    this.lamp = new THREE.MeshStandardMaterial({ color: '#ffcf80', emissive: '#ff9a30', emissiveIntensity: 2.4 }); for (const a of [-1, 1]) { add(new THREE.CylinderGeometry(.34, .24, .7, 12), M.sunstone, '#cda566', x + a * 3.6, -10.25, -117.2); const f = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 8).scale(1, .45, 1), this.lamp); f.position.set(x + a * 3.6, -9.88, -117.2); scene.add(f); } fuse(scene);
    // pages: a leaf of paper under a glint, pinned by a stone so it reads as left there on purpose
    const c = document.createElement('canvas'); c.width = 96; c.height = 128; const p = c.getContext('2d'); p.fillStyle = '#e9d9b0'; p.fillRect(0, 0, 96, 128); p.fillStyle = 'rgba(120,80,30,.18)'; for (let i = 0; i < 9; i++) { p.beginPath(); p.arc((i * 37) % 96, (i * 53) % 128, 8 + i * 2, 0, 7); p.fill(); } p.strokeStyle = '#4a3a2c'; p.lineWidth = 1.6; for (let i = 0; i < 11; i++) { p.beginPath(); for (let q = 0; q < 78 - (i % 4) * 9; q += 4) p.lineTo(9 + q, 16 + i * 8 + Math.sin(q * 1.3 + i) * 1.8); p.stroke(); } p.beginPath(); p.arc(68, 112, 9, 0, 7); p.stroke(); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: .9, emissive: '#ffe2a0', emissiveMap: tx, emissiveIntensity: .35 }), pg = new THREE.PlaneGeometry(.36, .48, 4, 6); { const a = pg.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 7) * .03 + a.getY(i) * a.getY(i) * .35); pg.computeVertexNormals(); }
    this.pages = L.pages.map((v, i) => { const q = new THREE.Mesh(pg, pm); q.position.copy(v); world.add(q); return { p: v, q, got: false }; }); this.n = 0;
  }
  reset() { this.L.unsink(); this.door = 0; this.n = 0; this.pages.forEach(p => { p.got = false; p.q.visible = true; }); }
  take(i) { const p = this.pages[i]; if (p.got) return; p.got = true; p.q.visible = false; this.n++; }
  show(v) { this.pages.forEach(p => p.q.visible = v && !p.got); this.on = v; }
  update(dt, t, pl, onPage, lit) {
    this.all.visible = Math.hypot(pl.p.x - 34, pl.p.z + 128) < 90; if (this.all.visible) for (const k of this.sinks) { const go = k.s.t > .15 && k.s.y1 > -16.8 ? Math.min(1, k.s.t) : 0; k.g.position.set(k.s.x + Math.sin(t * 43) * .025 * go, k.s.y1, k.s.z + Math.sin(t * 37) * .025 * go); k.g.rotation.z = Math.min(.12, Math.max(0, k.s.top - k.s.y1) * .05); k.u.uDrop.value = k.s.top - k.s.y1; }
    this.door += ((lit ? 1 : 0) - this.door) * Math.min(1, dt * .9); this.glow.emissiveIntensity = .1 + this.door * 4.2; this.lamp.emissiveIntensity = 2.2 + Math.sin(t * 9) * .25 + Math.sin(t * 23) * .15;
    if (this.on) this.pages.forEach((p, i) => { if (p.got) return; p.q.position.y = p.p.y + Math.sin(t * 1.6 + i) * .06; p.q.rotation.set(-.25, Math.sin(t * .7 + i) * .6 + i, .08); if (onPage && Math.hypot(pl.p.x - p.p.x, pl.p.y + .9 - p.p.y, pl.p.z - p.p.z) < 1.55) { this.take(i); onPage(i, p.p); } });
  }
}
