import test,{afterEach,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {GameSession,type SessionOptions} from '../src/app/session.ts';
import {SLOT_KEYS,envelopeFor} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {drawSharedStrategy,freshProfile,rewardIdOf} from '../src/core/progress.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {AD_CONFIG} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const config={...AD_CONFIG};
beforeEach(()=>{AD_CONFIG.enabled=true;});
afterEach(()=>{Object.assign(AD_CONFIG,config);});

function result(won:boolean){
  const p=freshProfile(100,'bonus'),id='bonus-1';
  p.settings.reducedMotion=true;p.careerWins=won?1:0;p.wonBefore=won;p.nextMatchSequence=2;
  p.coins=won?11:1;p.recentResults=[won];
  p.latestResult={matchId:id,won,firstWin:won,coinsEarned:p.coins,sides:2,cities:7,atMs:72000,claimed:null};
  if(won)p.choice={id,options:[{kind:'charges',cardId:'march',charges:2},{kind:'charges',cardId:'barrage',charges:3},{kind:'daily',buffId:'prod'}]};
  return p;
}
async function setup(won:boolean,share:SessionOptions['shareResult']){
  const slots=new Map<string,string>([[SLOT_KEYS[1],JSON.stringify(envelopeFor(result(won),1,100))]]);
  const state={writes:0,fail:false,messages:[] as string[]};
  const make=()=>new GameSession({storage:{
    async read(k){return slots.get(k)??null;},async remove(k){slots.delete(k);},
    async write(k,v){if(state.fail)throw Error('full');slots.set(k,v);state.writes++;},
  },now:()=>101,random:()=>.17,notify:m=>state.messages.push(m),events(){},shareResult:share});
  const s=make();await s.load();
  const canvas=canvasRecorder(),v=new GameView(canvas.ctx,s);
  const draw=()=>{canvas.texts.length=0;v.draw(1000);assert.equal(canvas.depth(),0);return v.regions.map(r=>r.id);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return r;};
  const tap=async(id:string)=>{
    const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);
    while(s.busy)await new Promise(resolve=>setImmediate(resolve));
    return draw();
  };
  draw();return {s,v,make,draw,find,tap,state,canvas};
}

for(const won of [false,true])test('one extra charge per natural result, independent of inventory and victory selection, won='+won,async()=>{
  const {s,make,state}=await setup(won,async title=>{assert.match(title,/点兵破城/);return 'completed';});
  const original=structuredClone(s.profile!);
  assert.deepEqual(await Promise.all([s.shareForDraw(),s.shareForDraw()]),[true,false]);
  assert.equal(state.writes,1);assert.equal(s.sharePrompt,'reward');
  assert.equal(s.profile!.latestResult!.shareCard,'march');assert.equal(s.profile!.strategies.march.charges,1);
  assert.deepEqual(s.profile!.choice,original.choice);assert.equal(s.profile!.coins,original.coins);
  assert.deepEqual(s.profile!.recentResults,original.recentResults);assert.equal(s.profile!.dryWins,original.dryWins);
  const next=make();await next.load();assert.equal(next.sharePrompt,null);
  assert.equal(await next.shareForDraw(),false);assert.equal(await next.confirmShare(),false);
  if(won)await next.acknowledge('march');else await next.acknowledge();
  assert.equal(next.page,'home');assert.equal(next.profile!.strategies.march.charges,won?3:1);
  assert.equal(await next.shareForDraw(),false);assert.ok(await next.startFormal());
  assert.equal(await next.shareForDraw(),false);
});

test('disabled or unsupported sharing never exposes an action and stale results cannot pay',async()=>{
  let calls=0;
  const {s,draw,find}=await setup(true,async()=>{calls++;return 'completed';});
  const stale=find('share-draw');AD_CONFIG.enabled=false;
  assert.deepEqual(draw(),['choose-strategy']);stale.run();assert.equal(await s.shareForDraw(),false);assert.equal(calls,0);
  AD_CONFIG.enabled=true;
  const off=await setup(false,undefined);assert.deepEqual(off.draw(),['continue','result-home']);
  const changed=await setup(true,async()=>{await changed.s.load();return 'completed';});
  assert.equal(await changed.s.shareForDraw(),false);assert.equal(changed.state.writes,0);
  const disabled=await setup(false,async()=>{AD_CONFIG.enabled=false;return 'completed';});
  assert.equal(await disabled.s.shareForDraw(),false);assert.equal(disabled.state.writes,0);
});

test('invalid draws, missing or mismatched receipts and corrupt share records are rejected',()=>{
  const p=result(true),original=structuredClone(p);
  for(const n of [NaN,-1,1,Infinity])assert.equal(drawSharedStrategy(p,'bonus-1',()=>n),false);
  assert.equal(drawSharedStrategy(p,'wrong',()=>.5),false);
  assert.equal(drawSharedStrategy(freshProfile(100,'empty'),'bonus-1',()=>.5),false);
  assert.deepEqual(p,original);
  for(const shareCard of ['fake','prod',true,0,'march'])assert.throws(()=>validateProfile({...p,latestResult:{...p.latestResult,shareCard}}),/转发抽卡/);
  for(const id of SELECTABLE_ACTIVE_IDS)p.strategies[id].charges=Number.MAX_SAFE_INTEGER;
  assert.equal(drawSharedStrategy(p,'bonus-1',()=>.4),false);
  for(const [index,id] of SELECTABLE_ACTIVE_IDS.entries()){
    const q=result(false);assert.ok(drawSharedStrategy(q,'bonus-1',()=>index/SELECTABLE_ACTIVE_IDS.length));
    assert.equal(q.latestResult!.shareCard,id);validateProfile(q);
    assert.equal(drawSharedStrategy(q,'bonus-1',()=>assert.fail('double draw')),false);
  }
});

test('cancellation, errors and a failed local write leave a retryable reward',async()=>{
  let count=0;
  const {s,state}=await setup(false,async()=>{
    if(++count===1)return 'cancelled';
    if(count===2)return 'unavailable';
    if(count===3)throw Error('no API');
    return 'completed';
  });
  for(let i=0;i<3;i++){assert.equal(await s.shareForDraw(),false);assert.equal(s.busy,0);}
  assert.equal(state.writes,0);assert.equal(state.messages.length,2);
  state.fail=true;assert.equal(await s.shareForDraw(),false);assert.equal(s.page,'recovery');
  state.fail=false;await s.load();assert.equal(s.profile!.strategies.march.charges,0);
  assert.equal(s.profile!.latestResult!.shareCard,undefined);assert.ok(await s.shareForDraw());assert.equal(state.writes,1);
});

test('picker return alone grants nothing, confirmation survives resize, cancel is free and the picked option remains selected',async()=>{
  const {s,v,draw,find,tap,state}=await setup(true,async()=> 'confirm');
  assert.equal(await s.confirmShare(),false);
  await tap('choose-strategy');await tap('claim-prod');
  assert.deepEqual(await tap('share-draw'),['modal-cancel','modal-ok']);assert.equal(state.writes,0);
  const stale=find('modal-ok');v.escape();draw();stale.run();assert.equal(s.busy,0);
  assert.equal(await s.confirmShare(),false);
  await tap('share-draw');v.viewport={width:390,height:844,top:89,bottom:34};
  assert.deepEqual(draw(),['modal-cancel','modal-ok']);assert.equal(state.writes,0);
  assert.deepEqual(await tap('modal-ok'),['modal-cancel']);assert.equal(state.writes,1);
  await tap('modal-cancel');assert.equal(find('claim-prod').pressed,true);
  assert.ok(!draw().includes('share-draw'));assert.equal(s.profile!.choice!.options.map(rewardIdOf).length,3);
  await tap('result-home');assert.equal(s.dailyBuffs.prod,1);assert.equal(s.profile!.strategies.march.charges,1);
});

test('share and video controls fit together and a pending share blocks replay, ads and repeated input',async()=>{
  Object.assign(AD_CONFIG,{rewardedVideoUnitId:'win',assistVideoUnitId:'loss'});
  for(const won of [true,false]){
    const op=Promise.withResolvers<'completed'>();
    const {s,v,find,draw,tap,canvas}=await setup(won,()=>op.promise);
    for(const [width,height,top,bottom] of [[280,394,0,0],[320,568,20,12],[390,844,89,34]] as const){
      v.viewport={width,height,top,bottom};draw();find('share-draw');
      assert.ok(canvas.texts.some(t=>t.text===(find('share-draw').w>=198?'转发战报，抽一张策略卡':find('share-draw').w>=130?'转发战报抽卡':'转发抽卡')));
      if(won&&draw().includes('choose-strategy'))await tap('choose-strategy');
      find(won?'ad-reroll':'ad-assist');find('share-draw');
      for(const [i,r] of v.regions.entries()){
        assert.ok(r.x>=0&&r.y>=top&&r.x+r.w<=width+.01&&r.y+r.h<=height-bottom+.01&&r.h>=44&&r.w>=44,r.id);
        for(const a of v.regions.slice(i+1))assert.ok(r.y+r.h<=a.y||a.y+a.h<=r.y||r.x+r.w<=a.x||a.x+a.w<=r.x,r.id+' overlaps '+a.id);
      }
    }
    const pending=s.shareForDraw();draw();v.escape();assert.equal(s.page,'result');
    assert.equal(await s.replay(),false);assert.equal(await s.rerollRewards(),false);
    assert.equal(await s.assistReplay(),false);assert.equal(await s.shareForDraw(),false);
    op.resolve('completed');assert.ok(await pending);
    v.viewport={width:240,height:400,top:0,bottom:0};assert.deepEqual(draw(),[]);
  }
});
