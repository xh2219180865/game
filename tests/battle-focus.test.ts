import {loadFourSideProfile} from './four-side-fixture.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {applyBattleAction} from '../src/core/battle.ts';
import {neighbors} from '../src/core/maps.ts';

async function setup(width=375,height=812){
  const data=new Map<string,string>();let fail=false;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('storage unavailable');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796356800000,random:()=>.694,notify(){},events(){}});
  await loadFourSideProfile(s);for(const id of BASE_ACTIVE_IDS)s.profile!.strategies[id].charges=10;assert.ok(await s.startFormal());
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:28};
  let now=100;
  const draw=()=>{d.texts.length=0;v.draw(now);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);return r;};
  const open=(id:string)=>{draw();const camp=s.match!.battle.camps.find(c=>c.id===id)!;const board=(v as unknown as {board:{x:number;y:number;k:number}}).board;
    const x=board.x+camp.x*board.k,y=board.y+camp.y*board.k-12;v.down(1,x,y);now+=350;draw();v.up(1,x,y);draw();};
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
  c.garrison=24;open(c.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));
  c.garrison++;draw();const r=find('upgrade');assert.equal(r.h,44);
  const before=structuredClone(s.match),bytes=[...data];fail();r.run();await idle(s);
  before!.battle.status=`paused`;assert.deepEqual(s.match,before);assert.deepEqual([...data],bytes);
  c.owner='E1';draw();assert.ok(!v.regions.some(r=>r.id==='upgrade'));
});

test('v1.8 card tracks active recruitment to its extended cap, exhausted budget and suppression',async()=>{
  const h=await setup(390,844),{s,d,open,draw}=h,c=s.match!.battle.camps.find(c=>c.owner==='P')!;
  assert.ok(applyBattleAction(s.match!.battle,{kind:'card',cardId:'mobilize',targetId:c.id,faction:'P',sequence:1}).ok);
  assert.deepEqual(c.bonusBudget,{numerator:'15',denominator:'1'});open(c.id);
  for(const [garrison,expected] of [[20,'4.17'],[50,'3.00'],[60,'0.00']] as const){
    c.garrison=garrison;draw();assert.ok(d.texts.some(t=>t.text===`${expected} 兵/秒`));assert.ok(d.texts.some(t=>t.text===`${garrison} / 50`));
  }
  c.garrison=20;c.feintUntil=2000;draw();assert.ok(d.texts.some(t=>t.text==='0.00 兵/秒'));assert.ok(d.texts.some(t=>t.text.includes('压制中')));
  c.feintUntil=0;c.bonusBudget={numerator:'0',denominator:'1'};draw();assert.ok(d.texts.some(t=>t.text==='1.17 兵/秒'));
});
