// Opens the game and reads how much GPU time its own process used, so other apps sharing the GPU do not skew the numbers. macOS only.
import {createRequire} from 'module';import {execSync} from 'child_process';const {chromium}=createRequire(process.env.PW+'/')('playwright-core');
export async function open(url='http://127.0.0.1:8791/',q='test',vw=1440,vh=900,dpr=1.5){
  const sv=await chromium.launchServer({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}),b=await chromium.connect(sv.wsEndpoint()),p=await b.newPage({viewport:{width:vw,height:vh},deviceScaleFactor:dpr});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text().slice(0,400)));
  await p.goto(url+'?'+q);await p.waitForFunction(()=>document.title==='ready',null,{timeout:90000});
  const pid=execSync(`pgrep -P ${sv.process().pid}`).toString().trim().split('\n').find(i=>execSync(`ps -p ${i} -o command=`).toString().includes('--type=gpu-process'));
  const gpu=()=>{const o=execSync('ioreg -r -c AGXDeviceUserClient -l -w0',{maxBuffer:3e8}).toString();let s=0;for(const c of o.split('+-o '))if(c.includes(`"pid ${pid},`))for(const m of c.matchAll(/accumulatedGPUTime"=(\d+)/g))s+=+m[1];return s/1e6};
  /** GPU ms per frame while fn() is drawn n times */
  const cost=async(n=24,js='')=>{await p.evaluate(j=>{eval(j);window.__sync=()=>{const g=game.r.getContext();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))};game.render();game.render();__sync()},js);await p.waitForTimeout(40);const a=gpu();await p.evaluate(n=>{for(let i=0;i<n;i++){game.render();if(i%4===3)__sync()}__sync()},n);await p.waitForTimeout(40);return (gpu()-a)/n};
  return {p,cost,close:async()=>{await b.close();await sv.close()}};
}
