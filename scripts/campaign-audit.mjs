// CP-06. Only the main group represents the default start and default deck.
// All simulations run in memory. A campaign code alone carries neither the
// chosen player deck nor the ownership swap used in the spawn probes.
import assert from 'node:assert/strict';
import {chooseAiAction} from '../src/core/ai.ts';
import {AI_DIFFICULTIES} from '../src/core/ai-config.ts';
import {CURRENT_RULES} from '../src/core/config.ts';
import {MAIN_ROUTE} from '../src/core/conquest.ts';
import {SELECTABLE_ACTIVE_IDS,STRATEGY_PRESETS} from '../src/core/tactics.ts';
import {maneuverOrder} from './counterplay-audit.mjs';
import {matrix,runCase} from './map-audit.mjs';

export function campaignCases(){
  const cases=[];
  for(const spec of matrix(AI_DIFFICULTIES)){
    if(spec.home!=='P1'){
      if(spec.template==='hulao')cases.push({...spec,group:'swap'});
      continue;
    }
    cases.push({...spec,group:'main'});
    if(spec.template==='radial')cases.push({...spec,group:'tempo',interval:1500});
    if(spec.route==='bridge'||spec.route==='cavalry'&&spec.template==='poisson'){
      const deck=STRATEGY_PRESETS[spec.route==='bridge'?2:1].cards;
      cases.push({...spec,group:'preset',deck},{...spec,group:'withheld',deck});
    }
  }
  // One matched negative control per map and difficulty. Stop after the
  // scripted opening, even if it already captured the forward objective.
  for(const template of MAIN_ROUTE)for(const difficulty of AI_DIFFICULTIES){
    const first=cases.find(s=>s.group==='main'&&s.template===template&&s.difficulty===difficulty);
    assert.ok(first);
    cases.push({...first,group:'stop'});
    if(template==='hulao')cases.push({...first,group:'stopNoFire'});
  }
  return cases;
}

export function simulate(spec){
  const policy=spec.group==='stop'||spec.group==='stopNoFire'?()=>null:
    spec.group==='preset'?(b,id)=>maneuverOrder(b)??chooseAiAction(b,id):chooseAiAction;
  const row=runCase(spec,spec.interval,spec.group==='stopNoFire'?'none':'goal',policy);
  assert.deepEqual(row.rejected,[],JSON.stringify(spec));
  assert.equal(row.firstCapture,row.first);
  return row;
}

export function summarize(rows){
  const main=rows.filter(r=>r.group==='main');
  const choices=rows.filter(r=>r.group==='main'||r.group==='preset');
  const usage=SELECTABLE_ACTIVE_IDS.map(card=>{
    const equipped=choices.filter(r=>Object.hasOwn(r.casts,card));
    return {card,equipped:equipped.length,played:equipped.filter(r=>r.casts[card]>0).length,
      casts:equipped.reduce((n,r)=>n+r.casts[card],0)};
  });
  const difficulties=AI_DIFFICULTIES.map(difficulty=>{
    const games=main.filter(r=>r.difficulty===difficulty);
    return {difficulty,games:games.length,wins:games.filter(r=>r.won).length,
      deadlines:games.filter(r=>r.reason==='deadline').length,
      goals:MAIN_ROUTE.map(template=>{
        const pair=games.filter(r=>r.template===template);
        assert.equal(pair.length,2);
        const passed=r=>template==='radial'?r.rank<=2:r.won;
        const controls=rows.filter(r=>r.template===template&&r.difficulty===difficulty&&
          (r.group==='stop'||r.group==='stopNoFire'));
        return {template,passed:pair.filter(passed).map(r=>r.route),
          failedControls:controls.filter(r=>!passed(r)).map(r=>r.group)};
      })};
  });
  return {games:rows.length,events:rows.reduce((n,r)=>n+r.events,0),difficulties,choices:choices.length,usage};
}

if(import.meta.main){
  const cases=campaignCases().map(simulate);
  console.log(JSON.stringify({rules:CURRENT_RULES,summary:summarize(cases),cases},null,2));
}
