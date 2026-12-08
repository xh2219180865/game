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
  await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['mobilize','supply','farming'];assert.ok(await s.startFormal());
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:28};
  const draw=()=>{d.texts.length=0;v.draw(100);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id}`);return r;};
  const open=(id:string)=>{draw();const camp=s.match!.battle.camps.find(c=>c.id===id)!;const board=(v as unknown as {board:{x:number;y:number;k:number}}).board;
    const x=board.x+camp.x*board.k,y=board.y+camp.y*board.k-12;v.down(1,x,y);v.up(1,x,y);draw();find('open-camp-details').run();draw();};
  return {s,v,d,data,draw,find,open,fail:()=>{fail=true;}};
}
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]] as const)test(`camp card ${width}: real tap opens one bounded overlay, keeps battle live and rejects click-through`,async()=>{
  const h=await setup(width,height),{s,v,d,find,open,draw}=h,b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;c.garrison=30;
  const before=JSON.stringify(b);open(c.id);assert.equal(s.page,'battle');assert.equal(b.status,'running');assert.equal(JSON.stringify(b),before);
  const surface=find('camp-detail-surface');assert.ok(surface.w<=320&&surface.h<=300);assert.ok(surface.y>=44&&surface.y+surface.h<=height-28);
  assert.ok(!v.regions.some(r=>['back','camp-details','army-list'].includes(r.id)));assert.equal(v.regions.filter(r=>r.id==='close-camp').length,1);
  for(const prefix of ['产兵','驻军','来兵','升级门槛']){const t=d.texts.find(t=>t.text.startsWith(prefix));assert.ok(t?.visible,prefix);assert.ok(t.left>=surface.x&&t.right<=surface.x+surface.w);}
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
  open(target.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));assert.ok(d.texts.some(t=>t.text==='来兵：友军 0 · 敌军 15'));
  h.find('close-camp').run();c.tier=3;open(c.id);assert.ok(!v.regions.some(r=>r.id==='upgrade'));assert.ok(d.texts.some(t=>t.text==='已达最高等级'));
  v.selected='missing';draw();assert.ok(!v.regions.some(r=>r.id==='camp-detail-surface'));
});
test('pause: in-flight count stays in the pause panel without a full-screen army entry',async()=>{
  const h=await setup(),{s,v,d,find,draw}=h,b=s.match!.battle,c=b.camps.find(c=>c.owner==='P')!;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:c.id,targetId:neighbors(b,c.id)[0]!,faction:'P',sequence:1}).ok);
  await s.pause();draw();find('pause-details').run();v.wheel(10000);draw();const before=JSON.stringify(s.match!.battle);
  assert.ok(d.texts.some(t=>t.text==='在途行军 1 队'));assert.ok(!v.regions.some(r=>r.id.startsWith('army-')));s.tick(250);assert.equal(JSON.stringify(s.match!.battle),before);assert.ok(find('resume'));
});
