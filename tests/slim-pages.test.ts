import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {battlefield,generateTopology} from '../src/core/topology.ts';
import {advanceBattle,applyBattleAction,createBattle} from '../src/core/battle.ts';
import {CARDS,DAY_MS} from '../src/core/progress.ts';
import {localDayKey} from '../src/core/daily-buffs.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {GameView} from '../src/render/game.ts';
import {openingCue,upgradeCue} from '../src/render/lesson-guidance.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {loadPaintedFixture} from './painted-fixture.ts';

async function setup(width=390,height=844,top=16,bottom=12,roll=.01){
  const storage=new Map<string,string>(),clock={now:1800000000000,fail:false};
  const make=()=>new GameSession({
    storage:{
      async read(key){return storage.get(key)??null;},
      async write(key,value){if(clock.fail)throw Error('full');storage.set(key,value);},
      async remove(key){storage.delete(key);},
    },
    now:()=>clock.now,random:()=>roll,notify:()=>{},events:()=>{},
  });
  const s=make();await s.load();
  const canvas=canvasRecorder(),v=new GameView(canvas.ctx,s);
  v.viewport={width,height,top,bottom};
  let at=100;
  const draw=(delta=50)=>{
    canvas.texts.length=0;v.draw(at+=delta);assert.equal(canvas.depth(),0);
    return canvas.texts.map(t=>t.text);
  };
  const find=(id:string)=>{
    const r=v.regions.find(r=>r.id===id);assert.ok(r,id);
    assert.ok(r.x>=0&&r.x+r.w<=width+.01&&r.y>=top&&r.y+r.h<=height-bottom+.01,id+' out of bounds');
    return r;
  };
  const tap=async(id:string)=>{
    const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);
    while(s.busy)await new Promise(resolve=>setImmediate(resolve));
    return draw();
  };
  return {make,s,v,draw,find,tap,clock,canvas};
}

test('opening favours an attainable central fort without skipping the first upgrade cue',async()=>{
  const field=()=>createBattle('A02',{id:'cue',topology:battlefield(2,4,'relaxed')});
  const {s}=await setup(390,844,16,12,4/2**32);
  assert.ok(await s.startFormal());
  const b=s.match!.battle,{source,target}=openingCue(b)!;
  assert.equal(target.type,'fort');
  assert.equal(target.tier,2);
  const dispatch={kind:'dispatch',faction:'P',sourceId:source.id,targetId:target.id,sequence:1} as const;
  assert.ok(applyBattleAction(b,dispatch).ok);
  advanceBattle(b,b.armies[0]!.arrivalAtMs);
  assert.equal(target.owner,'P');assert.equal(openingCue(b),null);
  source.garrison=40;
  assert.equal(upgradeCue(b,s.hasPlayerUpgrade)?.camp,source);
  assert.ok(await s.action({kind:'upgrade',targetId:source.id}));
  assert.equal(upgradeCue(s.match!.battle,s.hasPlayerUpgrade),null);

  const contested=field(),enemy=contested.camps.find(c=>c.owner==='E1')!;
  assert.ok(applyBattleAction(contested,{...dispatch,faction:'E1',sourceId:enemy.id}).ok);
  assert.equal(openingCue(contested)?.target.type,'archery');
  const weak=field();
  weak.camps.find(c=>c.owner==='P')!.garrison=2*weak.camps.find(c=>c.id===target.id)!.garrison;
  assert.equal(openingCue(weak)?.target.type,'archery');
  weak.camps.find(c=>c.owner==='P')!.garrison=1;
  assert.equal(openingCue(weak),null);
});

test('only a committed player upgrade retires the cue for this match',async()=>{
  const {s,clock,draw}=await setup();
  assert.ok(await s.startFormal());
  const b=s.match!.battle,home=b.camps.find(c=>c.owner==='P')!;
  b.hasPlayerDispatch=true;home.garrison=40;
  const captured=b.camps.find(c=>!c.owner&&c.tier===1&&c.ability==='grain')!;
  Object.assign(captured,{owner:'P',tier:2,garrison:5});
  validateProfile(s.profile!);
  assert.equal(upgradeCue(b,s.hasPlayerUpgrade)?.camp,home);
  assert.ok(draw().includes('轻点金圈升级'));
  assert.equal(await s.action({kind:'upgrade',targetId:captured.id}),false);
  assert.equal(s.hasPlayerUpgrade,false);
  assert.ok(await s.action({kind:'upgrade',targetId:home.id}),s.error);
  assert.ok(s.hasPlayerUpgrade);
  await s.pause();await s.resume();assert.ok(s.hasPlayerUpgrade);
  const live=s.match!.battle;
  for(const camp of live.camps)if(camp.owner==='P')camp.owner='E1';
  const reserve=live.camps.find(c=>!c.owner&&c.tier===1&&c.ability==='grain')!;
  Object.assign(reserve,{owner:'P',garrison:40});
  assert.equal(upgradeCue(live,false)?.camp,reserve);
  assert.equal(upgradeCue(live,s.hasPlayerUpgrade),null);
  assert.ok(!draw().includes('轻点金圈升级'));
  await s.pause();assert.ok(await s.restart());assert.equal(s.hasPlayerUpgrade,false);
  const next=s.match!.battle,own=next.camps.find(c=>c.owner==='P')!;
  own.garrison=40;next.hasPlayerDispatch=true;
  clock.fail=true;
  assert.equal(await s.action({kind:'upgrade',targetId:own.id}),false);
  assert.equal(s.page,'recovery');assert.equal(s.hasPlayerUpgrade,false);
});

test('WeChat menu clears home, victory, reward banner and defeat with assist',async()=>{
  for(const [width,height,left] of [[390,844,294],[375,812,278],[375,667,278],[360,780,263],[360,780,258]] as const){
    const {s,v,draw,canvas,tap,find}=await setup(width,height,48,34);
    v.viewport={...v.viewport,rightInset:width-left+8};
    const clear=(label:string)=>{
      const title=canvas.texts.find(t=>t.text===label)!;
      assert.ok(title.y-title.size/2>=82,`${width}×${height} ${label}`);
      for(const r of v.regions)find(r.id);
    };
    draw();clear('点兵破城');
    pending(s);
    const p=s.profile!;p.settings.reducedMotion=true;p.coins=p.latestResult!.coinsEarned=11;
    draw();clear('战斗胜利');
    const fill=canvas.ctx.fillRect.bind(canvas.ctx);
    let bannerTop=0;
    canvas.ctx.fillRect=(x,y,w,h)=>{if(w===208&&h===22)bannerTop=y;fill(x,y,w,h);};
    await tap('choose-strategy');clear('胜利奖励 · 三选一');
    assert.ok(bannerTop>=82);assert.equal(v.regions.filter(r=>r.id.startsWith('claim-')).length,3);
    p.choice=null;
    p.latestResult={matchId:p.generation+'-1',sides:2,cities:7,atMs:98000,won:false,firstWin:false,claimed:null,coinsEarned:1};
    Object.defineProperty(s,'canAssistReplay',{get:()=>true});
    draw();clear('战斗失败');find('ad-assist');find('result-home');
  }
});

test('WeChat menu leaves both guide tabs and shop balance readable and tappable',async()=>{
  for(const width of [375,390]){
    const {s,v,draw,find,tap,canvas}=await setup(width,812,48,34);
    v.viewport={...v.viewport,rightInset:104};
    s.profile!.coins=123456;
    const clear=()=>canvas.texts.every(t=>t.y-t.size/2>=80||t.right<=width-104);
    draw();await tap('library');
    for(const id of ['tab-troops','tab-strategies']){
      const r=find(id);
      assert.ok(r.w>=44&&r.h>=44&&r.x+r.w<=width-104);
      await tap(id);assert.ok(find(id).pressed);assert.ok(clear());
    }
    await tap('back');await tap('shop');
    const coins=canvas.texts.find(t=>t.text.includes('123,456'))!;
    const status=canvas.texts.find(t=>t.text.includes('每局刷新'))!;
    assert.ok(clear()&&coins.right<=width&&coins.left>status.right);
    v.notify('购买成功');draw();assert.ok(clear());
    await tap('back');assert.equal(s.page,'home');
  }
});

for(const [width,height] of [[390,844],[320,568]] as const){
  test(`${width} home shows the actual formation and opens the matching battlefield`,async()=>{
    for(const [n,roll] of [[2,.02],[3,.01],[4,.05]] as const){
      const {s,draw,find,tap}=await setup(width,height,16,12,roll);
      s.profile!.careerWins=3;s.profile!.wonBefore=true;
      const title=draw();
      const map=generateTopology(s.preview);
      assert.equal(title.some(t=>/第\s*\d+\s*战|累计胜|已获策略|双雄对决|三方鼎立|四方混战/.test(t)),false);
      assert.equal(find('primary').label,'开始征战');
      const labels=await tap('primary');
      assert.ok(labels.includes(`余敌 ${n-1} 家 · 占城 1/${map.camps.length}`));
      assert.deepEqual(labels.filter(t=>/^[我蓝绿黄] 1城/.test(t)).map(t=>t[0]),[...'我蓝绿黄'].slice(0,n));
      assert.deepEqual(s.match!.battle.camps.map(c=>[c.x,c.y]),map.camps.map(c=>[c.x,c.y]));
      assert.equal(s.reroll(),false);
      await s.pause();await s.forfeit();
    }
  });
  test(`${width} home opens a read-only strategy catalogue independent of stock and formation`,async()=>{
    const {s,v,draw,tap}=await setup(width,height);
    const home=draw(),profile=structuredClone(s.profile);
    assert.ok(!home.includes('火攻')&&!home.includes(CARDS.feint.name));assert.deepEqual(s.strategyLoadout,['feint']);
    assert.equal(home.some(t=>/标准对战|换一张图|前往策略库|获胜可得/.test(t)),false);
    const previous=s.preview;
    assert.deepEqual(v.regions.map(r=>r.id),['troops','library','settings','shop','primary']);
    const catalogue=await tap('library');
    assert.ok(catalogue.includes('主动策略')&&catalogue.includes('日卡加成'));
    assert.doesNotMatch(catalogue.join(''),/查看详情/);
    assert.doesNotMatch(catalogue.join(''),/已上阵|策略仓库|未解锁|次卡|暂无库存|未激活|剩\s*\d+\s*局|获胜可三选一/);
    assert.equal(v.regions.filter(r=>r.id.startsWith('select-')).length,SELECTABLE_ACTIVE_IDS.length);
    assert.ok(!v.regions.some(r=>r.id.startsWith('slot-')));
    const labelsBefore=v.regions.map(r=>[r.id,r.label,r.pressed]);
    const info=await tap('select-recall');
    assert.ok(info.some(t=>t.includes('基础冷却'))&&info.some(t=>t.includes('连携')));
    assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
    await tap('modal-cancel');await tap('back');assert.equal(s.page,'home');
    assert.equal(s.preview,previous);assert.deepEqual(s.profile,profile);
    await tap('troops');assert.equal(v.regions.filter(r=>r.id.startsWith('facility-')).length,6);
    await tap('facility-grain');assert.ok(v.modal);v.escape();draw();
    s.profile!.strategies.recall.charges=12;
    s.profile!.manualLoadout=true;s.profile!.strategyLoadout=['recall'];
    assert.deepEqual(await tap('tab-strategies'),catalogue);
    assert.deepEqual(v.regions.map(r=>[r.id,r.label,r.pressed]),labelsBefore);
    assert.deepEqual(await tap('select-recall'),info);
    await tap('modal-cancel');
    await tap('back');await tap('primary');assert.equal(s.page,'battle');
    assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),['card-feint','card-recall']);
    const b=s.match!.battle;b.gameMs=16000;
    assert.ok(openingCue(b));assert.equal(upgradeCue(b,s.hasPlayerUpgrade),null);
    b.hasPlayerDispatch=true;assert.equal(openingCue(b),null);
    const own=b.camps.find(c=>c.owner==='P')!;own.garrison=99;
    assert.ok(upgradeCue(b,s.hasPlayerUpgrade)?.message.includes('升级'));
    own.tier=2;assert.equal(upgradeCue(b,true),null);
  });
  test(`${width} uses only the actual order cards, centred up to 5 and scrollable at 6+`,async()=>{
    const {s,v,draw,tap}=await setup(width,height);
    s.profile!.strategies.feint.charges=0;
    for(let n=1;n<=6;n++){
      for(const id of SELECTABLE_ACTIVE_IDS.slice(0,n))s.profile!.strategies[id].charges=1;
      draw();await tap('primary');
      const cards=v.regions.filter(r=>r.id.startsWith('card-'));
      if(n<=5){
        assert.equal(cards.length,n);
        const first=cards[0]!,last=cards.at(-1)!;
        assert.ok(Math.abs(first.x+last.x+last.w-width)<.01);
      }else{
        assert.ok(cards.length>=4&&cards.length<=5);
      }
      cards.forEach((r,i)=>{
        assert.ok(r.w>=44&&r.h>=44&&r.y+r.h<=height-12);
        if(i)assert.ok(cards[i-1]!.x+cards[i-1]!.w<=r.x+.01);
      });
      if(n>=6){
        const seen=new Set(cards.map(r=>r.id));
        v.wheel(240);draw();for(const r of v.regions)if(r.id.startsWith('card-'))seen.add(r.id);
        assert.equal(seen.size,n);
      }
      await s.forfeit();
    }
  });
  test(`${width} sequential reward entrance, reversible selection, atomic claim and next battle`,async()=>{
    const {s,v,draw,tap,find,make}=await setup(width,height);
    pending(s);
    draw();assert.equal(v.regions.length,0);
    draw(210);assert.equal(v.regions.length,1);
    const labels=draw(500);assert.ok(labels.some(t=>t.includes('用时 02:18')));
    const cards=v.regions.filter(r=>r.id.startsWith('claim-'));
    assert.equal(cards.length,3);
    for(const r of cards)assert.ok(find(r.id).w>=width*.8&&r.h>=70&&r.h<r.w);
    assert.ok(!v.regions.some(r=>r.id==='continue'));
    await tap('claim-feint');assert.equal(find('claim-feint').pressed,true);
    await tap('claim-barrage');assert.equal(find('claim-feint').pressed,false);
    assert.ok(s.profile!.choice);assert.deepEqual(s.available,['feint']);
    await tap('continue');
    assert.equal(s.page,'battle');assert.deepEqual(s.match!.battle.topology,s.preview);
    assert.equal(s.profile!.strategies.barrage.charges,2);
    assert.equal(s.profile!.strategies.feint.expiresAtMs,0);
    assert.equal(s.profile!.choice,null);assert.equal(await s.replay('barrage'),false);
    const loaded=make();await loaded.load();assert.equal(loaded.page,'pause');
    assert.equal(loaded.profile!.strategies.barrage.charges,2);
  });
}
for(const [width,height,top,bottom] of [[280,394,0,0],[280,508,44,28],[320,568,16,12],[390,844,47,34],[430,932,59,34]] as const){
  test(`${width}×${height} catalogue is read-only and settings never require a formation`,async()=>{
    await loadPaintedFixture();
    const {s,v,draw,tap,find,make,canvas}=await setup(width,height,top,bottom);
    const check=()=>{
      for(const [i,r] of v.regions.entries()){
        find(r.id);
        assert.ok(r.w>=44&&r.h>=44,r.id+' below minimum size');
        for(const o of v.regions.slice(i+1))
          assert.ok(r.x+r.w<=o.x+.01||o.x+o.w<=r.x+.01||r.y+r.h<=o.y+.01||o.y+o.h<=r.y+.01,r.id+' overlaps '+o.id);
      }
    };
    const press=async(id:string)=>{const labels=await tap(id);check();return labels;};
    draw();check();
    for(const id of SELECTABLE_ACTIVE_IDS)s.profile!.strategies[id].charges=2;
    draw();check();
    await press('library');
    for(const id of SELECTABLE_ACTIVE_IDS){
      const r=find('select-'+id);
      assert.equal(r.label,CARDS[id].name);
      assert.equal(r.pressed,undefined);
      const lines=canvas.texts.filter(t=>t.y>r.y&&t.y<r.y+r.h&&t.x>r.x&&t.x<r.x+r.w);
      assert.deepEqual(lines.map(t=>t.text),[CARDS[id].name]);
      assert.ok(lines[0]!.left>=r.x+2&&lines[0]!.right<=r.x+r.w-2,id);
      const detail=await press('select-'+id);
      assert.ok(detail.join('').includes(CARDS[id].description));
      assert.doesNotMatch(detail.join(''),/已上阵|暂无库存|未解锁|剩\s*\d+\s*局|另有次卡/);
      assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
      await press('modal-cancel');
    }
    v.wheel(1000);draw();check();
    assert.ok((await press('daily-buff-cooldown')).includes('运筹帷幄'));
    await press('modal-cancel');
    await press('back');await press('settings');
    assert.ok(!v.regions.some(r=>r.id==='formation'));
    await press('back');await tap('primary');
    const seen=new Set(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id));
    assert.ok(seen.size>=4&&seen.size<=5);
    for(let step=0;step<8;step++){v.wheel(140);draw();for(const r of v.regions)if(r.id.startsWith('card-'))seen.add(r.id);}
    assert.deepEqual([...seen],SELECTABLE_ACTIVE_IDS.map(id=>'card-'+id));
  });
}
test('paused catalogue hides the formation and stock even after the last charge',async()=>{
  const {s,v,draw,tap,find}=await setup();
  s.profile!.strategies.feint.charges=1;
  draw();await tap('primary');assert.deepEqual(s.available,['feint']);
  const old=find('card-feint');old.run();draw();assert.equal(v.card,'feint');
  const targetId=s.match!.battle.camps.find(c=>c.owner==='E1')!.id;
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId}));assert.deepEqual(s.available,[]);draw();
  assert.ok(!v.regions.some(r=>r.id==='card-feint'||r.id==='card-hint'));
  old.run();assert.equal(v.card,null);
  await tap('pause');await tap('troops');await tap('tab-strategies');
  assert.ok(!v.regions.some(r=>r.id.startsWith('slot-')));
  assert.match(find('select-feint').label,/火烧连营/);
  assert.doesNotMatch((await tap('select-feint')).join(''),/本局可用|次卡|库存|已用/);
  assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
  await tap('modal-cancel');await tap('challenge');assert.equal(s.page,'pause');
  await tap('settings');assert.ok(!v.regions.some(r=>r.id==='formation'));await tap('back');
  await tap('resume');assert.ok(!v.regions.some(r=>r.id==='card-feint'));
});
function pending(s:GameSession){
  const p=s.profile!,id=p.generation+'-1';
  p.nextMatchSequence=2;p.wonBefore=true;p.careerWins=1;
  p.latestResult={matchId:id,sides:4,cities:9,atMs:138000,firstWin:true,won:true,claimed:null,stats:{camps:8,troops:123}};
  p.choice={id,options:[{cardId:'barrage',kind:'charges',charges:2},{cardId:'feint',kind:'charges',charges:3},{buffId:'prod',kind:'daily'}]};
  s.page='result';validateProfile(p);
}
function stockShop(s:GameSession){
  const p=s.profile!;
  p.nextMatchSequence=2;p.shop={matchId:p.generation+'-1',offers:['march','guard','feint']};
}
test('shop purchases require confirmation, update both inventory rows and reject stale buttons',async()=>{
  const {s,v,clock,draw,tap,find}=await setup();
  s.profile!.coins=70;draw();await tap('shop');
  assert.equal(v.regions.filter(r=>r.id.startsWith('offer-')).length,0);
  await tap('back');stockShop(s);draw();await tap('shop');
  assert.equal(v.regions.filter(r=>r.id.startsWith('offer-')).length,3);
  assert.match(find('owned-feint').label,/2 次/);
  const stock=draw();assert.ok(stock.includes('2')&&!stock.some(txt=>/\d+\s*局/.test(txt)));
  assert.ok((await tap('offer-feint')).includes('2  →  3'));const cancelled=find('modal-ok');await tap('modal-cancel');
  cancelled.run();assert.equal(s.busy,0);assert.equal(s.profile!.coins,70);
  await tap('offer-feint');const old=find('modal-ok');await tap('modal-ok');
  old.run();assert.equal(s.busy,0);assert.equal(s.profile!.coins,60);
  assert.match(find('owned-feint').label,/3 次/);
  assert.ok(!v.regions.some(r=>r.id.startsWith('offer-')||r.id==='shop-formation'));
  v.escape();draw();await tap('shop');
  assert.ok(!v.regions.some(r=>r.id.startsWith('offer-')));
  assert.equal(s.profile!.coins,60);
});
test('battle report shop preserves the free choice and checks stale daily purchases',async()=>{
  const {s,v,clock,draw,tap,find}=await setup();
  pending(s);stockShop(s);s.profile!.latestResult!.coinsEarned=11;s.profile!.coins=30;draw();await tap('result-shop');
  assert.ok((await tap('offer-guard')).includes('0  →  1'));const stale=find('modal-ok');clock.now+=DAY_MS;
  stale.run();draw();assert.equal(s.busy,0);assert.equal(v.modal,null);assert.equal(s.profile!.coins,30);
  await tap('offer-guard');await tap('modal-ok');assert.match(find('owned-guard').label,/1 层/);
  const stock=draw();
  assert.ok(stock.includes('1')&&!stock.some(text=>/^\d+\s*(层|次)$/.test(text)));
  await tap('owned-guard');assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
  v.escape();draw();await tap('back');assert.equal(s.page,'result');
  await tap('choose-strategy');draw(1000);await tap('claim-barrage');await tap('continue');
  assert.equal(s.page,'battle');assert.equal(s.match!.battle.playerBuffs!.guard,1);
  assert.deepEqual(s.profile!.strategyLoadout,['feint','barrage']);
  assert.equal(s.profile!.coins,0);
});
test('all strategies and five day cards stay reachable in shop on the standard phone',async()=>{
  const {s,v,draw,tap,find}=await setup(390,844,89,34);
  for(const id of SELECTABLE_ACTIVE_IDS)s.profile!.strategies[id].charges=12;
  s.profile!.dailyBuffs={dayKey:localDayKey(s.now),stacks:{prod:1,speed:2,strike:3,guard:4,cooldown:5}};
  stockShop(s);draw();await tap('shop');
  const before=new Set(v.regions.filter(r=>r.id.startsWith('owned-')).map(r=>r.id));
  v.wheel(400);draw();
  for(const r of v.regions)if(r.id.startsWith('owned-'))before.add(r.id);
  assert.equal(before.size,SELECTABLE_ACTIVE_IDS.length+5);
  const last=find('owned-cooldown');
  assert.ok(last.y+last.h<=810);
});
test('shop has no purchase target without coins, and its scrolling list stays inside the safe area',async()=>{
  for(const [width,height,top,bottom] of [[280,394,0,0],[320,568,44,28],[390,844,89,34]] as const){
    const {s,v,draw,tap,find}=await setup(width,height,top,bottom);
    stockShop(s);draw();await tap('shop');const texts=await tap('offer-march');
    assert.ok(texts.includes('还差 10 金币'));assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
    await tap('modal-cancel');
    const check=()=>{
      for(const r of v.regions){find(r.id);assert.ok(r.h>=44&&r.w>=44,r.id);}
    };
    check();v.wheel(1000);draw();check();find('owned-feint');
    v.wheel(-1000);draw();check();find('offer-march');
    await tap('back');assert.equal(s.page,'home');assert.equal(s.profile!.coins,0);
  }
});
test('a paid victory shows the promotion before the choice and returning home never duplicates gold',async()=>{
  for(const [width,height,top,bottom] of [[280,394,0,0],[320,568,16,12],[390,844,89,34]] as const){
    const {s,v,draw,tap,find}=await setup(width,height,top,bottom);
    pending(s);
    const p=s.profile!;
    p.careerWins=10;p.coins=120;p.latestResult!.firstWin=false;p.latestResult!.coinsEarned=12;
    p.settings.reducedMotion=true;validateProfile(p);
    const texts=draw();
    for(const t of ['晋升 · 百夫长','军饷 · 什长','胜利奖励','+2','+10','+12'])assert.ok(texts.includes(t),t);
    assert.match(texts.join(''),/下局军饷 \+3/);
    assert.deepEqual(v.regions.map(r=>r.id),['choose-strategy']);
    v.escape();assert.equal(s.page,'result');
    assert.ok(find('choose-strategy').h>=44);
    await tap('choose-strategy');
    assert.equal(v.regions.filter(r=>r.id.startsWith('claim-')).length,3);
    await tap('claim-prod');const home=await tap('result-home');
    assert.equal(s.profile!.coins,120);assert.equal(s.dailyBuffs.prod,1);
    assert.ok(home.includes('百夫长'));assert.ok(home.includes('金币  120'));
    assert.equal(home.some(t=>/距.*胜|最高军衔/.test(t)),false);
    assert.equal(texts.some(t=>/距.*胜|最高军衔/.test(t)),false);
    assert.deepEqual(v.regions.map(r=>r.id),['troops','library','settings','shop','primary']);
  }
});
test('forfeit and restart deduct current rank progress down to the rank floor without demoting',async()=>{
  const {s,draw,tap}=await setup();
  s.profile!.careerWins=12;s.profile!.rankPoints=12;s.profile!.wonBefore=true;
  draw();await tap('primary');
  await s.pause();assert.ok(await s.restart());
  assert.equal(s.profile!.rankPoints,11);
  await s.pause();await s.forfeit();
  assert.equal(s.profile!.rankPoints,10);
  draw();await tap('primary');
  await s.pause();await s.forfeit();
  assert.equal(s.profile!.rankPoints,10);
});
test('a paid defeat shows salary only and allows returning directly home',async()=>{
  const {s,v,draw,tap}=await setup(),p=s.profile!;
  p.nextMatchSequence=2;p.coins=1;
  p.latestResult={matchId:p.generation+'-1',sides:2,cities:7,atMs:98000,won:false,firstWin:false,claimed:null,coinsEarned:1};
  s.page='result';validateProfile(p);
  const texts=draw();
  assert.ok(texts.includes('军饷 · 伍长'));assert.ok(texts.includes('金币合计'));
  assert.ok(!texts.includes('胜利奖励'));
  assert.deepEqual(v.regions.map(r=>r.id),['continue','result-home']);
  await tap('result-home');assert.equal(s.page,'home');assert.equal(s.profile!.coins,1);
});
test('reduced motion enables the full choice immediately, home claims without spending',async()=>{
  const {s,draw,tap}=await setup();
  pending(s);s.profile!.settings.reducedMotion=true;draw();
  await tap('claim-prod');await tap('result-home');
  assert.equal(s.page,'home');assert.equal(s.preview.version,12);
  assert.equal(s.dailyBuffs.prod,1);
  assert.equal(s.profile!.latestResult,null);
});
test('failed claim and deploy retains all options through reloading and rejects an invalid card',async()=>{
  const {s,clock,make}=await setup();pending(s);await s.setting('music');
  assert.equal(await s.replay('recall'),false);assert.ok(s.profile!.choice);
  clock.fail=true;assert.equal(await s.replay('feint'),false);assert.equal(s.page,'recovery');
  clock.fail=false;const recovered=make();await recovered.load();
  assert.equal(recovered.page,'result');assert.deepEqual(recovered.available,['feint']);
  assert.deepEqual(await Promise.all([recovered.replay('prod'),recovered.replay('prod')]),[true,false]);
  assert.equal(recovered.dailyBuffs.prod,1);
});
test('a week pass on its last hour survives pause and expiry, restart debits only on cast',async()=>{
  const {s,clock,make,draw,tap,find}=await setup();
  s.profile!.strategies.supply={charges:2,expiresAtMs:clock.now+3600000,passKind:'week'};
  draw();await tap('primary');assert.match(find('card-supply').label,/周卡/);
  await tap('pause');clock.now+=DAY_MS;
  const loaded=make();await loaded.load();await loaded.resume();
  assert.equal(loaded.match!.cardKinds!.supply,'week');
  assert.equal(loaded.profile!.strategies.supply.charges,2);
  await loaded.pause();assert.deepEqual(await Promise.all([loaded.restart(),loaded.restart()]),[true,false]);
  assert.equal(loaded.match!.cardKinds!.supply,'charges');
  assert.equal(loaded.profile!.strategies.supply.charges,2);
  const targetId=loaded.match!.battle.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await loaded.action({kind:'card',cardId:'supply',targetId}));
  assert.equal(loaded.profile!.strategies.supply.charges,1);
  const p=structuredClone(loaded.profile!);p.activeMatch!.cardKinds={};assert.throws(()=>validateProfile(p));
  delete p.activeMatch!.cardKinds;assert.throws(()=>validateProfile(p));
  delete p.activeMatch!.chargeOnUse;
  p.lastField=battlefield(2,13);
  p.activeMatch!.battle=createBattle('A02',{id:p.activeMatch!.battle.id,topology:p.lastField,strategyLoadout:p.strategyLoadout});
  delete p.strategies.supply.passKind;validateProfile(p);
});
test('pause explains troop types without leaving the match, restart begins a fresh battle immediately',async()=>{
  const {s,draw,tap,v}=await setup();draw();await tap('primary');const id=s.match!.battle.id;
  await tap('pause');assert.deepEqual(v.regions.map(r=>r.id),['resume','restart','troops','settings','forfeit']);
  await tap('troops');await tap('challenge');assert.equal(s.page,'pause');
  await tap('forfeit');await tap('modal-cancel');assert.equal(s.page,'pause');
  await tap('restart');assert.equal(s.page,'battle');assert.notEqual(s.match!.battle.id,id);
});
test('opening daily-buff pill appears only with active buffs, stays non-blocking, auto-fades and dismisses on touch',async()=>{
  const {s,v,draw,tap}=await setup(390,844,16,12);
  draw();await tap('primary');
  assert.equal(draw().some(t=>t.startsWith('今日日卡：')),false);
  await s.pause();await s.forfeit();

  s.profile!.dailyBuffs={dayKey:localDayKey(s.now),stacks:{prod:2,speed:1}};
  draw();const first=await tap('primary');
  assert.ok(first.some(t=>t==='今日日卡：产兵+10% · 移速+4%'));
  assert.equal(v.regions.some(r=>r.label.includes('今日日卡')),false);
  s.match!.battle.gameMs=2600;
  assert.equal(draw().some(t=>t.startsWith('今日日卡：')),false);

  s.match!.battle.gameMs=100;
  assert.ok(draw().some(t=>t.startsWith('今日日卡：')));
  v.down(1,10,200);v.up(1,10,200);
  assert.equal(draw().some(t=>t.startsWith('今日日卡：')),false);

  const narrow=await setup(280,508,44,28);
  narrow.s.profile!.dailyBuffs={dayKey:localDayKey(narrow.s.now),stacks:{prod:1,speed:1,strike:1,guard:1,cooldown:1}};
  narrow.draw();const narrowTexts=await narrow.tap('primary');
  assert.ok(narrowTexts.some(t=>t.startsWith('今日日卡：')&&t.includes('等5项')));
});
test('pause menu displays accumulated daily buff summary clear of the resume button',async()=>{
  for(const [width,height,top,bottom] of [[280,394,0,0],[280,508,44,28],[390,844,16,12]] as const){
    const {s,draw,tap,find,canvas}=await setup(width,height,top,bottom);
    draw();await tap('primary');
    const emptyTexts=await tap('pause');
    assert.ok(emptyTexts.includes('今日日卡：暂无'));
    const emptyLine=canvas.texts.find(t=>t.text==='今日日卡：暂无')!;
    assert.ok(emptyLine.y+emptyLine.size/2<find('resume').y);
    await s.forfeit();

    s.profile!.dailyBuffs={dayKey:localDayKey(s.now),stacks:{prod:2,strike:1}};
    draw();await tap('primary');
    const activeTexts=await tap('pause');
    assert.ok(activeTexts.some(t=>t.startsWith('今日日卡：产兵+10%')));
    const activeLine=canvas.texts.find(t=>t.text.startsWith('今日日卡：'))!;
    assert.ok(activeLine.y+activeLine.size/2<find('resume').y);
  }
});
