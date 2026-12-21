import {ENGAGEMENT_V1, GRAIN_PERCENT, RAMPART, RECALL, SHOT_INTERVAL, TOWER_RANGE} from './config.ts';
import { dailyBuffBonus } from './daily-buffs.ts';
import { GATE_ID, mapTheme, OUTPOST_GARRISON, PRESET_SEEDS, riverCrossings, sampleBezier, seededRandom, TEMPLATE_MAPS } from './topology.ts';
import type { Battle, Camp, CampSeed, CityAbility, MapDefinition, Tier, TopologySpec } from './types.ts';

export const WOOD_PERCENT=20, DRUM_PERCENT=25;
export const drumBonus=(inspired:number)=>Math.floor(inspired*DRUM_PERCENT/100);
export const FIRE_OIL={radius:36,targets:3,percent:15,min:3,max:8,charge:2,slowPercent:30,slowMs:2500,interval:8000} as const;
export const STONE={range:135,interval:4500,percent:12,bonus:2,max:8,radius:22,splashPercent:50,siegeMs:6000,siegeDamage:2} as const;
export function weaponDamage(kind:'tower'|'stone'|'fire',count:number,charging=false):number {
  if(kind==='tower')return 1;
  if(kind==='stone')return Math.min(STONE.max,Math.ceil(count*STONE.percent/100)+STONE.bonus);
  return Math.max(FIRE_OIL.min,Math.min(FIRE_OIL.max,Math.ceil(count*FIRE_OIL.percent/100)))+(charging?FIRE_OIL.charge:0);
}
export function arrowDamage(raw:number,guard:boolean):number{
  return guard&&raw>0?Math.max(1,Math.floor(raw*(100-ENGAGEMENT_V1.arrowReductionPercent)/100)):raw;
}
export const CITY_ABILITIES: Record<CityAbility, { label: string; name: string; description: string; color: string }> = {
  tower: { label:'塔', name:'箭塔', description:`持续射击附近敌军，每箭削减 ${weaponDamage('tower',1)} 兵。`, color:'#D4B276' },
  stone: { label:'石', name:'投石车', description:`远程抛射重创敌军并范围溅射；无敌军来袭时自动炮击相邻敌城守军。`, color:'#ACB8C4' },
  wood: { label:'木', name:'拒马木垒', description:`本城驻军受到的伤害减少 ${WOOD_PERCENT}%，出城后失效。`, color:'#B7A075' },
  fire: { label:'火', name:'猛火油', description:`敌军临城时喷火灼伤 ${FIRE_OIL.percent}% 兵力（${FIRE_OIL.min}–${FIRE_OIL.max} 兵）并减速 ${FIRE_OIL.slowPercent}% 持续 ${FIRE_OIL.slowMs/1000} 秒，克制急行。`, color:'#E99452' },
  drum: { label:'鼓', name:'战鼓', description:`从本城出征，攻城伤害提高 ${DRUM_PERCENT}%。`, color:'#D86C54' },
  grain: { label:'粮', name:'粮仓', description:`粮草充足，本城产兵速度提高 ${GRAIN_PERCENT}%。`, color:'#CDBD70' },
};
export const CITY_ABILITY_IDS = Object.keys(CITY_ABILITIES) as CityAbility[];

export function cityAbilityLayout(map: MapDefinition, seed = 0, version:TopologySpec['version']=1): Map<string, CityAbility> {
  const result = new Map<string, CityAbility>();
  for (const c of map.camps.filter(c=>c.owner)) result.set(c.id,'grain');
  const neutral=map.camps.filter(c=>!c.owner);
  if(!neutral.length)return result;
  if(version===12){
    // Identical sites on opposing fronts must carry the same facility.
    const siege=(['tower','stone','fire'] as const)[seed%3]!;
    for(const c of neutral)result.set(c.id,c.type==='relay'?'drum':c.type==='barracks'?'grain':
      c.type==='fort'?siege:seed%2?'wood':'tower');
    return result;
  }
  if(map.id==='A06'){
    result.set(GATE_ID,'wood');
    for(const c of neutral)result.set(c.id,c.type==='relay'?'drum':c.type==='archery'?'tower':'grain');
    return result;
  }
  if(version===8){
    for(const c of neutral)result.set(c.id,c.type==='relay'?'drum':c.type==='barracks'?'grain':
      c.id==='A03-N1'||c.id==='A03-N6'?'tower':'stone');
    return result;
  }
  if(version===7||map.id==='A04'||map.id==='A05'){
    for(const c of neutral)result.set(c.id,c.type==='fort'?'tower':c.type==='relay'?'drum':'grain');
    return result;
  }
  // The v4 fixed layouts move sites without changing the original defences.
  const preset=(version===4||version===6)&&Object.entries(TEMPLATE_MAPS).some(([template,id])=>id===map.id&&seed===PRESET_SEEDS[template as keyof typeof PRESET_SEEDS]);
  if(version>=2&&!preset){
    const random=seededRandom(seed^0x14587abc),theme=version===5?mapTheme(seed):null;
    const opening=theme?.ability&&random()<.7?theme.ability:(['grain','wood','drum'] as const)[Math.floor(random()*3)]!;
    const first=neutral.filter(c=>/^A0[123]-N[1-4]$/.test(c.id));
    for(const c of first)result.set(c.id,opening);
    if(map.id==='A01')result.set('A01-N5','tower');
    if(map.id==='A02'&&map.river){
      const river=sampleBezier(map.river);
      for(const [a,b]of map.roads){const from=map.camps.find(c=>c.id===a)!,to=map.camps.find(c=>c.id===b)!;
        if(riverCrossings(from,to,river).length){result.set(a,opening);result.set(b,opening);}
      }
    }
    if(theme){
      // Camp order is part of the seed. Avoid locale-dependent ordering in v5.
      const sites=neutral.filter(c=>!result.has(c.id));
      const targets=sites.filter(c=>c.garrison!==OUTPOST_GARRISON);
      const weapons=theme.troop==='fort'
        ?['tower','stone','tower','stone','tower','stone','fire'] as const
        :map.id==='A01'?['stone','fire'] as const:['tower','stone','fire'] as const;
      const attack=targets[Math.floor(random()*targets.length)]!;
      result.set(attack.id,weapons[Math.floor(random()*weapons.length)]!);
      for(const c of sites)if(c!==attack){
        const favored=theme.troop==='fort'?(random()<.5?'tower':'stone'):theme.ability;
        result.set(c.id,c.garrison===OUTPOST_GARRISON?'drum':favored&&random()<.65?favored:CITY_ABILITY_IDS[Math.floor(random()*CITY_ABILITY_IDS.length)]!);
      }
      return result;
    }
    if(version>=3){
      // Version 3 reserves a later conquest outside the four equal opening sites and bridgeheads.
      const sites=neutral.filter(c=>!result.has(c.id)).sort((a,z)=>a.id.localeCompare(z.id));
      if(sites.length){const weapons:CityAbility[]=map.id==='A01'?['stone','fire']:['tower','stone','fire'];result.set(sites[Math.floor(random()*sites.length)]!.id,weapons[Math.floor(random()*weapons.length)]!);}
    }
    const pool=CITY_ABILITY_IDS.filter(id=>id!==opening&&(map.id!=='A01'||id!=='tower'));
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j]!,pool[i]!];}
    let index=0;for(const c of neutral)if(!result.has(c.id))result.set(c.id,pool[index++%pool.length]!);
    return result;
  }
  // The single bridge keeps one ordinary tower and one modest defensive site.
  // Neither bank receives a fire/stone battery directly at the crossing.
  if(map.id==='A02' && neutral.some(c=>c.id==='A02-N5')){
    const fixed:Record<string,CityAbility>={N1:'drum',N2:'tower',N3:'stone',N4:'fire',N5:'wood'};
    for(const c of neutral)result.set(c.id,fixed[c.id.split('-')[1]!]??'grain');
    return result;
  }
  const degree=(c:CampSeed)=>map.roads.filter(edge=>edge.includes(c.id)).length;
  const anchor=[...neutral].sort((a,z)=>Number(z.type==='fort')-Number(a.type==='fort')||degree(z)-degree(a)||a.id.localeCompare(z.id))[0]!;
  result.set(anchor.id,'tower');
  const pool:CityAbility[]=['stone','wood','fire','drum'];
  const rest=neutral.filter(c=>c!==anchor).sort((a,z)=>a.id.localeCompare(z.id));
  rest.forEach((c,i)=>result.set(c.id,pool[(i+(seed>>>0)%pool.length)%pool.length]!));
  return result;
}

export function abilityOf(b: Pick<Battle,'ruleRevision'>, c:Camp): CityAbility | undefined {
  return c.ability;
}
export function weaponOf(b:Pick<Battle,'ruleRevision'>, c:Camp):'tower'|'stone'|'fire'|undefined {
  const ability=abilityOf(b,c);
  return ability==='tower'||ability==='stone'||ability==='fire'?ability:undefined;
}
export function weaponInterval(kind:'tower'|'stone'|'fire', tier:Tier, b?:Pick<Battle,'playerBuffs'>, owner?:string|null):number {
  const base=kind==='tower'?SHOT_INTERVAL[tier]:kind==='stone'?STONE.interval:FIRE_OIL.interval;
  const buff=owner==='P'&&b?dailyBuffBonus(b.playerBuffs,'ordnance'):0;
  return buff?Math.max(400,Math.round(base*(100-buff)/100)):base;
}
export function weaponRange(kind:'tower'|'stone'|'fire'):number { return kind==='tower'?TOWER_RANGE:kind==='stone'?STONE.range:FIRE_OIL.radius; }
/** Innate guard armour is separate from (and not silenced with) city abilities. */
export function guardReduction(b:Pick<Battle,'engagementVersion'|'ruleRevision'>,c:Pick<Camp,'type'|'owner'>):number{
  return b.engagementVersion===1&&c.owner&&c.type==='fort'?ENGAGEMENT_V1.guardReductionPercent:0;
}
/** Resolve before subtracting losses or changing ownership, including simultaneous reinforcements. */
export function garrisonProtection(b:Pick<Battle,'ruleRevision'|'gameMs'|'engagementVersion'>,c:Camp,defenders=c.garrison):'wood'|'guard'|undefined{
  if(!c.owner||(b.engagementVersion===1&&defenders<=0))return;
  const guard=guardReduction(b,c);
  if(c.ability==='wood'&&c.feintUntil<=b.gameMs&&WOOD_PERCENT>=guard)return 'wood';
  if(guard)return 'guard';
}
type DefenseRules=Pick<Battle,'ruleRevision'|'gameMs'|'engagementVersion'|'tuningVersion'|'strategyVersion'|'factions'|'playerBuffs'>;
/** Damage in basis points. Previewing a wall must not change accumulated rounding credit. */
export function defenseMultiplier(b:DefenseRules,c:Camp,wall:boolean,defenders=c.garrison,includeInnate=true,includeRecall=true,pierceGuard=false,pierceWood=false):number {
  if(!c.owner||b.engagementVersion===1&&defenders<=0)return 10000;
  const rule=RAMPART;
  const wood=includeInnate&&!pierceWood&&c.ability==='wood'&&c.feintUntil<=b.gameMs?WOOD_PERCENT:0;
  const guard=includeInnate&&!pierceGuard?guardReduction(b,c):0;
  const dailyGuard=includeInnate&&c.owner==='P'?dailyBuffBonus(b.playerBuffs,'guard'):0;
  const rampart=wall?(c.feintUntil>b.gameMs?rule.suppressed:rule.reduction):0;
  const recall=includeRecall&&b.strategyVersion===1&&defenders>0&&(c.recallUntil??0)>b.gameMs?RECALL.reduction:0;
  return Math.max((100-rule.maximum)*100,Math.round((100-wood)*(100-guard)/100*(100-dailyGuard)/100*(100-Math.max(rampart,recall))));
}
/** Accumulate fractional damage so splitting a hit cannot manufacture extra protection. */
export function defendedDamage(b:DefenseRules, c:Camp, raw:number, defenders=c.garrison,pierceGuard=false,pierceWood=false):number {
  if(raw<=0)return 0;
  const multiplier=defenseMultiplier(b,c,(c.rampartUntil??0)>b.gameMs,defenders,true,true,pierceGuard,pierceWood);
  if(multiplier===10000)return raw;
  const scaled=raw*multiplier+(c.defenseCredit??0);
  c.defenseCredit=scaled%10000;
  return Math.floor(scaled/10000);
}
