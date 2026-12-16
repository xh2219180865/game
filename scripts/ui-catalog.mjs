import { GAME_TITLE } from '../src/game-title.ts';
// Isolated Canvas screenshots: current page routes, real pointer actions, no player storage.
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {ART_SOURCES} from '../src/render/assets.ts';
import {FONT_FILES} from '../src/render/typography.ts';

const args=process.argv.slice(2),outIndex=args.indexOf('--out');
if(args.some((a,i)=>a!=='--out'&&i!==outIndex+1))throw Error('Usage: npm run visual:catalog -- [--out NEW_DIRECTORY]');
if(outIndex>=0&&!args[outIndex+1])throw Error('--out requires a new directory');
const stamp=new Date().toISOString().replace(/[:.]/g,'-'),output=resolve(outIndex>=0?args[outIndex+1]:`.tmp/ui-catalog/${stamp}`);
try{await access(output);throw Error(`Output already exists; choose a new directory: ${output}`);}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir('.tmp/ui-catalog',{recursive:true});const work=await mkdtemp(resolve('.tmp/ui-catalog/run-'));
const bundle=await build({entryPoints:['tests/visual-fixtures.ts'],bundle:true,format:'esm',target:'es2022',write:false});
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#15110f;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style><canvas></canvas><script type="module" src="/game.js"></script></html>';
const assets=new Set([...Object.values(ART_SOURCES),...FONT_FILES].map(p=>'/'+p));
const server=createServer(async(req,res)=>{
 try{const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}
  else if(path==='/game.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].contents);}
  else if(assets.has(path)){res.end(await readFile(path.slice(1)));}
  else {res.writeHead(404);res.end();}
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port,chrome=spawn(process.env.CHROME_BIN??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--headless','--disable-gpu','--no-first-run',`--user-data-dir=${join(work,'chrome')}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
let chromeError;chrome.on('error',e=>{chromeError=e;});let socket;const pending=new Map();let seq=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let debugPort;
 for(let i=0;i<100&&!debugPort;i++){if(chromeError)throw chromeError;try{debugPort=Number((await readFile(join(work,'chrome/DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{await sleep(100);}}
 if(!debugPort)throw Error('Chrome debugging endpoint did not start; set CHROME_BIN to a local Chromium executable');
 const tabs=await(await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error(`CDP timeout: ${method}`));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');
 const cases=[
  {name:'home',screen:'home'}, {name:'prepare',screen:'prepare'},
  {name:'prepare-options',screen:'prepare',click:['prepare-options']},
  {name:'library',screen:'library'}, {name:'library-card',screen:'library',click:['library-mobilize']},
  {name:'profile',screen:'ranks'}, {name:'profile-rank',screen:'ranks',click:['profile-rank']},
  ...['title','banner','skin'].map(kind=>({name:'profile-'+kind+'s',screen:'ranks',click:['profile-appearance','appearance-'+kind]})),
  ...[0,1,2].map(i=>({name:`about-guide-${i+1}`,screen:'settings',click:['about',`about-chapter-${i}`]})),
  ...[0,1,2].map(i=>({name:`about-faq-${i+1}`,screen:'settings',click:['about','about-rules',`about-section-${i}`]})),
  {name:'atlas',screen:'atlas'}, {name:'lessons',screen:'atlas',click:['atlas-lessons']},
  ...['L01','L02','L03'].map(map=>({name:`lesson-${map}`,screen:'battle',map})),
  {name:'battle',screen:'battle'}, {name:'decisive-banner',screen:'battle',scene:'catalog-decisive'}, {name:'camp-card',screen:'battle',camp:true,click:['open-camp-details']},
  {name:'pause',screen:'pause'},
  ...['win','loss','tie','reversal'].map(kind=>({name:`result-${kind}`,screen:'result',scene:`result-${kind}`})),
  {name:'result-selected',screen:'result',scene:'result-win',click:['choice-farming']},
  {name:'result-selected-small',screen:'result',scene:'result-win',width:280,height:508,click:['result-rewards','choice-farming']},
  {name:'lesson-guide',screen:'atlas',click:['atlas-lessons','demo-L04']},
  {name:'prepare-random',screen:'atlas',click:['atlas-random']},
  {name:'prepare-daily-small',screen:'atlas',width:280,height:508,click:['atlas-daily']},
  {name:'result-details',screen:'result',scene:'result-reversal',click:['result-details']},
  {name:'result-details-bottom',screen:'result',scene:'result-reversal',click:['result-details'],scroll:10000},
  ...[[280,508],[320,568],[375,812],[430,932]].flatMap(([width,height])=>['tie','reversal'].map(kind=>({name:`result-${kind}-${width}`,screen:'result',scene:`result-${kind}`,width,height}))),
  {name:'result-merit-small',screen:'result',scene:'result-reversal',width:280,height:508,scroll:10000},
  {name:'result-standings-small',screen:'result',scene:'result-reversal',width:280,height:508,click:['result-details'],scroll:10000},
 ];
 await mkdir(output,{recursive:true});const catalog=[];
 for(const spec of cases){
  const width=spec.width??390,height=spec.height??844;
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const query=new URLSearchParams({screen:spec.screen,scene:spec.scene??'catalog',motion:'reduced',safeTop:'47',safeBottom:'34',catalog:'1',...(spec.map?{map:spec.map}:{})});
  await send('Page.navigate',{url:`http://127.0.0.1:${port}/?${query}`});
  let ready=false;for(let i=0;i<100;i++){if(await evaluate(`!!window.uiCatalog && location.search === ${JSON.stringify('?'+query)}`)){ready=true;break;}await sleep(100);}if(!ready)throw Error(`Fixture timeout: ${spec.name}`);
  if(spec.camp)await evaluate('window.uiCatalog.camp()');
  for(const id of spec.click??[]){
   let found=false;
   for(let i=0;i<100;i++){const info=await evaluate('window.uiCatalog.info()');if(info.regions.some(r=>r.id===id)){found=true;break;}await evaluate('window.uiCatalog.scroll(16)');}
   if(!found)throw Error(`Unreachable ${spec.name}: ${id}`);
   await evaluate(`window.uiCatalog.click(${JSON.stringify(id)})`);
  }
  if(spec.scroll)await evaluate(`window.uiCatalog.scroll(${spec.scroll})`);
  await sleep(80);
  const info=await evaluate('window.uiCatalog.info()');
  const shot=await send('Page.captureScreenshot',{format:'png'});const file=`${spec.name}.png`;await writeFile(join(output,file),Buffer.from(shot.data,'base64'));
  catalog.push({...spec,width,height,file,...info});console.log(`Captured ${spec.name} (${width}×${height})`);
 }
 await writeFile(join(output,'catalog.json'),JSON.stringify({generatedAt:new Date().toISOString(),note:'内存测试数据；已移除的全屏页面不再生成。',cases:catalog},null,2)+'\n');
 await writeFile(join(output,'index.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>' + GAME_TITLE + ' · 精简页面验收</title><style>body{background:#181512;color:#ead7b4;font:16px system-ui;margin:24px}main{display:flex;flex-wrap:wrap;gap:24px}figure{margin:0;width:300px}img{width:100%;height:auto}figcaption{padding:12px 0}</style><h1>' + GAME_TITLE + ' · 精简页面验收</h1><p>固定内存数据，390×844 为主；战报另含 280、320、375、430 宽度。旧全屏营地、行军列表与军令一览已移除。</p><main>'+catalog.map(c=>`<figure><a href="${c.file}"><img loading="lazy" src="${c.file}" alt="${c.name}"></a><figcaption>${c.name} · ${c.width}×${c.height}</figcaption></figure>`).join('')+'</main></html>');
 console.log(`Catalog: ${join(output,'index.html')} (${catalog.length} screenshots)`);
}finally{
 for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Catalog stopped'));}pending.clear();
 socket?.close();chrome.kill();server.close();
}
