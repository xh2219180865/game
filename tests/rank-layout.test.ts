import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { freshProfile, rankName } from '../src/core/progress.ts';
import { canvasRecorder } from './canvas-recorder.ts';

for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`rank ledger ${width}: exact data, separated rows, bounded long values and reachable expanded rules`,()=>{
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
    assert.ok(text.includes(rankName(s.profile.highestRankPoints).replaceAll(' ',''))||text.includes(rankName(s.profile.highestRankPoints)));
    if(mode==='new')assert.ok(!text.includes('周战绩纪念'));
    else for(const label of ['周战绩纪念','2026-11-23','上周胜场','已归档','冠军累计','最佳单周'])assert.ok(text.includes(label));
    // Scroll to the actual action; expansion and collapse are presentation-only.
    v.wheel(10000);render();const open=v.regions.find(r=>r.id==='rank-rules')!;assert.ok(open);open.run();render();
    const seen=new Set<string>();for(let step=0;step<14;step++){render();for(const t of d.texts)if(t.visible&&t.y>126&&t.y<height!-34)seen.add(t.text);v.wheel(90);}
    assert.ok([...seen].join('').includes('大将军'));assert.ok([...seen].join('').includes('旧局仍按开局时约定计分。'));
    v.wheel(-10000);render();
    for(let i=0;i<25&&!v.regions.some(r=>r.id==='rank-rules');i++){v.wheel(50);render();}
    const close=v.regions.find(r=>r.id==='rank-rules')!;assert.ok(close);close.run();
    assert.ok(!render().includes('军衔为游戏化设计'));assert.equal(writes,0);assert.equal(JSON.stringify(s.profile),before);
  }
});
