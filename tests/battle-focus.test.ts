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
    const x=board.x+camp.x*board.k,y=board.y+camp.y*board.k-12;v.down(1,x,y);v.up(1,x,y);draw();v.regions.find(r=>r.id==='open-camp-details')?.run();draw();};
  return {s,v,d,data,draw,find,open,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const [width,height]of [[280,508],[320,568],[375,812],[390,844],[430,932]])test(`edge summary ${width} stays live and lets the next drag through`,async()=>{
  const {s,v,d,open,draw}=await setup(width,height),b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;
  c.garrison=30;const before=structuredClone(b);open(c.id);
  assert.equal(v.aiming,false);assert.deepEqual(b,before);
  assert.ok(d.texts.some(t=>t.text==='产速'));assert.ok(!v.regions.some(r=>r.id==='close-camp'));
  const target=b.camps.find(z=>neighbors(b,c.id).includes(z.id))!;
  const p=(v as any).point(c),q=(v as any).point(target);
  v.down(1,p.x,p.y);v.move(1,q.x,q.y);draw();
  assert.equal(v.selected,null);v.up(1,q.x,q.y);await idle(s);
  assert.equal(s.match!.battle.armies[0]?.targetId,target.id);
});
test('details retain an upgrade action only while eligible, failed writes leave the city intact',async()=>{
  const {s,v,draw,open,find,fail,data}=await setup(),c=s.match!.battle.camps.find(c=>c.owner==='P')!;
  c.garrison=29;open(c.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));
  c.garrison++;draw();const r=find('upgrade');assert.equal(r.h,44);
  const before=structuredClone(s.match),bytes=[...data];fail();r.run();await idle(s);
  before!.battle.status=`paused`;assert.deepEqual(s.match,before);assert.deepEqual([...data],bytes);
  c.owner='E1';draw();assert.ok(!v.regions.some(r=>r.id==='upgrade'));
});

test('v1.8 card tracks active recruitment to its extended cap, exhausted budget and suppression',async()=>{
  const h=await setup(390,844),{s,d,open,draw}=h,c=s.match!.battle.camps.find(c=>c.owner==='P')!;
  assert.ok(applyBattleAction(s.match!.battle,{kind:'card',cardId:'mobilize',targetId:c.id,faction:'P',sequence:1}).ok);
  assert.deepEqual(c.bonusBudget,{numerator:'18',denominator:'1'});open(c.id);
  for(const [garrison,expected] of [[20,'4.17'],[50,'3.00'],[60,'0.00']] as const){
    c.garrison=garrison;draw();assert.ok(d.texts.some(t=>t.text===`${expected} 兵/秒`));assert.ok(d.texts.some(t=>t.text===`${garrison} / 50`));
  }
  c.garrison=20;c.feintUntil=2000;draw();assert.ok(d.texts.some(t=>t.text==='0.00 兵/秒'));assert.ok(d.texts.some(t=>t.text.includes('压制中')));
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
