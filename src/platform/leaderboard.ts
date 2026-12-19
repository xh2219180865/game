import type {Profile} from '../core/progress.ts';

type LocalRecord=Pick<Profile,'weekId'|'qualifiedArenaWins'|'rankPoints'|'leaderboard'>;
export interface WeeklyScore {weekId:string;wins:number;rankPoints:number;best?:Profile['weekBest']}
export interface LeaderboardProvider {
  read(profile:LocalRecord):WeeklyScore & {hint:string};
  board?(weekId:string,step:'open'|'next'|'previous'|'close'):HTMLCanvasElement|null;
  report?(score:WeeklyScore):Promise<boolean>;
}

export const localLeaderboard:LeaderboardProvider={
  read(p){
    return {weekId:p.weekId,wins:p.qualifiedArenaWins,rankPoints:p.rankPoints,hint:'好友榜暂未开放 · 战绩保存在本机'};
  },
};
