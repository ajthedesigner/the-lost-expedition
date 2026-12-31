// The macaw, step 3. Packs the meshes with meshoptimizer and copies the sheets. node 3_pack.mjs <workdir> <assets folder>
import fs from 'fs'; import { MeshoptEncoder as E } from '../../../vendor/meshopt_encoder.js'; await E.ready;
const [, , src, out] = process.argv, def = JSON.parse(fs.readFileSync(src + '/raw.json')), bufs = []; let o = 0; fs.mkdirSync(out, { recursive: true });
for (const k in def.meshes) {
  const m = def.meshes[k], v = new Uint8Array(fs.readFileSync(`${src}/${k}.vtx`)), b = fs.readFileSync(`${src}/${k}.idx`), id = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), [map, n] = E.reorderMesh(id, true, true), w = new Uint8Array(n * 20);
  for (let i = 0; i < m.count; i++) { const j = map[i]; if (j !== 0xffffffff) w.set(v.subarray(i * 20, i * 20 + 20), j * 20); }
  const V = E.encodeVertexBuffer(w, n, 20), I = E.encodeIndexBuffer(new Uint8Array(id.buffer), id.length, 4); m.count = n; m.v = [o, V.length]; m.i = [o + V.length, I.length]; o += V.length + I.length; bufs.push(Buffer.from(V), Buffer.from(I));
}
fs.writeFileSync(out + '/macaw.mesh', Buffer.concat(bufs)); fs.writeFileSync(out + '/macaw.json', JSON.stringify(def)); for (const f of ['colour.webp', 'slope.jpg']) fs.copyFileSync(`${src}/${f}`, `${out}/${f}`);
console.log(o, 'mesh bytes', ...['colour.webp', 'slope.jpg'].map(f => f + ' ' + fs.statSync(`${out}/${f}`).size));
