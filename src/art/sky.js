import * as THREE from 'three';
import { height, pathX, noise } from '../level.js';
import { C, U, PARS } from './materials.js';
import { Kit, rng, V3 } from './kit.js';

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

export class Butterflies {
  constructor(scene) { const R = rng(55), k = new Kit(); const pts = [[0, 0, .03], [.10, 0, .10], [.13, 0, .03], [.06, 0, -.01], [.10, 0, -.06], [.05, 0, -.10], [0, 0, -.03]]; const m = [C('#6fd0ff'), C('#ffd35c'), C('#ff9ecb')]; this.n = 30; const geo = s => { const g = new Kit(), c = g.v(new V3(0, 0, 0), new V3(0, 1, 0), C('#3a2a20')); const id = pts.map(p => g.v(new V3(p[0] * s, 0, p[2]), new V3(0, 1, 0), C(p[0] > .09 ? '#40302a' : '#ffffff'))); for (let i = 0; i < id.length - 1; i++) g.tri(c, id[i], id[i + 1]); return g.geo(); }; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#554433' }); this.im = [1, -1].map(s => { const i = new THREE.InstancedMesh(geo(s), mat, this.n); i.frustumCulled = false; scene.add(i); return i; }); this.d = Array.from({ length: this.n }, (_, i) => { const z = 6 - R() * 280, x = pathX(z) + (R() - .5) * 12; const y = height(x, z); this.im.forEach(q => q.setColorAt(i, m[i % 3])); return { x, y: Math.max(y, -6) + .8 + R() * 1.4, z, a: R() * 9 }; }); this.m = new THREE.Matrix4(); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; }
  update(t) { this.d.forEach((d, i) => { const a = t * .5 + d.a, x = d.x + Math.sin(a) * 1.6 + Math.sin(a * 3.1) * .3, z = d.z + Math.cos(a * .8) * 1.6, y = d.y + Math.sin(a * 2.3) * .35, f = Math.sin(t * 16 + d.a * 9) * .9 + .3; [1, -1].forEach((s, k) => { this.o.position.set(x, y, z); this.o.rotation.set(0, a * 1.1, s * f); this.o.updateMatrix(); this.im[k].setMatrixAt(i, this.o.matrix); }); }); this.im.forEach(q => q.instanceMatrix.needsUpdate = true); }
}
