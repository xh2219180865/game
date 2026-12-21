import assert from 'node:assert/strict';
import test,{afterEach,beforeEach} from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {AD_CONFIG,type AdOutcome,type AdService} from '../src/platform/ads.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

const initial={...AD_CONFIG};
beforeEach(()=>{Object.assign(AD_CONFIG,{rewardedVideoUnitId:'win',assistVideoUnitId:'loss'});});
afterEach(()=>{Object.assign(AD_CONFIG,initial);});

async function result(won:boolean,ads?:AdService){
  const store=new Map<string,string>();
  const s=new GameSession({ads,storage:{
    async read(k){return store.get(k)??null;},async write(k,v){store.set(k,v);},async remove(k){store.delete(k);},
  },now:()=>1800000000000,random:()=>.3,events(){},notify:message=>v.notify(message)});
  const canvas=canvasRecorder(),v=new GameView(canvas.ctx,s);
  await s.load();
  const p=s.profile!,id=p.generation+'-1';
  p.nextMatchSequence=2;p.careerWins=won?1:0;p.wonBefore=won;p.recentResults=[won];
  p.settings.reducedMotion=true;
  p.latestResult={matchId:id,sides:4,cities:12,won,firstWin:won,claimed:null,atMs:138000,stats:{camps:won?10:0,troops:won?135:0}};
  if(won)p.choice={id,options:[{cardId:'barrage',kind:'charges',charges:2},{cardId:'feint',kind:'day'},{cardId:'march',kind:'week'}]};
  s.page='result';
  const draw=()=>{
    canvas.texts.length=0;v.draw(1000);assert.equal(canvas.depth(),0);
    return canvas.texts.map(t=>t.text);
  };
  const region=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return r;};
  const tap=(id:string)=>{
    const r=region(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);
  };
  const settle=async()=>{while(s.busy)await new Promise(resolve=>setImmediate(resolve));return draw();};
  draw();
  return {s,v,draw,region,tap,settle};
}

test('disabled videos leave no label or hit target, and turning off invalidates an older ad button',async()=>{
  for(const won of [true,false]){
    AD_CONFIG.enabled=false;
    const {v,draw,region,s}=await result(won);
    const labels=draw(),regions=()=>v.regions.map(({id,x,y,w,h})=>({id,x,y,w,h})),before=regions();
    assert.doesNotMatch(labels.join(''),/视频|助力|换一批/);
    assert.deepEqual(before.map(r=>r.id),won?['claim-barrage','claim-feint','claim-march']:['continue','result-home']);
    AD_CONFIG.enabled=true;draw();
    const stale=region(won?'ad-reroll':'ad-assist');
    AD_CONFIG.enabled=false;stale.run();assert.equal(s.busy,0);
    assert.deepEqual(draw(),labels);assert.deepEqual(regions(),before);
  }
});

test('the master switch alone or unrelated configured slots leave result layout and actions unchanged',async()=>{
  for(const won of [true,false]){
    AD_CONFIG.enabled=false;
    const {s,v,draw}=await result(won);
    const snapshot=()=>({labels:draw(),regions:v.regions.map(({id,x,y,w,h})=>({id,x,y,w,h}))});
    const off=snapshot();
    Object.assign(AD_CONFIG,{enabled:true,rewardedVideoUnitId:won?' ':'win',assistVideoUnitId:won?'loss':'',battleVideoUnitId:'battle',interstitialUnitId:'break'});
    assert.deepEqual(snapshot(),off);
    assert.equal(await s.rerollRewards(),false);assert.equal(await s.assistReplay(),false);
  }
});

test('reward controls stay separate from cards and normal actions through selection and across safe areas',async()=>{
  AD_CONFIG.enabled=true;
  for(const won of [true,false]){
    const {v,draw,tap,region}=await result(won);
    for(const [width,height,top,bottom] of [[280,394,0,0],[280,508,44,28],[320,568,16,12],[390,844,89,34],[430,932,59,34]] as const){
      v.viewport={width,height,top,bottom};
      const check=()=>{
        draw();
        const ad=region(won?'ad-reroll':'ad-assist');
        assert.equal(ad.label,won?'看视频换一批':'看视频领卡再战');
        for(const [i,r] of v.regions.entries()){
          assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.y>=top&&r.x+r.w<=width+.01&&r.y+r.h<=height-bottom+.01,r.id);
          if(r.id.startsWith('claim-'))assert.ok(r.y+r.h<ad.y);
          for(const o of v.regions.slice(i+1))
            assert.ok(r.x+r.w<=o.x||o.x+o.w<=r.x||r.y+r.h<=o.y||o.y+o.h<=r.y,r.id+' overlaps '+o.id);
        }
      };
      check();
      if(won)for(const id of ['claim-barrage','claim-march']){tap(id);check();assert.ok(region(id).pressed);}
    }
    v.viewport={width:240,height:400,top:0,bottom:0};
    draw();assert.deepEqual(v.regions,[]);
  }
});

test('reroll clears selection, invalidates old claim handlers and leaves exactly one fresh choice',async()=>{
  AD_CONFIG.enabled=true;
  const {s,v,draw,tap,region,settle}=await result(true);
  tap('claim-march');draw();
  const old=[region('claim-barrage'),region('continue'),region('ad-reroll')];
  tap('ad-reroll');await settle();
  assert.ok(s.profile!.choice!.rerolled);
  assert.equal(v.regions.length,3);
  assert.ok(v.regions.every(r=>r.id.startsWith('claim-')&&!r.pressed));
  for(const stale of old)stale.run();
  assert.equal(s.busy,0);assert.equal(s.page,'result');
  const pick=v.regions[0]!.id;tap(pick);draw();
  assert.equal(region(pick).pressed,true);
  tap('continue');await settle();assert.equal(s.page,'battle');
});

test('pending video blocks double taps and Escape, then cancellation leaves ordinary replay immediately usable',async()=>{
  AD_CONFIG.enabled=true;
  const pending=Promise.withResolvers<AdOutcome>();
  let watches=0;
  const {s,v,draw,tap,settle}=await result(false,{mode:'mock',watch:()=>{watches++;return pending.promise;},async showInterstitial(){return false;}});
  tap('ad-assist');assert.ok(draw().includes('视频准备中…'));
  tap('ad-assist');tap('continue');v.escape();
  assert.equal(watches,1);assert.equal(s.page,'result');
  pending.resolve('cancelled');
  assert.match((await settle()).join(''),/未看完/);
  assert.deepEqual(s.available,['feint']);assert.equal(s.page,'result');
  tap('continue');await settle();assert.equal(s.page,'battle');
});

test('defeat video grants a charge and enters a new battle from the secondary action',async()=>{
  AD_CONFIG.enabled=true;
  const {s,tap,settle}=await result(false);
  tap('ad-assist');await settle();
  assert.equal(s.page,'battle');assert.equal(s.match!.battle.id,s.profile!.generation+'-2');
  assert.equal(Object.values(s.profile!.strategies).reduce((total,c)=>total+c.charges,0),3);
});

test('battle offers are opt-in, dismissible and never displace a seventh card on a full field',async()=>{
  AD_CONFIG.enabled=true;
  for(const viewport of [{width:280,height:394,top:0,bottom:0},{width:390,height:844,top:89,bottom:34}]){
    const {s,v,draw,tap,region,settle}=await result(false);
    const ids=['mobilize','march','supply','feint','barrage','ambush'] as const;
    await s.acknowledge();
    for(const id of ids)s.profile!.strategies[id].charges=3;
    Object.assign(s.profile!.strategies.feint,{passKind:'day',expiresAtMs:s.now+86400000});
    v.viewport=viewport;draw();
    assert.deepEqual(s.strategyLoadout,ids);
    tap('primary');await settle();
    assert.match(region('card-feint').label,/日卡/);
    tap('pause');await settle();
    const check=()=>{
      draw();
      for(const [i,r] of v.regions.entries()){
        assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=viewport.width+.01&&r.y>=viewport.top&&r.y+r.h<=viewport.height-viewport.bottom+.01,r.id);
        for(const other of v.regions.slice(i+1))
          assert.ok(r.x+r.w<=other.x||other.x+other.w<=r.x||r.y+r.h<=other.y||other.y+other.h<=r.y,r.id+' overlaps '+other.id);
      }
    };
    AD_CONFIG.battleVideoUnitId=' ';check();
    assert.ok(!v.regions.some(r=>r.id==='ad-battle'));
    AD_CONFIG.battleVideoUnitId='battle';check();tap('ad-battle');check();
    assert.deepEqual(v.regions.filter(r=>r.id.startsWith('swap-')).map(r=>r.id),['swap-supply']);
    assert.ok(!v.regions.some(r=>r.id==='loan-watch'));
    tap('swap-supply');draw();const stale=region('loan-watch');
    tap('loan-recall');check();stale.run();assert.equal(s.adPending,false);
    tap('swap-feint');check();v.escape();check();assert.equal(s.match!.temporaryCard,undefined);
    tap('ad-battle');draw();tap('loan-recall');draw();tap('swap-feint');check();
    tap('loan-watch');await settle();check();
    assert.ok(!v.regions.some(r=>r.id==='ad-battle'));
    assert.deepEqual(s.profile!.strategyLoadout,ids);
    tap('resume');await settle();
    assert.equal(s.match!.battle.factions.find(f=>f.id==='P')!.orders!.equipped.length,6);
    assert.ok(v.regions.filter(r=>r.id.startsWith('card-')).length<=5);
    assert.match(region('card-recall').label,/本局/);
    assert.ok(!v.regions.some(r=>r.id==='card-feint'));
    assert.equal(s.profile!.strategies.feint.charges,3);
  }
});
