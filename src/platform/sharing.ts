import {GAME_TITLE} from '../game-title.ts';
import {dailyCode,encodeCampaign,fairInvitation,parseCampaign,scoreOf} from '../core/campaign.ts';
import {HIGHLIGHTS,highlightTags} from '../core/battle-review.ts';
import type {Settlement} from '../core/progress.ts';
import {formatTime} from '../render/challenge-report.ts';

export interface SharePayload {title:string;code?:string}
export type ShareOutcome='copied'|'opened'|'manual';
export interface SharingPort {
  share(payload:SharePayload):Promise<ShareOutcome>;
  copy(text:string):Promise<ShareOutcome>;
  requestCode(validate?:(text:string)=>boolean):Promise<string|null>;
}
export function shareText(p:SharePayload):string{return p.title+(p.code?`\n战役令：${p.code}`:'');}
export function challengePlace(rank:number,won:boolean):string{
  return won?'第 1 名（独胜）':rank===1?'并列第一':`第 ${rank} 名`;
}
export function preparationPayload(code:string):SharePayload{
  return {title:`${GAME_TITLE} · ${parseCampaign(code)?.fair?'公平挑战 · 基础策阵，无周加成':'周兵法娱乐场'}`,code};
}
export function reportPayload(record:Settlement,today:string,invite:boolean):SharePayload|null{
  const r=record.result,score=r&&scoreOf(r);
  if(!r||!score||record.modeId!=='arena-four')return null;
  const headline=record.highlight?HIGHLIGHTS[record.highlight.id]:highlightTags(r,record.review)[0]?.title;
  const summary=`${challengePlace(score.rank,score.won)} · ${score.camps} 城 ${score.troops} 兵 · ${formatTime(score.atMs)}`;
  if(!invite)return {title:`${GAME_TITLE} · ${headline||'我的战绩'} · ${summary}`};
  if(record.daily&&record.daily.date!==today)return null;
  const campaign=parseCampaign(record.campaignCode);
  const code=record.daily?dailyCode(today):campaign&&!record.challengeCode?encodeCampaign(fairInvitation(campaign)):record.campaignCode;
  if(!code)return null;
  const mode=record.daily?'每日一图 · 北京当天有效':parseCampaign(code)?.fair?'公平挑战':'周兵法娱乐场';
  return {title:[GAME_TITLE,mode,headline,summary].filter(Boolean).join(' · '),code};
}
/** Launch parameters are untrusted; parsing and admission stay in the session. */
export function launchCampaign(query:unknown):string|null{
  if(!query||typeof query!=='object'||Array.isArray(query))return null;
  if(!Object.prototype.hasOwnProperty.call(query,'campaign'))return null;
  const raw=(query as Record<string,unknown>).campaign;
  if(typeof raw!=='string'||!raw||raw.length>3072)return null;
  try{
    const code=decodeURIComponent(raw);
    return code.length<=1024?code:null;
  }catch{return null;}
}
