import {CLIPS,clipPath,SOUND_ROOT} from '../src/platform/sound-bank.ts';
import {GAME_TITLE} from '../src/game-title.ts';
import {AD_CONFIG} from '../src/platform/ads.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, readdir, rm, symlink, open } from 'node:fs/promises';
import { resolve, join, basename } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {decodeEnvelope,envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {freshProfile} from '../src/core/progress.ts';
import { ART_SOURCES, CITY_ART_SLOTS, CITY_BADGE_SLOTS } from '../src/render/assets.ts';
import { artPaths } from '../scripts/city-art.mjs';
import { checkWechatPackageSize, WECHAT_PACKAGE_LIMIT, WECHAT_TOTAL_LIMIT } from '../scripts/wechat-package.mjs';
import { SUBPACKAGE_ART_PATHS, WECHAT_SUBPACKAGE_NAME, WECHAT_SUBPACKAGE_ROOT } from '../src/render/subpackage-art.ts';

const run=promisify(execFile),root=resolve('.');
async function checkArtwork(output:string,paths:string[],hasSubpackage=false){
  const subSet=new Set(hasSubpackage?SUBPACKAGE_ART_PATHS:[]);
  for(const folder of ['assets/art','assets/props']){
    const expectedMain=paths.filter(path=>path.startsWith(folder+'/')&&!subSet.has(path)).map(path=>basename(path));
    assert.deepEqual((await readdir(join(output,folder))).sort(),expectedMain.sort());
    if(hasSubpackage){
      const expectedSub=paths.filter(path=>path.startsWith(folder+'/')&&subSet.has(path)).map(path=>basename(path));
      assert.deepEqual((await readdir(join(output,WECHAT_SUBPACKAGE_ROOT,folder))).sort(),expectedSub.sort());
    }
  }
}
async function temporary(t:test.TestContext){
  const parent=join(root,'.tmp/first-version/preview-size');await mkdir(parent,{recursive:true});
  const directory=await mkdtemp(join(parent,'regression-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));return directory;
}

test('WeChat package: counts every file and rejects one byte beyond 4 MiB before preview',async t=>{
  const directory=await temporary(t);await mkdir(join(directory,'assets'));
  const file=await open(join(directory,'assets/large.jpg'),'w');await file.truncate(WECHAT_PACKAGE_LIMIT);await file.close();
  assert.equal((await checkWechatPackageSize(directory)).bytes,WECHAT_PACKAGE_LIMIT);
  await writeFile(join(directory,'extra.js'),'x');
  await assert.rejects(checkWechatPackageSize(directory),/4194305 bytes exceeds 4194304 bytes.*assets\/large.jpg/);
});

test('WeChat package: rejects links instead of following files outside the output directory',async t=>{
  const directory=await temporary(t);await symlink(join(root,'readme.md'),join(directory,'external.md'));
  await assert.rejects(checkWechatPackageSize(directory),/symbolic link/);
});

// Run the minified artifact itself. Keep platform calls and the save decoder outside
// the bundle so renaming a public key cannot also rename our expectations.
async function exercisePackagedGame(source:string){
  assert.doesNotMatch(source,/__wxCanvas_/);
  const data=new Map<string,string>();
  const boot=async(menu?:{top:number;bottom:number;left?:number},width=390,height=844,slots=data,olderRuntime=false)=>{
    const frames:(()=>void)[]=[],targets=new Map<string,number>();
    const tops=new Map<string,number>();
    type Touch=(event:{changedTouches:{identifier:number;clientX:number;clientY:number}[]})=>void;
    let start!:Touch,end!:Touch,hide!:()=>void,show!:()=>void;
    let depth=0,rectangles=0,stops=0;
    const gradient=()=>({addColorStop(){stops++;}});
    const ctx=new Proxy({
      save(){depth++;},restore(){assert.ok(depth>0);depth--;},
      fillRect(_x:number,y:number,w:number,h:number){rectangles++;if(w===208&&h===22)tops.set('reward-band',y);},
      font:'',measureText:(s:string)=>({width:s.length*9}),
      fillText(s:string,_x:number,y:number){targets.set(s,y);tops.set(s,y-Number(this.font.match(/([\d.]+)px/)?.[1])/2);},
      createLinearGradient:gradient,createRadialGradient:gradient,
    },{get:(ctx,key)=>Reflect.get(ctx,key)??(()=>{})});
    const wx={
      createCanvas:()=>({getContext:()=>ctx}),getWindowInfo:()=>({windowWidth:width,windowHeight:height,pixelRatio:2,safeArea:{top:16,bottom:height-34}}),
      ...(menu?{getMenuButtonBoundingClientRect:()=>menu}:{}),
      createImage:()=>({width:800,height:600,onload:null as (()=>void)|null,set src(_:string){this.onload?.();}}),
      getStorageSync:(key:string)=>slots.get(key)??'',
      setStorage(o:{key:string;data:string;success:()=>void}){slots.set(o.key,o.data);o.success();},
      removeStorage(){assert.fail('no deletion during normal play');},
      onTouchStart(fn:Touch){start=fn;},onTouchEnd(fn:Touch){end=fn;},onTouchMove(){},onTouchCancel(){},
      onHide(fn:()=>void){hide=fn;},onShow(fn:()=>void){show=fn;},
    };
    let now=Date.now();
    class Clock extends Date {static now(){return now;}}
    const setup=olderRuntime?'Object.hasOwn=undefined;Array.prototype.at=undefined;Math.random=()=>0.32;':'';
    runInNewContext(setup+source,{wx,Date:Clock,setTimeout,clearTimeout,requestAnimationFrame:(fn:()=>void)=>frames.push(fn)});
    const frame=async()=>{
      await new Promise(resolve=>setImmediate(resolve));
      const pending=frames.splice(0);assert.ok(pending.length);targets.clear();tops.clear();
      for(const draw of pending)draw();
      assert.equal(depth,0,'Canvas state is restored at the end of the frame');
    };
    await frame();
    assert.ok(rectangles>0&&stops>0&&'fillStyle' in ctx,'the packaged game uses the original Canvas API');
    return {targets,tops,frame,hide,show,advance(ms:number){now+=ms;},pending:()=>frames.length,tap(label:string,x=195){
      const y=targets.get(label);assert.ok(y!==undefined,`missing packaged control ${label}`);
      const event={changedTouches:[{identifier:1,clientX:x,clientY:y}]};start(event);end(event);
    }};
  };
  for(const [width,left,bottom,shared] of [[390,294,80,true],[320,224,80,false],[390,undefined,80,false],[390,294,90,false]] as const){
    const host=await boot({top:48,bottom,left},width);
    host.tap('策略库',width/2);await host.frame();
    const tabY=host.targets.get('策略库')!;
    assert.ok(shared?tabY<bottom:tabY>bottom);
    host.tap('返回',44);await host.frame();
    host.tap('商店',width*.8);await host.frame();
    assert.ok(host.targets.get('金币  0')!>bottom);
  }
  for(const [width,height,left] of [[390,844,294],[375,812,278],[375,667,278],[360,780,263],[360,780,258]] as const){
    const menu={top:48,bottom:82,left};
    const home=await boot(menu,width,height,new Map());
    assert.ok(home.tops.get('点兵破城')!>=menu.bottom);
    home.tap('策略库',width/2);await home.frame();
    assert.ok(home.targets.get('策略库')!<menu.bottom,'menu still shares the guide row');
    for(const won of [false,true]){
      const now=Date.now(),p=freshProfile(now,'menu'),id='menu-1';
      p.nextMatchSequence=2;p.wonBefore=won;p.careerWins=Number(won);p.coins=won?11:1;
      p.latestResult={matchId:id,sides:2,cities:7,atMs:95000,firstWin:won,won,claimed:null,coinsEarned:p.coins};
      if(won)p.choice={id,options:[{cardId:'barrage',kind:'charges',charges:2},{cardId:'feint',kind:'charges',charges:3},{buffId:'prod',kind:'daily'}]};
      const result=await boot(menu,width,height,new Map([[SLOT_KEYS[1],JSON.stringify(envelopeFor(p,1,now))]]));
      assert.ok(result.tops.get(won?'战斗胜利':'战斗失败')!>=menu.bottom);
      if(!won)continue;
      result.tap('免费选卡',width/2);await result.frame();
      assert.ok(result.tops.get('reward-band')!>=menu.bottom);
    }
  }
  const first=await boot();
  first.tap('开始征战');await first.frame();first.hide();await first.frame();
  const saves=[...data].map(([key,value])=>{assert.ok(SLOT_KEYS.includes(key as typeof SLOT_KEYS[number]));return decodeEnvelope(value);});
  const saved=saves.sort((a,b)=>b.revision-a.revision)[0]!;
  const battle=saved.data.activeMatch!.battle;assert.equal(battle.topology!.version,12);
  assert.deepEqual(saved.data.strategyLoadout,['feint']);
  assert.equal(battle.factions.length,2);assert.equal(saved.data.strategies.feint.charges,2);
  const resumed=await boot();
  assert.ok(resumed.targets.has('继续战斗'));
  resumed.tap('继续战斗');await resumed.frame();
  assert.ok(resumed.targets.has(`余敌 ${battle.factions.length-1} 家 · 占城 1/${battle.camps.length}`));
  for(let i=0;i<3;i++){
    // Some hosts keep the pending callback across a background transition.
    resumed.hide();resumed.show();await resumed.frame();
    assert.equal(resumed.pending(),1,'only one loop may schedule the next frame');
    assert.ok(resumed.targets.has('继续战斗'));
  }
  resumed.hide();await resumed.frame();assert.equal(resumed.pending(),0);
  resumed.show();await resumed.frame();assert.equal(resumed.pending(),1);
  assert.ok(resumed.targets.has('继续战斗'));

  const slots=new Map<string,string>();
  const older=await boot(undefined,390,844,slots,true);
  older.tap('开始征战');await older.frame();
  assert.ok(older.targets.has('×1'),'start without Object.hasOwn');
  for(let i=0;i<88;i++){older.advance(250);await older.frame();}
  assert.ok(older.targets.has('×1'),'AI runs without Array.prototype.at');
  older.hide();await older.frame();
  const latest=[...slots.values()].map(decodeEnvelope).sort((a,b)=>b.revision-a.revision)[0]!;
  assert.equal(latest.data.activeMatch!.battle.gameMs,22000);
  const reloaded=await boot(undefined,390,844,slots,true);
  assert.ok(reloaded.targets.has('继续战斗'),'existing saves still load without Object.hasOwn');
}

test('WeChat launch uses the designated game account, built game directory and no incentives',async()=>{
  const project=JSON.parse(await readFile(join(root,'project.config.json'),'utf8'));
  assert.equal(project.appid,'wxa53fd68b19a20f44');
  assert.equal(project.projectname,GAME_TITLE);
  assert.equal(project.compileType,'game');
  assert.equal(project.isGameTourist,false);
  assert.equal(project.setting.uploadWithSourceMap,false);
  assert.equal(project.miniprogramRoot,'dist/wechat/');
  assert.equal(AD_CONFIG.enabled,false);
  for(const [name,id] of Object.entries(AD_CONFIG))if(name.endsWith('UnitId'))assert.equal(id,'');
});

test('real repeated builds remove retired images and maps, retain current art, and stay below the preview limit',async t=>{
  const directory=await temporary(t);
  for(const name of ['src','assets'])await symlink(join(root,name),join(directory,name),'dir');
  await writeFile(join(directory,'index.html'),await readFile(join(root,'index.html')));
  const accountConfig='{"appid":"test-preserve-account-config","editorSetting":{"private":true}}\n';
  await writeFile(join(directory,'project.config.json'),accountConfig);
  const output=join(directory,'dist/wechat');await mkdir(join(output,'assets/art'),{recursive:true});
  await mkdir(join(output,'assets/props'),{recursive:true});
  for(let pass=0;pass<2;pass++){
    await writeFile(join(output,'assets/props/retired.png'),'retired output');
    for(const file of ['home.jpg','cards.jpg','buildings.png','troops.png','terrain-plains.jpg'])await writeFile(join(output,'assets/art',file),'retired output');
    for(const file of ['game.js.map','game-core.js.map'])await writeFile(join(output,file),'old debug map');
    const result=await run(process.execPath,[join(root,'scripts/build.mjs')],{cwd:directory});
    assert.match(result.stdout,/WeChat package: \d+ \/ 4194304 bytes/);
    const generated=JSON.parse(await readFile(join(output,'project.config.json'),'utf8'));
    assert.equal(generated.appid,JSON.parse(accountConfig).appid);
    assert.equal(generated.projectname,GAME_TITLE);
    assert.equal(generated.miniprogramRoot,'./');
    assert.equal(generated.editorSetting,undefined);
    assert.equal(generated.setting.uploadWithSourceMap,false);
    await checkArtwork(output,artPaths,true);
    if(pass===0)await exercisePackagedGame(await readFile(join(output,'game-core.js'),'utf8'));
    const report=await checkWechatPackageSize(output);
    assert.ok(report.bytes<3.5*1024*1024,'main package retains at least 512 KiB of headroom');
    assert.ok(report.totalBytes<WECHAT_TOTAL_LIMIT,'total package including subpackages stays under 30 MiB');
    assert.ok(!report.files.some(file=>file.path.endsWith('.map')));
    const clips=report.files.filter(f=>f.path.endsWith('.mp3'));
    assert.deepEqual(clips.map(f=>f.path).sort(),CLIPS.map(id=>SOUND_ROOT+'/'+clipPath(id)).sort());
    const musicBytes=clips.reduce((n,f)=>n+f.bytes,0);
    assert.ok(musicBytes>=650000&&musicBytes<900000);
    for(const id of CLIPS)assert.deepEqual(await readFile(join(directory,'dist/browser',clipPath(id))),await readFile(join(output,SOUND_ROOT,clipPath(id))));
    const config=JSON.parse(await readFile(join(output,'game.json'),'utf8'));
    assert.deepEqual(config.subpackages,[{name:WECHAT_SUBPACKAGE_NAME,root:WECHAT_SUBPACKAGE_ROOT+'/'},{name:'audio',root:SOUND_ROOT+'/'}]);
    assert.ok((await readFile(join(output,WECHAT_SUBPACKAGE_ROOT,'game.js'),'utf8')).includes('module.exports'));
    assert.equal(config.openDataContext,undefined);
    assert.ok(!report.files.some(file=>file.path.includes('weekly-board')));
    for(const source of artPaths){
      const target=SUBPACKAGE_ART_PATHS.includes(source)?join(output,WECHAT_SUBPACKAGE_ROOT,source):join(output,source);
      assert.deepEqual(await readFile(target),await readFile(join(root,source)),'no reduction of artwork quality');
    }
    for(const name of ['game.js','game-core.js'])assert.doesNotMatch(await readFile(join(output,name),'utf8'),/sourceMappingURL/);
    assert.equal(await readFile(join(directory,'project.config.json'),'utf8'),accountConfig);
    assert.ok((await readFile(join(directory,'dist/browser/game.js.map'))).length>0,'browser debugging remains available');
  }
});

test('only installed city attachments ship, in both builds, without changing the required atlas',async t=>{
  const directory=await temporary(t);
  await mkdir(join(directory,'assets/art'),{recursive:true});
  await mkdir(join(directory,'assets/props'),{recursive:true});
  for(const name of ['src','assets/fonts','assets/audio','index.html',...Object.values(ART_SOURCES)]){
    await symlink(join(root,name),join(directory,name));
  }
  const present=[CITY_ART_SLOTS.relay,CITY_ART_SLOTS.fire,...Object.values(CITY_BADGE_SLOTS)];
  const png=await readFile(ART_SOURCES['plaque-frame']);
  for(const path of present)await writeFile(join(directory,path),png);
  await run(process.execPath,[join(root,'scripts/build.mjs')],{cwd:directory});
  assert.equal(JSON.parse(await readFile(join(directory,'dist/wechat/project.config.json'),'utf8')).appid,undefined);
  for(const platform of ['browser','wechat']){
    const dist=join(directory,'dist',platform);
    await checkArtwork(dist,[...Object.values(ART_SOURCES),...present],platform==='wechat');
    for(const path of present)assert.deepEqual(await readFile(join(dist,path)),png);
    const js=await readFile(join(dist,platform==='browser'?'game.js':'game-core.js'),'utf8');
    for(const path of present)assert.ok(js.includes(path));
  }
});
