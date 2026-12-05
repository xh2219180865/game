import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView} from '../src/render/game.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import {weaponOf,weaponInterval} from '../src/core/city-abilities.ts';
import {canvasRecorder} from './canvas-recorder.ts';
async function idle(s:GameSession){for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));assert.equal(s.busy,0);}
async function harness(width:number,height:number){
  const data=new Map<string,string>(),d=canvasRecorder(),shares:{title:string;code?:string}[]=[],notices:string[]=[];
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:m=>notices.push(m),events:()=>{}});
  await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];
  const v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:34};v.sharing={async copy(){return 'copied';},async share(p){shares.push(p);return 'opened';},async requestCode(){return 'broken';}};
  const draw=()=>{d.texts.length=0;v.draw(1000);};
  const code=encodeCampaign({topology:{version:3,template:'radial',seed:101},durationMs:180000,aiVersion:2,difficulty:'beginner',passives:{farming:0,logistics:0,fortification:0},score:{atMs:150000,camps:5,troops:70,rank:1,won:true}});
  s.importCampaign(code);await s.startFormal();const b=s.match!.battle;b.hasPlayerDispatch=true;b.gameMs=179999;
  b.camps.forEach((c,i)=>{c.owner=i<4?'P':(['E1','E2','E3'] as const)[(i-4)%3]!;c.garrison=i<4?5:30;const w=weaponOf(b,c);c.nextShotAtMs=w?180000+weaponInterval(w,c.tier):null;});b.factions.forEach(f=>f.nextAiAtMs=180001);s.tick(1);await idle(s);draw();
  return {s,v,d,shares,notices,draw};
}
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`highlight report ${width}: first-paint highlights, reason, safe share controls and reward navigation`,async()=>{
  const h=await harness(width!,height!);assert.equal(h.s.page,'result');assert.equal(h.s.profile!.choice!.state,'pending');
  assert.ok(h.d.texts.some(t=>t.text==='以弱胜强'&&t.visible));assert.ok(h.d.texts.some(t=>t.text.includes('夺冠原因')&&t.visible));
  const ids=['result-share','result-challenge','result-rewards','result-details','result-home'],regions=ids.map(id=>{const r=h.v.regions.find(r=>r.id===id);assert.ok(r,id);return r;});
  for(const r of regions){assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.x+r.w<=width!&&r.y+r.h<=height!-34);for(const q of regions)if(q!==r)assert.ok(r.x+r.w<=q.x||q.x+q.w<=r.x||r.y+r.h<=q.y||q.y+q.h<=r.y,`${r.id} overlaps ${q.id}`);}
  const before=JSON.stringify(h.s.profile);regions[1]!.run();await new Promise(r=>setImmediate(r));assert.equal(h.shares.length,1);assert.equal(h.shares[0]!.code,h.s.profile!.latestResult!.campaignCode);assert.equal(JSON.stringify(h.s.profile),before);h.draw();assert.ok(h.d.texts.some(t=>t.text==='已打开分享，请自行选择好友'));
  h.draw();h.v.regions.find(r=>r.id==='result-rewards')!.run();assert.equal(h.s.page,'choice');h.draw();assert.equal(h.s.profile!.choice!.state,'pending','sharing does not claim or discard rewards');
});
test('comparison includes both real metric rows and does not label a quicker defeat as a win',async()=>{
  const h=await harness(375,812),seen=new Set<string>();for(let i=0;i<18;i++){h.draw();for(const t of h.d.texts)if(t.visible)seen.add(t.text);h.v.wheel(40);}
  const text=[...seen].join('');assert.match(text,/我方：03:00/);assert.match(text,/邀约：02:30/);assert.match(text,/兵法各自携带/);assert.ok(!text.includes('战胜好友'));
});
