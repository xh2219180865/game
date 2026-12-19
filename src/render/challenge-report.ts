import type {ChallengeScore} from '../core/campaign.ts';

export function formatTime(ms:number):string{
  return `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
}

/** The local weekly-best order, with time as a final tie-break for two champions only. */
export function compareChallenge(own:ChallengeScore,friend:ChallengeScore){
  const rank=friend.rank-own.rank,camps=own.camps-friend.camps,troops=own.troops-friend.troops;
  const elapsed=friend.atMs-own.atMs;
  const margin=rank||Number(own.won)-Number(friend.won)||camps||troops||(own.won?elapsed:0);
  const outcome=margin>0?'win':margin<0?'loss':'tie';
  const better=margin>0;
  const record=`${friend.camps} 城 / ${friend.troops} 兵`;
  let detail:string;
  if(better)detail=`已超越好友（对方 ${record}）`;
  else if(!margin)detail=`双方战绩相同（${record}）`;
  else if(own.rank!==1)detail=`好友最佳第 ${friend.rank} 名（${record}），暂落后对方`;
  else if(!own.won&&friend.won)detail=`好友为独胜（${record}），下次独胜即可超越`;
  else{
    const gap=camps?`还差 ${-camps} 城超越`:troops?`还差 ${-troops} 兵超越`:`同城同兵，慢对方 ${-elapsed/1000} 秒`;
    detail=`好友最佳 ${record}（${gap}）`;
  }
  const text='好友同图对照：'+detail;
  return {outcome,text} as const;
}
