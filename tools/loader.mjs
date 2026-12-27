// node tools/loader.mjs out.png  : draws the loading animation's frames and prints its timing
import {createRequire} from 'module';import fs from 'fs';const {chromium}=createRequire(process.env.PW+'/')('playwright-core');const [,,out,qs='']=process.argv;
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1300,height:900}});p.on('console',m=>console.log(m.text().slice(0,1500)));p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,600)));
await p.goto('http://127.0.0.1:8791/tools/loader.html?'+qs);await p.waitForFunction(()=>document.title==='done',null,{timeout:100000,polling:200});
fs.writeFileSync(out,Buffer.from((await p.evaluate(()=>document.getElementById('sheet').toDataURL())).split(',')[1],'base64'));console.log(JSON.stringify(await p.evaluate(()=>info)));await b.close();
