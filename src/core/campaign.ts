import type {Battle, BattleResult, PassiveLevels, TopologySpec} from './types.ts';
import type {AiDifficulty} from './ai-config.ts';
import {copyTopology,hasMapOptions,MAX_MAP_AFFIXES,sameTopology,validTopology} from './topology.ts';

export interface ChallengeScore {atMs:number;camps:number;troops:number;rank:number;won:boolean}
export interface Campaign {tuningVersion?:1;engagementVersion?:1;topology:TopologySpec;durationMs:180000|240000;difficulty:AiDifficulty;aiVersion:1|2;passives:PassiveLevels;score?:ChallengeScore}
const templates=['radial','pass','poisson'] as const;
const uint=(n:unknown,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validCampaign(value:unknown):value is Campaign{
  if(!object(value)||!validTopology(value.topology)||![180000,240000].includes(value.durationMs as number)||!['beginner','normal'].includes(value.difficulty as string)||![1,2].includes(value.aiVersion as number)||!object(value.passives))return false;
  if(!['farming','logistics','fortification'].every(k=>uint((value.passives as Record<string,unknown>)[k])))return false;
  if(value.engagementVersion!==undefined&&value.engagementVersion!==1)return false;
  if(value.tuningVersion!==undefined&&(value.tuningVersion!==1||value.engagementVersion!==1))return false;
  if(hasMapOptions(value.topology)&&value.tuningVersion!==1)return false;
  const s=value.score;
  return s===undefined||object(s)&&uint(s.atMs,value.durationMs as number)&&uint(s.camps,12)&&uint(s.troops,10000000)&&uint(s.rank,4)&&s.rank>=1&&typeof s.won==='boolean'&&(!s.won||s.rank===1&&s.camps>0);
}
function checksum(text:string):string{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return (h>>>0).toString(36);}
/** ASCII-only, bounded, versioned, portable to the minigame runtime. Checksum is typo detection, not authentication. */
export function encodeCampaign(c:Campaign):string{
  if(!validCampaign(c))throw new RangeError('Invalid campaign');
  // MD4 keeps MD3 combat rules. Zero means absent, and the count delimits the affixes before the fixed payload.
  const {themeId,specialNeutralCityId,affixIds=[]}=c.topology;
  const header=hasMapOptions(c.topology)?['MD4',1,themeId??0,specialNeutralCityId??0,affixIds.length,...affixIds]
    :c.engagementVersion===1?[c.tuningVersion===1?'MD3':'MD2',1]:['MD1'];
  const fields=[...header,c.topology.version,templates.indexOf(c.topology.template),c.topology.seed,c.durationMs/1000,c.aiVersion,c.difficulty==='beginner'?0:1,
    c.passives.farming,c.passives.logistics,c.passives.fortification,...(c.score?[c.score.atMs,c.score.camps,c.score.troops,c.score.rank,c.score.won?1:0]:[])];
  const body=fields.map(v=>typeof v==='number'?v.toString(36):v).join('.');return `${body}.${checksum(body)}`;
}
export function parseCampaign(input:unknown):Campaign|null{
  if(typeof input!=='string'||input.length>1024)return null;
  const lines=input.trim().split(/\r?\n/),codes=lines.filter(s=>/^战役令[：:]/.test(s.trim()));
  if(codes.length>1)return null;
  const raw=(codes.length?codes[0]!:input).trim().replace(/^战役令[：:]\s*/,''),parts=raw.split('.');
  const format=parts[0]!;
  if(!['MD1','MD2','MD3','MD4'].includes(format)||parts.length>20+MAX_MAP_AFFIXES||!parts.slice(1).every(p=>/^[0-9a-z]{1,11}$/.test(p)))return null;
  const body=parts.slice(0,-1).join('.');if(checksum(body)!==parts[parts.length-1])return null;
  const n=parts.slice(1,-1).map(p=>parseInt(p,36));if(n.some((v,i)=>!uint(v)||v.toString(36)!==parts[i+1]))return null;
  const engagementVersion=format!=='MD1'?n.shift():undefined;if(format!=='MD1'&&engagementVersion!==1)return null;
  const options:Partial<TopologySpec>={};
  if(format==='MD4'){
    const theme=n.shift(),city=n.shift(),count=n.shift();
    if(count===undefined||count>MAX_MAP_AFFIXES||(!theme&&!city&&!count))return null;
    if(theme)options.themeId=theme;
    if(city)options.specialNeutralCityId=city;
    if(count)options.affixIds=n.splice(0,count);
  }
  if(n.length!==9&&n.length!==14)return null;
  const [version,template,seed,seconds,aiVersion,difficulty,farming,logistics,fortification]=n;
  if(![0,1,2].includes(template!)||![0,1].includes(difficulty!))return null;
  const c={...(format==='MD3'||format==='MD4'?{tuningVersion:1}:{}),...(engagementVersion?{engagementVersion}:{}),
    topology:{version,template:templates[template!],seed,...options},durationMs:seconds!*1000,difficulty:difficulty===0?'beginner':'normal',aiVersion,
    passives:{farming,logistics,fortification},...(n.length===14?{score:{atMs:n[9],camps:n[10],troops:n[11],rank:n[12],won:n[13]===1}}:{})};
  if(n.length===14&&![0,1].includes(n[13]!))return null;
  return validCampaign(c)?c:null;
}
export function campaignFromBattle(b:Battle):Campaign|null{
  if(b.dailyAffix||b.ruleRevision!=='1.8'||!b.topology||!b.pace||!b.ai)return null;
  const score=b.result?scoreOf(b.result):undefined;if(b.result&&!score)return null;
  return {...(b.tuningVersion?{tuningVersion:b.tuningVersion}:{}),...(b.engagementVersion?{engagementVersion:b.engagementVersion}:{}),topology:copyTopology(b.topology),durationMs:b.pace.durationMs,difficulty:b.ai.difficulty,aiVersion:b.ai.version,passives:{...b.factions.find(f=>f.id==='P')!.passives},...(score?{score}:{})};
}
export function scoreOf(r:BattleResult):ChallengeScore|null{const p=r.stats.find(s=>s.faction==='P');return p?{atMs:r.atMs,camps:p.camps,troops:p.troops,rank:r.playerRank,won:r.independentWinner==='P'}:null;}
export function sameCampaign(c:Campaign,b:Battle):boolean{
  return !b.dailyAffix&&sameTopology(c.topology,b.topology)&&c.durationMs===b.pace?.durationMs&&c.difficulty===b.ai?.difficulty&&c.aiVersion===b.ai?.version&&b.ruleRevision==='1.8'&&c.engagementVersion===b.engagementVersion&&c.tuningVersion===b.tuningVersion;
}
