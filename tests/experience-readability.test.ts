import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function harness(){
  const data=new Map<string,string>();let fail=false;const d=canvasRecorder();let v:GameView;
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,value){if(fail)throw Error('injected write failure');data.set(k,value);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:e=>v.events(e),present:e=>v.present(e)});
  v=new GameView(d.ctx,s);v.viewport={width:320,height:568,top:16,bottom:28};await s.load();
  s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];
  const draw=(at=0)=>{d.texts.length=0;v.draw(at);return d.texts.map(t=>t.text).join('');};
  return {s,v,data,d,draw,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const id of ['farming','logistics','fortification'] as const)for(const fail of [false,true])test(`claimed home reads committed ${id} state; failed write=${fail}`,async()=>{
  const h=await harness(),p=h.s.profile!;
  p.choice={choiceId:'actual-claim',matchId:'display-reward',kind:'passive',grantQuantity:1,candidateIds:[id],unlockSnapshot:[...CARD_IDS],weekId:p.weekId,state:'pending',selected:null};h.s.page='result';
  if(fail)h.fail();await h.s.claim(id);const text=h.draw();
  if(fail){assert.equal(h.s.page,'recovery');assert.equal(h.s.profile!.passiveLevels[id],0);assert.ok(!text.includes('当前生效 1 层'));return;}
  assert.equal(h.s.page,'home');assert.equal(h.s.profile!.passiveLevels[id],1);assert.ok(text.includes('当前生效 1 层'));
  assert.ok(text.includes(id==='logistics'?'当前普通移速加成 +7.50%':id==='farming'?'当前产兵加成 +5.00%':'当前容量加成 +10.00%'));
  assert.ok(!text.includes('→'));const saved=[...h.data];await h.s.claim(id);assert.equal(h.s.profile!.passiveLevels[id],1);assert.deepEqual([...h.data],saved);
  await h.s.load();assert.equal(h.s.profile!.passiveLevels[id],1);
});
for(const offset of [12,16,17])test(`upgrade touch jitter boundary ${offset}px cannot dispatch or accidentally upgrade after dragging`,async()=>{
  const h=await harness();await h.s.startFormal();const b=h.s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;c.garrison=40;h.draw();
  const r=h.v.regions.find(r=>r.id===`upgrade-camp-${c.id}`)!;assert.ok(r);
  const x=r.x+r.w/2,y=r.y+r.h/2;h.v.down(1,x,y);h.v.move(1,x+offset,y);h.v.up(1,x+offset,y);await idle(h.s);
  assert.equal(c.tier,1,'old state reference is never mutated by a UI transaction');
  assert.equal(h.s.match!.battle.camps.find(v=>v.id===c.id)!.tier,offset<=16?2:1);assert.equal(h.s.match!.battle.armies.length,0);
});
for(const played of [false,true])test(`formal cue expires without moving the board, changing simulation or blocking cards, played=${played}`,async()=>{
  const h=await harness();h.s.profile!.formalCompleted=played?1:0;
  await h.s.startFormal();const b=h.s.match!.battle;
  const message=played?'先占上方弓兵营':'拖到亮起的邻城',until=played?4500:15000;
  assert.ok(h.draw().includes(message));const board=structuredClone((h.v as any).board);
  for(const at of [4499,4500,10000,14999,15000]){
    b.gameMs=at;const before=JSON.stringify(b),text=h.draw(at);assert.equal(text.includes(message),at<until);
    assert.deepEqual((h.v as any).board,board);assert.equal(JSON.stringify(b),before);
    for(const r of h.v.regions.filter(r=>r.id.startsWith('card-')))assert.ok(r.h>=44&&r.y+r.h<=568-28-17);
  }
});
