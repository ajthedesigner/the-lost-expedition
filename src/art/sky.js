import * as THREE from 'three';
import { height, pathX, noise } from '../level.js';
import { clamp, lerp, smooth, damp } from '../collide.js';
import { M, C, U, PARS, SUN } from './materials.js';
import { Kit, rng, V3 } from './kit.js';
const TAU = Math.PI * 2, UP = new V3(0, 1, 0), XA = new V3(1, 0, 0), EU = new THREE.Euler(), QB = new THREE.Quaternion();

export function buildSky(scene) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uWarm: { value: 0 } }, vertexShader: `varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSun,uMist,uGlow; uniform float uTime,uWarm; varying vec3 vP;
    // single scattering: Rayleigh for the blue, Mie for the haze round the sun
    vec3 air(vec3 d){ float h=max(d.y,.015),m=1./(h+.15*pow(93.885-degrees(acos(h)),-1.253)); vec3 bR=vec3(5.8,13.5,33.1)*1e-6,bM=vec3(21.)*1e-6*mix(1.6,3.4,uWarm); vec3 ex=exp(-(bR*8400.+bM*1250.)*m); float mu=dot(d,uSun),pr=.0597*(1.+mu*mu),g=.78,pm=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5); vec3 su=mix(vec3(21.,20.,18.5),vec3(23.,18.,12.5),uWarm); return su*(bR*pr+bM*pm)/(bR+bM)*(1.-ex)*1.35; }
    float fb(vec2 q){ return texture2D(uNoise,q).r*.55+texture2D(uNoise,q*2.7+.3).g*.28+texture2D(uNoise,q*7.1).r*.17; }
    void main(){ vec3 d=normalize(vP); float h=d.y; vec3 c=air(d); float s=max(dot(d,uSun),0.);
      if(h>.01){ vec2 q=d.xz/(h+.18)*.075+uTime*.0009; float a=fb(q),cl=smoothstep(.47,.66,a)*smoothstep(.01,.14,h),li=fb(q+uSun.xz*.022); vec3 cc=mix(vec3(.50,.55,.60),vec3(1.9,1.72,1.45),smoothstep(.12,-.10,li-a+.02))*(.72+pow(s,5.)*1.2); c=mix(c,cc,cl*.86); }
      c+=vec3(1.,.86,.62)*(smoothstep(.99955,.9998,s)*40.+pow(s,220.)*1.4); c=mix(uMist*1.05+uGlow*pow(s,4.)*.5,c,smoothstep(-.02,.20,h)); gl_FragColor=vec4(c,1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 40, 24), m); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  // far jungle ridges, each paler than the last
  // Forested hills behind forested hills. The crowns are cut into the skyline, and slope, gullies and tree heads are shaded from one height function.
  const RV = `float hs(float a){ return fract(sin(a*91.7+uK*13.1)*4375.5); } float n1(float a){ float i=floor(a),f=a-i; f=f*f*(3.-2.*f); return mix(hs(i),hs(i+1.),f); }`;
  for (let k = 0; k < 4; k++) { const r = 150 + k * 62, g = new THREE.CylinderGeometry(r, r, 1, 160, 1, true); g.translate(0, .5, 0);
    const mm = new THREE.ShaderMaterial({ side: THREE.BackSide, alphaToCoverage: true, uniforms: { ...U, uK: { value: k }, uF: { value: .34 + k * .15 }, uH: { value: new THREE.Vector4(15 + k * 15, 10 + k * 9, r, 0) } }, vertexShader: `uniform vec4 uH; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y=mix(-45.,uH.x+uH.y+14.,position.y); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uMist,uGlow,uSun; uniform float uF,uK; uniform vec4 uH; varying vec3 vW; ${RV}
      float top(float a){ return uH.x+(n1(a*5.+3.)-.5)*uH.y*1.7+(n1(a*17.)-.5)*uH.y*.62+(n1(a*47.)-.5)*3.2; }
      void main(){ vec3 q=vW-vec3(0.,0.,-140.); float a=atan(q.z,q.x)+3.1416,m=a*uH.z,T=top(a),d=T-vW.y; float s=1.+uK*.35;
        float heads=texture2D(uNoise,vec2(m,vW.y*1.5)*.030/s).a*.55+texture2D(uNoise,vec2(m,vW.y*1.7)*.055/s).g*.45, crown=(n1(m*.42/s)*.55+n1(m*1.1/s)*.3+n1(m*2.7/s)*.15)*3.4*s; d-=3.6*s-crown; float e=clamp(d/max(fwidth(d),.02)+.5,0.,1.); if(e<.02) discard;
        float gl=(T-top(a+.035))*.045, gully=texture2D(uNoise,vec2(m*.0042+vW.y*.004,vW.y*.0035+uK*.3)).r, up=texture2D(uNoise,vec2(m,(vW.y+1.6*s)*1.5)*.030/s).a*.55+texture2D(uNoise,vec2(m,(vW.y+1.6*s)*1.7)*.055/s).g*.45;
        float side=clamp(.5-dot(normalize(q.xz),normalize(uSun.xz))*.35+gl*sign(uSun.x*q.z-uSun.z*q.x),0.,1.), li=clamp(.5+(heads-up)*3.2,0.,1.)*mix(.35,1.,side)*smoothstep(.30,.62,gully+.10);
        vec3 c=mix(vec3(.018,.034,.024),vec3(.20,.235,.085),li)*mix(.75,1.2,texture2D(uNoise,vec2(m*.011,vW.y*.02)).g);
        vec3 v=normalize(vW-cameraPosition); float g=pow(max(dot(v,uSun),0.),5.),low=smoothstep(26.+uK*9.,-14.,vW.y),f=clamp(uF+low*.5,0.,1.); gl_FragColor=vec4(mix(c,mix(uMist,uGlow,g*.8),f),e); }` }); const o = new THREE.Mesh(g, mm); o.position.z = -140; o.frustumCulled = false; o.renderOrder = -9 + (3 - k); scene.add(o); }
  return { dome, warm: m.uniforms.uWarm };
}

/** Slanted sheets of light through the canopy. */
export function buildRays(scene, L) {
  const R = rng(303), g = new THREE.PlaneGeometry(1, 1, 1, 1), list = []; for (let i = 0; i < 46; i++) { const z = 6 - i * 6.2, zone = z > -112 ? 1 : z > -165 ? .5 : z > -238 ? .8 : .35; if (R() > zone + .1) continue; list.push({ x: pathX(z) + (R() - .5) * 15, z: z + R() * 4, w: 1.2 + R() * 2.6, s: R(), y: height(pathX(z), z) }); }
  const im = new THREE.InstancedBufferGeometry(); im.index = g.index; im.attributes.position = g.attributes.position; im.attributes.uv = g.attributes.uv; im.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(o => [o.x, o.y, o.z])), 3)); im.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(o => [o.w, o.s])), 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec3 aO; attribute vec2 aS; varying vec2 vUv; varying float vS,vD; uniform vec3 uSun; void main(){ vUv=uv; vS=aS.y; vec3 ax=uSun; vec3 c=aO+ax*13.; vec3 v=normalize(cameraPosition-c); vec3 sd=normalize(cross(ax,v)); vec3 w=aO-ax*1.5+ax*uv.y*30.+sd*position.x*aS.x*(1.+uv.y*.4); vD=length(w-cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vS,vD; void main(){ float e=smoothstep(0.,.45,vUv.x)*smoothstep(1.,.55,vUv.x); float n=texture2D(uNoise,vec2(vUv.x*.35+vS*3.,uTime*.006+vS)).r; float n2=texture2D(uNoise,vec2(vUv.x*.9+vS,vUv.y*.12-uTime*.01)).g; float a=e*smoothstep(0.,.14,vUv.y)*smoothstep(1.,.35,vUv.y)*smoothstep(.36,.66,n)*(.5+n2)*smoothstep(3.,11.,vD)*smoothstep(80.,38.,vD); gl_FragColor=vec4(vec3(1.,.86,.58)*a*.07,a); }` });
  const o = new THREE.Mesh(im, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
}

/** Drifting motes that wrap around the camera, plus mist at the falls. */
export class Motes {
  constructor(scene, falls) {
    const n = 520, R = rng(12), p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([R() * 44, R() * 20, R() * 44], i * 3); s.set([R(), R()], i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(s, 2));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx: { value: 1 } }, vertexShader: `attribute vec2 aR; uniform float uTime,uPx; varying float vA; void main(){ vec3 b=vec3(44.,20.,44.); vec3 q=position+vec3(sin(uTime*.23+aR.x*40.)*1.6+uTime*.22,sin(uTime*.31+aR.y*30.)*.9-uTime*.05,cos(uTime*.19+aR.x*20.)*1.6); vec3 w=mod(q-cameraPosition+b*.5,b)+cameraPosition-b*.5; vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; float d=-v.z; vA=smoothstep(1.2,4.,d)*smoothstep(22.,12.,d)*(.35+.65*pow(.5+.5*sin(uTime*(1.+aR.y*2.)+aR.x*50.),3.)); gl_PointSize=uPx*(2.+aR.y*5.)*5./max(d,1.); }`, fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.05,d); gl_FragColor=vec4(vec3(1.2,1.05,.75)*a*vA*.35,1.); }` });
    this.px = m.uniforms.uPx; const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o);
    const mg = new THREE.PlaneGeometry(1, 1), ig = new THREE.InstancedBufferGeometry(); ig.index = mg.index; ig.attributes.position = mg.attributes.position; ig.attributes.uv = mg.attributes.uv; const L = []; falls.forEach(f => { const k = Math.round(f.w * 2.2); for (let i = 0; i < k; i++) L.push(f.x + (R() - .5) * f.w * .7, f.y - .5 + R() * 2.5, f.z + (R() - .5) * f.w, f.w * .5 + R() * 3, R()); }); for (let i = 0; i < 26; i++) L.push(-30 + R() * 80, -13 + R() * 3, -114 - R() * 52, 12 + R() * 9, R()); const f32 = new Float32Array(L), ib = new THREE.InstancedInterleavedBuffer(f32, 5); ig.setAttribute('aO', new THREE.InterleavedBufferAttribute(ib, 3, 0)); ig.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 2, 3)); ig.instanceCount = L.length / 5;
    const mm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `attribute vec3 aO; attribute vec2 aS; varying vec2 vUv; varying float vA,vS; uniform float uTime; void main(){ vUv=uv; vS=aS.y; float t=fract(uTime*.05*(1.+aS.y)+aS.y*7.); vec4 v=viewMatrix*vec4(aO+vec3(sin(aS.y*50.+uTime*.2),t*3.,0.),1.); v.xy+=position.xy*aS.x*(.6+t*.6); vA=sin(t*3.1416)*smoothstep(2.,9.,-v.z); gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform sampler2D uNoise; uniform vec3 uMist; varying vec2 vUv; varying float vA,vS; void main(){ float d=length(vUv-.5)*2.; float n=texture2D(uNoise,vUv*.3+vS).r; float a=smoothstep(1.,.1,d+(n-.5)*.9)*vA*.20; gl_FragColor=vec4(uMist*1.12+.05,a); }` }); const q = new THREE.Mesh(ig, mm); q.frustumCulled = false; q.renderOrder = 4; scene.add(q);
  }
}

/** The guide. Flies ahead along the route, waits when you lag, circles when you stop. */
const angle = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** The macaw's sitting shape: the flying body bent along its own spine, tail down, chest up, head level. A second shape turns the head. */
const SIT = .74, TILT = .98, FOOT = new V3(0, -.185, .012);
function perched(g) {
  const p = g.attributes.position, n = g.attributes.normal, N = p.count, dp = [0, 1].map(() => new Float32Array(N * 3)), dn = [0, 1].map(() => new Float32Array(N * 3)), tilt = z => z < -.2 ? lerp(TILT, 1.32, smooth(-.2, -.34, z)) : lerp(TILT, .06, smooth(.09, .25, z)), at = z => { let y = 0, d = 0; const m = 24, h = z / m; for (let i = 0; i < m; i++) { const a = tilt((i + .5) * h); y += Math.sin(a) * h; d += Math.cos(a) * h; } return [y, d]; }, neck = at(.17)[1];
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), a = tilt(z), c = Math.cos(a), s = Math.sin(a), [Y, Z] = at(z), Q = [x, Y + y * c, Z - y * s], R = [nx, ny * c + nz * s, nz * c - ny * s], h = .75 * smooth(.13, .23, z), C2 = Math.cos(h), S2 = Math.sin(h), z0 = Q[2] - neck;
    dp[0].set([Q[0] - x, Q[1] - y, Q[2] - z], i * 3); dn[0].set([R[0] - nx, R[1] - ny, R[2] - nz], i * 3); dp[1].set([Q[0] * C2 + z0 * S2 - Q[0], 0, z0 * C2 - Q[0] * S2 - z0], i * 3); dn[1].set([R[0] * C2 + R[2] * S2 - R[0], 0, R[2] * C2 - R[0] * S2 - R[2]], i * 3);
  }
  g.morphTargetsRelative = true; g.morphAttributes.position = dp.map(a => new THREE.BufferAttribute(a, 3)); g.morphAttributes.normal = dn.map(a => new THREE.BufferAttribute(a, 3)); return g;
}
export class Macaw {
  constructor(scene, route) {
    const red = C('#b8140f'), gold = C('#e0920e'), blue = C('#0d47a8'), dark = C('#1c1210'), cream = C('#e4d6c0'), g = this.g = new THREE.Group(), B = new Kit(); const prof = [[-.30, .012], [-.24, .05], [-.1, .085], [.04, .092], [.15, .075], [.22, .072], [.28, .058], [.315, .02]]; B.tube(prof.map(p => new V3(0, .02 * Math.sin((p[0] + .3) * 5), p[0])), (t, a, i) => prof[i][1], 12, (t, a) => t > .68 && Math.abs(Math.cos(a)) > .72 && t < .86 ? cream : red); B.tube([new V3(0, .035, .29), new V3(0, .03, .345), new V3(0, -.012, .368)], t => .036 * (1 - t * .9), 8, dark); for (const s of [-1, 1]) B.tube([new V3(s * .046, .042, .232), new V3(s * .0615, .044, .235)], .0125, 6, dark, { cap: true });
    for (let i = -2; i <= 2; i++) B.leaf(new V3(i * .02, 0, -.26), new V3(i * .10, -.05, -1), new V3(0, 1, 0), .62 - Math.abs(i) * .12, .035, red, i ? blue : gold, { seg: 4, droop: .12, fold: .1 }); const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .72 }); const body = this.body = new THREE.Mesh(perched(B.geo()), mat); body.castShadow = true; g.add(body); const F = new Kit(), grey = C('#4a4440'); for (const s of [-1, 1]) { F.tube([new V3(s * .034, -.115, -.012), new V3(s * .042, -.150, .012), new V3(s * .040, -.180, .004)], t => .020 - .010 * t, 6, t => t < .5 ? red : grey); for (const [x, z] of [[-.010, .052], [.016, .046], [-.012, -.036], [.014, -.032]]) F.tube([new V3(s * .040, -.178, .004), new V3(s * .040 + x * .7, -.176, .004 + z * .6), new V3(s * .040 + x, -.194, .004 + z)], t => .0085 - .004 * t, 5, grey); } this.feet = new THREE.Mesh(F.geo(), mat); this.feet.visible = false; g.add(this.feet); const wings = this.wings = new THREE.Group(); g.add(wings);
    // shut wings: three rows of feathers lying along each flank, red over gold over blue, tips crossing above the tail
    this.shut = [-1, 1].map(s => { const K = new Kit(), O = new V3(s * .05, .06, .13), row = (n, z, len, wid, r, a0, a1, c0, c1, into) => { for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / (n - 1)), u = new V3(s * Math.sin(a), Math.cos(a), 0), o = u.clone().multiplyScalar(r).add(new V3(0, .012, z - i * .018)).sub(O); K.leaf(o, new V3(-s * into * Math.sin(a), -.02, -1), u, len, wid, c0, c1, { seg: 4, droop: 0, fold: -.22, soft: .8 }); } }; row(5, .02, .40, .040, .094, .35, 1.75, blue, blue, .10); row(5, .07, .25, .042, .102, .30, 1.80, gold, blue, .04); row(5, .135, .18, .044, .104, .25, 1.85, red, red, -.06); const m = new THREE.Mesh(K.geo(), mat); m.position.copy(O); m.castShadow = true; m.visible = false; wings.add(m); return m; });
    this.w = [-1, 1].map(s => { const r = new THREE.Group(), o = new THREE.Group(), k1 = new Kit(), k2 = new Kit(), up = new V3(0, 1, 0); r.position.set(s * .06, .045, .08); for (let i = 0; i < 6; i++) k1.leaf(new V3(s * i * .055, 0, .05 - i * .004), new V3(s * .12, 0, -1), up, .26, .052, red, i > 1 ? gold : red, { seg: 3, droop: .05, fold: .05 }); k1.tube([new V3(0, 0, .05), new V3(s * .32, .01, .055)], t => .026 - .01 * t, 6, red); for (let i = 0; i < 9; i++) { const q = i / 8; k2.leaf(new V3(s * q * .22, 0, .045 - q * .01), new V3(s * (.1 + q * 1.5), 0, -1 + q * .55), up, .27 + .1 * Math.sin(q * 2.4), .045, i < 2 ? gold : blue, blue, { seg: 3, droop: .05, fold: .05 }); } k2.tube([new V3(0, 0, .05), new V3(s * .24, 0, .03)], t => .017 - .012 * t, 5, red); r.add(new THREE.Mesh(k1.geo(), mat)); o.position.x = s * .32; o.add(new THREE.Mesh(k2.geo(), mat)); r.add(o); r.children[0].castShadow = o.children[0].castShadow = true; wings.add(r); return { r, o, s }; });
    g.scale.setScalar(1.75); scene.add(g); this.p = new V3(1, 3, -2); this.v = new V3(); this.t = 0; this.route = route; this.yaw = Math.PI; this.roll = 0; this.flap = 0;
    this.mode = 0; this.k = this.fold = this.turn = this.sat = this.wait = this.air = 0; this.on = () => {}; this.sp = new V3(); this.sv = new V3(); this.o = new V3(); this.r0 = new V3(); this.v0 = new V3(); this.up = new V3(0, 1, 0); this.lean = new THREE.Quaternion(); this.face = new THREE.Quaternion();
  }
  target(pl) { // a point some way ahead of the hero on the route
    const r = this.route; let b = 0, bd = 1e9; for (let i = 0; i < r.length - 1; i++) { const A = r[i], B = r[i + 1], d = B.clone().sub(A), t = clamp(pl.p.clone().sub(A).dot(d) / d.lengthSq(), 0, 1), q = A.clone().addScaledVector(d, t).distanceTo(pl.p); if (q < bd - .01) { bd = q; b = i + t; } } let i = Math.floor(b), left = 7.5 + pl.speed * .35, p = r[i].clone().lerp(r[Math.min(i + 1, r.length - 1)], b - i); while (left > 0 && i < r.length - 1) { const d = p.distanceTo(r[i + 1]); if (d > left) { p.lerp(r[i + 1], left / d); break; } left -= d; p.copy(r[++i]); } return p;
  }
  /** `at` parks the bird near a point, for the title. `seat` is a shoulder to land on: { p, yaw, up, ok }, where ok = she is steady enough to sit on. */
  update(dt, pl, at, seat) {
    if (seat) {
      const s = this.sp, jump = seat.p.distanceTo(s) > 3; if (jump) this.sv.set(0, 0, 0); else if (dt > 1e-5) this.sv.lerp(this.o.copy(seat.p).sub(s).divideScalar(dt), 1 - Math.exp(-14 * dt)); s.copy(seat.p); if (jump && this.mode) this.mode = 0;
      this.wait = seat.ok ? this.wait + dt : 0;
      this.up.lerp(seat.up, 1 - Math.exp(-12 * dt)).normalize(); this.lean.setFromUnitVectors(UP, this.o.copy(this.up).lerp(UP, .45).normalize()); this.face.setFromEuler(EU.set(0, seat.yaw + .3, -.12, 'YXZ')).premultiply(this.lean); const T = this.o.copy(FOOT).multiplyScalar(-SIT).applyQuaternion(this.face).add(s); // where her body goes when the feet are on the shoulder
      if (!this.mode && this.wait > .12) { this.mode = 1; this.u = 0; this.r0.copy(this.p).sub(T); const l = this.r0.length(); if (l > 11) this.r0.multiplyScalar(11 / l); this.v0.copy(this.v).sub(this.sv).clampLength(0, 9); this.T = clamp(this.r0.length() / 8.5, .8, 1.25); }
      if (this.mode && !seat.ok) this.leave();
      if (this.mode) return this.sit(dt, pl, T, seat);
      if (pl.state !== 'zip') { at = s.clone().addScaledVector(this.sv, .3); at.x += Math.cos(seat.yaw) * .7; at.z -= Math.sin(seat.yaw) * .7; at.y += .85; at.yaw = seat.yaw; }
    } else if (this.mode) this.leave();
    this.fly(dt, pl, at); this.shape(dt, 0, 0);
  }
  leave() { if (this.mode === 2) this.on('flutter'); this.mode = 0; this.sat = 0; this.v.copy(this.sv).addScaledVector(UP, 3.2); }
  /** Coming in to land, then riding along. The approach is flown relative to the shoulder, so it always ends exactly on it. */
  sit(dt, pl, T, seat) {
    this.t += dt; const t = this.t; let f = 0;
    if (this.mode === 1) {
      this.u = Math.min(1, this.u + dt / this.T); const u = this.u, w = 1 - u, h0 = (1 + 2 * u) * w * w, h1 = u * w * w * this.T, h2 = -u * u * w * this.T; this.p.copy(this.r0).multiplyScalar(h0).addScaledVector(this.v0, h1); this.p.y += h2 * -1.5 + Math.sin(Math.PI * u) * w * .7; this.p.add(T); this.v.copy(this.sv);
      const d = this.r0.lengthSq() > .3 ? Math.atan2(-this.r0.x, -this.r0.z) : seat.yaw, side = smooth(.45, .92, u); this.yaw += angle(this.yaw, d) * (1 - side) * Math.min(1, 9 * dt) + angle(this.yaw, seat.yaw + .3) * side * Math.min(1, 14 * dt); this.roll = damp(this.roll, 0, 6, dt);
      this.flap += dt * (15 + 9 * smooth(.5, .9, u)); f = Math.sin(this.flap) * lerp(.75, .95, u); if (u >= 1) { this.mode = 2; this.sat = 0; this.on('land'); }
    } else {
      this.sat += dt; this.p.copy(T); this.v.copy(this.sv); this.yaw = seat.yaw + .3; this.roll = 0; const air = pl.state === 'air' ? 1 : 0; this.flap += dt * 17; f = Math.sin(this.flap) * .55 * (1 - this.fold); this.air = damp(this.air, air, 7, dt);
    }
    const on = this.mode === 2, look = !on ? 0 : this.sat < 2.2 ? -1 : [0, .45, .1, -.4, .3, -1, -1, .15][Math.floor(t * .7) % 8]; this.turn = damp(this.turn, look, 13, dt); // quick looks about, as birds do; the first is at her
    const bob = on ? Math.exp(-this.sat * 5) * Math.sin(this.sat * 17) * .22 : 0; this.g.visible = !this.eye || this.p.distanceTo(this.eye) > .8; this.g.position.copy(this.p); if (on) this.g.quaternion.copy(this.face).multiply(QB.setFromAxisAngle(XA, bob)); else this.g.rotation.set(-.12 * smooth(.3, .8, this.u), this.yaw, this.roll, 'YXZ'), this.g.quaternion.slerp(this.face, smooth(.75, 1, this.u));
    this.beat(f, Math.sin(this.flap - .9) * .7 * (on ? 1 - this.fold : 1)); this.shape(dt, on ? 1 : smooth(.5, .95, this.u), on ? 1 - .55 * this.air : 0);
  }
  /** k: 0 flying, 1 sitting. fold: how far the wings are shut. */
  shape(dt, k, fold) {
    this.k = damp(this.k, k, 12, dt); this.fold = damp(this.fold, fold, fold > this.fold ? 6 : 14, dt); const a = this.k < .002 ? this.k = 0 : this.k, F = this.fold; this.body.morphTargetInfluences[0] = a; this.body.morphTargetInfluences[1] = a * this.turn; this.feet.visible = a > .05; this.feet.scale.setScalar(Math.max(.01, a)); this.wings.rotation.x = -TILT * a; this.g.scale.setScalar(lerp(1.75, SIT, a));
    const open = smooth(.92, .45, F), e = smooth(.35, .8, F); for (const m of this.shut) { m.visible = e > .02; m.scale.set(1, 1, Math.max(.02, e)); }
    for (const w of this.w) { w.r.rotation.z = lerp(w.r.rotation.z, w.s * -.9, F); w.r.scale.x = Math.max(.02, open * (1 - .5 * F)); w.r.visible = open > .02; w.o.rotation.z *= 1 - F; w.o.rotation.y = w.s * 1.2 * F; }
  }
  beat(a, b) { for (const w of this.w) { w.r.rotation.z = w.s * (.12 + a * .85); w.o.rotation.z = w.s * (-.1 + b); } }
  fly(dt, pl, at) {
    this.t += dt; const t = this.t, q = at ? at.clone() : this.target(pl), slow = pl.speed < 1 && pl.state !== 'zip'; if (at) { q.x += Math.sin(t * .9) * .5; q.y += Math.sin(t * 1.7) * .14; q.z += Math.cos(t * .7) * .4; } else q.y += 2.7 + Math.sin(t * 1.3) * .35; if (!at) { q.x += Math.sin(t * .8) * 1.1; const off = ['swing', 'wallrun', 'climb', 'plant', 'zip'].includes(pl.state) || (pl.state === 'air' && pl.p.z < -108) ? 1 : 0; this.off = damp(this.off || 0, off, 3, dt); q.x += (pl.p.x > 1.5 ? -1 : 1) * 3.4 * this.off; q.y += (pl.state === 'zip' ? -.6 : 1.5) * this.off; } if (slow && !at) { q.x += Math.cos(t * 1.5) * 2.2; q.z += Math.sin(t * 1.5) * 2.2; }
    const a = q.sub(this.p); if (a.length() > 45) { this.p.add(a); a.set(0, 0, 0); } const want = a.multiplyScalar(1.9).clampLength(0, 24), dv = want.sub(this.v).multiplyScalar(1 - Math.exp(-3.2 * dt)); this.v.add(dv); this.p.addScaledVector(this.v, dt); const sp = this.v.length(), y = Math.atan2(this.v.x, this.v.z), d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); if (at) this.yaw += angle(this.yaw, at.yaw + Math.sin(t * .6) * .35) * Math.min(1, 2.5 * dt); else this.yaw += d * Math.min(1, 5 * dt); this.roll = damp(this.roll, clamp(-d * 1.4, -.8, .8), 4, dt); const eff = clamp(.35 + this.v.y * .16 + (sp < 4 ? .7 : 0) + .4 * Math.sin(t * .9), .12, 1.1); this.flap += dt * (9 + eff * 7); const f = Math.sin(this.flap) * eff; if (this.eye) { const e = this.p.clone().sub(this.eye), l = e.length(), lim = pl.state === 'zip' ? 7 : 4.2; if (l < lim) { this.p.addScaledVector(e, (lim - l) / (l || 1) * Math.min(1, 12 * dt)); } this.g.visible = l > 1.3; } this.g.position.copy(this.p); this.g.rotation.set(clamp(-this.v.y * .05, -.5, .5), this.yaw, this.roll, 'YXZ'); this.beat(f, Math.sin(this.flap - .9) * eff * .7);
  }
}
export class Butterflies {
  constructor(scene) { const R = rng(55), k = new Kit(); const pts = [[0, 0, .03], [.10, 0, .10], [.13, 0, .03], [.06, 0, -.01], [.10, 0, -.06], [.05, 0, -.10], [0, 0, -.03]]; const m = [C('#6fd0ff'), C('#ffd35c'), C('#ff9ecb')]; this.n = 30; const geo = s => { const g = new Kit(), c = g.v(new V3(0, 0, 0), new V3(0, 1, 0), C('#3a2a20')); const id = pts.map(p => g.v(new V3(p[0] * s, 0, p[2]), new V3(0, 1, 0), C(p[0] > .09 ? '#40302a' : '#ffffff'))); for (let i = 0; i < id.length - 1; i++) g.tri(c, id[i], id[i + 1]); return g.geo(); }; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#554433' }); this.im = [1, -1].map(s => { const i = new THREE.InstancedMesh(geo(s), mat, this.n); i.frustumCulled = false; scene.add(i); return i; }); this.d = Array.from({ length: this.n }, (_, i) => { const z = 6 - R() * 280, x = pathX(z) + (R() - .5) * 12; const y = height(x, z); this.im.forEach(q => q.setColorAt(i, m[i % 3])); return { x, y: Math.max(y, -6) + .8 + R() * 1.4, z, a: R() * 9 }; }); this.m = new THREE.Matrix4(); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; }
  update(t) { this.d.forEach((d, i) => { const a = t * .5 + d.a, x = d.x + Math.sin(a) * 1.6 + Math.sin(a * 3.1) * .3, z = d.z + Math.cos(a * .8) * 1.6, y = d.y + Math.sin(a * 2.3) * .35, f = Math.sin(t * 16 + d.a * 9) * .9 + .3; [1, -1].forEach((s, k) => { this.o.position.set(x, y, z); this.o.rotation.set(0, a * 1.1, s * f); this.o.updateMatrix(); this.im[k].setMatrixAt(i, this.o.matrix); }); }); this.im.forEach(q => q.instanceMatrix.needsUpdate = true); }
}
