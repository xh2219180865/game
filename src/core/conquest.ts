import {parseCampaign,scoreOf} from './campaign.ts';
import {knownWins} from './cosmetics.ts';
import {isPreset,RANDOM_TEMPLATES,TEMPLATE_MAPS,TOPOLOGY_NAMES} from './topology.ts';
import {betterScore,type WeekBest} from './weekly-honors.ts';
import type {Profile,Settlement} from './progress.ts';
import type {MapId,TopologyTemplate} from './types.ts';

export const MAIN_ROUTE=[...RANDOM_TEMPLATES,'guandu','chibi','hulao'] as const;
export interface Conquest {
  /** Access carried over once from saves without per-map records. Never counts as a win. */
  inherited:1|2|3;
  best:Partial<Record<TopologyTemplate,WeekBest>>;
}

export function fixedTemplate(id:MapId){
  return MAIN_ROUTE.find(key=>TEMPLATE_MAPS[key]===id);
}

export function openStages(p:Profile):number{
  if(!p.tutorialFirstWins.includes('L01'))return 0;
  const route=p.conquest;
  if(!route)return 1;
  if(route.inherited===3||route.best.pass?.won){
    let opened=3;
    while(opened<MAIN_ROUTE.length&&route.best[MAIN_ROUTE[opened-1]!]?.won)opened++;
    return opened;
  }
  return route.inherited===2||(route.best.radial?.rank??Infinity)<=2?2:1;
}

export const STAGE_GOALS={radial:'派兵进前二',pass:'派兵独胜',poisson:'派兵独胜',guandu:'派兵独胜',chibi:'派兵独胜',hulao:'派兵独胜'} as const;
export function conquestProgress(p:Profile){
  const missing=MAIN_ROUTE.filter(key=>!p.conquest?.best[key]?.won);
  const last=MAIN_ROUTE[MAIN_ROUTE.length-1]!;
  const finished=!!p.conquest?.best[last]?.won;
  const recommended=finished?missing[0]??last:MAIN_ROUTE[Math.max(0,openStages(p)-1)]!;
  return {recommended,finished,cleared:MAIN_ROUTE.length-missing.length,complete:!missing.length};
}

// A random map can share the fixed map's ID. Inspect the settled topology, not the current selection.
export function reportStage(record:Settlement){
  if(record.modeId!=='arena-four'||record.settlementKind!=='natural'||record.daily||record.challengeCode)return;
  const spec=parseCampaign(record.campaignCode)?.topology;
  if(spec&&isPreset(spec)&&TEMPLATE_MAPS[spec.template]===record.mapId)return spec.template;
}

export function stageDestination(p:Profile,stage:TopologyTemplate,record:Settlement){
  if(record.openedStage)return record.openedStage;
  const progress=conquestProgress(p);
  if(record.result?.independentWinner==='P'&&progress.finished){
    if(progress.complete)return null;
    if(stage===MAIN_ROUTE[MAIN_ROUTE.length-1])return progress.recommended;
  }
  return stage;
}
export function lockReason(p:Profile,template:TopologyTemplate):string|null{
  const index=MAIN_ROUTE.indexOf(template);
  if(index<openStages(p))return null;
  const previous=MAIN_ROUTE[index-1];
  return previous?TOPOLOGY_NAMES[previous]+STAGE_GOALS[previous]:'通关新兵演武第 1 课';
}

export function restoreConquest(p:Profile):boolean{
  if(p.conquest)return false;
  const wins=knownWins(p),merit=p.highestRankPoints;
  const route:Conquest={inherited:wins>=2||merit>=60?3:wins>0||merit>0?2:1,best:{}};
  function keepAccess(key:TopologyTemplate){
    if(key==='poisson')route.inherited=3;
    if(key==='pass'&&route.inherited===1)route.inherited=2;
  }
  const active=p.activeMatch,spec=active?.battle.topology;
  if(active&&!active.challengeCode&&!active.battle.dailyAffix&&spec&&isPreset(spec))keepAccess(spec.template);
  // Only a saved preset code can distinguish an old fixed result from a random one.
  const r=p.latestResult,code=parseCampaign(r?.campaignCode);
  if(r?.modeId==='arena-four'&&r.settlementKind==='natural'&&r.playerDispatched&&!r.daily&&!r.challengeCode&&
    code?.score&&isPreset(code.topology)){
    const key=code.topology.template;
    route.best[key]=code.score;
    keepAccess(key);
  }
  p.conquest=route;
  return true;
}

export function recordConquest(p:Profile):Exclude<TopologyTemplate,'radial'>|undefined{
  const m=p.activeMatch,b=m?.battle;
  if(!m?.rankedCommitment||m.modeId!=='arena-four'||m.challengeCode||!b?.result||!b.hasPlayerDispatch||
    b.dailyAffix||b.topology&&!isPreset(b.topology))return;
  const key=fixedTemplate(b.mapId),score=scoreOf(b.result);
  if(!key||!score||lockReason(p,key))return;
  const before=openStages(p),best=p.conquest!.best;
  if(betterScore(score,best[key],true))best[key]=score;
  const next=MAIN_ROUTE[before];
  if(next!=='radial'&&openStages(p)>before)return next;
}
