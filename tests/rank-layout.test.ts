import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { freshProfile } from '../src/core/progress.ts';
import { canvasRecorder } from './canvas-recorder.ts';

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`commander profile ${width}: exact data, separated rows, bounded long values and reachable equipment`,()=>{
  for(const mode of ['new','weekly','boundary'] as const){
    const d=canvasRecorder(),now=Date.now();let writes=0;
    const s=new GameSession({storage:{async read(){return null;},async write(){writes++;},async remove(){writes++;}},now:()=>now,random:()=>.3,notify:()=>{},events:()=>{}});
    s.profile=freshProfile(now,'rank-layout');s.page='ranks';s.returnPage='home';
    if(mode!=='new'){
      s.profile.rankPoints=mode==='boundary'?Number.MAX_SAFE_INTEGER-30:485;s.profile.highestRankPoints=mode==='boundary'?Number.MAX_SAFE_INTEGER:1095;
      const n=mode==='boundary'?Number.MAX_SAFE_INTEGER:12;
      s.profile.weeklyRecord={archivedWeeks:n,totalWins:n,bestWins:n,lastWeekId:'2026-11-23',lastWeekWins:n};
    }
    const before=JSON.stringify(s.profile),v=new GameView(d.ctx,s);v.viewport={width:width!,height:height!,top:60,bottom:34};
    const render=()=>{
      d.texts.length=0;v.draw(0);
      const body=d.texts.filter(t=>t.visible&&t.y>126&&t.y<height!-34);
      for(const text of body)assert.ok(text.left>=15&&text.right<=width!-15,`${mode}: ${text.text} clips sideways`);
      for(let i=0;i<body.length;i++)for(const other of body.slice(i+1)){
        const a=body[i]!;assert.ok(Math.abs(a.y-other.y)>=(a.size+other.size)/2-1||a.right<=other.left||other.right<=a.left,`${mode}: ${a.text} overlaps ${other.text}`);
      }
      assert.equal(d.depth(),0);assert.equal(JSON.stringify(s.profile),before);assert.equal(writes,0);
      return d.texts.map(t=>t.text).join('');
    };
    const text=render();assert.ok(text.includes(String(s.profile.rankPoints)));assert.ok(text.includes(String(s.profile.highestRankPoints)));
    assert.match(text,/历史最高.*累计独胜.*本周独胜/);
    assert.doesNotMatch(text,/周战绩纪念|2026-11-23|军衔路线/);
    const seen=new Set<string>();
    for(let i=0;i<50;i++){render();for(const r of v.regions)seen.add(r.id);v.wheel(28);}
    for(const id of ['banner-plain','skin-iron','back'])assert.ok(seen.has(id));
    assert.ok(!seen.has('rank-rules'));
    assert.ok(!render().includes('军衔为游戏化设计'));assert.equal(writes,0);assert.equal(JSON.stringify(s.profile),before);
  }
});
