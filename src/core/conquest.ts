import {parseCampaign,scoreOf} from './campaign.ts';
import {knownWins} from './cosmetics.ts';
import {isPreset,TEMPLATE_MAPS,TOPOLOGY_NAMES} from './topology.ts';
import {betterScore,type WeekBest} from './weekly-honors.ts';
import type {Profile} from './progress.ts';
import type {MapId,TopologyTemplate} from './types.ts';

export const MAIN_ROUTE=['radial','pass','poisson'] as const;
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
  if(route.inherited===3||route.best.pass?.won)return 3;
  return route.inherited===2||(route.best.radial?.rank??Infinity)<=2?2:1;
}

export function lockReason(p:Profile,template:TopologyTemplate):string|null{
  if(MAIN_ROUTE.indexOf(template)<openStages(p))return null;
  if(template==='radial')return '通关新兵演武第 1 课';
  return template==='pass'?`${TOPOLOGY_NAMES.radial}派兵进前二`:`${TOPOLOGY_NAMES.pass}派兵独胜`;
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

export function recordConquest(p:Profile):'pass'|'poisson'|undefined{
  const m=p.activeMatch,b=m?.battle;
  if(!m?.rankedCommitment||m.modeId!=='arena-four'||m.challengeCode||!b?.result||!b.hasPlayerDispatch||
    b.dailyAffix||b.topology&&!isPreset(b.topology))return;
  const key=fixedTemplate(b.mapId),score=scoreOf(b.result);
  if(!key||!score||lockReason(p,key))return;
  const before=openStages(p),best=p.conquest!.best;
  if(betterScore(score,best[key],true))best[key]=score;
  if(openStages(p)>before)return before===1?'pass':'poisson';
}
