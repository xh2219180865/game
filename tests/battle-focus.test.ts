import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {applyBattleAction} from '../src/core/battle.ts';
import {neighbors} from '../src/core/maps.ts';

async function setup(width=375,height=812){
  const data=new Map<string,string>();let fail=false;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('storage unavailable');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796356800000,random:()=>.3,notify(){},events(){}});
  await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['farming','logistics','fortification'];assert.ok(await s.startFormal());
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:28};
  const draw=()=>{d.texts.length=0;v.draw(100);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);return r;};
  const open=(id:string)=>{draw();const camp=s.match!.battle.camps.find(c=>c.id===id)!;const board=(v as unknown as {board:{x:number;y:number;k:number}}).board;
    const x=board.x+camp.x*board.k,y=board.y+camp.y*board.k-12;v.down(1,x,y);v.up(1,x,y);draw();find('open-camp-details').run();draw();};
  return {s,v,d,data,draw,find,open,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const [width,height]of [[280,508],[320,568],[375,812],[390,844],[430,932]] as const)test(`camp card ${width}: real tap opens one bounded overlay, keeps battle live and rejects click-through`,async()=>{
  const h=await setup(width,height),{s,v,d,find,open,draw}=h,b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;c.garrison=30;
  const before=JSON.stringify(b);open(c.id);assert.equal(s.page,'battle');assert.equal(b.status,'running');assert.equal(JSON.stringify(b),before);
  assert.equal(v.aiming,true,'camp detail card slows simulation clock for reading');
  const surface=find('camp-detail-surface');assert.ok(surface.w<=320&&surface.h<=300);assert.ok(surface.y>=44&&surface.y+surface.h<=height-28);
  assert.ok(!v.regions.some(r=>['back','camp-details','army-list'].includes(r.id)));assert.equal(v.regions.filter(r=>r.id==='close-camp').length,1);
  for(const label of ['产兵速率','驻军 / 容量','30 / 50','城防能力','升级 -10 兵','×']){const t=d.texts.find(t=>t.text===label);assert.ok(t?.visible,label);assert.ok(t.left>=surface.x&&t.right<=surface.x+surface.w);}
  assert.ok(!d.texts.some(t=>t.text.startsWith('来兵')));assert.ok(surface.h<250);
  const upgrade=find('upgrade').run;v.down(2,surface.x+8,surface.y+80);v.up(2,surface.x+8,surface.y+80);assert.equal(JSON.stringify(b),before);
  s.tick(200);await idle(s);draw();assert.equal(s.match!.battle.gameMs,200,'viewing details never pauses simulation');
  find('close-camp').run();draw();const closed=JSON.stringify(s.match!.battle);upgrade();await idle(s);assert.equal(JSON.stringify(s.match!.battle),closed,'hidden upgrade callback expires on close');assert.equal(v.selected,null);
});
test('camp card: upgrade requires ownership and threshold, applies once and preserves storage on failure',async()=>{
  for(const fail of [false,true]){
    const h=await setup(),{s,find,open,draw,data}=h,c=s.match!.battle.camps.find(c=>c.owner==='P')!;c.garrison=29;open(c.id);
    const before=JSON.stringify(s.match!.battle);find('upgrade').run();await idle(s);assert.equal(JSON.stringify(s.match!.battle),before);
    c.garrison=30;draw();const action=find('upgrade').run;c.owner='E1';action();await idle(s);assert.equal(c.tier,1);c.owner='P';draw();
    const bytes=[...data];if(fail)h.fail();find('upgrade').run();find('upgrade').run();await idle(s);
    assert.equal(s.match!.battle.camps.find(x=>x.id===c.id)!.tier,fail?1:2);assert.equal(s.match!.battle.camps.find(x=>x.id===c.id)!.garrison,fail?30:20);
    if(fail)assert.deepEqual([...data],bytes);else{draw();assert.ok(!h.v.regions.some(r=>r.id==='camp-detail-surface'));}
  }
});
test('camp card: incoming forces are summarized, enemies and top tiers cannot upgrade, missing targets close safely',async()=>{
  const h=await setup(),{s,v,d,open,draw}=h,b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!,target=b.camps.find(x=>x.id===neighbors(b,c.id)[0])!;c.garrison=30;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:c.id,targetId:target.id,faction:'P',sequence:1}).ok);
  open(target.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));
  assert.ok(d.texts.some(t=>t.text==='来兵合计 · 首队预计抵达'));
  assert.ok(d.texts.some(t=>t.text===`我方 15 · ${(Math.ceil(b.armies[0]!.arrivalAtMs/100)/10).toFixed(1)} 秒`));
  assert.ok(!d.texts.some(t=>t.text.includes('敌军 15')));
  h.find('close-camp').run();c.tier=3;open(c.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));assert.ok(d.texts.some(t=>t.text==='已达最高等级'));
  v.selected='missing';draw();assert.ok(!v.regions.some(r=>r.id==='camp-detail-surface'));
});
test('390×844: tapping the fitting selects, the top bar spends once at each tier, and details remain separate',async()=>{
  const h=await setup(390,844),{s,v,draw,find}=h;
  const camp=()=>s.match!.battle.camps.find(c=>c.owner==='P')!;
  const tap=(id:string)=>{const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;v.down(17,x,y);draw();v.up(17,x,y);draw();};
  for(const [tier,threshold,cost] of [[1,30,10],[2,70,25]] as const){
    camp().garrison=threshold-1;draw();tap(`ability-${camp().id}`);assert.ok(!v.regions.some(r=>r.id==='upgrade'));
    camp().garrison=threshold;draw();const details=find('open-camp-details'),upgrade=find('upgrade');
    assert.equal(upgrade.label,`升级 -${cost} 兵`);assert.ok(upgrade.x>=details.x+details.w&&upgrade.h>=44&&upgrade.x+upgrade.w<390);
    const fitting=find(`ability-${camp().id}`),badge=find(`upgrade-camp-${camp().id}`);
    assert.ok((fitting.x+fitting.w<=badge.x||fitting.y+fitting.h<=badge.y)&&fitting.x>=0&&fitting.x+fitting.w<=390);
    const edge=fitting.x+.1,cy=fitting.y+fitting.h/2;
    v.down(19,edge,cy);v.up(19,edge,cy);await idle(s);assert.equal(camp().tier,tier);
    const stale=upgrade.run;tap('open-camp-details');stale();await idle(s);assert.equal(camp().tier,tier);
    tap('close-camp');tap(`ability-${camp().id}`);assert.equal(camp().tier,tier);
    tap('upgrade');await idle(s);draw();assert.equal(camp().tier,tier+1);assert.equal(camp().garrison,threshold-cost);
  }
  tap(`ability-${camp().id}`);assert.ok(!v.regions.some(r=>r.id==='upgrade'));
});
test('v1.8 card tracks active recruitment to its extended cap, exhausted budget and suppression',async()=>{
  const h=await setup(390,844),{s,d,open,draw}=h,c=s.match!.battle.camps.find(c=>c.owner==='P')!;
  assert.ok(applyBattleAction(s.match!.battle,{kind:'card',cardId:'mobilize',targetId:c.id,faction:'P',sequence:1}).ok);
  assert.deepEqual(c.bonusBudget,{numerator:'18',denominator:'1'});open(c.id);
  for(const [garrison,expected] of [[20,'4.17'],[50,'3.00'],[60,'0.00']] as const){
    c.garrison=garrison;draw();assert.ok(d.texts.some(t=>t.text===`${expected} 兵/秒`));assert.ok(d.texts.some(t=>t.text===`${garrison} / 50`));
  }
  c.garrison=20;c.feintUntil=2000;draw();assert.ok(d.texts.some(t=>t.text==='0.00 兵/秒'));assert.ok(d.texts.some(t=>t.text==='压制中'));
  c.feintUntil=0;c.bonusBudget={numerator:'0',denominator:'1'};draw();assert.ok(d.texts.some(t=>t.text==='1.17 兵/秒'));
});
test('pause: in-flight count stays in the pause panel without a full-screen army entry, scrollbar stays inside panel and details survive settings round-trip',async()=>{
  const h=await setup(390,844),{s,v,d,find,draw}=h,b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;
  const rects:{x:number;y:number;w:number;h:number;fill:unknown}[]=[];
  const origFillRect=d.ctx.fillRect.bind(d.ctx);
  d.ctx.fillRect=((x:number,y:number,w:number,height:number)=>{rects.push({x,y,w,h:height,fill:d.ctx.fillStyle});origFillRect(x,y,w,height);}) as typeof d.ctx.fillRect;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:c.id,targetId:neighbors(b,c.id)[0]!,faction:'P',sequence:1}).ok);
  await s.pause();draw();find('pause-details').run();v.wheel(10000);rects.length=0;draw();const before=JSON.stringify(s.match!.battle);
  assert.ok(d.texts.some(t=>t.text==='在途行军 1 队'));assert.ok(!v.regions.some(r=>r.id.startsWith('army-')));s.tick(250);assert.equal(JSON.stringify(s.match!.battle),before);assert.ok(find('resume'));
  const pw=Math.min(296,390-32),panelRight=(390-pw)/2+pw;
  const scrollbars=rects.filter(r=>r.w===2&&r.h>=24&&r.fill==='#C1A16E99');
  for(const bar of scrollbars)assert.ok(bar.x+bar.w<panelRight,`scrollbar x=${bar.x} must stay inside pause panel right=${panelRight}`);
  find('pause-settings').run();draw();assert.equal(s.page,'settings');
  find('back').run();draw();assert.equal(s.page,'pause');
  assert.ok(d.texts.some(t=>t.text==='在途行军 1 队'),'returning from settings keeps battle intel expanded');
});
