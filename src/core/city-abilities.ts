import type { Battle, Camp, CampSeed, CityAbility, MapDefinition, Tier } from './types.ts';

export const CITY_ABILITIES: Record<CityAbility, { label: string; name: string; description: string; color: string }> = {
  tower: { label:'塔', name:'箭塔', description:'持续射击附近敌军，每箭削减 1 兵。', color:'#D4B276' },
  stone: { label:'石', name:'投石', description:'较慢地集中打击一个目标，每次削减 3～5 兵。', color:'#ACB8C4' },
  wood: { label:'木', name:'木垒', description:'本城驻军所受伤害减少 20%；出城后不继承。', color:'#B7A075' },
  fire: { label:'火', name:'火油', description:'近距离打击一片敌军，最多同时灼伤三队，每队 2 兵。', color:'#E99452' },
  drum: { label:'鼓', name:'战鼓', description:'从本城出征的部队，攻城接战伤害提高 25%。', color:'#D86C54' },
  grain: { label:'粮', name:'粮仓', description:'本城自然产兵速度提高 30%，不增加征兵策略额度。', color:'#CDBD70' },
};
export const CITY_ABILITY_IDS = Object.keys(CITY_ABILITIES) as CityAbility[];

/** Versioned separately from map topology: old saves never acquire new abilities. */
export function cityAbilityLayout(map: MapDefinition, seed = 0): Map<string, CityAbility> {
  const result = new Map<string, CityAbility>();
  for (const c of map.camps.filter(c=>c.owner)) result.set(c.id,'grain');
  const neutral=map.camps.filter(c=>!c.owner);
  if(!neutral.length)return result;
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
  return b.ruleRevision==='1.8'?c.ability:undefined;
}
export function weaponOf(b:Pick<Battle,'ruleRevision'>, c:Camp):'tower'|'stone'|'fire'|undefined {
  const ability=abilityOf(b,c);
  return b.ruleRevision==='1.8'?(ability==='tower'||ability==='stone'||ability==='fire'?ability:undefined):c.type==='fort'?'tower':undefined;
}
export function weaponInterval(kind:'tower'|'stone'|'fire', tier:Tier):number {
  return kind==='tower'?({1:2000,2:1700,3:1500} as const)[tier]:kind==='stone'?4800-(tier-1)*300:3200-(tier-1)*200;
}
export function weaponRange(kind:'tower'|'stone'|'fire'):number { return kind==='tower'?120:kind==='stone'?105:82; }
/** Damage is accumulated in fifths. Five separate one-point hits equal one five-point hit. */
export function defendedDamage(b:Pick<Battle,'ruleRevision'|'gameMs'>, c:Camp, raw:number):number {
  if(raw<=0)return 0;
  if(b.ruleRevision!=='1.8'||!c.owner||c.feintUntil>b.gameMs)return raw;
  const factor=(c.rampartUntil??0)>b.gameMs?3:abilityOf(b,c)==='wood'?4:5;
  if(factor===5)return raw;
  const scaled=raw*factor+(c.defenseCredit??0);
  c.defenseCredit=scaled%5;
  return Math.floor(scaled/5);
}
