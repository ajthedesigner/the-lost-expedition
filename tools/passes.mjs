// Which part of the frame costs what: switches one thing off at a time and takes the quickest of many GPU timer samples, so other apps matter less.
// node tools/passes.mjs <time> [samples] [only,these]
import {open} from './gpu.mjs';const t=+process.argv[2],n=+(process.argv[3]||22),only=process.argv[4]?.split(','),g=await open();
await g.p.evaluate(t=>{const G=game,P=G.post;G.start(true);if(t<0)G.G.mode='play';else G.to(t);const L=[];G.scene.traverse(m=>{if(m.material)L.push([m,m.castShadow])});const P0=P.pass,R0=P.render;let ap=()=>{};
 P.render=function(){const v=L.map(l=>l[0].visible);ap();R0.call(P);L.forEach((l,i)=>{l[0].visible=v[i];l[0].castShadow=l[1]})};
 const K=m=>{const q=Array.isArray(m.material)?m.material[0]:m.material;return q.alphaToCoverage?'cards':(Object.entries(G.M).find(e=>e[1]===q)||[])[0]||(q.transparent?'glass':q.type)};
 window.kinds=[...new Set(L.map(l=>K(l[0])))];const off=k=>()=>L.forEach(l=>{if(K(l[0])===k)l[0].visible=false}),skip=(...k)=>()=>{P.pass=function(m,t){if(!k.some(x=>m===P[x]))P0.call(this,m,t)}},msaa=s=>()=>{P.samples(s);G.render()};
 window.V={all:[],'no shadow map':[()=>L.forEach(l=>l[0].castShadow=false)],'no card shadows':[()=>L.forEach(l=>{if(K(l[0])==='cards')l[0].castShadow=false})],'no shafts/ao':[null,skip('mV')],'no bloom':[null,skip('mD','mU')],'no post':[null,skip('mV','mB','mC','mD','mU','mF')],'msaa 2':[null,msaa(2),msaa(4)],'msaa 0':[null,msaa(0),msaa(4)],nothing:[()=>L.forEach(l=>l[0].visible=false)]};
 for(const k of kinds)V['no '+k]=[off(k)];V['all again']=[];
 const gl=G.r.getContext(),X=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 window.run=async(k,n)=>{const [a,on,un]=V[k];ap=a||(()=>{});on?.();G.render();const v=[];for(let i=0;i<n;i++){const o=gl.createQuery();gl.beginQuery(X.TIME_ELAPSED_EXT,o);G.render();gl.endQuery(X.TIME_ELAPSED_EXT);gl.flush();while(!gl.getQueryParameter(o,gl.QUERY_RESULT_AVAILABLE))await new Promise(f=>setTimeout(f,2));v.push(gl.getQueryParameter(o,gl.QUERY_RESULT)/1e6);gl.deleteQuery(o)}P.pass=P0;ap=()=>{};un?.();v.sort((a,b)=>a-b);return [v[0],v[2],v[n>>1]]};},t);
let a;for(const k of await g.p.evaluate(()=>Object.keys(V))){if(only&&!only.includes(k)&&k!=='all')continue;const r=await g.p.evaluate(([k,n])=>run(k,n),[k,n]);a??=r[1];console.log(`t=${t}`,k.padEnd(25),r.map(x=>x.toFixed(1).padStart(6)).join(''),' saves',(a-r[1]).toFixed(1))}await g.close();
