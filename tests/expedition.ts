import { checksum } from '../src/app/storage.ts';
import { validateBattle } from '../src/app/validation.ts';
import { createBattle, factionOf } from '../src/core/battle.ts';
import { BASE_ACTIVE_IDS, emptyPassives } from '../src/core/config.ts';
import { DEFAULT_MATCH_DURATION } from '../src/core/pace.ts';
import { ALL_PASSIVE_IDS, PASSIVE_IDS } from '../src/core/progress.ts';
import { PRESET_SEEDS, PRESET_TOPOLOGY, sameTopology, TEMPLATE_MAPS } from '../src/core/topology.ts';
import type { BasePassiveId, Battle } from '../src/core/types.ts';

export const stages=[
  {difficulty:'beginner',topology:{template:'radial',version:PRESET_TOPOLOGY,seed:PRESET_SEEDS.radial}},
  {difficulty:'normal',topology:{template:'pass',version:7,seed:PRESET_SEEDS.pass}},
  {difficulty:'elite',topology:{template:'poisson',version:8,seed:PRESET_SEEDS.poisson}},
] as const;

export interface Expedition {
  legs:{pick:BasePassiveId;battle:Battle}[];
  retired:boolean;
}

export function phase(run:Expedition){
  if(run.retired)return 'retired';
  const last=run.legs.at(-1);
  if(!last)return 'start';
  if(!last.battle.result)return 'battle';
  if(!last.battle.hasPlayerDispatch||last.battle.result.independentWinner!=='P')return 'lost';
  return run.legs.length===stages.length?'cleared':'upgrade';
}

export function layers(run:Expedition){
  const levels=emptyPassives();
  for(const {pick} of run.legs)levels[pick]++;
  return levels;
}

// Each selection and the corresponding battle form one checkpoint. No
// separate reward balance or weekly receipt can be replayed on reload.
export function depart(run:Expedition,index:number,pick:BasePassiveId){
  const stage=stages[index];
  if(!stage||index!==run.legs.length||!PASSIVE_IDS.includes(pick)||!['start','upgrade'].includes(phase(run)))return false;
  const passives=layers(run);
  passives[pick]++;
  const battle=createBattle(TEMPLATE_MAPS[stage.topology.template],{
    id:'expedition-'+index,topology:stage.topology,ai:{version:2,difficulty:stage.difficulty},
    pace:{version:1,durationMs:DEFAULT_MATCH_DURATION},strategyLoadout:BASE_ACTIVE_IDS,passives,
  });
  run.legs.push({pick,battle});
  return true;
}

export function retire(run:Expedition){
  if(phase(run)!=='battle'&&phase(run)!=='upgrade')return false;
  const b=run.legs.at(-1)!.battle;
  if(!b.result)b.status='paused';
  run.retired=true;
  return true;
}

export function snapshot(run:Expedition){
  const body=JSON.stringify(run);
  return checksum(body)+body;
}

export function restore(raw:string):Expedition{
  const body=raw.slice(8);
  if(checksum(body)!==raw.slice(0,8))throw Error('远征记录校验失败');
  const saved=JSON.parse(body) as Expedition;
  if(!Array.isArray(saved?.legs)||saved.legs.length>stages.length||typeof saved.retired!=='boolean')throw Error('远征记录无效');
  const run:Expedition={legs:[],retired:false};
  for(const [i,{pick,battle:b}] of saved.legs.entries()){
    validateBattle(b);
    if(!depart(run,i,pick))throw Error('远征顺序无效');
    const leg=run.legs[i]!,expected=leg.battle,player=factionOf(b,'P')!;
    if(b.id!==expected.id||!sameTopology(expected.topology!,b.topology)||b.dailyAffix||
      b.ai?.version!==2||b.ai.difficulty!==expected.ai!.difficulty||b.pace?.durationMs!==DEFAULT_MATCH_DURATION||
      !BASE_ACTIVE_IDS.every((card,j)=>player.orders!.equipped[j]===card)||
      b.factions.some(f=>ALL_PASSIVE_IDS.some(id=>f.passives[id]!==factionOf(expected,f.id)!.passives[id])))
      throw Error('远征配置无效');
    if(b.result){
      const first=b.factions.filter(f=>f.rank===1);
      if(b.result.playerRank!==player.rank||b.result.independentWinner!==(first.length===1?first[0]!.id:null))
        throw Error('远征名次无效');
    }else b.status='paused';
    leg.battle=b;
  }
  if(saved.retired&&!retire(run))throw Error('远征退出记录无效');
  return run;
}

export const slot='expedition-trial:v1';
type Store=Pick<Storage,'getItem'|'setItem'>;
export class ExpeditionStore {
  private previous:string|null|undefined;
  load(storage:Store):Expedition{
    const raw=storage.getItem(slot);
    const run=raw===null?{legs:[],retired:false}:restore(raw);
    this.previous=raw;
    return run;
  }
  save(storage:Store,run:Expedition){
    const raw=snapshot(run),current=storage.getItem(slot);
    if(current!==raw){
      if(current!==this.previous)throw Error('远征记录已变化');
      storage.setItem(slot,raw);
      if(storage.getItem(slot)!==raw)throw Error('远征记录未写入');
    }
    this.previous=raw;
  }
}
