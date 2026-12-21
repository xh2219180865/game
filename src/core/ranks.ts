export const RANKS=[
  {name:'伍长',wins:0,pay:1},
  {name:'什长',wins:3,pay:2},
  {name:'百夫长',wins:10,pay:3},
  {name:'校尉',wins:20,pay:4},
  {name:'都尉',wins:40,pay:5},
  {name:'偏将军',wins:70,pay:6},
  {name:'大将军',wins:120,pay:8},
  {name:'大元帅',wins:200,pay:10},
] as const;
export const VICTORY_BONUS=10;

export function rankProgress(wins:number){
  if(!Number.isSafeInteger(wins)||wins<0)throw Error('累计胜场异常');
  const nextIndex=RANKS.findIndex(rank=>rank.wins>wins);
  const current=RANKS[(nextIndex<0?RANKS.length:nextIndex)-1]!;
  const next=RANKS[nextIndex];
  return {current,next,remaining:next?next.wins-wins:0,
    progress:next?(wins-current.wins)/(next.wins-current.wins):1};
}

export function applyRankOutcome(points:number,won:boolean):number{
  const {current,next}=rankProgress(points);
  if(won)return points+1;
  return next?Math.max(current.wins,points-1):points;
}

// Promotion changes the rate from the next battle onwards.
export function battlePay(openingWins:number,won:boolean){
  const {current}=rankProgress(openingWins);
  const bonus=won?VICTORY_BONUS:0;
  return {rank:current.name,salary:current.pay,bonus,total:current.pay+bonus};
}
