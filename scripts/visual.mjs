import { GAME_TITLE } from '../src/game-title.ts';
import { readGameHtml } from './game-html.mjs';
import { FONT_FILES } from '../src/render/typography.ts';
import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { previewPaths, previewEntry, serveCityVersions, artDefine } from './city-art.mjs';

const root=process.env.PORT?`.tmp/first-version/visual-${Number(process.env.PORT)}`:'.tmp/first-version/visual';await mkdir(root,{recursive:true});
await build({...previewEntry('tests/visual-fixtures.ts'),outfile:`${root}/game.js`,bundle:true,format:'esm',target:'es2022'});
await build({...previewEntry('tests/browser-city-matrix.ts'),outfile:`${root}/city-matrix.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/city-matrix.html`,await readGameHtml('tests/city-matrix.html'));
await build({define:artDefine,entryPoints:['tests/browser-acceptance.ts'],outfile:`${root}/acceptance.js`,bundle:true,format:'esm',target:'es2022'});
await build({define:artDefine,entryPoints:['tests/browser-benchmark.ts'],outfile:`${root}/benchmark.js`,bundle:true,format:'esm',target:'es2022'});
await build({define:artDefine,entryPoints:['tests/browser-transport.ts'],outfile:`${root}/transport.js`,bundle:true,format:'esm',target:'es2022'});
await build({define:artDefine,entryPoints:['tests/browser-empty-city.ts'],outfile:`${root}/empty-city.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/empty-city.html`,await readGameHtml('tests/empty-city.html'));
await build({define:artDefine,entryPoints:['tests/browser-changban.ts'],outfile:`${root}/changban.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/changban.html`,await readGameHtml('tests/changban.html'));
await build({define:artDefine,entryPoints:['tests/browser-decoy.ts'],outfile:`${root}/decoy.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/decoy.html`,await readGameHtml('tests/decoy.html'));
await build({define:artDefine,entryPoints:['tests/browser-expedition.ts'],outfile:`${root}/expedition.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/expedition.html`,await readGameHtml('tests/expedition.html'));
const ship='assets/art/chibi-ship.png';
await build({define:{...artDefine,__CHIBI_SHIP__:JSON.stringify(existsSync(ship)?'/'+ship:'')},entryPoints:['tests/browser-chibi.ts'],outfile:`${root}/chibi.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/chibi.html`,await readGameHtml('tests/chibi.html'));
await build({define:artDefine,entryPoints:['tests/browser-strategy-trial.ts'],outfile:`${root}/strategy-trial.js`,bundle:true,format:'esm',target:'es2022'});
await build({define:artDefine,entryPoints:['tests/browser-battle-showcase.ts'],outfile:`${root}/battle-showcase.js`,bundle:true,format:'esm',target:'es2022'});
await writeFile(`${root}/battle-showcase.html`,await readGameHtml('tests/battle-showcase.html'));
await writeFile(`${root}/strategy-trial.html`,await readGameHtml('tests/strategy-trial.html'));
await writeFile(`${root}/transport.html`,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>调兵方式对照 · 独立试验</title><style>body{margin:16px;background:#f2ebdb;color:#302c26;font:15px system-ui}main{max-width:700px;margin:auto}button,select{min-height:44px;margin:4px;font:15px system-ui}canvas{display:block;width:100%;max-width:360px;touch-action:none;margin:12px auto}pre{white-space:pre-wrap}label{display:inline-block}</style><script type="module" src="/transport.js"></script></html>');
await writeFile(`${root}/index.html`,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + GAME_TITLE + ' · 布局测试（不保存）</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#253b45;display:grid;place-items:center}canvas{display:block;width:100vw;max-width:480px;height:100vh;touch-action:none}</style><canvas aria-label="布局测试画布"></canvas><script type="module" src="/game.js"></script></html>');
await writeFile(`${root}/acceptance.html`,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + GAME_TITLE + ' · 内存交互验收</title><style>body{margin:16px;background:#253b45;color:white;font:14px system-ui;display:flex;gap:24px}canvas{width:375px;height:812px;flex-shrink:0;touch-action:none}aside{width:420px}button{font:14px system-ui;padding:10px;margin:4px}pre{white-space:pre-wrap;line-height:1.5}#controls{border-top:1px solid #829398;margin-top:16px;padding-top:8px}</style><div style="position:fixed;top:0;left:16px;z-index:5;background:#fffdf7;color:#253b45;font:12px system-ui;padding:2px 6px;pointer-events:none">测试对局 · 不计入玩家军功或周榜</div><canvas aria-label="交互测试画布"></canvas><aside><h1>仅内存交互验收</h1><p>预设用于输入与恢复检查，不代表真实玩家通关。</p><button id="lesson">载入教学测试</button><button id="formal">载入有卡正式测试</button><button id="step">推进 3 游戏秒</button><button id="read">重新读取内存存档</button><button id="fail-before">下次写入前失败</button><button id="fail-after">下次写入后丢回调</button><pre id="status" aria-live="polite"></pre><div id="controls" aria-label="当前游戏按钮"></div></aside><script type="module" src="/acceptance.js"></script></html>');
await writeFile(`${root}/benchmark.html`,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + GAME_TITLE + ' · 浏览器渲染基准</title><style>body{margin:16px;background:#253b45;color:white;font:14px system-ui;display:flex;gap:24px}canvas{width:375px;height:812px;flex-shrink:0}aside{max-width:650px}button{font:16px system-ui;padding:12px}pre{white-space:pre-wrap;font-size:12px}</style><canvas aria-label="渲染基准画布"></canvas><aside><h1>连续 20 局渲染与资源检查</h1><p>自动操作，每帧推进 250 游戏毫秒，三图轮流。仅内存数据；音频节点静音输出。记录实际浏览器帧间隔与绘制耗时，不代表正常速度手机性能或玩家平衡测试。</p><button>开始 20 局检查</button><p id="status" role="status">尚未开始</p><pre id="report"></pre></aside><script type="module" src="/benchmark.js"></script></html>');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/city-art-versions')return serveCityVersions(res);
  if([...previewPaths,...FONT_FILES,ship].some(file=>path==='/'+file)){
    try{const body=await readFile(path.slice(1));res.writeHead(200,{'Content-Type':path.endsWith('.png')?'image/png':path.endsWith('.ttf')?'font/ttf':path.endsWith('.txt')?'text/plain':'image/jpeg','Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(404);res.end();}return;
  }
  const routes={'/expedition':'expedition.html','/expedition.js':'expedition.js','/decoy':'decoy.html','/decoy.js':'decoy.js','/changban':'changban.html','/changban.js':'changban.js','/chibi':'chibi.html','/chibi.js':'chibi.js','/empty-city':'empty-city.html','/empty-city.js':'empty-city.js','/':'index.html','/city-matrix':'city-matrix.html','/city-matrix.js':'city-matrix.js','/game.js':'game.js','/acceptance':'acceptance.html','/acceptance.js':'acceptance.js','/benchmark':'benchmark.html','/benchmark.js':'benchmark.js','/transport':'transport.html','/transport.js':'transport.js','/strategy-trial':'strategy-trial.html','/strategy-trial.js':'strategy-trial.js'};
  const filename=path==='/battle-showcase'?'battle-showcase.html':path==='/battle-showcase.js'?'battle-showcase.js':routes[path];if(!filename){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':filename.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(await readFile(`${root}/${filename}`));
});
const port=Number(process.env.PORT??4174);
server.listen(port,'127.0.0.1',()=>console.log(`布局测试：http://127.0.0.1:${port}/?screen=result&scene=result-win （固定测试数据，不写入真实存档）`));
