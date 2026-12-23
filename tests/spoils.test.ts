import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { validateProfile } from '../src/app/validation.ts';
import { FEINT, SUPPLY_CAP } from '../src/core/config.ts';
import { DAILY_BUFF_IDS, MAX_DAILY_BUFF_STACKS } from '../src/core/daily-buffs.ts';
import { generateRewards } from '../src/core/progress.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';

async function victory(width:number,height:number,top:number,bottom:number,quiet=false){
  const data=new Map<string,string>();
  const session=new GameSession({
    storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1800000000000,random:()=>.2,notify(){},events(){},
  });
  await session.load();await loadPaintedFixture();
  const p=session.profile!,id=p.generation+'-1';
  p.nextMatchSequence=2;p.wonBefore=true;p.careerWins=1;p.settings.reducedMotion=quiet;
  p.latestResult={matchId:id,sides:4,cities:12,won:true,firstWin:true,atMs:138000,claimed:null,stats:{camps:12,troops:1200}};
  p.choice={id,options:[{cardId:'supply',kind:'charges',charges:3},{cardId:'feint',kind:'charges',charges:2},{buffId:'prod',kind:'daily'}]};
  session.page='result';validateProfile(p);
  const d=canvasRecorder(),v=new GameView(d.ctx,session);
  v.viewport={width,height,top,bottom};
  const draw=(now:number)=>{
    d.texts.length=0;v.draw(now);assert.equal(d.depth(),0);
    for(const [i,r] of v.regions.entries()){
      assert.ok(r.x>=0&&r.y>=top&&r.x+r.w<=width&&r.y+r.h<=height-bottom,`${r.id} outside safe area`);
      assert.ok(r.w>=44&&r.h>=44);
      for(const other of v.regions.slice(i+1)){
        assert.ok(r.x+r.w<=other.x||other.x+other.w<=r.x||r.y+r.h<=other.y||other.y+other.h<=r.y,`${r.id} overlaps ${other.id}`);
      }
    }
    for(const r of v.regions.filter(r=>r.id.startsWith('claim-'))){
      const lines=d.texts.filter(t=>t.y>r.y&&t.y<r.y+r.h);
      assert.ok(r.w>=width*.8&&r.w>r.h);
      for(const line of lines){
        assert.ok(line.left>=r.x&&line.right<=r.x+r.w,line.text+' outside order');
        for(const other of lines)if(line!==other&&Math.abs(line.y-other.y)<(line.size+other.size)/2){
          assert.ok(line.right<=other.left||other.right<=line.left,`${line.text} overlaps ${other.text}`);
        }
      }
    }
    return d.texts.map(t=>t.text);
  };
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return r;};
  const tap=(id:string)=>{
    const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);
  };
  return {v,session,draw,find,tap};
}

for(const [width,height,top,bottom] of [[280,394,0,0],[280,508,44,28],[320,568,16,12],[390,844,47,34],[430,932,59,34],[280,844,47,34]] as const){
  test(`${width}×${height} reward selection enlarges within its own lane and keeps both actions separate`,async()=>{
    const {v,session,draw,find,tap}=await victory(width,height,top,bottom);
    draw(0);assert.deepEqual(v.regions,[]);
    draw(210);assert.deepEqual(v.regions.map(r=>r.id),['claim-supply']);
    const labels=draw(750);
    for(const part of ['次卡','日卡','休养生息','次日零点重置',`敌城停产 ${FEINT.durationMs/1000} 秒`,`最多 ${SUPPLY_CAP} 兵`])
      assert.ok(labels.some(label=>label.includes(part)),part);
    assert.equal(v.regions.length,3);
    const original=find('claim-supply').w;
    tap('claim-supply');draw(750);
    assert.ok(find('claim-supply').w>original);
    const first=find('continue');
    draw(844);assert.ok(find('continue').w>first.w);draw(1040);
    tap('claim-feint');draw(1050);
    assert.equal(find('claim-supply').pressed,false);assert.equal(find('claim-feint').pressed,true);
    assert.ok(find('claim-feint').w>original);
    first.run();assert.equal(session.busy,0);assert.ok(session.profile!.choice);
    tap('claim-prod');draw(1130);assert.ok(find('claim-prod').w>original);
    assert.equal(find('continue').label,'领取并再战');
    assert.deepEqual(session.available,['feint']);
  });
}

test('the first victory only advertises a day card when it can actually be picked',async()=>{
  const {session,draw}=await victory(390,844,47,34,true);
  const labels=draw(0);
  assert.ok(labels.includes('首次获胜 · 日卡可选'));
  assert.equal(labels.filter(t=>t==='次卡').length,2);
  assert.ok(labels.includes('3')&&!labels.some(t=>/\d+\s*局/.test(t))&&!labels.includes('点选一张策略卡'));
  const full=Object.fromEntries(DAILY_BUFF_IDS.map(id=>[id,MAX_DAILY_BUFF_STACKS]));
  session.profile!.choice!.options=generateRewards(true,0,()=>.5,undefined,full);
  const capped=draw(20);
  assert.equal(capped.filter(t=>t==='次卡').length,3);
  assert.doesNotMatch(capped.join(''),/日卡|首胜|首次获胜/);
  assert.ok(capped.some(t=>t.includes('12 城')));
});

test('quiet rewards are immediately interactive, never move, and a drag cannot spend a choice',async()=>{
  const {v,session,draw,find,tap}=await victory(390,844,47,34,true);
  draw(0);assert.equal(v.regions.length,3);
  const card=find('claim-supply');
  v.down(1,card.x+15,card.y+18);v.up(1,card.x+15,card.y+40);draw(10);
  assert.equal(v.regions.length,3);
  tap('claim-feint');draw(12);
  const bounds=()=>v.regions.map(({x,y,w,h})=>[x,y,w,h]);
  const selected=bounds();draw(540);assert.deepEqual(bounds(),selected);
  assert.ok(await session.claim('feint'));draw(610);
  assert.deepEqual(v.regions.map(r=>r.id),['continue','result-home']);
  assert.equal(find('continue').label,'再战一局');
});
