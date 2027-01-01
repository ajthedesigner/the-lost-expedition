// Living fire: one upright card per flame that always turns to face the camera, drawn by a small shader. No textures to load, one draw call for all of them.
import * as THREE from 'three';
import { U, PARS } from './materials.js';
export function flames(scene, list) { // list: { x, y, z, h } : foot of the flame and its height
  const b = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.uv = b.attributes.uv; g.setAttribute('iF', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => [f.x, f.y, f.z, f.h])), 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'attribute vec4 iF; varying vec2 vUv; varying float vS; void main(){ vUv=uv; vS=iF.x*1.7+iF.z; vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); vec3 w=iF.xyz+r*position.x*iF.w*1.5+vec3(0.,(uv.y-.22)*iF.w*1.6,0.); w+=normalize(cameraPosition-w)*.12; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: `${PARS} varying vec2 vUv; varying float vS; void main(){ vec2 p=vec2((vUv.x-.5)*1.5,(vUv.y-.22)*1.6); float t=uTime+vS*7.; float n=texture2D(uNoise,vec2(p.x*.42+vS,p.y*.30-t*.55)).r*.6+texture2D(uNoise,vec2(p.x*1.05-vS,p.y*.62-t*1.05)).g*.4;
      float y=clamp(p.y,0.,1.3), sway=(texture2D(uNoise,vec2(vS*.3,t*.13)).r-.5)*.55*y; float w=.30*pow(max(0.,1.-y/1.12),.62)*(.55+smoothstep(0.,.16,p.y)*.45); float d=(w-abs(p.x-sway))/.17+(n-.56)*3.4*(.35+y); float a=smoothstep(0.,.75,d)*smoothstep(-.05,.05,p.y);
      vec3 c=mix(vec3(1.,.13,.012),vec3(1.,.42,.06),smoothstep(.1,.9,d)); c=mix(c,vec3(1.,.80,.38),smoothstep(.9,1.9,d)*smoothstep(.95,.1,y)); float fl=.85+.15*sin(t*11.)*sin(t*17.3); float halo=exp(-dot(p-vec2(0.,.28),p-vec2(0.,.28))*7.)*smoothstep(.5,.2,abs(vUv.x-.5))*smoothstep(0.,.15,vUv.y)*smoothstep(1.,.8,vUv.y); gl_FragColor=vec4((c*a*3.2+vec3(1.,.42,.12)*halo*.16)*fl,1.); }` });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 6.5; scene.add(q); return q;
}
