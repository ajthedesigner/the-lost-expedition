// Frame pipeline. 1 solid world (4x MSAA) -> 2 half-res occlusion + ray-marched sun shafts -> 3 combine -> 4 water, falls and particles, which can
// see the finished world for refraction, reflection and soft edges -> 5 bloom (two passes and a mip chain) -> 6 film. The shaft march (11 dithered steps through the shadow map with
// height fog and a phase function, then a depth-aware 4x4 blur) follows Wicked Engine's volumetricLight_DirectionalPS.hlsl (MIT).
import * as THREE from 'three';
import { U, PARS } from './art/materials.js';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const LIN = 'uniform vec2 uNF; float lz(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }', IGN = 'float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }';
export class Post {
  constructor(r, scene, cam, sun) {
    Object.assign(this, { r, scene, cam, sun }); const H = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false, ...o }), HDR = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };
    this.A = rt({ ...HDR, samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.V = [rt(), rt()]; this.B = rt({ ...HDR, depthBuffer: true }); this.G = rt({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.Bl = rt({ ...HDR });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q); this.qc = new THREE.Camera(); this.qs.matrixAutoUpdate = this.qs.matrixWorldAutoUpdate = false;
    const nf = { value: new THREE.Vector2(cam.near, cam.far) }, mk = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms: { ...uniforms, uNF: nf }, depthTest: false, depthWrite: false, ...o });
    this.mV = mk(`${PARS.replace('varying vec3 vW;', '')} ${LIN} ${IGN} varying vec2 vUv; uniform sampler2D uDepth; uniform highp sampler2DShadow uSM; uniform mat4 uInvVP,uSMx; uniform vec2 uHalf; uniform float uFrame,uVolK,uP11; uniform vec3 uSunC;
      vec3 wp(vec2 u,float d){ vec4 p=uInvVP*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
      float ck(vec2 q){ vec2 w=vec2(uTime*.0016,uTime*.0005); return smoothstep(.45,.545,texture2D(uNoise,q*.034+w).r*.52+texture2D(uNoise,q*.011-w).g*.48); }
      void main(){ float d=texture2D(uDepth,vUv).r,z=lz(d); vec3 P=wp(vUv,d),C=cameraPosition; float di=ign(gl_FragCoord.xy);
        // occlusion: two rings of taps, a tight one for contact and a wide one for the hollows under plants
        float ao=1.; if(z<60.){ vec2 e=1./uHalf; vec3 a=wp(vUv+vec2(e.x,0.),texture2D(uDepth,vUv+vec2(e.x,0.)).r)-P,b=P-wp(vUv-vec2(e.x,0.),texture2D(uDepth,vUv-vec2(e.x,0.)).r),c=wp(vUv+vec2(0.,e.y),texture2D(uDepth,vUv+vec2(0.,e.y)).r)-P,f=P-wp(vUv-vec2(0.,e.y),texture2D(uDepth,vUv-vec2(0.,e.y)).r); vec3 N=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(f,f)?c:f));
          float s=0.; for(int i=0;i<9;i++){ float t=(float(i)+di)/9.,an=(float(i)*2.39996)+di*6.2832,R=i%2==0?.45:1.7; vec2 o=vec2(cos(an)*uHalf.y/uHalf.x,sin(an))*sqrt(t)*R*uP11*.5/z; o=clamp(o,-.18,.18); vec2 u=vUv+o; vec3 v=wp(u,texture2D(uDepth,u).r)-P; float l=dot(v,v); s+=max(0.,dot(v,N)-.02*sqrt(z)*.35)/(l+.03)*max(0.,1.-l/(R*R*1.6))*(R<1.?.42:1.15); } ao=pow(clamp(1.-s*2.1/9.,0.,1.),1.5); }
        // sun shafts
        vec3 v=P-C; float L=min(length(v),78.); v=normalize(v); float st=L/11.,mu=dot(v,uSun),g=.72,ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.08+.055,acc=0.,tr=1.; vec3 p=C+v*st*di; float drift=.65+.7*texture2D(uNoise,(C.xz+v.xz*min(L,22.))*.03+vec2(uTime*.006,v.y*.6)).r;
        for(int i=0;i<11;i++){ vec4 q=uSMx*vec4(p,1.); float sh=1.; if(all(greaterThan(q.xyz,vec3(.002)))&&all(lessThan(q.xyz,vec3(.998)))) sh=texture(uSM,q.xyz); sh*=mix(1.,ck(p.xz-uSun.xz/uSun.y*p.y),cover(p)); float hf=.55+.45*smoothstep(16.,0.,p.y-uPl.y)+1.1*smoothstep(4.,-13.,p.y)*step(p.z,-104.); hf*=drift; acc+=sh*hf*tr*st; tr*=exp(-hf*st*.012); p+=v*st; }
        gl_FragColor=vec4(uSunC*acc*ph*uVolK,ao); }`, { ...U, uSM: { value: null }, uSMx: { value: new THREE.Matrix4() }, uHalf: { value: new THREE.Vector2() }, uFrame: { value: 0 }, uVolK: { value: .0115 }, uSunC: { value: new THREE.Color('#ffd9a0') }, uP11: { value: 1 } });
    this.mB = mk(`${LIN} varying vec2 vUv; uniform sampler2D tV,uDepth; uniform vec2 uHalf; void main(){ float z=lz(texture2D(uDepth,vUv).r),w=0.; vec4 s=vec4(0.); for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 u=vUv+(vec2(x,y)+.5)/uHalf; float k=max(.001,1.-abs(lz(texture2D(uDepth,u).r)-z)/(z*.06+.05)); s+=texture2D(tV,u)*k; w+=k; } gl_FragColor=s/w; }`, { tV: { value: null }, uDepth: U.uDepth, uHalf: this.mV.uniforms.uHalf });
    this.mC = mk(`${LIN} varying vec2 vUv; uniform sampler2D tA,tV,uDepth; uniform vec2 uHalf; void main(){ float d=texture2D(uDepth,vUv).r,z=lz(d),w=0.; vec4 s=vec4(0.); vec2 h=vUv*uHalf-.5,b=floor(h),f=h-b; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1),u=(b+o+.5)/uHalf; float k=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*max(.002,1.-abs(lz(texture2D(uDepth,u).r)-z)/(z*.05+.04))+1e-5; s+=texture2D(tV,u)*k; w+=k; } s/=w; vec3 c=texture2D(tA,vUv).rgb; c=min(c,vec3(40.)); float ao=mix(1.,s.a,exp(-z*.022)); c*=mix(vec3(ao),vec3(1.),c*0.+.0)*1.; gl_FragColor=vec4(c+s.rgb,1.); gl_FragDepth=d; }`, { tA: { value: null }, tV: { value: null }, uDepth: U.uDepth, uHalf: this.mV.uniforms.uHalf }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    // bloom in two passes: bright parts at quarter size with a mip chain, then one gather that reads five mips through a B-spline so the boxes never show
    this.mD = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 e; vec4 k(vec2 o){ vec3 c=min(texture2D(t,vUv+o*e).rgb,vec3(30.)); float m=max(c.r,max(c.g,c.b)),s=clamp(m-.75,0.,.8); c*=max(s*s/1.6,m-1.15)/max(m,1e-4); float w=1./(1.+m*.25); return vec4(c/(1.+m*.12)*w,w); } void main(){ vec4 c=k(vec2(-1.,-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.,1.))+k(vec2(0.))*.5; gl_FragColor=vec4(c.rgb/c.a,1.); }`, { t: { value: null }, e: { value: new THREE.Vector2() } });
    this.mU = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 e;
      vec3 bs(float l){ vec2 z=e*exp2(-l),q=vUv*z-.5,f=fract(q); q-=f; vec2 f2=f*f,f3=f2*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,h0=(q+w1/g0-.5)/z,h1=(q+w3/g1+1.5)/z; return (textureLod(t,vec2(h0.x,h0.y),l).rgb*g0.x+textureLod(t,vec2(h1.x,h0.y),l).rgb*g1.x)*g0.y+(textureLod(t,vec2(h0.x,h1.y),l).rgb*g0.x+textureLod(t,vec2(h1.x,h1.y),l).rgb*g1.x)*g1.y; }
      void main(){ gl_FragColor=vec4(bs(0.)+bs(1.)+bs(2.)*.9+bs(3.)*.72+bs(4.)*.5+bs(5.)*.28,1.); }`, { t: { value: null }, e: { value: new THREE.Vector2() } });
    this.mF = mk(`${LIN} uniform sampler2D tDiffuse,tBloom,uDepth; uniform float uT,uSpeed,uFade,uAsp,uFlash,uWarm,uExp,uDof,uFocus,uBand; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float coc(float z){ float d=z-uFocus; return clamp(max(abs(d)-uBand,0.)/z,0.,1.)*uDof; }
      vec3 src(vec2 u){ return texture2D(tDiffuse,u).rgb; }
      void main(){ vec2 c=vUv-.5; float r=length(c*vec2(uAsp,1.)); vec2 o=c*(uSpeed*.0022+.0004)*smoothstep(.25,.9,r); vec3 x;
        float z=lz(texture2D(uDepth,vUv).r),k=uDof>0.?abs(coc(z)):0.,px=k*uRes.y;
        x=vec3(src(vUv-o).r,src(vUv).g,src(vUv+o).b); vec2 e=1./uRes; vec3 n=(src(vUv+vec2(e.x,0.))+src(vUv-vec2(e.x,0.))+src(vUv+vec2(0.,e.y))+src(vUv-vec2(0.,e.y)))*.25; vec3 a1=x/(1.+x),b1=n/(1.+n); a1=clamp(a1+(a1-b1)*.30,0.,.985); x=a1/(1.-a1);
        if(px>.6){ vec3 s=min(src(vUv),vec3(1.6)); float w=1.,jt=h(vUv*uRes)*6.2832; for(int i=0;i<26;i++){ float a=float(i)*2.39996+jt,q=sqrt((float(i)+.5)/26.); vec2 u=vUv+vec2(cos(a)/uAsp,sin(a))*q*k; float z2=lz(texture2D(uDepth,u).r),k2=abs(coc(z2)),m=z2<z-.2?smoothstep(0.,1.,k2/(k*q+1e-4)):1.; vec3 t=min(src(u),vec3(1.6)); m*=1.+dot(t,vec3(.12)); s+=t*m; w+=m; } x=mix(x,s/w,smoothstep(.6,2.4,px)); }
        x+=texture2D(tBloom,vUv).rgb*.60; x*=uExp; x=aces(x); float l=dot(x,vec3(.2126,.7152,.0722)); x=mix(vec3(l),x,.98); x=mix(x*vec3(.955,1.0,1.03),x*vec3(1.035,1.0,.95),smoothstep(.10,.72,l)); x*=1.-smoothstep(.50,1.30,r)*.46;
        float a=atan(c.y,c.x)*26.; float s=h(vec2(floor(a),floor(uT*24.))); float ln=step(.86,s)*smoothstep(.66,1.05,r+h(vec2(floor(a),3.))*.16)*(1.-abs(fract(a)-.5)*2.); x+=vec3(1.,.95,.85)*ln*uSpeed*.07; x=mix(x,vec3(1.,.95,.78),uFlash);
        x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,x)); x+=(h(vUv*uRes+fract(uT)*91.)-.5)*.022*(1.-l*.6); x=mix(vec3(.043,.15,.14),x,uFade>0.?1.-smoothstep(1.06-uFade*1.2,1.08-uFade*1.2,r):1.); gl_FragColor=vec4(x,1.); }`,
      { tDiffuse: { value: null }, tBloom: { value: null }, uDepth: U.uDepth, uT: { value: 0 }, uSpeed: { value: 0 }, uFade: { value: 0 }, uAsp: { value: 1.6 }, uFlash: { value: 0 }, uWarm: { value: 0 }, uExp: { value: 1 }, uDof: { value: 0 }, uFocus: { value: 5 }, uBand: { value: .6 }, uRes: U.uRes });
    this.u = this.mF.uniforms;
  }
  size(w, h, pr) { const W = Math.round(w * pr), H = Math.round(h * pr), hw = Math.ceil(W / 2), hh = Math.ceil(H / 2); this.A.setSize(W, H); this.B.setSize(W, H); this.V.forEach(v => v.setSize(hw, hh)); const a = Math.ceil(W / 4), b = Math.ceil(H / 4); this.G.setSize(a, b); this.Bl.setSize(a, b); this.mV.uniforms.uHalf.value.set(hw, hh); U.uRes.value.set(W, H); this.u.uAsp.value = w / h; }
  samples(n) { if (this.A.samples !== n) { this.A.samples = n; this.A.dispose(); } }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  render() {
    const { r, scene, cam, sun, A, B, V } = this, u = this.mV.uniforms; r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    cam.layers.set(0); r.setRenderTarget(A); r.clear(); r.render(scene, cam); r.shadowMap.needsUpdate = false; U.uScene.value = A.texture; U.uDepth.value = A.depthTexture;
    U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uInvVP.value.copy(U.uVP.value).invert(); u.uSM.value = sun.shadow.map.depthTexture; u.uSMx.value.copy(sun.shadow.matrix); U.uSM.value = u.uSM.value; U.uSMx.value.copy(sun.shadow.matrix); u.uP11.value = cam.projectionMatrix.elements[5]; u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity * .75);
    this.camPos(this.mV, cam); this.pass(this.mV, V[0]); this.mB.uniforms.tV.value = V[0].texture; this.pass(this.mB, V[1]); this.mC.uniforms.tA.value = A.texture; this.mC.uniforms.tV.value = V[1].texture; U.uVol.value = V[1].texture; this.pass(this.mC, B);
    cam.layers.set(1); const au = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; r.setRenderTarget(B); r.render(scene, cam); scene.matrixWorldAutoUpdate = au; cam.layers.enableAll();
    const D = this.mD.uniforms, UU = this.mU.uniforms; D.t.value = B.texture; D.e.value.set(1 / B.width, 1 / B.height); this.pass(this.mD, this.G); UU.t.value = this.G.texture; UU.e.value.set(this.G.width, this.G.height); this.pass(this.mU, this.Bl);
    this.u.tDiffuse.value = B.texture; this.u.tBloom.value = this.Bl.texture; this.pass(this.mF, null);
  }
  camPos(m, cam) { this.qc.matrixWorld.copy(cam.matrixWorld); this.qc.matrixAutoUpdate = false; this.qc.matrixWorldAutoUpdate = false; } // ShaderMaterial's cameraPosition comes from the rendering camera
}
/** Anything see-through is drawn after the solid world is finished. */
export function sortLayers(scene) { scene.traverse(o => { if (o.isLight) return o.layers.enableAll(); const m = o.material; if (m && !o.isGroup) o.layers.set((Array.isArray(m) ? m[0] : m).transparent && !(Array.isArray(m) ? m[0] : m).userData.solid ? 1 : 0); }); }
