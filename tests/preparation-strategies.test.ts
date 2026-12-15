import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import {AMBUSH,MOBILIZE,RAMPART} from '../src/core/config.ts';
import {CARD_IDS,CARDS} from '../src/core/progress.ts';
import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS,tacticCooldown} from '../src/core/tactics.ts';
import {ART_SOURCES,loadArt,type ArtImage} from '../src/render/assets.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function setup(width=390,height=844,top=47,bottom=34){
  const data=new Map<string,string>(),d=canvasRecorder();
  let fail=false,clock=0;
  const s=new GameSession({
    storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write failure');data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random:()=>.3,notify(){},events(){},
  });
  await s.load();
  const p=s.profile!;p.tutorialFirstWins=['L01','L02','L03'];p.firstDragCompleted=true;p.unlockedCardIds=[...CARD_IDS];
  p.unlockedActiveManeuvers=[...SELECTABLE_ACTIVE_IDS];
  s.page='prepare';
  const v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};
  const draw=()=>{d.texts.length=0;d.images.length=0;v.draw(++clock*100);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,'missing '+id);return r;};
  const tap=(id:string)=>{
    const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);draw();
  };
  const saved=async()=>{await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);draw();};
  const text=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  draw();return {s,v,d,data,draw,find,tap,saved,text,fail:()=>{fail=true;}};
}

test('collapsed preparation shows all eight orders with artwork, names, cooldown and independent detail targets',async()=>{
  await loadArt(()=>{
    const image:ArtImage={width:1536,height:1024,onload:null,onerror:null,src:''};
    queueMicrotask(()=>image.onload?.(new Event('load')));return image;
  });
  for(const dims of [[390,844,47,34],[390,844,96,34],[375,812,59,34],[360,740,32,16],[360,740,47,34],[430,932,59,34]] as const){
    const {s,v,d,find,text}=await setup(...dims);
    assert.match(text(),/上阵策略（8 选 6）/);
    assert.equal(d.texts.filter(t=>t.visible&&t.text==='i').length,8);
    assert.ok(!d.texts.some(t=>t.text==='详情'));
    assert.ok(find('map-preview').y+find('map-preview').h<=find('equipped-mobilize').y);assert.ok(!v.regions.some(r=>r.id==='map-mode'));
    assert.equal(d.images.filter(src=>src===ART_SOURCES.cards||src===ART_SOURCES.orders).length,SELECTABLE_ACTIVE_IDS.length);
    for(const id of SELECTABLE_ACTIVE_IDS){
      const r=find((s.strategyLoadout.includes(id)?'equipped-':'reserve-')+id),detail=find('strategy-detail-'+id);
      const labels=d.texts.filter(t=>t.visible&&t.left>=r.x&&t.right<=r.x+r.w&&t.y>=r.y&&t.y<=r.y+r.h);
      assert.ok(labels.some(t=>t.text===CARDS[id].name));assert.ok(labels.some(t=>t.text.endsWith(tacticCooldown(s.formalPreview,id)/1000+'s')));
      assert.equal(detail.label,CARDS[id].name+'详情');assert.equal(r.y,detail.y);assert.equal(r.x+r.w,detail.x);
      assert.ok(r.w>=44&&detail.w>=44&&r.h>=44&&detail.h>=44&&r.y+r.h<=find('start-arena').y);
    }
  }
});

test('reserve first, equipped first, then slot exchange persist one ordered deck through challenge start',async()=>{
  const {s,v,tap,find,draw,saved,text}=await setup();
  s.profile!.passiveLevels={fortification:4,farming:3,logistics:4};
  const code=s.preparationCode()!;assert.ok(s.importCampaign(code));draw();
  const challenge=s.challenge,camps=structuredClone(s.formalPreview.camps);
  tap('reserve-ambush');assert.match(text(),/要换下的上阵卡/);tap('equipped-mobilize');await saved();
  assert.match(find('equipped-ambush').label,/1号位 伏兵截道/);
  assert.match(find('reserve-mobilize').label,/鸣鼓征兵/);
  tap('equipped-march');assert.match(text(),/点备选替换，点上阵调序/);tap('reserve-recall');await saved();
  tap('equipped-ambush');tap('equipped-rampart');await saved();
  const deck=['rampart','recall','supply','feint','barrage','ambush'];
  assert.deepEqual(s.strategyLoadout,deck);assert.deepEqual(s.formalPreview.camps,camps);
  assert.equal(s.challenge,challenge);assert.equal(s.preparationCode(),code);
  tap('prepare-info');assert.match(v.modal!.body,/仅修改地图或赛制才会退出/);tap('modal-confirm');assert.equal(find('start-arena').label,'接受挑战 · 开始');
  tap('start-arena');await saved();assert.equal(s.match!.challengeCode,code);
  assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),deck.map(id=>'card-'+id));
});

test('drag to swap or replace a strategy, ignore a drop on the start button and keep the saved order',async()=>{
  const {s,v,find,saved,data}=await setup();
  const drag=(from:string,to:string)=>{
    const a=find(from),b=find(to);
    v.down(1,a.x+a.w/2,a.y+a.h/2);v.move(1,b.x+b.w/2,b.y+b.h/2);v.up(1,b.x+b.w/2,b.y+b.h/2);
  };
  const before=[...data];
  drag('equipped-march','start-arena');await saved();
  assert.deepEqual([...data],before);assert.equal(s.match,null);
  drag('equipped-mobilize','equipped-march');await saved();
  assert.deepEqual(s.strategyLoadout.slice(0,2),['march','mobilize']);
  drag('reserve-recall','equipped-mobilize');await saved();
  const order=['march','recall','supply','feint','barrage','rampart'];
  assert.deepEqual(s.strategyLoadout,order);await s.load();assert.deepEqual(s.strategyLoadout,order);
});

test('first tap, cancellation, stale input, switching reserves and leaving the page do not change the deck',async()=>{
  const {s,v,find,draw,tap,data}=await setup(),before=[...data],stale=find('equipped-march');
  tap('reserve-ambush');stale.run();draw();assert.match(find('reserve-ambush').label,/已选/);
  tap('reserve-recall');assert.match(find('reserve-recall').label,/已选/);assert.doesNotMatch(find('reserve-ambush').label,/已选/);
  tap('reserve-recall');tap('equipped-march');tap('equipped-march');assert.doesNotMatch(find('equipped-march').label,/已选/);
  tap('equipped-feint');v.escape();draw();assert.equal(s.page,'prepare');assert.doesNotMatch(find('equipped-feint').label,/已选/);
  tap('reserve-ambush');tap('back');assert.equal(s.page,'home');s.page='prepare';draw();
  assert.doesNotMatch(find('reserve-ambush').label,/已选/);
  assert.equal(s.busy,0);assert.deepEqual([...data],before);assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
});

test('the map background opens the atlas, while cities keep their tactical preview',async()=>{
  const {s,v,find,draw,tap,data}=await setup(),before=[...data];
  const map=find('map-preview');
  v.down(1,map.x+8,map.y+10);v.up(1,map.x+8,map.y+10);draw();
  assert.equal(s.page,'atlas');v.escape();draw();assert.equal(s.page,'prepare');
  tap('preview-'+s.formalPreview.camps.find(c=>c.owner==='P')!.id);
  assert.match(v.modal!.body,/相邻/);v.escape();draw();find('start-arena');
  assert.deepEqual([...data],before);
});

test('long press opens details once, without selecting or swapping, and dragging cancels it',async()=>{
  const {s,v,tap,find,draw,data}=await setup(),before=[...data];
  tap('reserve-recall');
  const r=find('equipped-march'),x=r.x+10,y=r.y+12;
  v.down(1,x,y);v.move(1,x+20,y);for(let i=0;i<6;i++)draw();v.up(1,x+20,y);draw();
  assert.match(find('reserve-recall').label,/已选/);
  v.down(2,x,y);for(let i=0;i<4;i++)draw();
  assert.ok(find('equipped-march'));draw();find('card-sheet-close');
  v.up(2,x,y);draw();find('card-sheet-close');
  v.escape();draw();assert.match(find('reserve-recall').label,/已选/);
  assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);assert.deepEqual([...data],before);
});

test('details and the settings sheet preserve the selected card and scroll offset',async()=>{
  const {s,v,tap,find,draw,data}=await setup(320,568,16,12),before=[...data];
  v.wheel(10000);draw();
  tap('reserve-recall');const y=find('reserve-recall').y;
  tap('strategy-detail-ambush');assert.equal(s.page,'prepare');
  assert.deepEqual(v.regions.map(r=>r.id),['card-sheet-close','card-rules','card-sheet-done']);
  assert.equal(find('card-sheet-done').label,'返回战前布阵');tap('card-rules');v.wheel(10000);draw();
  tap('card-sheet-done');assert.equal(find('reserve-recall').y,y);assert.match(find('reserve-recall').label,/已选/);
  tap('strategy-detail-march');v.escape();draw();assert.match(find('reserve-recall').label,/已选/);
  const stale=find('start-arena');tap('prepare-options');find('campaign-import');
  assert.ok(!v.regions.some(r=>r.id==='start-arena'||r.id.startsWith('reserve-')));
  stale.run();assert.equal(s.busy,0);v.escape();draw();
  assert.equal(find('reserve-recall').y,y);assert.match(find('reserve-recall').label,/已选/);
  v.viewport={width:390,height:844,top:47,bottom:34};draw();find('prepare-options');find('reserve-ambush');
  assert.deepEqual([...data],before);
});

for(const [width,height] of [[280,508],[390,844]] as const)test(`order details ${width}: long explanations stay inside the paper and clear the return button`,async()=>{
  const {v,d,find,tap,draw}=await setup(width,height);
  for(const id of SELECTABLE_ACTIVE_IDS){
    v.wheel(-10000);draw();
    for(let i=0;i<50&&!v.regions.some(r=>r.id==='strategy-detail-'+id);i++){v.wheel(16);draw();}
    tap('strategy-detail-'+id);tap('card-rules');v.wheel(10000);draw();
    const done=find('card-sheet-done'),start=d.texts.findIndex(m=>m.text.includes('收起说明'));
    assert.ok(start>=0);
    const lines=d.texts.slice(start+1).filter(m=>m.y<done.y);
    assert.equal(lines.map(m=>m.text).join(''),CARDS[id].description);
    for(const [i,m] of lines.entries()){
      assert.ok(m.visible&&m.left>=width*.08&&m.right<=width*.92&&m.y+m.size/2<done.y,m.text);
      if(i)assert.ok(m.y-lines[i-1]!.y>m.size,m.text);
    }
    if(id==='barrage')assert.ok(d.texts.some(m=>m.visible&&m.text.includes(CARDS[id].name)));
    tap('card-sheet-close');
  }
});

test('current challenge card faces, detail sheet and expanded effect descriptions use that opening’s rules',async()=>{
  const {s,find,draw,tap,text}=await setup();
  const code=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:1,template:'pass',seed:11},durationMs:240000,difficulty:'normal',aiVersion:1,passives:s.profile!.passiveLevels});
  assert.ok(s.importCampaign(code));draw();const b=s.formalPreview;
  for(const id of SELECTABLE_ACTIVE_IDS){
    const cooldown='冷却 '+tacticCooldown(b,id)/1000+' 秒';
    assert.ok(find((s.strategyLoadout.includes(id)?'equipped-':'reserve-')+id).label.includes(cooldown));
    tap('strategy-detail-'+id);tap('card-rules');
    assert.ok(text().includes(CARDS[id].name)&&text().includes(cooldown));
    if(id==='mobilize')assert.ok(text().includes('额外征兵最多 '+MOBILIZE.budget+' 兵'));
    if(id==='rampart')assert.ok(text().includes('减伤 '+RAMPART.reduction+'%'));
    if(id==='ambush')assert.ok(text().includes('设伏 '+AMBUSH.durationMs/1000+' 秒'));
    if(id==='feint')assert.match(text(),/每秒损失/);
    if(id==='march')assert.match(text(),/18%|含战鼓/);
    if(id==='barrage')assert.match(text(),/相邻己城.*驻军.*未受压制/);
    tap('card-sheet-close');assert.equal(find('start-arena').label,'接受挑战 · 开始');
  }
  tap('prepare-duration');assert.equal(s.challenge,null);assert.equal(find('start-arena').label,'快速开始');
});

test('invalid decks, competing taps during save and failed writes cannot replace the saved six',async()=>{
  const {s,v,tap,data,saved,fail}=await setup(),before=[...data];
  assert.equal(await s.selectStrategies([...ALL_ACTIVE_IDS,'recall']),false);
  assert.equal(await s.selectStrategies(ALL_ACTIVE_IDS.map(()=>'march')),false);
  fail();tap('equipped-march');tap('reserve-ambush');assert.ok(s.busy);
  tap('equipped-mobilize');tap('start-arena');assert.equal(s.busy,1);await saved();
  assert.equal(s.page,'recovery');assert.ok(s.error);assert.equal(s.match,null);assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
  assert.deepEqual([...data],before);assert.ok(!v.regions.some(r=>r.id==='start-arena'));
});
