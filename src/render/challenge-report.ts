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
  let text:string;
  if(rank)text=better?`胜出！领先对方 ${rank} 名`:`落后对方 ${-rank} 名`;
  else if(own.won!==friend.won)text=better?'胜出！我方独胜，对方并列第一':'惜败，我方并列第一，对方独胜';
  else if(camps)text=better?`胜出！比对方多占 ${camps} 城`:camps===-1?'惜败，仅差 1 城':`比对方少占 ${-camps} 城`;
  else if(troops)text=better?`同城数，多出 ${troops} 兵胜出`:`同城数，少了 ${-troops} 兵`;
  else if(own.won&&elapsed){
    const ms=Math.abs(elapsed),gap=ms<1000?`${ms} 毫秒`:`${formatTime(ms)} `;
    text=better?`胜出！快了 ${gap}夺冠`:`对方快了 ${gap}夺冠`;
  }else text='平局，双方战绩相当';
  return {outcome,text} as const;
}
