// Water. A small spectrum of real waves (each travels at the speed its length dictates) drawn into a tile every frame, a ripple
// simulation round the player that bounces off the pillars, currents and foam trails solved ahead of time (tools/bake/water.mjs),
// and waterfalls whose sheets, clumps and splash all follow one traced path of falling water.
import * as THREE from 'three';
import { height, noise, WATER } from '../level.js';
import { smooth, clamp, lerp } from '../collide.js';
import { U, PARS } from './materials.js'; import { rng } from './kit.js'; import { grab } from './library.js';
const V3 = THREE.Vector3, V4 = THREE.Vector4, V2 = THREE.Vector2, TAU = Math.PI * 2, AW = 320, AH = 644, TILE = 8, NW = 60, NS = 320;
/** Where water goes over an edge: lip x, z, the way it falls, width, speed at the lip. */
export const FALLS = [{ x: -40.4, z: -140, dx: 1, dz: 0, w: 13, v: 3.1, y1: WATER, n: 3 }, { x: -20, z: -170.8, dx: 0, dz: 1, w: 4.4, v: 2.3, y1: WATER, n: 2 }, { x: 69.5, z: -214, dx: -1, dz: 0, w: 9, v: 3.6, y1: WATER, n: 2, slide: 4.2 }, { x: 21.6, z: -210.5, dx: 1, dz: 0, w: 6.5, v: 2.4, y1: WATER, n: 2 }];
/** Bodies of water: world origin and cell of the baked map, its size, first row in the atlas, level, mesh step, light taken out per metre, how lively, ripple window, wave speed. */
const BODIES = [{ x: -42, z: -330, c: .5, w: 276, h: 448, row: 0, y: WATER, step: 1, ext: [.50, .205, .24], chop: 1, win: 72, cs: 2.3 }, { x: -20, z: -228, c: .25, w: 150, h: 132, row: 448, y: -4.3, step: .8, ext: [.42, .17, .21], chop: .62, win: 34, cs: 1.5 }, { x: -40, z: -52, c: .25, w: 320, h: 56, row: 584, y: -.72, step: .5, ext: [.34, .15, .20], chop: .42, win: 22, cs: 1.1 }];
const load = async (u, o = {}) => { const b = await createImageBitmap(await (await grab(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; Object.assign(t, o); t.needsUpdate = true; return t; }, REP = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
const LIGHT = /* glsl */`
uniform sampler2D uScene,uDepth,uEnv,uVol; uniform highp sampler2DShadow uSM; uniform mat4 uSMx,uVP,uInvVP; uniform vec2 uRes;
vec3 wp(vec2 u,float d){ vec4 p=uInvVP*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
vec3 envc(vec3 d,float l){ return textureLod(uEnv,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),l).rgb; }
float shade(vec3 p){ vec4 q=uSMx*vec4(p,1.); return all(greaterThan(q.xyz,vec3(.004)))&&all(lessThan(q.xyz,vec3(.996)))?texture(uSM,q.xyz):1.; }
const vec3 SUNC=vec3(1.,.86,.64);
`;
const NOV = PARS.replace('varying vec3 vW;', '');

export async function buildWater(scene, L) {
  const [flow, shore, foam, fallT] = await Promise.all([load('assets/water/flow.png'), load('assets/water/shore.png'), load('assets/water/foam.jpg', REP), load('assets/water/fall.jpg', REP)]);
  const RT = (n, o = {}) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...o }), wave = RT(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), CL = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }; let sim = [RT(NS, CL), RT(NS, CL)];
  const W = { uWave: U.uWave, uFlowT: { value: flow }, uShore: { value: shore }, uFoam: { value: foam }, uFallT: { value: fallT }, uSim: { value: null }, uSimR: { value: new V4(0, 0, 1, -999) } }; U.uWave.value = wave.texture;

  // --- the wave tile: slopes, height, and how the surface focuses sunlight on the bed ---------------------------------
  const R = rng(2024), waves = [], K = [], kA = Array.from({ length: NW }, () => new V4()), kB = Array.from({ length: NW }, () => new V4()); for (let i = 0; i < NW; i++) { const k = Math.exp(lerp(0, Math.log(46), (i + R() * .8) / NW)), a = (R() + R() + R() - 1.5) * 1.75, x = Math.round(k * Math.cos(a)) || (k < 1.5 ? 1 : 0), z = Math.round(k * Math.sin(a)), n = Math.hypot(x, z) || 1, kk = n * TAU / TILE, s = .031 * Math.pow(n, .04) * Math.exp(-n / 60); waves.push(Math.sqrt(9.8 * kk + 7.4e-5 * kk ** 3)); K.push(R() * TAU); kA[i].set(x * TAU, z * TAU, s / kk, 0); kB[i].set(x / n * s, z / n * s, Math.exp(-((n / 11) ** 2)) * kk, 0); }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad); const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const mW = pass(`varying vec2 vUv; uniform vec4 kA[${NW}],kB[${NW}]; void main(){ vec2 s=vec2(0.); float h=0.; vec3 H=vec3(0.); for(int i=0;i<${NW};i++){ vec4 a=kA[i],b=kB[i]; float p=dot(vUv,a.xy)+a.w,S=sin(p),C=cos(p); h+=a.z*S; s+=b.xy*C; vec2 d=b.xy/max(length(b.xy),1e-5); H-=vec3(d.x*d.x,d.y*d.y,d.x*d.y)*(length(b.xy)*b.z*S); } float D=.42,J=(1.+D*H.x)*(1.+D*H.y)-D*D*H.z*H.z; gl_FragColor=vec4(s,h,min(1./max(abs(J),.10),6.)); }`, { kA: { value: kA }, kB: { value: kB } });

  // --- ripples: a height field with a wave equation, solid where the pillars and banks are -----------------------------
  const hits = Array.from({ length: 6 }, () => new V4(0, 0, 1, 0)), sU = { ...U, t0: { value: null }, uShore: W.uShore, uM0: { value: new V4() }, uM1: { value: new V4() }, uS: { value: new V4() }, uC: { value: new V4() }, hits: { value: hits } };
  const mS = pass(`${NOV} uniform sampler2D t0,uShore; uniform vec4 uM0,uM1,uS,uC,hits[6],uFallA[4],uFallB[4]; varying vec2 vUv; vec2 mapUv(vec2 p){ vec2 c=clamp((p-uM0.xy)/uM0.z,vec2(.5),uM1.xy-.5); return vec2(c.x/${AW}.,(c.y+uM1.z)/${AH}.); }
    // uS: window centre, size, shift since last step in uv. uC: courant number squared, damping, dt, time
    float at(vec2 u,vec2 o,float h){ vec2 q=u+o; if(texture2D(uShore,mapUv(uS.xy+(q-.5)*uS.z)).b<.51) return h; return texture2D(t0,q).x; }
    void main(){ vec2 u=vUv,e=vec2(1./${NS}.,0.),p=uS.xy+(u-.5)*uS.z; vec2 c=texture2D(t0,u).xy; vec4 sh=texture2D(uShore,mapUv(p)); if(sh.b<.51){ gl_FragColor=vec4(0.); return; }
      float a=at(u,e.xy,c.x),b=at(u,-e.xy,c.x),d=at(u,e.yx,c.x),f=at(u,-e.yx,c.x); float v=c.y+(a+b+d+f-4.*c.x)*uC.x/uC.z; 
      for(int i=0;i<6;i++){ vec4 q=hits[i]; if(q.w!=0.){ float r=length(p-q.xy)/q.z; v+=q.w*(1.-r*r*1.2)*exp(-r*r*1.6); } }
      for(int i=0;i<4;i++){ vec4 A=uFallA[i],B=uFallB[i]; if(abs(B.w-uM0.w)>1.) continue; vec2 q=p-A.xy; float al=abs(dot(q,vec2(-B.y,B.x))),ac=dot(q,B.xy)-B.z,m=smoothstep(A.z+.6,A.z-.8,al)*smoothstep(1.9,.2,abs(ac)); if(m>0.) v+=m*(texture2D(uNoise,p*.11+vec2(uC.w*.83,uC.w*.61)).a-.5+texture2D(uNoise,p*.034-vec2(uC.w*.37,uC.w*.52)).r-.5)*uC.z*26.; }
      v*=uC.y; float h=(c.x+v*uC.z)*.9985; vec2 g=min(u,1.-u); float ed=smoothstep(0.,.06,min(g.x,g.y)); h*=mix(.9,1.,ed); v*=mix(.9,1.,ed); float dx=uS.z/${NS}.; gl_FragColor=vec4(clamp(h,-.6,.6),clamp(v,-6.,6.),(a-b)/(2.*dx),(d-f)/(2.*dx)); }`, sU);
  const mCopy = pass('varying vec2 vUv; uniform sampler2D t0; uniform vec2 o; void main(){ vec2 u=vUv+o; gl_FragColor=any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))?vec4(0.):texture2D(t0,u); }', { t0: { value: null }, o: { value: new V2() } });

  // --- the surface ------------------------------------------------------------------------------------------------------
  const MAP = `uniform sampler2D uFlowT,uShore,uFoam,uWave,uSim; uniform vec4 uM0,uM1,uSimR; uniform float uChop; vec2 mapUv(vec2 p){ vec2 c=clamp((p-uM0.xy)/uM0.z,vec2(.5),uM1.xy-.5); return vec2(c.x/${AW}.,(c.y+uM1.z)/${AH}.); }
    vec4 ripple(vec2 p){ vec2 u=(p-uSimR.xy)/uSimR.z+.5; vec2 g=min(u,1.-u); float k=abs(uSimR.w-uM0.w)<.1?smoothstep(0.,.05,min(g.x,g.y)):0.; return k>0.?textureLod(uSim,u,0.)*k:vec4(0.); }`;
  for (const b of BODIES) {
    const m = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...U, ...W, uM0: { value: new V4(b.x, b.z, b.c, b.y) }, uM1: { value: new V4(b.w, b.h, b.row, 0) }, uExt: { value: new V3(...b.ext) }, uChop: { value: b.chop }, uFalls: { value: b.y === WATER ? 1 : 0 } },
      vertexShader: `${NOV} ${MAP} varying vec3 vW; void main(){ vec3 w=position; vec2 u=mapUv(w.xz); float fo=textureLod(uFlowT,u,0.).b,dp=smoothstep(.0,.25,textureLod(uShore,u,0.).r); w.y+=(textureLod(uWave,w.xz/${TILE}.,3.).z*.5+textureLod(uWave,w.zx/23.+.3,3.).z*1.6)*uChop*(.55+1.6*fo)*dp+ripple(w.xz).x*.8; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `${PARS} ${LIGHT} ${MAP} uniform vec3 uExt; uniform float uFalls; uniform sampler2D uFallT; uniform vec4 uFallA[4],uFallB[4];
      vec4 wv(vec2 p){ return texture2D(uWave,p/${TILE}.); } vec4 wv2(vec2 p){ vec2 q=vec2(.62*p.x-.78*p.y,.78*p.x+.62*p.y)/2.7+.37; vec4 a=texture2D(uWave,q); a.xy=vec2(.62*a.x+.78*a.y,-.78*a.x+.62*a.y); return a; }
      vec3 sky(vec3 R,float l){ vec3 c=envc(R,l); return mix(c,uMist*.95+uGlow*pow(max(dot(R,uSun),0.),6.)*.5,.38*smoothstep(.55,.0,R.y)+.10); }
      void main(){ vec2 p=vW.xz,uv=gl_FragCoord.xy/uRes,mu=mapUv(p); vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; vec4 fl=texture2D(uFlowT,mu),sh=texture2D(uShore,mu); vec2 f=fl.rg*2.-1.; f=sign(f)*f*f*4.; if(abs(f.x)+abs(f.y)<.004) f=vec2(0.); float sp=length(f),fo=fl.b*(uFalls>.5?1.:.42),sd=sh.g*8.;
        // everything on the surface rides the current: two copies half a cycle apart, each fading out before it stretches
        float P=1.7,j=texture2D(uNoise,p*.021).r,t0=fract(uTime/P+j),t1=fract(t0+.5),k=abs(1.-2.*t0); vec2 a0=p-f*(t0-.5)*P,a1=p-f*(t1-.5)*P+3.7; vec4 w0=mix(wv(a0),wv(a1),k),w1=mix(wv2(a0),wv2(a1),k),si=ripple(p);
        float lively=uChop*(.24+.62*min(sp,1.8)+1.4*fo*fo),far=smoothstep(9.,85.,dist); vec2 s=(w0.xy*.95+w1.xy*.75)*lively+si.zw*1.7; vec3 n=normalize(vec3(-s.x,1.,-s.y)); float var=.0028+.022*far*lively+.012*fo*fo;
        // refraction: bend the view ray into the water, find what it meets on screen, reject anything that stands in front of the surface
        float d0=texture2D(uDepth,uv).r; vec3 g0=wp(uv,d0); float th0=max(length(g0-vW),0.); vec3 T=refract(-V,n,.75); vec4 q=uVP*vec4(vW+T*min(th0*.75,2.6),1.); vec2 u2=q.xy/q.w*.5+.5; vec3 T0=refract(-V,vec3(0.,1.,0.),.75); vec4 q0=uVP*vec4(vW+T0*min(th0*.75,2.6),1.); vec2 off=(u2-(q0.xy/q0.w*.5+.5))*1.25; off=clamp(off,-.07,.07)*smoothstep(0.,.35,th0); u2=uv+off; vec3 g=wp(u2,texture2D(uDepth,u2).r); if(g.y>vW.y+.03||length(g-cameraPosition)<dist){ u2=uv; off=vec2(0.); g=g0; }
        float dy=max(vW.y-g.y,0.),th=max(length(g-vW),0.); vec3 bed=vec3(texture2D(uScene,u2+off*.06).r,texture2D(uScene,u2).g,texture2D(uScene,u2-off*.06).b); float dap=dapple(vW)*shade(vW+n*.05);
        // light on the bed: the waves above focus it into moving lines, sharpest at arm's length
        if(dy>.01&&th<7.){ vec2 cq=g.xz+uSun.xz/uSun.y*dy; float ca=mix(texture2D(uWave,cq/${TILE}.).a,texture2D(uWave,cq.yx/5.1+.21).a,.5); bed*=mix(1.,.62+.55*ca,smoothstep(.03,.5,dy)*exp(-dy*.45)*(.30+.70*dap)); }
        vec3 amb=envc(vec3(0.,1.,0.),6.)*.55+uMist*.18; vec3 li=amb+SUNC*dap*.62; float aer=smoothstep(.25,1.,fo+max(si.x,0.)*1.5); vec3 ext=uExt*(1.+aer*2.2),tr=exp(-ext*th),sca=mix(vec3(.030,.066,.056),vec3(.20,.37,.34),aer*.8)*li; float gl=pow(max(dot(-V,normalize(uSun+n*.6)),0.),3.)*.5; sca+=vec3(.03,.08,.055)*SUNC*dap*gl*(1.+4.*max(w0.z,0.)); vec3 col=bed*tr+sca*(1.-tr);
        // reflection: march the depth buffer, then the forest, then the falls (which are not in the depth buffer)
        float nv=max(dot(n,V),.0),F=.02+.98*pow(1.-nv,5.)/(1.+var*55.); bool see=F>.032; // looking down there is next to nothing to reflect
        vec3 rn=normalize(mix(n,vec3(0.,1.,0.),.35)); vec3 R=reflect(-V,rn); R.y=abs(R.y)+.012; R=normalize(R); vec3 rf=sky(R,1.5+2.5*far);
        if(uFalls>.5&&see) for(int i=0;i<4;i++){ vec4 A=uFallA[i],B=uFallB[i]; float den=dot(R.xz,B.xy); if(den>-.03) continue; float tt=dot(A.xy+B.xy*B.z*.8-vW.xz,B.xy)/den; vec3 hp=vW+R*tt; float al=abs(dot(hp.xz-A.xy,vec2(-B.y,B.x))); if(tt>0.) rf=mix(rf,vec3(.62,.70,.70)*(.35+.6*li)*(.75+.5*texture2D(uNoise,vec2(al*.3,hp.y*.02+uTime*.3)).r),smoothstep(A.z+.4,A.z-.8,al)*smoothstep(A.w+.5,A.w-1.,hp.y)); }
        float hit=0.; vec2 hu; float t=.35+dist*.012,tp=0.; if(see) for(int i=0;i<20;i++){ vec4 q=uVP*vec4(vW+R*t,1.); vec2 u=q.xy/q.w*.5+.5; if(q.w<0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; vec3 s=wp(u,texture2D(uDepth,u).r); vec4 sq=uVP*vec4(s,1.); float df=q.w-sq.w; if(df>0.&&df<t*.55+.35){ float lo=tp,hi=t; hu=u; for(int m=0;m<3;m++){ float md=(lo+hi)*.5; vec4 z=uVP*vec4(vW+R*md,1.); vec2 zu=z.xy/z.w*.5+.5; if(z.w>(uVP*vec4(wp(zu,texture2D(uDepth,zu).r),1.)).w){ hi=md; hu=zu; } else lo=md; } hit=1.; break; } tp=t; t*=1.32; t+=.08; }
        if(hit>.5){ vec2 e=smoothstep(vec2(0.),vec2(.12),hu)*smoothstep(vec2(0.),vec2(.12),1.-hu); hu+=n.xz*.012; rf=mix(rf,min(texture2D(uScene,hu).rgb,vec3(6.)),e.x*e.y); }
        col=mix(col,rf,F); vec3 h=normalize(V+uSun); float nh=max(dot(n,h),0.),a2=var,D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)); col+=SUNC*min(D*(.02+.98*pow(1.-max(dot(V,h),0.),5.))*1.05*dap*max(dot(n,uSun),0.),3.6);
        // foam: lace where the current carries it, a thin lapping line on every shore, churned white where the falls land
        float pat=texture2D(uFoam,(a0+a1)*.5/23.).b*.6+texture2D(uNoise,(a0+a1)*.5*.021).r*.4; float lap=.16+.10*sin(uTime*1.25+j*40.+p.x*.6); float edge=max(smoothstep(lap+.38,lap*.4,sd),smoothstep(.22,.02,dy+max(vW.y-g0.y,0.)*.3)*step(.001,dy))*.62; float fz=smoothstep(.24,1.02,fo*(.62+.85*pat)+(pat-.5)*.55*(1.-fo*.5)); float cv=clamp(max(fz*mix(.70,1.06,smoothstep(.72,.98,fo+(pat-.5)*.3)),edge*(.35+1.1*pat))+max(si.x,0.)*1.1+length(si.zw)*.18,0.,1.08); if(cv>.03){ vec2 st=f*min(1.,.9/max(sp,.01))*.42; vec4 l0=(texture2D(uFoam,(a0+st)/4.6)+texture2D(uFoam,a0/4.6)+texture2D(uFoam,(a0-st)/4.6))/3.,l1=(texture2D(uFoam,(a1+st)/4.6)+texture2D(uFoam,a1/4.6)+texture2D(uFoam,(a1-st)/4.6))/3.,lc=mix(l0,l1,k); vec2 fi=mix(texture2D(uFoam,a0/.9).rg,texture2D(uFoam,a1/.9).rg,k); float lace=lc.r*.46+fi.x*.22+lc.b*.36,m=smoothstep(.98-cv,.98-cv+.50,lace)*smoothstep(.02,.20,cv);
        vec3 fn=normalize(vec3(-s.x*2.+(fi.y-.5)*.9,1.,-s.y*2.+(lc.g-.5)*.9)); vec3 fc=vec3(.80,.84,.82)*(amb*1.15+SUNC*dap*max(dot(fn,uSun)*.8+.2,0.)*.95)*(.50+.62*lace+.16*fi.y); col=mix(col,fc,m*mix(.45,.94,cv)); }
        gl_FragColor=vec4(mist(col,vW,cameraPosition)+texture2D(uVol,uv).rgb*.6,smoothstep(0.,.10,th0)); }` });
    const X = b.w * b.c, Z = b.h * b.c, g = new THREE.PlaneGeometry(X, Z, Math.ceil(X / b.step), Math.ceil(Z / b.step)).rotateX(-Math.PI / 2); g.translate(b.x + X / 2, b.y, b.z + Z / 2);
    { // no triangles where there is only land
      const p = g.attributes.position, ix = g.index.array, wet = new Uint8Array(p.count), out = []; for (let i = 0; i < p.count; i++) wet[i] = height(p.getX(i), p.getZ(i)) < b.y + .35 ? 1 : 0; for (let i = 0; i < ix.length; i += 3) if (wet[ix[i]] || wet[ix[i + 1]] || wet[ix[i + 2]]) out.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(out); }
    const o = new THREE.Mesh(g, m); o.renderOrder = 2; scene.add(o);
  }

  // the crossing of water and trees: the falls win
  const inFall = (t, pad, back, front) => FALLS.some(f => { const x = t.x - f.x, z = t.z - f.z, a = x * f.dx + z * f.dz, b = Math.abs(z * f.dx - x * f.dz); return a > back && a < (f === FALLS[2] ? 26 : front) && b < f.w / 2 + pad; });
  L.deco = L.deco.filter(t => !inFall(t, t.r + 1.4, -13, 6) && !(t.x > 60 && inFall(t, 7, -4, 6))); L.leafy = o => !inFall(o, o.s * .55 - .4, -2.5, 3);

  // --- the falls: trace water off each lip, sliding on rock where it touches, falling free where it does not --------------
  const NC = 32, NT = 96, DTT = .05, path = new Float32Array(NC * NT * FALLS.length * 4), land = [];
  // the drawn ground is coarser than height() away from the course, so slide over whichever is higher
  const ground = (x, z) => { const h = height(x, z), w = x < -26 ? 2.4 : x > 26 ? 2.4 : 0; if (!w) return h; const o = x < 0 ? -92 : 26, i = Math.floor((x - o) / w), a = x - o - i * w, x0 = o + i * w, j = Math.floor((40 - z) / .85), z0 = 40 - j * .85, b = (z0 - z) / .85; return Math.max(h, lerp(lerp(height(x0, z0), height(x0 + w, z0), a / w), lerp(height(x0, z0 - .85), height(x0 + w, z0 - .85), a / w), b)); };
  FALLS.forEach((f, fi) => {
    const ax = -f.dz, az = f.dx; let reach = 0, tt = 0; f.T = []; for (let c = 0; c < NC; c++) {
      const u = c / (NC - 1) * 2 - 1, sd = u * f.w / 2, wob = noise(u * 3.1 + fi * 9, 1.7), v0 = f.v * (1 + .22 * wob) * (1 - .25 * u ** 4); let s = -3.4; const lift = q => .14 - .40 * smooth(-1.6 + wob * .8, -3.2, q); let y = ground(f.x + ax * sd + f.dx * s, f.z + az * sd + f.dz * s) + lift(s), vy = 0, side = sd, vs = v0, T = 0, done = 0; const lat = u * .22 + wob * .10;
      for (let k = 0; k < NT; k++) {
        const o = (fi * NT + k) * NC + c, P = [f.x + ax * side + f.dx * s, y, f.z + az * side + f.dz * s]; path.set([...P, 0], o * 4); if (!done && y <= f.y1 + .02) { done = 1; f.T[c] = Math.max(.2, k * DTT); reach += s / NC; }
        for (let q = 0; q < 5; q++) { const dt = DTT / 5; vy -= 9.8 * dt * (vy < -13 ? .45 : 1); s += vs * dt; const y2 = y + vy * dt, gy = ground(f.x + ax * side + f.dx * s, f.z + az * side + f.dz * s) + lift(s) + (f.slide ? .42 : .10) * (1 - u * u * .7); if (y2 < gy && gy > f.y1) { const dy = gy - y; vy = clamp(dy / dt, -14, .5) * .92; if (dy > .02) vs = Math.max(f.slide || 1.2, vs * .97); y = gy; } else { y = y2; side += lat * dt * 2.2; } if (y < f.y1) y = Math.max(y, f.y1 - 1.2); }
      } if (!done) { f.T[c] = (NT - 1) * DTT; reach += s / NC; } }
    f.reach = reach; f.tm = f.T.reduce((a, b) => a + b) / NC; const top = height(f.x, f.z); U.uFallA.value[fi].set(f.x, f.z, f.w / 2, top); U.uFallB.value[fi].set(f.dx, f.dz, reach, f.y1); land.push({ x: f.x + f.dx * reach, y: f.y1, z: f.z + f.dz * reach, w: f.w });
  });
  { const h = new Uint16Array(path.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(path[i]); var pathT = new THREE.DataTexture(h, NC, NT * FALLS.length, THREE.RGBAFormat, THREE.HalfFloatType); pathT.minFilter = pathT.magFilter = THREE.LinearFilter; pathT.needsUpdate = true; }
  const LIT = `vec3 white(vec3 n,float d,float dap){ vec3 a=envc(normalize(n+vec3(0.,.7,0.)),5.5)*.62+uMist*.16; float bk=pow(max(dot(normalize(vW-cameraPosition),uSun),0.),3.); return vec3(.86,.91,.92)*(a*mix(.42,1.08,d)+SUNC*dap*(max(dot(n,uSun)*.55+.45,0.)*mix(.35,1.05,d)+bk*.9*(1.-d*.55))); } float soft(float k){ vec2 u=gl_FragCoord.xy/uRes; return smoothstep(0.,k,distance(wp(u,texture2D(uDepth,u).r),cameraPosition)-distance(vW,cameraPosition)); }`;
  FALLS.forEach((f, fi) => { for (let l = 0; l < f.n; l++) {
    const rows = 46, p = [], a = [], ix = [], at = (c, T) => { const k = clamp(T / DTT, 0, NT - 1.001), i = Math.floor(k), e = k - i, o = ((fi * NT + i) * NC + c) * 4, q = o + NC * 4; return [0, 1, 2].map(j => lerp(path[o + j], path[q + j], e)); };
    for (let r = 0; r <= rows; r++) for (let c = 0; c < NC; c++) { const T = f.T[c] * Math.pow(r / rows, .8) * 1.01, P = at(c, T), u = c / (NC - 1), g = Math.max(0, T - 1.0), o = (l - (f.n - 1) / 2) * (.10 + .26 * g) + .18 * g * noise(u * 9 + l * 5, T * 2.2 + l); p.push(P[0] + f.dx * o, P[1], P[2] + f.dz * o); a.push((u - .5) * f.w / 4.2, T, Math.min(u, 1 - u) * f.w, r / rows); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < NC - 1; c++) { const i = r * NC + c; ix.push(i, i + 1, i + NC, i + 1, i + NC + 1, i + NC); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(a, 4)); g.setIndex(ix); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getX(i) * f.dx + n.getZ(i) * f.dz < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...W, uL: { value: l / Math.max(1, f.n - 1) }, uS: { value: l * .37 + fi * .19 }, uAx: { value: new V3(-f.dz, 0, f.dx) } },
      vertexShader: `attribute vec4 aF; varying vec4 vF; varying vec3 vW,vN; void main(){ vF=aF; vN=normal; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `${PARS} ${LIGHT} uniform sampler2D uFallT; uniform float uL,uS; uniform vec3 uAx; varying vec4 vF; varying vec3 vN; ${LIT}
      // T: seconds since this water left the lip. The pattern is a function of when it left, so it speeds up exactly as the water does
      float den(vec2 x,float T,float br,out float fil){ float t=T-uTime; vec4 a=texture2D(uFallT,vec2(x.x*.62+uS,t*.52),1.3),b=texture2D(uFallT,vec2(x.x*1.25-uS,t*.86+.4),1.),c=texture2D(uFallT,vec2(x.x*.27-uS*.7,t*.23+.2),1.5); fil=texture2D(uFallT,vec2(x.x*1.1+uS*2.,t*.36),.8).g*.6+b.g*.4; float cl=a.r*.95+b.r*.42; return mix(.66+.40*fil+.12*(a.b-.5),(cl*.92+.10+fil*.16)*mix(.55,1.35,smoothstep(.05,.55,c.r))+(b.b-.5)*.30,br); }
      void main(){ float T=vF.y-1.05,br=smoothstep(.10,1.25,T)*mix(.72,1.,uL),fil,f2; vec2 x=vF.xy; float d=den(x,vF.y,br,fil),e=.012,dx=den(x+vec2(e,0.),vF.y,br,f2)-d,dy=den(x,vF.y+.018,br,f2)-d; vec3 n=normalize(vN-uAx*dx*2.2*(1.-br*.3)+vec3(0.,1.,0.)*dy*1.5); if(dot(n,cameraPosition-vW)<0.) n=-n;
        float ragged=vF.z+(texture2D(uFallT,vec2(x.x*.7,(vF.y-uTime)*.5)).b-.5)*(.5+1.4*max(T,0.)); float ed=smoothstep(0.,.45,ragged); float cut=mix(.02,mix(.10,.42,uL),br); float al=smoothstep(cut,cut+mix(.45,.38,br),d)*ed*mix(1.,mix(.94,.80,uL),br); al*=smoothstep(.05,.85,vF.y+(texture2D(uNoise,vF.xx*.13).r-.5)*.5); al*=mix(1.,.35,smoothstep(.93,1.,vF.w)); if(al<.004) discard;
        float dap=dapple(vW)*shade(vW+n*.3); vec3 c=white(n,smoothstep(.12,.95,d),dap);
        // near the lip the sheet is still glass: it bends what is behind it and glints
        float gls=(1.-smoothstep(-.35,.75,T+fil*.35-.1))*(1.-.55*fil); if(gls>.01){ vec2 uv=gl_FragCoord.xy/uRes; vec3 bg=texture2D(uScene,uv+vec2(dx,dy)*.16).rgb*vec3(.62,.78,.76); vec3 V=normalize(cameraPosition-vW),R=reflect(-V,n); float F=.03+.97*pow(1.-max(dot(n,V),0.),5.),nh=max(dot(n,normalize(V+uSun)),0.); bg=mix(bg+vec3(.02,.05,.045)*(1.+2.*dap),envc(R,2.),F)+SUNC*dap*pow(nh,180.)*5.; c=mix(c,bg,gls); }
        gl_FragColor=vec4(mist(c,vW,cameraPosition),al*mix(1.,soft(.5),br)); }` });
    const o = new THREE.Mesh(g, m); o.renderOrder = 3 + l * .1; o.frustumCulled = true; scene.add(o);
  } });

  // clumps torn from the sheet, thrown out by the air, and the splash where they land. One draw call: s.w tells them apart
  { const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; const A = [], B = [], r2 = rng(808); FALLS.forEach((f, fi) => { const n = Math.round(f.w * (fi ? 14 : 22)); for (let i = 0; i < n; i++) { A.push(r2(), r2(), r2(), 0); B.push(fi, f.T[Math.floor(r2() * NC)], r2(), f.y1); } for (let i = 0; i < n * 1.5; i++) { A.push(r2(), r2(), r2(), 1 + r2() * .9); B.push(fi, f.tm, r2(), f.y1); } }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...W, uPath: { value: pathT } },
      vertexShader: `attribute vec4 aA,aB; uniform float uTime; uniform sampler2D uPath,uNoise; uniform vec4 uFallB[4]; varying vec2 vUv; varying vec3 vW,vK; varying float vS; vec3 pt(float u,float T){ return textureLod(uPath,vec2((u*${NC - 1}.+.5)/${NC}.,(aB.x*${NT}.+clamp(T/${DTT},0.,${NT - 1}.)+.5)/${NT * FALLS.length}.),0.).xyz; }
        void main(){ int fi=int(aB.x+.5); vec3 D=vec3(uFallB[fi].x,0.,uFallB[fi].y),X=vec3(-D.z,0.,D.x),p,v; float w,l,a; vS=aA.w; vUv=uv;
          if(aA.w<.5){ float T=mix(1.35,aB.y,fract(aA.y+uTime/(aB.y-1.35)*1.)),n=floor(aA.y+uTime/(aB.y-1.35)),u=fract(aA.x+n*.618); float g=max(T-1.2,0.); p=pt(u,T); v=(pt(u,T+.05)-p)/.05; p+=D*(aA.z*.9-.25)*(.15+g*.8)+X*(mix(aB.z-.5,.5-u,.75))*g*.9; w=(.22+.55*aB.z)*(.6+g*.75); l=w*(1.15+length(v)*.09); a=smoothstep(1.35,1.75,T)*smoothstep(aB.y,aB.y-.18,T)*.75; }
          else { float L=.55+aB.z*.75,k=fract(aA.y+uTime/L),t=k*L,n=floor(aA.y+uTime/L),u=fract(aA.x+n*.618),h=fract(aA.z+n*.377),h2=fract(aA.x*7.+n*.71); p=pt(u,aB.y); p.y=aB.w; vec3 V0=D*(h*2.8-.5)+X*(h2-.5)*2.8+vec3(0.,1.8+6.2*h2*h2*(1.4-h),0.); v=V0-vec3(0.,9.8*t,0.); p+=D*(h2-.4)*1.2+V0*t-vec3(0.,4.9*t*t,0.); w=(.45+1.5*h*h)*(.5+1.5*k); l=w*1.1; a=smoothstep(0.,.10,k)*pow(1.-k,1.2)*.72; if(p.y<aB.w-.25) a=0.; }
          vec3 vv=mat3(viewMatrix)*v; vec2 up=normalize(vv.xy+vec2(1e-4)),sd=vec2(up.y,-up.x); if(aA.w>.5){ float r=aA.x*6.28; up=vec2(cos(r),sin(r)); sd=vec2(up.y,-up.x); } vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=sd*position.x*w+up*position.y*l; vW=p+(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*position.y*l)*.6; vK=vec3(aA.x,aA.z,a); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${PARS} ${LIGHT} uniform sampler2D uFallT,uFoam; varying vec2 vUv; varying vec3 vK; varying float vS; ${LIT} void main(){ vec2 c=vUv-.5; float r=length(c)*2.,a,d; if(vS<.5){ vec3 k=texture2D(uFallT,vec2(vUv.x*.30+vK.x,(vUv.y*-.20)+vK.y)).rgb; d=k.r*.9+k.g*.35; a=smoothstep(1.,.35,r)*smoothstep(.12,.62,d+(1.-r)*.22); } else { vec4 k=texture2D(uFoam,c*.55+vK.xy),q=texture2D(uFoam,c*.17+vK.yx); d=k.r*.45+k.g*.35+q.b*.35; a=smoothstep(1.,.2,r+(q.b-.5)*.7)*smoothstep(.25,.75,d+(1.-r)*.28); } a*=vK.z; if(a<.006) discard; vec3 n=normalize(vec3(c.x,c.y*.6+.25,.35)); n=normalize((vec4(n,0.)*viewMatrix).xyz); gl_FragColor=vec4(mist(white(n,clamp(d,0.,1.),dapple(vW)*shade(vW)),vW,cameraPosition),a*soft(.45)); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3.6; scene.add(o); }

  // --- every frame ----------------------------------------------------------------------------------------------------
  let body = null, last = 0, acc = 0, was = 0, side = 0; const feet = new V3(), c0 = new V2(), draw = (r, m, t) => { quad.material = m; r.setRenderTarget(t); r.render(qs, qc); };
  return { falls: land, sim: () => sim[0], /** t: clock, pl: the player, view: where she is drawn */ tick(r, t, pl, view) {
    const au = r.autoClear, sa = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
    for (let i = 0; i < NW; i++) kA[i].w = (K[i] - waves[i] * t) % TAU; draw(r, mW, wave);
    // the ripple window sits on whichever water is nearest
    const b = view.z > -80 ? BODIES[2] : view.z < -186 && view.z > -236 && view.x < 22 ? BODIES[1] : BODIES[0], cell = b.win / NS, cx = Math.round(view.x / cell) * cell, cz = Math.round((b === BODIES[2] ? -45 : view.z) / cell) * cell; let dt = t - last; last = t; if (b !== body || dt < 0 || dt > 1) { body = b; for (const s of sim) { r.setRenderTarget(s); r.setClearColor(0, 0); r.clear(); } c0.set(cx, cz); acc = 0; dt = 0; }
    const dist = b === BODIES[2] ? Math.abs(view.z + 45) : 0; if (dist < 26 && view.y - b.y < 40) {
      if (cx !== c0.x || cz !== c0.y) { mCopy.uniforms.t0.value = sim[0].texture; mCopy.uniforms.o.value.set((cx - c0.x) / b.win, (cz - c0.y) / b.win); draw(r, mCopy, sim[1]); sim.reverse(); c0.set(cx, cz); }
      // feet in the water push it aside; falling in throws up a crown
      hits.forEach(h => h.w = 0); const wet = height(view.x, view.z) < b.y && view.y < b.y + .2 && view.y > b.y - 1.6, sp = Math.hypot(pl.v.x, pl.v.z); if (wet) { const y = Math.atan2(pl.v.x, pl.v.z), s = Math.sin(t * (6 + sp * 1.6)); hits[0].set(view.x + Math.cos(y) * .14 * Math.sign(s), view.z - Math.sin(y) * .14 * Math.sign(s), .20, -(.30 + sp * .16) * Math.abs(s) * .8); if (!was) hits[1].set(view.x, view.z, .5 + Math.min(.7, Math.abs(pl.v.y) * .05), -Math.min(4.5, 1 + Math.abs(pl.v.y) * .22)); } else if (was && view.y < b.y) hits[1].set(view.x, view.z, .7, 2); was = wet;
      acc = Math.min(acc + dt, .05); const st = 1 / 60; sU.uM0.value.set(b.x, b.z, b.c, b.y); sU.uM1.value.set(b.w, b.h, b.row, 0); let n = 0; while (acc >= st * .999 && n++ < 3) { acc -= st; sU.uS.value.set(cx, cz, b.win, 0); sU.uC.value.set((b.cs * st / cell) ** 2, .992, st, t % 1000); sU.t0.value = sim[0].texture; draw(r, mS, sim[1]); sim.reverse(); hits.forEach(h => h.w = 0); }
      W.uSim.value = sim[0].texture; W.uSimR.value.set(cx, cz, b.win, b.y); } else W.uSimR.value.w = -999;
    r.setRenderTarget(null); r.autoClear = au; r.shadowMap.autoUpdate = sa; r.shadowMap.needsUpdate = sn;
  } };
}
