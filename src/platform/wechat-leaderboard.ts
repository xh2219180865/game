import {localLeaderboard,type LeaderboardProvider,type WeeklyScore} from './leaderboard.ts';

export const WEEKLY_KEY='territory_weekly_v1';
export const WEEKLY_UPDATED='weekly-score-updated';
export interface WeeklyUpdate {type:typeof WEEKLY_UPDATED;key:typeof WEEKLY_KEY;weekId:string}
interface OpenDataContext {postMessage(message:WeeklyUpdate):void}
export interface WechatLeaderboardApi {
  getOpenDataContext?():OpenDataContext;
  setUserCloudStorage?(options:{
    KVDataList:{key:string;value:string}[];
    success():void;
    fail():void;
  }):void|Promise<unknown>;
}
const hints={
  off:'开启后只上传本周独胜数和当前军功',
  pending:'成绩同步中',
  synced:'成绩已同步到微信',
  error:'同步未完成 · 战绩已保存在本机',
};
export function wechatLeaderboard(wx:WechatLeaderboardApi):LeaderboardProvider{
  let context:OpenDataContext;
  try{
    if(typeof wx.getOpenDataContext!=='function'||typeof wx.setUserCloudStorage!=='function')return localLeaderboard;
    context=wx.getOpenDataContext();
    if(typeof context?.postMessage!=='function')return localLeaderboard;
  }catch{return localLeaderboard;}
  return {
    read(p){return {...localLeaderboard.read(p),hint:hints[p.leaderboard.optedIn?p.leaderboard.syncStatus:'off']};},
    report({weekId,wins,rankPoints}:WeeklyScore){
      const value=JSON.stringify({weekId,rulesetId:'tc-v1',modeId:'arena-four',wins,rankPoints});
      return new Promise<boolean>(resolve=>{
        const timeout=setTimeout(()=>resolve(false),10000);
        const finish=(ok:boolean)=>{clearTimeout(timeout);resolve(ok);};
        try{
          const request=wx.setUserCloudStorage!({KVDataList:[{key:WEEKLY_KEY,value}],success:()=>finish(true),fail:()=>finish(false)});
          request?.then?.(()=>finish(true),()=>finish(false));
        }catch{finish(false);}
      }).then(ok=>{
        if(ok)try{context.postMessage({type:WEEKLY_UPDATED,key:WEEKLY_KEY,weekId});}catch{/* Storage succeeded independently of the display. */}
        return ok;
      });
    },
  };
}
