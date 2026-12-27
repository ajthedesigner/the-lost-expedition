// One shared look. Scanned and baked surfaces, a photographed forest for ambient light, a low key sun cut up by the canopy,
// and leaves that pass light. Method notes: height blending, detiling and macro variation follow Terrain3D's shaders;
// wrapped diffuse and view-dependent back light follow Wicked Engine's brdf.hlsli (both MIT).
import * as THREE from 'three';
export const SUN = new THREE.Vector3(-.60, .62, -.50).normalize();
function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4); let seed = 91; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const lat = f => { const g = new Float32Array(f * f).map(R); return (x, y) => { const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (I, J) => g[((J % f + f) % f) * f + ((I % f + f) % f)]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; };
  const A = [lat(5), lat(11), lat(23), lat(47)], B = [lat(7), lat(15), lat(31), lat(63)], C1 = lat(16), C2 = lat(64), D = lat(128);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, r = A[0](x, y) * .5 + A[1](x, y) * .27 + A[2](x, y) * .15 + A[3](x, y) * .08, g = B[0](x, y) * .45 + B[1](x, y) * .3 + B[2](x, y) * .16 + B[3](x, y) * .09, w = x + r * 40, k = C1(w, y * .25) * .5 + C2(w, y * .5) * .5; d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = k * 255; d[i + 3] = D(x, y) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const U = {
  uTime: { value: 0 }, uSun: { value: SUN }, uPl: { value: new THREE.Vector3() }, uNoise: { value: noiseTexture() }, uMist: { value: new THREE.Color('#aebfb6') }, uGlow: { value: new THREE.Color('#ffdca6') }, uDens: { value: .0085 }, uWind: { value: 1 },
  uFA: { value: null }, uFN: { value: null }, uTA: { value: null }, uTN: { value: null }, uEnv: { value: null }, uScene: { value: null }, uDepth: { value: null }, uVol: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uInvVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uSM: { value: null }, uSMx: { value: new THREE.Matrix4() },
  uFallA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 9999, 1, 0)) }, uFallB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 0, 1, 0)) }, uCarve: { value: null }, uWave: { value: null },
};
export const PARS = /* glsl */`
uniform float uTime, uDens; uniform vec3 uSun, uPl, uMist, uGlow; uniform sampler2D uNoise; varying vec3 vW;
float cover(vec3 p){ float z=p.z; float c=mix(1.,.22,smoothstep(-104.,-120.,z)); c=mix(c,.62,smoothstep(-164.,-178.,z)); c=mix(c,.1,smoothstep(-232.,-244.,z)); return c*(1.-smoothstep(19.,27.,p.x)*step(z,-100.))*(1.-smoothstep(20.,32.,p.y)); }
float cookie(vec2 q){ vec2 w=vec2(uTime*.0016,uTime*.0005); float a=texture2D(uNoise,q*.034+w).r,b=texture2D(uNoise,q*.011-w).g,c=texture2D(uNoise,q*.115+w*4.).r,d=texture2D(uNoise,q*.31-w*6.).g; return smoothstep(.455,.535,a*.42+b*.40+c*.13+d*.09+.0); }
float dapple(vec3 p){ return mix(1.,mix(.035,1.25,cookie(p.xz-uSun.xz/uSun.y*p.y)),cover(p)); }
vec3 mist(vec3 col, vec3 p, vec3 cam){ vec3 v=p-cam; float d=length(v); v/=max(d,1e-3); float f=1.-exp(-pow(d*uDens,1.35)); float low=smoothstep(3.,-15.,p.y)*smoothstep(-108.,-116.,p.z); f=max(f,low*(1.-exp(-d*.014))*.5); float m=max(dot(v,uSun),0.),g=pow(m,4.)*.55+pow(m,24.)*.5; vec3 ex=exp(-vec3(.8,1.,1.25)*f*.35); return mix(col*ex,mix(uMist,uGlow*1.35,min(g,1.)),clamp(f,0.,.985)); }
`;
/** Water level near a point, and how much a waterfall soaks it. uFallA: x, z, half width, top. uFallB: which way it falls (x, z), how far out it lands, bottom. */
const WET = /* glsl */`
uniform vec4 uFallA[4], uFallB[4];
float waterY(vec3 p){ return p.z<-104.?(p.z<-196.&&p.z>-228.&&p.x<21.?-4.3:-14.):(p.z<-38.&&p.z>-52.?-.72:-99.); }
float spray(vec3 p){ float s=0.; if(p.z>-122.||p.z<-226.||p.x>-10.&&p.x<14.) return 0.; for(int i=0;i<4;i++){ vec4 a=uFallA[i],b=uFallB[i]; vec2 q=p.xz-a.xy; float al=max(abs(dot(q,vec2(-b.y,b.x)))-a.z,0.),ac=dot(q,b.xy); float r=length(vec2(al,max(ac-b.z,0.)+max(-ac-1.5,0.))); s=max(s,smoothstep(5.+3.*smoothstep(a.w,b.w,p.y),0.,r)*smoothstep(a.w+1.2,a.w-1.,p.y)*smoothstep(b.w-3.,b.w,p.y)); } return s; }
/** What the jungle does to stone: black streaks from the rain, pale lichen, algae and a dark wet band above the water, soaked rock with water running down it by the falls. */
void weather(inout vec3 c, inout float ro, inout float ao, inout vec3 N, vec3 G, float h, float k){
  float hz=abs(G.x)>abs(G.z)?vW.z:vW.x,side=1.-smoothstep(.4,.8,abs(G.y)),hw=vW.y-waterY(vW),n1=texture2D(uNoise,vec2(hz*.17,vW.y*.13+G.x)).g;
  float sk=texture2D(uNoise,vec2(hz*.19+G.x*.3,vW.y*.016)).r*.62+texture2D(uNoise,vec2(hz*.87+G.z,vW.y*.05)).g*.38; float bio=smoothstep(.46,.63,sk+(.5-h)*.10)*side*k; c*=mix(vec3(1.),vec3(.30,.32,.27),bio*.78); ro=mix(ro,.62,bio*.6);
  float li=texture2D(uNoise,vec2(hz,vW.y)*.31+G.zx*.7).g*.6+texture2D(uNoise,vec2(hz,vW.y)*1.3).r*.4; c=mix(c,vec3(.36,.38,.30)*(.55+.8*h),smoothstep(.60,.66,li)*(1.-bio)*side*.55*k);
  float al=smoothstep(4.6,.3,hw+n1*3.)*.9+smoothstep(.56,.70,n1)*.5*k; c=mix(c,mix(vec3(.030,.052,.014),vec3(.095,.125,.035),h)*1.15,clamp(al,0.,1.)*smoothstep(.75,.35,h+(n1-.5)*.8)*.85);
  float sp=spray(vW),wl=max(smoothstep(.75,.05,hw-(n1-.4)*1.3),sp*smoothstep(.1,.5,sp+(n1-.5)*.5)); if(wl>.01){ c*=mix(1.,.42,wl); ro=mix(ro,mix(.46,.20,smoothstep(.7,.3,h)),wl); N=normalize(mix(N,G,wl*.45)); float t=uTime; vec2 q=vec2(hz*1.7,vW.y*.22+t*.42); float a=texture2D(uNoise,q).a+texture2D(uNoise,q*vec2(2.3,1.7)+vec2(.3,t*.23)).g,b=texture2D(uNoise,q+vec2(.035,0.)).a+texture2D(uNoise,q*vec2(2.3,1.7)+vec2(.38,t*.23)).g; N=normalize(N+cross(vec3(0.,1.,0.),G)*(a-b)*sp*side*1.3); }
}
`;
/** Triplanar lookups into the surface arrays. xyz colour/height plus normal, roughness and cavity. */
const TRI = /* glsl */`
uniform mediump sampler2DArray uTA, uTN; struct Srf{ vec3 c; float h; vec3 n; float r; float ao; };
vec2 rot2(vec2 p, float a){ float s=sin(a),c=cos(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
void one(inout Srf S, float w, vec2 uv, vec2 dx, vec2 dy, float l, vec3 tx, vec3 ty){ vec4 a=textureGrad(uTA,vec3(uv,l),dx,dy),n=textureGrad(uTN,vec3(uv,l),dx,dy); vec2 t=n.xy*2.-1.; S.c+=a.rgb*a.rgb*w; S.h+=a.a*w; S.n+=(tx*t.x+ty*t.y)*w; S.r+=n.z*w; S.ao+=n.w*w; }
Srf tri(float l, vec3 p, vec3 p0, vec3 N, float s){ vec3 w=pow(abs(N),vec3(6.)); w/=w.x+w.y+w.z; vec3 q=p*s,dx=dFdx(p0*s),dy=dFdy(p0*s); Srf S=Srf(vec3(0.),0.,vec3(0.),0.,0.); if(w.x>.03) one(S,w.x,q.zy,dx.zy,dy.zy,l,vec3(0.,0.,1.),vec3(0.,1.,0.)); if(w.z>.03) one(S,w.z,q.xy,dx.xy,dy.xy,l,vec3(1.,0.,0.),vec3(0.,1.,0.)); if(w.y>.03) one(S,w.y,q.xz*vec2(1.,-1.),dx.xz*vec2(1.,-1.),dy.xz*vec2(1.,-1.),l,vec3(1.,0.,0.),vec3(0.,0.,-1.)); return S; }
Srf tri(float l, vec3 p, vec3 N, float s){ return tri(l,p,p,N,s); }
/** Parallax: walk the view ray through the stone's height field so chips and cracks really occlude each other, then look towards the sun from there. */
float hAt(float l, vec3 q, vec3 a, float lod){ return textureLod(uTA,vec3(a.x>.5?q.zy:a.z>.5?q.xy:q.xz*vec2(1.,-1.),l),lod).a; }
vec3 relief(float l, vec3 p, vec3 N, vec3 V, float s, float D, float d, out float sh){ sh=1.; float k=smoothstep(11.,6.,d),nv=dot(N,V); if(k<=0.||nv<.05) return p; vec3 a=step(max(abs(N).yzx,abs(N).zxy),abs(N)); float lod=max(0.,log2(length(dFdx(p)+dFdy(p))*s*1024.)); D*=k; vec3 st=-V/max(nv,.22)*D/9.,q=p; float pr=0.,h=0.,dp=0.; for(int i=0;i<9;i++){ h=1.-hAt(l,q*s,a,lod); if(dp>=h) break; pr=h-dp; q+=st; dp+=1./9.; } float o=max(dp-h,0.),f=o/(o+pr+1e-4); q-=st*f; dp-=f/9.; float nl=dot(N,uSun); if(nl>.04&&d<8.){ vec3 su=uSun/max(nl,.2)*D*.16; float m=0.; for(int i=1;i<5;i++) m=max(m,(dp-.16*float(i))-(1.-hAt(l,(q+su*float(i))*s,a,lod))+.04); sh=1.-clamp(m*4.5,0.,.85)*k; } return q; }
/** Flat ground with the repeat broken up: two turned copies, mixed where the noise says so. */
Srf flat2(float l, vec3 p, float s){ vec2 q=p.xz*vec2(s,-s),dx=dFdx(q),dy=dFdy(q); float k=smoothstep(.455,.545,texture2D(uNoise,p.xz*.043).g); Srf S=Srf(vec3(0.),0.,vec3(0.),0.,0.); vec3 X=vec3(1.,0.,0.),Z=vec3(0.,0.,-1.); if(k<.98) one(S,1.-k,q,dx,dy,l,X,Z); if(k>.02){ float a=2.4; vec2 r=rot2(q,a)*.83+.37; one(S,k,r,rot2(dx,a)*.83,rot2(dy,a)*.83,l,X*cos(a)-Z*sin(a),X*sin(a)+Z*cos(a)); } return S; }
Srf blendH(Srf a, Srf b, float t, float sh){ float ha=a.h+(1.-t)*1.0,hb=b.h+t*1.0,m=max(ha,hb)-sh,wa=max(ha-m,0.),wb=max(hb-m,0.),k=wb/(wa+wb); return Srf(mix(a.c,b.c,k),mix(a.h,b.h,k),mix(a.n,b.n,k),mix(a.r,b.r,k),mix(a.ao,b.ao,k)); }
`;
const SEE = 'float keep = 1.; { vec3 sa = uPl + vec3(0., 1.1, 0.) - cameraPosition, sb = vW - cameraPosition; float sl = dot(sb, sa) / dot(sa, sa), sd = length(sb - sa * clamp(sl, 0., 1.)); keep = min(smoothstep(.9, 2.3, length(sb)), sl < .86 ? smoothstep(.35, 1.05, sd) : 1.); if (keep < .995 && keep < fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) + .004) discard; }';
const WIND = o => `${o.wind ? `float ph = wp.x * .35 + wp.z * .28; float gust = sin(uTime * .7 + wp.x * .05 + wp.z * .08) * .5 + .5; vec3 sw = vec3(sin(uTime * 1.7 + ph) + .5 * sin(uTime * 4.1 + ph * 2.3), .35 * sin(uTime * 2.3 + ph), cos(uTime * 1.4 + ph * 1.3)) * (.35 + gust * .9) * ${(o.wind).toFixed(3)}; wp.xyz += sw * aSway;` : ''}
      ${o.push ? `vec3 aw = wp.xyz - uPl; float pd = length(aw.xz); float pk = smoothstep(1.15, .2, pd) * smoothstep(1.6, .3, abs(aw.y - .3)) * aSway; wp.xz += aw.xz / max(pd, .05) * pk * ${o.push.toFixed(2)}; wp.y -= pk * ${(o.push * .55).toFixed(2)};` : ''}`;
const VERT = (sh, o) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uPl; varying vec3 vW;\n${o.wind ? 'attribute float aSway;' : ''}\n${o.card ? 'attribute vec3 aUv; varying vec3 vFu; varying float vRnd;' : ''}\n${o.pbr ? 'varying float vRnd;' : ''}\n${o.vpars || ''}`)
      .replace('#include <project_vertex>', /* glsl */`
      vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; ${o.card || o.pbr ? 'vRnd = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9, 78.2, 37.7))) * 4375.5);' : ''}
      #else
        ${o.card || o.pbr ? 'vRnd = 0.;' : ''}
      #endif
      wp = modelMatrix * wp; ${o.card ? 'vFu = aUv;' : ''}
      ${WIND(o)} ${o.vert || ''}
      vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); };
/** Extras: wind, push, card (leaf sheets), pbr {l,s,tint,k,n,moss,own}, see, rim, skin, frag, vert, late */
export function patch(m, o = {}) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {}); VERT(sh, o); const P = o.pbr;
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${P || o.tri ? WET + TRI : ''}\n${o.card ? 'uniform mediump sampler2DArray uFA, uFN; varying vec3 vFu;' : ''}\n${o.card || P ? 'varying float vRnd;' : ''}\n${o.fpars || ''}`);
    let lb = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= dap;'); { const a = lb.indexOf('( NUM_DIR_LIGHTS > 0 )'), b = lb.indexOf('RE_Direct(', a); lb = 'vec3 sunC = vec3(0.);\n' + lb.slice(0, b) + 'sunC = directLight.color; ' + lb.slice(b); }
    f = f.replace('#include <lights_fragment_begin>', lb);
    let nb = THREE.ShaderChunk.normal_fragment_begin; if (o.card) nb = nb.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
    f = f.replace('#include <normal_fragment_begin>', `${nb}\nvec3 wN = inverseTransformDirection(normal, viewMatrix); vec3 vD = normalize(cameraPosition - vW); float dap = dapple(vW), cv = cover(vW), pao = 1., thin = 0.;
      ${o.see ? SEE : ''}
      ${o.card ? /* glsl */`{ vec2 fu = vFu.xy; float fl = floor(vFu.z + .5); vec2 dx = dFdx(fu), dy = dFdy(fu); float lod = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)) * 1048576.)); vec4 fa = texture(uFA, vec3(fu, fl)); fa.rgb *= fa.rgb; vec4 fn = texture(uFN, vec3(fu, fl)); float al = fa.a * (1. + min(lod, 5.) * .20); al = clamp((al - .42) / max(fwidth(al), .02) + .5, 0., 1.); if (al < .03) discard; diffuseColor.a = al;
        vec3 px = dFdx(vW), py = dFdy(vW), gn = normalize(cross(px, py)); vec3 p2 = cross(py, wN), p1 = cross(wN, px); vec3 tT = p2 * dx.x + p1 * dy.x, tB = p2 * dx.y + p1 * dy.y; float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12)); vec2 tn = (fn.xy * 2. - 1.) * ${(o.card.n ?? 1).toFixed(2)};
        if (dot(gn, vD) < 0.) gn = -gn; wN = normalize(mix(wN, gn, ${(o.card.g ?? .35).toFixed(2)}) + (tT * im * tn.x + tB * im * tn.y)); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);
        vec3 tc = diffuseColor.rgb; float hv = vRnd; diffuseColor.rgb = fa.rgb * tc * mix(vec3(1.14, 1.02, .80), vec3(.86, .98, 1.04), hv) * ${(o.card.b ?? 1).toFixed(2)}; roughnessFactor = clamp(fn.w * ${(o.card.r ?? 1).toFixed(2)}, .24, 1.); thin = fn.z; pao = clamp(vColor.g * 1.15, .58, 1.); }` : ''}
      ${P ? /* glsl */`{ vec3 pp = vW ${P.own ? '+ vec3(vRnd * 7.1, vRnd * 13.7, vRnd * 3.3)' : ''}; vec3 pn = wN; ${P.pom ? `float psh; vec3 pq = relief(${P.l.toFixed(1)}, pp, wN, vD, ${P.s.toFixed(3)}, ${P.pom.toFixed(3)}, distance(vW, cameraPosition), psh); dap *= psh; Srf S = tri(${P.l.toFixed(1)}, pq, pp, wN, ${P.s.toFixed(3)});` : P.body || `Srf S = tri(${P.l.toFixed(1)}, pp, wN, ${P.s.toFixed(3)});`}
        ${P.moss ? `{ float mn = texture2D(uNoise, vW.xz * .13 + vW.y * .05).r; float mk = smoothstep(.40, .74, wN.y * .72 + mn * .62 - .16 + (S.ao < .75 ? .06 : 0.)) * ${P.moss.toFixed(2)}; if (mk > .02) { Srf Q = tri(5., vW, wN, .62); float mt = texture2D(uNoise, vW.xz * .41 + vW.y * .3).r; float md = texture2D(uNoise, vW.zx * .19 + .4).g, bare = smoothstep(.56, .64, texture2D(uNoise, vW.xz * .23 - .3).r); Q.c *= mix(vec3(.40, .52, .36), vec3(.92, .88, .66), smoothstep(.32, .66, mt)); Q.c = mix(Q.c, vec3(dot(Q.c, vec3(.4))) * vec3(1.25, .92, .50), smoothstep(.50, .66, md) * .65); mk *= 1. - bare * .55; S = blendH(S, Q, mk * smoothstep(-.05, .22, mk + texture2D(uNoise, vW.zx * .27).g - .72 + S.h * .25), .28); } }` : ''}
        float mv = texture2D(uNoise, vW.xz * .021 + vW.y * .017).r * .5 + texture2D(uNoise, vW.zx * .0083).g * .5; vec3 tc = diffuseColor.rgb * ${(P.k ?? 1).toFixed(2)}; diffuseColor.rgb = S.c * mix(vec3(1.), tc, ${(P.tint ?? 0).toFixed(2)}) * mix(.72, 1.30, mv) * ${(P.b ?? 1).toFixed(2)};
        roughnessFactor = clamp(S.r * ${(P.r ?? 1).toFixed(2)}, .12, 1.); pao = S.ao; wN = normalize(wN + S.n * ${(P.n ?? 1).toFixed(2)}); ${P.after || ''} normal = normalize((viewMatrix * vec4(wN, 0.)).xyz); }` : ''}
      ${o.frag || ''}`);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float amb = mix(1., 1.06, cv); reflectedLight.indirectDiffuse *= pao * amb; reflectedLight.indirectSpecular *= pao * pao * amb; reflectedLight.directDiffuse *= mix(1., pao, .5); }
      ${o.card ? `{ vec3 hb = normalize(uSun + wN * .35); float bk = pow(clamp(dot(vD, -hb), 0., 1.), 4.), wr = clamp((-dot(wN, uSun) + .55) / 1.55, 0., 1.); vec3 tcol = pow(diffuseColor.rgb, vec3(.72)) * vec3(1.06, 1.12, .40); reflectedLight.directSpecular *= .45; reflectedLight.indirectSpecular *= .7; reflectedLight.directDiffuse += sunC * RECIPROCAL_PI * tcol * thin * (bk * 2.6 + wr * .85) * ${(o.card.t ?? 1).toFixed(2)}; }` : ''}
      ${o.skin ? `{ float nl = dot(wN, uSun), wr = max(clamp((nl + .38) / 1.38, 0., 1.) - max(nl, 0.), 0.); reflectedLight.directDiffuse += sunC * RECIPROCAL_PI * diffuseColor.rgb * vec3(1., .40, .26) * wr * skinK; }` : ''}
      ${o.rim ? `{ float fr = pow(clamp(1. - abs(dot(vD, wN)), 0., 1.), 4.); reflectedLight.directDiffuse += mix(diffuseColor.rgb, vec3(.8, .75, .6), .35) * sunC * fr * (max(dot(wN, normalize(uSun * vec3(1., .5, 1.))) * .7 + .3, 0.)) * ${o.rim.toFixed(2)}; }` : ''}`);
    f = f.replace('#include <fog_fragment>', `${o.late || ''}\ngl_FragColor.rgb = mist(gl_FragColor.rgb, vW, cameraPosition);`); sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => JSON.stringify(o); if (o.card) { m.alphaToCoverage = true; m.forceSinglePass = true; const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); VERT(sh, { ...o, vpars: 'uniform vec3 uSun;', vert: 'wp.xyz -= uSun * .085;' }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uFA; varying vec3 vFu;').replace('#include <alphatest_fragment>', 'if (texture(uFA, vec3(vFu.xy, floor(vFu.z + .5))).a < .4) discard;'); }; d.customProgramCacheKey = () => 'cd' + o.wind + o.push; m.userData.depth = d; } return m;
}
const std = p => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0, ...p }), leafy = p => std({ side: THREE.DoubleSide, roughness: .5, ...p });
const STONE = { l: 4, s: .36, own: 1, tint: .75, k: 2.5, moss: .95, n: 1.15, b: 1.35, pom: .055, after: 'weather(diffuseColor.rgb, roughnessFactor, pao, wN, pn, S.h, 1.);' };
export const M = {
  terrain: patch(std({ roughness: 1, vertexColors: false }), { vpars: 'attribute vec4 aMat; varying vec4 vMat;', vert: 'vMat = aMat;', fpars: 'varying vec4 vMat;', pbr: { body: /* glsl */`
      // vMat: path, soil/litter, wet, cavity next to solid things
      float cd = distance(vW, cameraPosition), rk = smoothstep(.80, .58, wN.y);
      // tall faces between two far-apart grid rows: go by the real slope, or soil gets smeared down the cliff
      vec3 gN = normalize(cross(dFdx(vW), dFdy(vW))); gN *= sign(gN.y + 1e-5); float gk = smoothstep(.62, .40, gN.y); rk = max(rk, gk); vec3 bN = normalize(mix(wN, gN, gk)); Srf S = Srf(vec3(0.), 0., vec3(0.), 1., 1.); float gv = texture2D(uNoise, vW.xz * .071).r;
      if (rk < .97) { S = flat2(2., vW, .46); Srf G2 = flat2(0., vW, .40); S = blendH(S, G2, clamp(1. - vMat.y + (gv - .5) * 1.1, 0., 1.), .22);
      if (vMat.x > .01) { Srf Q = flat2(0., vW + 31., .33); float l = dot(Q.c, vec3(.3, .55, .15)); Q.c = mix(vec3(l), Q.c, .30) * vec3(1.22, .98, .72) * .84; Q.h = Q.h * .5 + .35; S = blendH(S, Q, clamp(vMat.x + (gv - .5) * .5, 0., 1.), .16); }
      float ms = smoothstep(.46, .66, texture2D(uNoise, vW.xz * .052 + .3).g) * (1. - vMat.x) * .8 * smoothstep(75., 55., cd); if (ms > .02) S = blendH(S, flat2(5., vW, .70), ms, .3); }
      if (rk > .01) { Srf R2 = tri(1., vW, bN, cd > 60. ? .10 : .19); float r3 = smoothstep(.40, .60, texture2D(uNoise, vW.xz * .037 + vW.y * .045).g); if (r3 > .02) { Srf R3 = tri(4., vW, bN, .155); R3.c *= 1.35; R2 = blendH(R2, R3, r3, .35); } R2.c *= vec3(.86, .88, .82); float mm = smoothstep(.35, .7, bN.y + texture2D(uNoise, vW.xz * .1 + vW.y * .13).g * .7 - .35); if (mm > .02) R2 = blendH(R2, tri(5., vW, bN, .5), mm, .3); if (rk < .97) S = blendH(S, R2, rk, .25); else S = R2; }`,
    after: /* glsl */`if (rk > .05) { vec3 wc = diffuseColor.rgb, wn = wN; float wr = roughnessFactor, wa = pao; weather(wc, wr, wa, wn, pn, S.h, .8 * smoothstep(-104., -112., vW.z)); diffuseColor.rgb = mix(diffuseColor.rgb, wc, rk); roughnessFactor = mix(roughnessFactor, wr, rk); wN = normalize(mix(wN, wn, rk)); }
      float wet = clamp(vMat.z + smoothstep(.60, .30, S.h + gv * .5) * .35 * (1. - rk), 0., 1.); diffuseColor.rgb *= mix(1., .50, wet) * vMat.w; roughnessFactor = mix(roughnessFactor, .22, wet * smoothstep(.65, .25, S.h)); roughnessFactor = mix(roughnessFactor, .5, wet * .5); pao *= vMat.w;
      { float up = smoothstep(-.6, -1.1, vW.y) * smoothstep(-39., -40., vW.z) * smoothstep(-53., -52., vW.z); if (up > 0.) { vec2 cq = vW.xz * .55; float c1 = texture2D(uNoise, cq + uTime * .03).g, c2 = texture2D(uNoise, cq * 1.3 - uTime * .035).g; dap *= 1. + up * pow(1. - abs(c1 - c2) * 4., 8.) * 2.2; } }`, n: 1.15 } }),
  stone: patch(std(), { pbr: STONE }),
  // the same stone with a worn frieze cut into it: uCarve holds the relief, slopes and shadowed grooves come from it
  carved: patch(std(), { vpars: 'attribute vec3 aC; varying vec3 vC;', vert: 'vC = aC;', fpars: 'varying vec3 vC; uniform sampler2D uCarve;', pbr: { ...STONE, after: 'if (vC.z > .5) { vec2 e = vec2(1. / 1024., 1. / 256.), cu = vC.xy; float c0 = texture2D(uCarve, cu).r, cx = texture2D(uCarve, cu + vec2(e.x * 1.5, 0.)).r - texture2D(uCarve, cu - vec2(e.x * 1.5, 0.)).r, cy = texture2D(uCarve, cu + vec2(0., e.y * 1.5)).r - texture2D(uCarve, cu - vec2(0., e.y * 1.5)).r; vec3 tx = normalize(cross(vec3(0., 1., 0.), pn)); float deep = smoothstep(.35, .82, c0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.08, 1.02, .88), .5); wN = normalize(mix(wN, pn, .5) - tx * cx * 3.4 - vec3(0., 1., 0.) * cy * 3.4); diffuseColor.rgb *= mix(.60, 1.18, deep); pao *= mix(.62, 1., deep); }' + STONE.after.replace(', 1.)', ', .5)') } }),
  boulder: patch(std(), { pbr: { l: 1, s: .30, own: 1, tint: .35, k: 4, moss: 1, n: 1.3, b: .85, after: 'weather(diffuseColor.rgb, roughnessFactor, pao, wN, pn, S.h, .45);' } }),
  sunstone: patch(std(), { pbr: { l: 4, s: .34, own: 1, tint: .85, k: 1.75, moss: .42, n: 1.1, b: 1.55, pom: .05, after: 'weather(diffuseColor.rgb, roughnessFactor, pao, wN, pn, S.h, .6);' } }),
  bark: patch(std(), { see: 1, pbr: { l: 3, s: .42, tint: .35, k: 5, moss: 1, n: 1.5, b: 1.15 } }),
  trunk: patch(std(), { see: 1, vpars: '', pbr: { l: 3, s: .30, tint: .45, k: 5, moss: .9, n: 1.9, b: 1.15, after: 'float gm = smoothstep(.50, .75, dot(normalize(wN.xz + 1e-4), vec2(.45, .89)) * .45 + texture2D(uNoise, vec2(vW.x + vW.z, vW.y * .5) * .11).g) * .55; if (gm > .02) { diffuseColor.rgb = mix(diffuseColor.rgb, tri(5., vW, pn, .6).c * 1.1, gm); }' } }),
  wood: patch(std({ roughness: .8 }), { pbr: { l: 6, s: .7, tint: 1, k: 3.6, n: 1.1 } }),
  rope: patch(std({ roughness: .9 }), { see: 1, pbr: { l: 6, s: 3.1, tint: 1, k: 3.4, n: .9, after: 'float tw = sin((vW.y * 2.2 + atan(wN.x, wN.z) * .35) * 40.); diffuseColor.rgb *= .78 + .22 * tw; pao *= .8 + .2 * tw;' } }),
  cable: patch(std({ roughness: .9 }), { cable: 1, vert: 'transformed -= normal * .027 * (1. - smoothstep(1.5, 9., distance(cameraPosition, (modelMatrix * vec4(transformed, 1.)).xyz)));', frag: 'diffuseColor.rgb *= .72 + .28 * sin((vW.x * 1.6 + vW.y * 2.2) * 30.);' }),
  leaf: patch(leafy(), { wind: .1, see: 1, card: { t: 1.1, g: .30, r: 1.05 } }),
  plant: patch(leafy(), { wind: .085, push: .55, see: 1, card: { t: 1., g: .45 } }),
  grass: patch(leafy(), { wind: .10, push: .5, see: 1, card: { t: 1.15, g: .10, r: 1.2, b: 1.25 } }),
  dead: patch(leafy(), { card: { t: .5, g: .6, r: 1.1 }, wind: .001 }),
  leafy: patch(std({ side: THREE.DoubleSide }), { see: 1, pbr: { l: 3, s: 1.3, tint: 1, k: 6, n: 1 } }),
  petal: patch(std({ side: THREE.DoubleSide, roughness: .6 }), { wind: .02 }),
  hero: patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { rim: .55, skin: 1, frag: 'dap = max(dap, .55); vec3 sf = texture2D(roughnessMap, vRoughnessMapUv).rgb; pao = mix(1., sf.r, .92); metalnessFactor = smoothstep(.55, .85, sf.b); float skinK = smoothstep(.12, .28, sf.b) * (1. - smoothstep(.40, .52, sf.b));' }),
  braid: Object.assign(patch(std({ roughness: .5 }), { rim: .6, frag: 'dap = max(dap, .55); { float st = texture2D(uNoise, vec2(vUv.x * .9 + vUv.y * 1.6, vUv.y * .10)).b * .6 + texture2D(uNoise, vec2(vUv.x * 2.3 + vUv.y * 3.1, vUv.y * .16)).a * .4; diffuseColor.rgb *= .52 + .95 * st; roughnessFactor = clamp(roughnessFactor + (.5 - st) * .35, .25, 1.); }' }), { defines: { STANDARD: '', USE_UV: '' } }),
  gold: patch(std({ roughness: .26, metalness: .95, emissive: '#4a2600', emissiveIntensity: .32 }), { rim: .6, frag: '{ vec3 hq = vObj * 9.; float h0 = texture2D(uNoise, hq.xy * .13 + hq.z * .11).g, h1 = texture2D(uNoise, (hq.xy + vec2(.22, 0.)) * .13 + hq.z * .11).g, h2 = texture2D(uNoise, (hq.xy + vec2(0., .22)) * .13 + hq.z * .11).g; wN = normalize(wN + vec3(h0 - h1, h0 - h2, h1 - h2) * 2.6); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz); float gr = texture2D(uNoise, hq.yz * .31 + hq.x * .2).a; roughnessFactor = clamp(roughnessFactor + (gr - .4) * .28, .14, .6); diffuseColor.rgb *= mix(.62, 1.08, smoothstep(.25, .6, h0)); }', vpars: 'varying vec3 vObj;', vert: 'vObj = position;', fpars: 'varying vec3 vObj;' }),
  jade: patch(std({ roughness: .16, emissive: '#0b7a5e', emissiveIntensity: .5 }), { rim: .8 }),
};
export const C = h => new THREE.Color(h);
