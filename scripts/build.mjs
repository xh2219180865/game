import { GAME_TITLE } from '../src/game-title.ts';
import { readGameHtml } from './game-html.mjs';
import { build } from 'esbuild';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { artPaths, artDefine } from './city-art.mjs';
import { syncArt, checkWechatPackageSize, WECHAT_PACKAGE_LIMIT } from './wechat-package.mjs';

for(const destination of ['dist/browser','dist/wechat']){
  await syncArt(destination,artPaths);
}

await mkdir('dist/browser',{recursive:true});
await build({define:artDefine,entryPoints:['src/platform/browser.ts'],outfile:'dist/browser/game.js',bundle:true,format:'esm',target:'es2022',sourcemap:true,minify:false});
await writeFile('dist/browser/index.html',await readGameHtml('index.html'));
console.log('Browser build: dist/browser/');
await mkdir('dist/wechat',{recursive:true});
await build({define:artDefine,entryPoints:['src/platform/wechat.ts'],outfile:'dist/wechat/game-core.js',bundle:true,format:'iife',target:'es2020',sourcemap:false,minify:true,charset:'utf8'});
await build({entryPoints:['src/platform/wechat-boot.ts'],outfile:'dist/wechat/game.js',bundle:true,external:['./game-core.js'],format:'cjs',target:'es2015',sourcemap:false,minify:true});
for(const file of ['game.js.map','game-core.js.map'])await rm(`dist/wechat/${file}`,{force:true});
await writeFile('dist/wechat/game.json',JSON.stringify({deviceOrientation:'portrait',showStatusBar:false},null,2)+'\n');
await writeFile('dist/wechat/project.config.json',JSON.stringify({description:`${GAME_TITLE}本地核心验证包，真实 AppID 与平台能力待验证`,projectname:'four-banners',compileType:'game',miniprogramRoot:'./',setting:{es6:false,minified:false,urlCheck:true}},null,2)+'\n');
console.log('WeChat build: dist/wechat/ (AppID and device validation pending)');
const result=await checkWechatPackageSize('dist/wechat');
console.log(`WeChat package: ${result.bytes} / ${WECHAT_PACKAGE_LIMIT} bytes (${(result.bytes/1024/1024).toFixed(2)} MiB), ${result.files.length} files`);
