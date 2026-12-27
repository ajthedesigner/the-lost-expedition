// Analytic collision world: yawed boxes, upright cylinders, free capsules (logs and boughs) and a height function.
// Knowing every edge exactly is what makes ledges, vaults and wall-runs reliable.
import { Vector3 } from 'three';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angleDelta = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

const CELL = 8;
export class World {
  constructor(height) { this.height = height; this.shapes = []; this.grid = new Map(); this.swings = []; this.zips = []; this.stamp = 0; }

  add(s) {
    s.id = this.shapes.length; s.stamp = 0; this.shapes.push(s);
    let x0, x1, z0, z1;
    if (s.type === 'box') {
      s.cos = Math.cos(s.yaw || 0); s.sin = Math.sin(s.yaw || 0);
      const ex = Math.abs(s.cos) * s.hx + Math.abs(s.sin) * s.hz, ez = Math.abs(s.sin) * s.hx + Math.abs(s.cos) * s.hz;
      x0 = s.x - ex; x1 = s.x + ex; z0 = s.z - ez; z1 = s.z + ez; s.y0 = s.y - s.hy; s.y1 = s.y + s.hy;
    } else if (s.type === 'cyl') { x0 = s.x - s.r; x1 = s.x + s.r; z0 = s.z - s.r; z1 = s.z + s.r; }
    else {
      x0 = Math.min(s.a.x, s.b.x) - s.r; x1 = Math.max(s.a.x, s.b.x) + s.r; z0 = Math.min(s.a.z, s.b.z) - s.r; z1 = Math.max(s.a.z, s.b.z) + s.r;
      s.y0 = Math.min(s.a.y, s.b.y) - s.r; s.y1 = Math.max(s.a.y, s.b.y) + s.r;
      s.dx = s.b.x - s.a.x; s.dy = s.b.y - s.a.y; s.dz = s.b.z - s.a.z; s.len2 = s.dx * s.dx + s.dz * s.dz; s.lxz = Math.sqrt(s.len2);
    }
    for (let i = Math.floor((x0 - 2) / CELL); i <= Math.floor((x1 + 2) / CELL); i++)
      for (let j = Math.floor((z0 - 2) / CELL); j <= Math.floor((z1 + 2) / CELL); j++) {
        const k = i * 10007 + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(s);
      }
    return s;
  }
  near(x, z) { return this.grid.get(Math.floor(x / CELL) * 10007 + Math.floor(z / CELL)) || []; }

  slope(x, z, out) { const e = .35, h = this.height; return out.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(); }

  /** Highest surface at (x,z) that is not above yMax. pad lets the feet overhang an edge a little. */
  support(x, z, yMax, pad = .16) {
    const res = { y: -1e9, shape: null }; const t = this.height(x, z);
    if (t <= yMax) res.y = t; else if (t < yMax + 1.2) res.y = t;         // terrain is never tunnelled through
    for (const s of this.near(x, z)) {
      if (s.ghost) continue; let y;
      if (s.type === 'box') {
        const dx = x - s.x, dz = z - s.z, lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
        if (Math.abs(lx) > s.hx + pad || Math.abs(lz) > s.hz + pad) continue; y = s.y1;
      } else if (s.type === 'cyl') { const dx = x - s.x, dz = z - s.z, r = s.r + pad; if (dx * dx + dz * dz > r * r) continue; y = s.y1; }
      else {
        if (s.lxz < .3) continue;
        let u = ((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.len2; const e = s.r * .6 / s.lxz; if (u < -e || u > 1 + e) continue; u = clamp(u, 0, 1);   // the round ends hold her too
        const d = Math.abs((x - s.a.x) * s.dz - (z - s.a.z) * s.dx) / s.lxz; if (d > s.r + pad * .5) continue;
        y = s.a.y + s.dy * u + Math.sqrt(Math.max(0, s.r * s.r - d * d * .55));   // slightly flattened crown: kinder to stand on
      }
      if (y <= yMax && y > res.y) { res.y = y; res.shape = s; }
    }
    return res;
  }

  /** Pushes an upright cylinder out of everything. Returns touched walls as {n, shape}. */
  resolve(p, r, h, step, walls, ceil) {
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const s of this.near(p.x, p.z)) {
        if (s.ghost) continue;
        const lo = p.y + step, hi = p.y + h;
        if (s.type === 'box') {
          if (lo >= s.y1 || hi <= s.y0) continue;
          const dx = p.x - s.x, dz = p.z - s.z, lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
          const cx = clamp(lx, -s.hx, s.hx), cz = clamp(lz, -s.hz, s.hz); let nx = lx - cx, nz = lz - cz; const d2 = nx * nx + nz * nz;
          if (d2 >= r * r) continue;
          let push;
          if (hi - s.y0 < .35 && d2 < 1e-6) { ceil && (ceil.hit = true); p.y = s.y0 - h; continue; }
          if (d2 > 1e-9) { const d = Math.sqrt(d2); nx /= d; nz /= d; push = r - d; }
          else {
            const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz);
            if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; push = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; push = pz + r; }
          }
          const wx = nx * s.cos + nz * s.sin, wz = -nx * s.sin + nz * s.cos;
          p.x += wx * push; p.z += wz * push; moved = true; walls && walls.push({ x: wx, z: wz, shape: s });
        } else if (s.type === 'cyl') {
          if (lo >= s.y1 || hi <= s.y0) continue;
          const dx = p.x - s.x, dz = p.z - s.z, R = s.r + r, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
          const d = Math.sqrt(d2) || 1e-4; p.x += dx / d * (R - d); p.z += dz / d * (R - d); moved = true; walls && walls.push({ x: dx / d, z: dz / d, shape: s });
        } else {
          if (lo >= s.y1 || hi <= s.y0) continue;
          // closest point on the log to the body axis, then on the body axis to the log
          let u = s.len2 < .01 ? clamp((p.y + h * .5 - s.a.y) / (s.dy || 1), 0, 1) : clamp(((p.x - s.a.x) * s.dx + (p.z - s.a.z) * s.dz) / s.len2, 0, 1);
          const qx = s.a.x + s.dx * u, qy = s.a.y + s.dy * u, qz = s.a.z + s.dz * u, by = clamp(qy, lo, hi);
          const dx = p.x - qx, dz = p.z - qz, dy = by - qy, v = s.r * s.r - dy * dy; if (v <= 0) continue;
          const R = Math.sqrt(v) + r, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
          if (dy < -s.r * .55 && d2 < s.r * s.r * .5) { ceil && (ceil.hit = true); p.y -= .02; continue; }
          const d = Math.sqrt(d2) || 1e-4, k = Math.min(.12, R - d); p.x += dx / d * k; p.z += dz / d * k; moved = true; walls && walls.push({ x: dx / d, z: dz / d, shape: s });   // a bough met from below eases her aside
        }
      }
      if (!moved) break;
    }
  }

  /** Every wall face near a point as {shape, nx, nz, dist, along, half, top, bottom}. */
  faces(p, reach, out = []) {
    out.length = 0;
    for (const s of this.near(p.x, p.z)) {
      if (s.ghost) continue;
      if (s.type === 'box') {
        const dx = p.x - s.x, dz = p.z - s.z, lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
        for (let i = 0; i < 4; i++) {
          const ax = i < 2, sg = i % 2 ? -1 : 1, dist = ax ? lx * sg - s.hx : lz * sg - s.hz, along = ax ? lz : lx, half = ax ? s.hz : s.hx;
          if (dist < -.3 || dist > reach || Math.abs(along) > half + .15) continue;
          const nx = ax ? sg : 0, nz = ax ? 0 : sg;
          out.push({ shape: s, face: i, nx: nx * s.cos + nz * s.sin, nz: -nx * s.sin + nz * s.cos, dist, along, half, depth: (ax ? s.hx : s.hz) * 2, top: s.y1, bottom: s.y0 });
        }
      } else if (s.type === 'cyl') {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-4; if (d - s.r > reach || d < s.r * .5) continue;
        out.push({ shape: s, face: -1, nx: dx / d, nz: dz / d, dist: d - s.r, along: 0, half: 0, depth: s.r * 2, top: s.y1, bottom: s.y0 });
      } else if (s.lxz > 1.2) {
        const u = ((p.x - s.a.x) * s.dx + (p.z - s.a.z) * s.dz) / s.len2; if (u < 0 || u > 1) continue;
        const side = (p.x - s.a.x) * s.dz - (p.z - s.a.z) * s.dx, d = Math.abs(side) / s.lxz; if (d - s.r > reach) continue; const sg = Math.sign(side) || 1;
        const y = s.a.y + s.dy * u;
        out.push({ shape: s, face: -2, nx: s.dz / s.lxz * sg, nz: -s.dx / s.lxz * sg, dist: d - s.r, along: u * s.lxz, half: s.lxz, depth: s.r * 2, top: y + s.r, bottom: y - s.r });
      }
    }
    return out;
  }

  /** Is an upright body free at p? */
  free(x, y, z, r, h) {
    for (const s of this.near(x, z)) {
      if (s.ghost || y + .1 >= s.y1 || y + h <= s.y0) continue;
      if (s.type === 'box') { const dx = x - s.x, dz = z - s.z, a = Math.max(0, Math.abs(dx * s.cos - dz * s.sin) - s.hx), b = Math.max(0, Math.abs(dx * s.sin + dz * s.cos) - s.hz); if (a * a + b * b < r * r) return false; }
      else if (s.type === 'cyl') { if (Math.hypot(x - s.x, z - s.z) < s.r + r) return false; }
      else { const u = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / (s.len2 || 1), 0, 1), qy = s.a.y + s.dy * u, by = clamp(qy, y + .1, y + h), dy = by - qy, v = s.r * s.r - dy * dy; if (v > 0 && Math.hypot(x - s.a.x - s.dx * u, z - s.a.z - s.dz * u) < Math.sqrt(v) + r) return false; }
    }
    return this.height(x, z) < y + .5;
  }

  /** First hit distance of a fat ray, for the camera. */
  ray(o, d, max, fat = .25, min = .5) {
    let best = max;
    const seen = ++this.stamp, n = Math.ceil(max / 3);
    for (let i = 0; i <= n; i++) {
      const t = max * i / n;
      for (const s of this.near(o.x + d.x * t, o.z + d.z * t)) {
        if (s.stamp === seen || s.ghost || s.nocam) continue; s.stamp = seen;
        if (s.type === 'box') {
          const dx = o.x - s.x, dz = o.z - s.z, ox = dx * s.cos - dz * s.sin, oz = dx * s.sin + dz * s.cos, oy = o.y - s.y, vx = d.x * s.cos - d.z * s.sin, vz = d.x * s.sin + d.z * s.cos;
          // standing close to a wall the start is already inside its padding: thin the padding, or the wall would not be seen at all
          let F = fat; const gap = Math.max(Math.abs(ox) - s.hx, Math.abs(oy) - s.hy, Math.abs(oz) - s.hz); if (gap < 0) continue; if (gap <= F) F = gap * .9;
          let a = 0, b = best, ok = true;
          for (const [q, v, h] of [[ox, vx, s.hx + F], [oy, d.y, s.hy + F], [oz, vz, s.hz + F]]) {
            if (Math.abs(v) < 1e-6) { if (Math.abs(q) > h) { ok = false; break; } continue; }
            let t0 = (-h - q) / v, t1 = (h - q) / v; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); if (a > b) { ok = false; break; }
          }
          if (ok && a > 0) best = Math.min(best, a);
        } else if (s.type === 'cyl') {
          const x = o.x - s.x, z = o.z - s.z, R = s.r + fat, A = d.x * d.x + d.z * d.z, B = x * d.x + z * d.z, C = x * x + z * z - R * R, D = B * B - A * C;
          if (D < 0 || A < 1e-6) continue; const t = (-B - Math.sqrt(D)) / A, y = o.y + d.y * t; if (t > 0 && t < best && y > s.y0 && y < s.y1) best = t;
        } else { // logs: march, they are few
          for (let t = 0; t < best; t += .2) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, u = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / (s.len2 || 1), 0, 1), q = Math.hypot(x - s.a.x - s.dx * u, y - s.a.y - s.dy * u, z - s.a.z - s.dz * u); if (q < s.r + fat) { if (t > 0) best = Math.max(0, t - .1); break; } }
        }
      }
    }
    for (let t = .5; t < best; t += .35) if (o.y + d.y * t < this.height(o.x + d.x * t, o.z + d.z * t) + fat) { best = t - .35; break; }
    return Math.max(min, best);
  }
}
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
