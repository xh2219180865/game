import type {Profile,Settlement} from './progress.ts';
import {BANNER_CLAIMS, emptyPassives} from './config.ts';
import type {BasePassiveId,PassiveLevels} from './types.ts';

export const TITLES=[
  {id:'rookie',name:'初出茅庐',merit:0,wins:0,color:'#B69A66'},
  {id:'firelord',name:'江东火神',merit:30,wins:1,color:'#BF784B'},
  {id:'tiger',name:'常山虎将',merit:300,wins:10,color:'#B8C5C4'},
  {id:'stargazer',name:'卧龙观星',merit:600,wins:20,color:'#90AFA5'},
] as const;
export const SKINS=[
  {id:'iron',name:'汉军铁甲',merit:0,wins:0,color:'#A49B82',detail:'原色铁甲，保留阵营军旗'},
  {id:'ember',name:'赤壁火纹',merit:60,wins:2,color:'#D99858',detail:'行军时浮现短促暖金火纹'},
  {id:'silver',name:'白马银枪',merit:150,wins:5,color:'#D5DED1',detail:'银色枪锋与轻羽行军尾迹'},
] as const;
export type TitleId=typeof TITLES[number]['id'];
export type SkinId=typeof SKINS[number]['id'];
export type BannerId='plain'|BasePassiveId;
export const BANNERS=[
  {id:'plain',name:'汉军战旗'}, {id:'farming',name:'金穗军旗'},
  {id:'logistics',name:'飞羽军旗'}, {id:'fortification',name:'玄甲军旗'},
] as const;
export interface Cosmetics {version:1;unlockedTitles:TitleId[];unlockedSkins:SkinId[];title:TitleId;skin:SkinId;banner?:BannerId;lifetimePassives?:PassiveLevels}
export function bannerOpen(c:Cosmetics,id:BannerId):boolean{
  return id==='plain'||(c.lifetimePassives?.[id]??0)>=BANNER_CLAIMS;
}
export function syncResultUnlocks(p:Profile,r:Settlement):void{
  const c=p.cosmetics!,before=[...c.unlockedTitles,...c.unlockedSkins];
  syncCosmetics(p);
  const gained=[...c.unlockedTitles,...c.unlockedSkins].filter(id=>!before.includes(id));
  if(gained.length)r.newCosmetics=[...r.newCosmetics??[],...gained];
}
export function defaultCosmetics():Cosmetics{return {version:1,unlockedTitles:['rookie'],unlockedSkins:['iron'],title:'rookie',skin:'iron'};}
export function knownWins(p:Profile):number{return Math.min(Number.MAX_SAFE_INTEGER,(p.weeklyRecord?.totalWins??0)+p.qualifiedArenaWins);}
/** Additive metadata migration. Unlocks never revoke and never touch battle state. */
export function syncCosmetics(p:Profile):boolean{
  let changed=false;if(!p.cosmetics){p.cosmetics=defaultCosmetics();changed=true;}const c=p.cosmetics,wins=knownWins(p);
  // Older saves can prove only this week and the most recent archived receipt.
  if(!c.lifetimePassives){
    const levels=emptyPassives();
    for(const key of Object.keys(levels) as BasePassiveId[]){
      levels[key]=Math.min(Number.MAX_SAFE_INTEGER,p.passiveLevels[key]+(p.weeklyHonors?.passiveLevels[key]??0));
    }
    if(Object.values(levels).some(Boolean)){c.lifetimePassives=levels;changed=true;}
  }
  for(const t of TITLES)if(!c.unlockedTitles.includes(t.id)&&(p.highestRankPoints>=t.merit||wins>=t.wins)){c.unlockedTitles.push(t.id);changed=true;}
  for(const t of SKINS)if(!c.unlockedSkins.includes(t.id)&&(p.highestRankPoints>=t.merit||wins>=t.wins)){c.unlockedSkins.push(t.id);changed=true;}
  return changed;
}
export function validCosmetics(v:unknown):v is Cosmetics{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;const c=v as Cosmetics;
  const valid=(a:unknown,ids:readonly string[],base:string)=>Array.isArray(a)&&a.includes(base)&&new Set(a).size===a.length&&a.every(x=>ids.includes(x));
  const levels=c.lifetimePassives;
  if(levels!==undefined&&(!levels||typeof levels!=='object'||Object.keys(levels).length!==3||
    !Object.keys(emptyPassives()).every(k=>Number.isSafeInteger(levels[k as BasePassiveId])&&levels[k as BasePassiveId]>=0)))return false;
  if(c.banner!==undefined&&(!BANNERS.some(b=>b.id===c.banner)||!bannerOpen(c,c.banner)))return false;
  return c.version===1&&valid(c.unlockedTitles,TITLES.map(t=>t.id),'rookie')&&valid(c.unlockedSkins,SKINS.map(s=>s.id),'iron')&&c.unlockedTitles.includes(c.title)&&c.unlockedSkins.includes(c.skin);
}
export function bonusAvailable(r:Settlement|null|undefined):number{
  return r?.modeId==='arena-four'&&r.settlementKind==='natural'&&r.bonusMerit===undefined?Math.max(0,r.rankDeltaApplied-(r.firstRandomMerit??0)-(r.daily?.merit??0)):0;
}
