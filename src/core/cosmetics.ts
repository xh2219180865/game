import type {Profile,Settlement} from './progress.ts';
import {emptyPassives} from './config.ts';
import type {BasePassiveId,PassiveLevels} from './types.ts';

export const TITLES=[
  {id:'rookie',name:'初出茅庐',merit:0,wins:0,color:'#E4C684'},
  {id:'firelord',name:'江东火神',merit:30,wins:1,color:'#F49D62'},
  {id:'tiger',name:'常山虎将',merit:300,wins:10,color:'#DCEAE8'},
  {id:'stargazer',name:'卧龙观星',merit:600,wins:20,color:'#A8DACB'},
] as const;
export type QualityTier = 'common' | 'rare' | 'epic' | 'legend' | 'mythic';
export const SKINS=[
  {id:'iron',name:'汉军铁甲',level:1,merit:0,wins:0,tier:'common' as QualityTier,color:'#B8AC92',detail:'标准汉制甲胄与玄铁军械',effect:'玄铁军械'},
  {id:'ember',name:'赤壁炎军',level:3,merit:70,wins:2,tier:'rare' as QualityTier,color:'#FF6B35',detail:'朱赤战袍配焰纹甲胄，行军携火星拖尾',effect:'火星拖尾'},
  {id:'silver',name:'白马义从',level:5,merit:180,wins:5,tier:'epic' as QualityTier,color:'#8EC8D4',detail:'纯白战马配银甲素袍，疾驰带银风残影',effect:'银风残影'},
  {id:'obsidian',name:'陷阵玄甲',level:7,merit:360,wins:10,tier:'legend' as QualityTier,color:'#E8C06E',detail:'重黑玄铁重铠，破城自带玄甲震波',effect:'玄甲震波'},
  {id:'dragon',name:'真龙御林',level:10,merit:800,wins:20,tier:'mythic' as QualityTier,color:'#FF8A3D',detail:'明黄鎏金龙纹重甲，行军伴金龙流光',effect:'金龙流光'},
] as const;
export type TitleId=typeof TITLES[number]['id'];
export type SkinId=typeof SKINS[number]['id'];
export const SKIN_IDS:readonly SkinId[]=SKINS.map(s=>s.id);
/** Six-tier Han/Three Kingdoms war banners unlocked by Commander Rank (pure prestige & capture VFX). */
export const BANNERS=[
  {id:'plain',name:'赤汉认旗',level:1,rankTitle:'新卒',merit:0,tier:'common' as QualityTier,color:'#C96352',detail:'暗朱织金汉字旗 · 破城标准立旗'},
  {id:'ember',name:'赤炎牙旗',level:2,rankTitle:'伍长',merit:30,tier:'rare' as QualityTier,color:'#F58C3E',detail:'朱红锯齿火焰牙旗 · 破城溅起赤金火星'},
  {id:'tiger',name:'白虎啸风旗',level:4,rankTitle:'都尉',merit:120,tier:'epic' as QualityTier,color:'#C6E4EE',detail:'素银墨青白虎战旗 · 破城卷起银风环浪'},
  {id:'xuanwu',name:'玄武镇岳旗',level:6,rankTitle:'中郎将',merit:260,tier:'legend' as QualityTier,color:'#D9B66C',detail:'重玄鎏金大纛 · 破城镇岳金纹地阵'},
  {id:'phoenix',name:'飞将帅旗',level:8,rankTitle:'车骑将军',merit:480,tier:'legend' as QualityTier,color:'#FF6D4A',detail:'绛红鎏金双戟旗 · 破城赤金火星绽放'},
  {id:'dragon',name:'九龙镇国帅旗',level:10,rankTitle:'镇国大将军',merit:800,tier:'mythic' as QualityTier,color:'#FFE078',detail:'明黄蟠龙大帅旗 · 破城冲天金光龙阵'},
] as const;
export type BannerId=typeof BANNERS[number]['id'];
export const BANNER_IDS:readonly BannerId[]=BANNERS.map(b=>b.id);
export interface Cosmetics {version:1;unlockedTitles:TitleId[];unlockedSkins:SkinId[];unlockedBanners?:BannerId[];title:TitleId;skin:SkinId;banner?:BannerId;lifetimePassives?:PassiveLevels}
export function bannerOpen(c:Cosmetics,id:BannerId,highestRankPoints?:number):boolean{
  if(id==='plain')return true;
  if(c.unlockedBanners?.includes(id))return true;
  if(highestRankPoints!==undefined){
    const item=BANNERS.find(b=>b.id===id);
    return !!item&&highestRankPoints>=item.merit;
  }
  return false;
}
export function syncResultUnlocks(p:Profile,r:Settlement):void{
  const c=p.cosmetics!,before=[...c.unlockedTitles,...c.unlockedSkins],beforeBanners=[...c.unlockedBanners??['plain']];
  syncCosmetics(p);
  const gained=[...c.unlockedTitles,...c.unlockedSkins].filter(id=>!before.includes(id));
  if(gained.length)r.newCosmetics=[...r.newCosmetics??[],...gained];
  const gainedBanners=(c.unlockedBanners??[]).filter(id=>!beforeBanners.includes(id));
  if(gainedBanners.length)r.newBanners=[...r.newBanners??[],...gainedBanners];
}
export function defaultCosmetics():Cosmetics{return {version:1,unlockedTitles:['rookie'],unlockedSkins:['iron'],unlockedBanners:['plain'],title:'rookie',skin:'iron',banner:'plain',lifetimePassives:emptyPassives()};}
export function knownWins(p:Profile):number{return Math.min(Number.MAX_SAFE_INTEGER,(p.weeklyRecord?.totalWins??0)+p.qualifiedArenaWins);}
export function syncCosmetics(p:Profile):boolean{
  let changed=false;const c=p.cosmetics,wins=knownWins(p);
  if(!c.unlockedBanners){c.unlockedBanners=['plain'];changed=true;}
  for(const t of TITLES)if(!c.unlockedTitles.includes(t.id)&&(p.highestRankPoints>=t.merit||wins>=t.wins)){c.unlockedTitles.push(t.id);changed=true;}
  for(const t of SKINS)if(!c.unlockedSkins.includes(t.id)&&(p.highestRankPoints>=t.merit||wins>=t.wins)){c.unlockedSkins.push(t.id);changed=true;}
  for(const b of BANNERS)if(!c.unlockedBanners.includes(b.id)&&p.highestRankPoints>=b.merit){c.unlockedBanners.push(b.id);changed=true;}
  return changed;
}
export function validCosmetics(v:unknown):v is Cosmetics{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;const c=v as Cosmetics;
  const valid=(a:unknown,ids:readonly string[],base:string)=>Array.isArray(a)&&a.includes(base)&&new Set(a).size===a.length&&a.every(x=>ids.includes(x));
  const levels=c.lifetimePassives;
  if(levels!==undefined&&(!levels||typeof levels!=='object'||Object.keys(levels).length!==3||
    !Object.keys(emptyPassives()).every(k=>Number.isSafeInteger(levels[k as BasePassiveId])&&levels[k as BasePassiveId]>=0)))return false;
  if(c.unlockedBanners!==undefined&&!valid(c.unlockedBanners,BANNER_IDS,'plain'))return false;
  if(c.banner!==undefined&&(!BANNER_IDS.includes(c.banner)||!bannerOpen(c,c.banner)))return false;
  return c.version===1&&valid(c.unlockedTitles,TITLES.map(t=>t.id),'rookie')&&valid(c.unlockedSkins,SKINS.map(s=>s.id),'iron')&&c.unlockedTitles.includes(c.title)&&c.unlockedSkins.includes(c.skin);
}
export function bonusAvailable(r:Settlement|null|undefined):number{
  return r?.modeId==='arena-four'&&r.settlementKind==='natural'&&r.bonusMerit===undefined?Math.max(0,r.rankDeltaApplied-(r.firstRandomMerit??0)-(r.daily?.merit??0)):0;
}
