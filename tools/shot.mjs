// node shot.mjs url out.png [w h] [selector]
import {createRequire} from 'module';const {chromium}=createRequire(process.env.PW+'/')('playwright-core');
const [,,url,out,w=1600,h=1000,sel]=process.argv;const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--allow-file-access-from-files']});
const p=await b.newPage({viewport:{width:+w,height:+h}});p.on('console',m=>console.log(m.type(),m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(url);await p.waitForTimeout(900);if(sel)await p.locator(sel).screenshot({path:out});else await p.screenshot({path:out,fullPage:true});await b.close();
