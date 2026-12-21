import type {Battle} from '../core/types.ts';
import {connected} from '../core/maps.ts';
import {isStrategicCity,upgradeRule} from '../core/config.ts';
import {factionOf} from '../core/battle.ts';

/** Non-blocking cue on the first regular opening. */
export function openingCue(b:Battle){
  if(b.status!=='running'||b.hasPlayerDispatch)return null;
  const source=b.camps.find(c=>c.owner==='P');
  if(!source)return null;
  const half=Math.floor(source.garrison/2);
  const candidates=b.camps.filter(c=>!c.owner&&half>c.garrison&&connected(b,source.id,c.id)&&
    !b.armies.some(a=>a.targetId===c.id&&a.faction!=='P'));
  const target=candidates.find(c=>c.type==='fort'&&isStrategicCity(b,c))??
    candidates.find(c=>c.type==='archery')??candidates[0];
  return target?{source,target,message:'拖线出兵'}:null;
}

/** Non-blocking upgrade cue once a player camp first reaches upgrade threshold. */
export function upgradeCue(b:Battle,hasPlayerUpgrade:boolean){
  if(b.status!=='running'||!b.hasPlayerDispatch||hasPlayerUpgrade)return null;
  const faction=factionOf(b,'P');
  const camp=b.camps.find(c=>c.owner==='P'&&c.tier<3&&c.garrison>=upgradeRule(b,c,faction).threshold);
  return camp?{camp,message:'轻点金圈升级'}:null;
}
