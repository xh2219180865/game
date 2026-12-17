import {newBattleReview} from '../src/core/battle-review.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {ALL_ACTIVE_IDS} from '../src/core/tactics.ts';
import {PASSIVE_IDS} from '../src/core/progress.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameView } from '../src/render/game.ts';
import { GameSession } from '../src/app/session.ts';
import { freshProfile, CARD_IDS, CARDS, settleMatch } from '../src/core/progress.ts';
import { createBattle, applyBattleAction, advanceBattle } from '../src/core/battle.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';

const NOW=Date.parse('2026-09-12T12:00:00+08:00');
test.before(async()=>{
  await loadArt(()=>{
    const image={width:1536,height:1024,onload:null,onerror:null} as unknown as ArtImage;
    Object.defineProperty(image,'src',{set(){queueMicrotask(()=>image.onload?.(new Event('load')));}});return image;
  });
});

function harness(width:number,height:number){
  let writes=0,frame=0;
  const d=canvasRecorder(),labels=d.texts,ctx=d.ctx;
  const session=new GameSession({storage:{async read(){return null;},async write(){writes++;},async remove(){writes++;}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  const p=session.profile=freshProfile(NOW,`scheme-a-pages-${width}`);
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];p.rankPoints=108;p.highestRankPoints=150;
  p.passiveLevels={farming:4,logistics:5,fortification:6};
  const view=new GameView(ctx,session);view.viewport={width,height,top:16,bottom:12};
  const draw=()=>{labels.length=0;view.draw(++frame*200);};
  const controls=()=>{for(const r of view.regions){assert.ok(r.w>=44&&r.h>=44,`${r.id} has ${r.w}×${r.h} touch area`);assert.ok(r.y>=16&&r.y+r.h<=height-12,`${r.id} leaves safe bounds`);}};
  const seek=(id:string)=>{
    view.wheel(-10000);draw();
    for(let i=0;i<200;i++){
      controls();const found=view.regions.find(r=>r.id===id);if(found)return found;
      view.wheel(13);draw();
    }
    assert.fail(`${id} is not reachable at ${width}×${height}`);
  };
  const scan=(contentBottom=height-12)=>{
    const seen=new Set<string>();view.wheel(-10000);draw();
    for(let i=0;i<200;i++){
      controls();for(const l of labels)if(l.visible&&l.y>=16&&l.y<=contentBottom)seen.add(l.text);
      view.wheel(13);draw();
    }
    return [...seen].join('');
  };
  return {session,view,labels,draw,seek,scan,controls,writes:()=>writes};
}

for(const [width,height] of [[320,568],[375,812],[430,932]] as const){
  test(`scheme A merit ${width}: compact progress and equipment share one read-only profile`,()=>{
    const h=harness(width,height),{session,view,draw,seek,scan}=h;session.page='ranks';draw();
    const before=JSON.stringify(session.profile);assert.ok(h.labels.some(l=>l.text==='军功 108'));
    assert.ok(!h.labels.some(l=>/独占鳌头|派兵独胜|战斗满|第四不扣分/.test(l.text)));
    const full=scan();assert.match(full,/历史最高.*本周独胜.*当前外观/);
    assert.doesNotMatch(full,/军衔路线|周战绩纪念/);
    seek('profile-appearance').run();assert.match(scan(),/主帅名帖/);
    seek('appearance-banner').run();assert.match(scan(),/行军战旗/);assert.ok(seek('banner-plain').h>=44);
    seek('appearance-skin').run();assert.match(scan(),/军阵外观/);assert.ok(seek('skin-iron').h>=44);
    assert.equal(JSON.stringify(session.profile),before);assert.equal(h.writes(),0);assert.equal(session.page,'ranks');assert.ok(view.regions.some(r=>r.id==='back'));
  });

  test(`scheme A strategies ${width}: nine compact effects, one-tap return and stale close protection`,()=>{
    const h=harness(width,height),{session,view,draw,seek,scan}=h;session.page='library';draw();
    const before=JSON.stringify(session.profile);
    for(const id of [...ALL_ACTIVE_IDS,...PASSIVE_IDS]){
      seek(`library-${id}`).run();draw();assert.ok(!view.regions.some(r=>r.id==='card-rules'));
      assert.ok(h.labels.some(l=>l.text===CARDS[id].name));
      const close=seek('card-sheet-close');close.run();draw();assert.equal(session.page,'library');
      seek(`library-${id}`).run();draw();close.run();assert.ok(view.regions.some(r=>r.id==='card-surface'),'old close cannot dismiss a later card');
      seek('card-sheet-close').run();draw();
    }
    assert.equal(JSON.stringify(session.profile),before);assert.equal(h.writes(),0);
  });

  for(const won of [true,false])test(`scheme A result ${width}: ${won?'qualified victory':'defeat'} uses authoritative settlement and discloses read-only war report`,()=>{
    const h=harness(width,height),{session,draw,seek,scan}=h,p=session.profile!;
    const battle=createBattle('A01',{id:`scheme-a-result-${width}-${won}`,firstDragCompleted:true});
    p.activeMatch={battle,modeId:'arena-four',review:newBattleReview(battle),rankedCommitment:true,realStartedAt:NOW,startWeekId:p.weekId};
    assert.ok(applyBattleAction(battle,{kind:'dispatch',faction:'P',sequence:1,sourceId:'A01-P1',targetId:'A01-N2'}).ok);
    // Controlled ownership and a one-millisecond deadline feed the real terminal rule and normal economy settlement.
    for(const camp of battle.camps)camp.owner=won?'P':'E1';battle.deadlineMs=1;
    const events=advanceBattle(battle,1);assert.ok(events.some(e=>e.type==='result'));assert.equal(battle.status,'finished');
    const result=settleMatch(p,battle.id,NOW,'natural',()=>.3);assert.equal(result.qualified,won);session.page='result';draw();h.view.draw(100000);
    const before=JSON.stringify(session.profile),delta=`军功 ${result.rankDeltaApplied>=0?'+':''}${result.rankDeltaApplied}`;
    assert.ok(h.labels.some(l=>l.text===delta));assert.equal(result.rankDeltaApplied>0,won);
    assert.equal(h.labels.some(l=>l.text==='兵法三选一'),won);assert.ok(!h.labels.some(l=>l.text==='各方战绩'));
    assert.equal(h.view.regions.some(r=>r.id==='result-rewards'),won);assert.equal(h.view.regions.some(r=>r.id==='again'),!won);
    assert.ok(!h.labels.some(l=>l.text===`结算当周 ${result.winsAfter} 胜`));
    seek('result-details').run();draw();const full=scan(height-12-128);
    assert.ok(full.includes(`结算当周 ${result.winsAfter} 胜`));
    for(const stat of result.result!.stats)assert.ok(full.includes(`${stat.camps} 城 / ${stat.troops} 兵`));
    const expanded=seek(won?'result-rewards':'result-details');
    assert.equal(expanded.label,won?'返回战报选赏':'返回战报 ‹');
    if(won){
      assert.ok(!h.view.regions.some(r=>r.id==='result-details'));
      const later=seek('result-home');assert.equal(later.w,expanded.w);assert.ok(later.y>=expanded.y+expanded.h);
    }
    expanded.run();draw();expanded.run();draw();
    assert.equal(seek('result-details').label,'战局复盘 ›');assert.ok(!scan(height-12-128).includes(`本周 ${result.winsAfter} 胜`));
    if(won){
      seek('result-rewards').run();draw();assert.equal(session.page,'result');
      assert.ok(h.labels.some(l=>l.text==='兵法三选一'));
      assert.ok(!h.view.regions.some(r=>r.id==='claim'));
      const id=session.profile!.choice!.candidateIds[0]!;
      seek('choice-'+id).run();draw();
      assert.match(seek('claim').label,/^领.+回首页$/);
      assert.ok(!h.view.regions.some(r=>r.id==='result-atlas'));assert.ok(seek('again').h>=44&&seek('again').w===width-40);
    }
    assert.equal(JSON.stringify(session.profile),before);assert.equal(h.writes(),0,'viewing results must never settle or grant twice');
  });
}
