import {CHIBI} from './chibi.ts';
import {recentForm,type Profile} from './progress.ts';
import {battlefield,GUANDU,HULAO,PRESET_SEEDS,PRESET_TOPOLOGY,seededRandom,type Battlefield} from './topology.ts';
import type {MatchPool,TopologySpec,TopologyTemplate} from './types.ts';

// V3 saves can finish their original battle without re-rolling the board.
export function preset(template:TopologyTemplate):TopologySpec{
  if(template==='hulao')return {...HULAO};
  if(template==='chibi')return {...CHIBI};
  if(template==='guandu')return {...GUANDU};
  return {version:template==='poisson'?8:template==='pass'?7:PRESET_TOPOLOGY,template,seed:PRESET_SEEDS[template]};
}

// Only for matches saved before win-rate matchmaking, including same-map restarts.
export function careerStage(wins:number):0|1|2|3{
  if(!Number.isSafeInteger(wins)||wins<0)throw new RangeError('Invalid career wins');
  return wins===0?0:wins===1?1:wins===2?2:3;
}

type RecordForMatch=Pick<Profile,'recentResults'|'wonBefore'>;
export function matchPool(p:RecordForMatch):MatchPool{
  const {games,winRate,winStreak,lossStreak}=recentForm(p.recentResults);
  // Current streaks take priority even when the rest of the window points the other way.
  if(lossStreak>=2)return 'relaxed';
  if(winStreak>=3)return 'challenge';
  if(winRate===null)return p.wonBefore?'standard':'relaxed';
  if(games<2)return 'relaxed';
  if(games<3)return winRate<.4?'relaxed':'standard';
  return winRate<.4?'relaxed':winRate>.7?'challenge':'standard';
}

// Weights for two, three and four factions. Use a separate stream from geometry and art.
const FIELD_WEIGHTS={relaxed:[70,30,0],standard:[30,40,30],challenge:[10,45,45]} as const;
export function matchedField(seed:number,pool:MatchPool):Battlefield{
  const [duel,three]=FIELD_WEIGHTS[pool];
  const pick=seededRandom(seed^0x6a09e667)()*100;
  return battlefield(pick<duel?2:pick<duel+three?3:4,seed,pool);
}
export function fieldForProfile(seed:number,profile?:RecordForMatch):Battlefield{
  if(!profile||!profile.wonBefore&&!profile.recentResults.length)return battlefield(2,seed,'relaxed');
  if(profile.recentResults.length===1&&profile.recentResults[0]){
    const pick=seededRandom(seed^0x6a09e667)();
    return battlefield(pick<.5?2:3,seed,'relaxed');
  }
  return matchedField(seed,matchPool(profile));
}
export function nextField(random:()=>number,previous?:Battlefield,profile?:RecordForMatch):Battlefield{
  const roll=Math.floor(random()*0x100000000);
  const seed=previous?(previous.seed+(roll||1))>>>0:roll;
  return fieldForProfile(seed,profile);
}
