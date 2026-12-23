import {SOUND_ROOT} from '../src/platform/sound-bank.ts';
import { GAME_TITLE } from '../src/game-title.ts';
import { readGameHtml } from './game-html.mjs';
import { build } from 'esbuild';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { artPaths, artDefine } from './city-art.mjs';
import { syncArt, checkWechatPackageSize, WECHAT_PACKAGE_LIMIT, WECHAT_TOTAL_LIMIT } from './wechat-package.mjs';
import { SUBPACKAGE_ART_PATHS, WECHAT_SUBPACKAGE_NAME, WECHAT_SUBPACKAGE_ROOT } from '../src/render/subpackage-art.ts';

await syncArt('dist/browser',artPaths);
await syncArt('dist/wechat',artPaths,{name:WECHAT_SUBPACKAGE_NAME,root:WECHAT_SUBPACKAGE_ROOT,paths:SUBPACKAGE_ART_PATHS});

await mkdir('dist/browser',{recursive:true});
await build({define:artDefine,entryPoints:['src/platform/browser.ts'],outfile:'dist/browser/game.js',bundle:true,format:'esm',target:'es2022',sourcemap:true,minify:false});
await writeFile('dist/browser/index.html',await readGameHtml('index.html'));
console.log('Browser build: dist/browser/');
await mkdir('dist/wechat',{recursive:true});
await build({define:artDefine,entryPoints:['src/platform/wechat.ts'],outfile:'dist/wechat/game-core.js',
  bundle:true,format:'iife',target:'es2020',charset:'utf8',minify:true});
await build({entryPoints:['src/platform/wechat-boot.ts'],outfile:'dist/wechat/game.js',bundle:true,external:['./game-core.js'],format:'cjs',target:'es2015',sourcemap:false,minify:true});
for(const file of ['game.js.map','game-core.js.map'])await rm(`dist/wechat/${file}`,{force:true});
await rm('dist/wechat/weekly-board/index.js',{force:true});
await writeFile('dist/wechat/game.json',JSON.stringify({deviceOrientation:'portrait',showStatusBar:false,subpackages:[{name:WECHAT_SUBPACKAGE_NAME,root:WECHAT_SUBPACKAGE_ROOT+'/'},{name:'audio',root:SOUND_ROOT+'/'}]},null,2)+'\n');
// Only the root project owns the account binding. Isolated preview builds can omit it.
const project=await readFile('project.config.json','utf8').catch(error=>{
  if(error.code==='ENOENT')return '{}';
  throw error;
});
const {appid}=JSON.parse(project);
await writeFile('dist/wechat/project.config.json',JSON.stringify({
  appid,projectname:GAME_TITLE,compileType:'game',miniprogramRoot:'./',
  setting:{es6:false,minified:false,urlCheck:true,uploadWithSourceMap:false},
},null,2)+'\n');
console.log(`WeChat build: dist/wechat/ (${GAME_TITLE}, ${appid?'AppID configured':'no AppID'})`);
const result=await checkWechatPackageSize('dist/wechat');
console.log(`WeChat package: ${result.bytes} / ${WECHAT_PACKAGE_LIMIT} bytes main (${(result.bytes/1024/1024).toFixed(2)} MiB), ${result.totalBytes} / ${WECHAT_TOTAL_LIMIT} bytes total (${(result.totalBytes/1024/1024).toFixed(2)} MiB), ${result.files.length} files`);
