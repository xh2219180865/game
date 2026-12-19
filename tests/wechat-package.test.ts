import {CLIPS,clipPath,SOUND_ROOT} from '../src/platform/sound-bank.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, readdir, rm, symlink, open } from 'node:fs/promises';
import { resolve, join, basename } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {decodeEnvelope,envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {encodeCampaign,sameCampaign,parseCampaign} from '../src/core/campaign.ts';
import {emptyPassives} from '../src/core/config.ts';
import {freshProfile,syncUnlocks} from '../src/core/progress.ts';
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
  const boot=async(campaign?:string)=>{
    const frames:(()=>void)[]=[],targets=new Map<string,number>();
    type Touch=(event:{changedTouches:{identifier:number;clientX:number;clientY:number}[]})=>void;
    let start!:Touch,end!:Touch,hide!:()=>void;
    let depth=0,rectangles=0,stops=0;
    const gradient=()=>({addColorStop(){stops++;}});
    const ctx=new Proxy({
      save(){depth++;},restore(){assert.ok(depth>0);depth--;},fillRect(){rectangles++;},
      measureText:(s:string)=>({width:s.length*9}),fillText:(s:string,_x:number,y:number)=>targets.set(s,y),
      createLinearGradient:gradient,createRadialGradient:gradient,
    },{get:(ctx,key)=>Reflect.get(ctx,key)??(()=>{})});
    const wx={
      getLaunchOptionsSync:()=>({query:{campaign}}),
      createCanvas:()=>({getContext:()=>ctx}),getWindowInfo:()=>({windowWidth:390,windowHeight:844,pixelRatio:2}),
      createImage:()=>({width:800,height:600,onload:null as (()=>void)|null,set src(_:string){this.onload?.();}}),
      getStorageSync:(key:string)=>data.get(key)??'',
      setStorage(o:{key:string;data:string;success:()=>void}){data.set(o.key,o.data);o.success();},
      removeStorage(){assert.fail('no deletion during normal play');},
      onTouchStart(fn:Touch){start=fn;},onTouchEnd(fn:Touch){end=fn;},onTouchMove(){},onTouchCancel(){},
      onHide(fn:()=>void){hide=fn;},onShow(){},
    };
    runInNewContext(source,{wx,setTimeout,clearTimeout,requestAnimationFrame:(fn:()=>void)=>frames.push(fn)});
    const frame=async()=>{
      await new Promise(resolve=>setImmediate(resolve));
      const draw=frames.shift();assert.ok(draw);targets.clear();draw();
      assert.equal(depth,0,'Canvas state is restored at the end of the frame');
    };
    await frame();
    assert.ok(rectangles>0&&stops>0&&'fillStyle' in ctx,'the packaged game uses the original Canvas API');
    return {targets,frame,hide,tap(label:string,x=195){
      const y=targets.get(label);assert.ok(y!==undefined,`missing packaged control ${label}`);
      const event={changedTouches:[{identifier:1,clientX:x,clientY:y}]};start(event);end(event);
    }};
  };
  const first=await boot();first.tap('开始首战 · 拖兵夺城');await first.frame();first.hide();await first.frame();
  const saves=[...data].map(([key,value])=>{assert.ok(SLOT_KEYS.includes(key as typeof SLOT_KEYS[number]));return decodeEnvelope(value);});
  const saved=saves.sort((a,b)=>b.revision-a.revision)[0]!;
  assert.equal(saved.data.activeMatch?.battle.mapId,'L01');
  const resumed=await boot();
  assert.ok(resumed.targets.has('继续对战'),'a cold launch can read the packaged game’s saved lesson');
  const now=Date.now(),profile=freshProfile(now,'chronicle');
  profile.medals=['diversion'];profile.highlightCounts.diversion=2;
  profile.firstHighlightAt={diversion:Date.parse('2024-01-01T16:00:00Z')};
  data.clear();data.set(SLOT_KEYS[1],JSON.stringify(envelopeFor(profile,1,now)));
  const career=await boot();
  career.tap('Lv.1 新卒',60);await career.frame();
  career.tap('名战录',240);await career.frame();
  for(const text of ['已获 1 / 6','围魏救赵','已获 · 2 次  首次 2024-01-02'])assert.ok(career.targets.has(text),text);

  const challenger=freshProfile(now,'fair');
  challenger.tutorialFirstWins=['L01','L02','L03'];challenger.firstDragCompleted=true;syncUnlocks(challenger);
  challenger.passiveLevels.logistics=3;
  data.clear();data.set(SLOT_KEYS[1],JSON.stringify(envelopeFor(challenger,1,now)));
  const invite=encodeCampaign({fair:true,engagementVersion:1,tuningVersion:1,aiVersion:2,difficulty:'elite',
    topology:{version:4,template:'radial',seed:101},durationMs:240000,passives:emptyPassives()});
  const fair=await boot(invite);assert.ok(fair.targets.has('公平挑战帖'));
  fair.tap('接受挑战',295);await fair.frame();fair.hide();await fair.frame();
  const latest=[...data.values()].map(decodeEnvelope).sort((a,b)=>b.revision-a.revision)[0]!.data;
  assert.equal(latest.activeMatch?.challengeCode,invite);
  assert.ok(sameCampaign(parseCampaign(invite)!,latest.activeMatch!.battle));
  assert.equal(latest.passiveLevels.logistics,3);
  assert.ok((await boot()).targets.has('继续对战'));
}

test('real repeated builds remove retired images and maps, retain current art, and stay below the preview limit',async t=>{
  const directory=await temporary(t);
  for(const name of ['src','assets'])await symlink(join(root,name),join(directory,name),'dir');
  await writeFile(join(directory,'index.html'),await readFile(join(root,'index.html')));
  const accountConfig='{"appid":"test-preserve-account-config"}\n';await writeFile(join(directory,'project.config.json'),accountConfig);
  const output=join(directory,'dist/wechat');await mkdir(join(output,'assets/art'),{recursive:true});
  await mkdir(join(output,'assets/props'),{recursive:true});
  for(let pass=0;pass<2;pass++){
    await writeFile(join(output,'assets/props/retired.png'),'retired output');
    for(const file of ['home.jpg','cards.jpg','buildings.png','troops.png','terrain-plains.jpg'])await writeFile(join(output,'assets/art',file),'retired output');
    for(const file of ['game.js.map','game-core.js.map'])await writeFile(join(output,file),'old debug map');
    const result=await run(process.execPath,[join(root,'scripts/build.mjs')],{cwd:directory});
    assert.match(result.stdout,/WeChat package: \d+ \/ 4194304 bytes/);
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
    const entry=await readFile(join(output,config.openDataContext,'index.js'),'utf8');
    let receive!:(message:unknown)=>void;
    const clears:number[][]=[];
    runInNewContext(entry,{wx:{
      onMessage(callback:typeof receive){receive=callback;},
      getSharedCanvas:()=>({width:390,height:844,getContext:()=>({clearRect:(...args:number[])=>clears.push(args)})}),
    }});
    receive(null);receive({type:'unrelated'});assert.equal(clears.length,0);
    receive({type:'weekly-score-updated',key:'territory_weekly_v1',weekId:'2026-12-07'});
    assert.deepEqual(clears,[[0,0,390,844]]);
    assert.doesNotThrow(()=>runInNewContext(entry,{}));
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
  for(const platform of ['browser','wechat']){
    const dist=join(directory,'dist',platform);
    await checkArtwork(dist,[...Object.values(ART_SOURCES),...present],platform==='wechat');
    for(const path of present)assert.deepEqual(await readFile(join(dist,path)),png);
    const js=await readFile(join(dist,platform==='browser'?'game.js':'game-core.js'),'utf8');
    for(const path of present)assert.ok(js.includes(path));
  }
});
