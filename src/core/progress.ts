import {
  activeDailyBuffs,
  DAILY_BUFF_IDS,
  isDailyBuffId,
  localDayKey,
  MAX_DAILY_BUFF_STACKS,
  type DailyBuffId,
  type DailyBuffState,
} from './daily-buffs.ts';
import {SELECTABLE_ACTIVE_IDS,TACTICS,validStrategyLoadout} from './tactics.ts';
import type {Battlefield} from './topology.ts';
import {applyRankOutcome,battlePay} from './ranks.ts';
import type {ActiveCardId,Battle} from './types.ts';

export const CARDS:Record<ActiveCardId,{name:string;description:string}>={
  recall:{name:'鸣金收兵',description:TACTICS.recall.description},
  ambush:{name:'十面埋伏',description:TACTICS.ambush.description},
  barrage:{name:'万箭齐发',description:TACTICS.barrage.description},
  rampart:{name:'固若金汤',description:TACTICS.rampart.description},
  mobilize:{name:'厉兵秣马',description:TACTICS.mobilize.description},
  march:{name:'兵贵神速',description:TACTICS.march.description},
  supply:{name:'奇兵天降',description:TACTICS.supply.description},
  feint:{name:'火烧连营',description:TACTICS.feint.description},
  defection:{name:'临阵倒戈',description:TACTICS.defection.description},
  surrender:{name:'招降纳叛',description:TACTICS.surrender.description},
  breach:{name:'破壁拆城',description:TACTICS.breach.description},
};

export const DAY_MS=86_400_000;
export const DURATION_MS={day:DAY_MS,week:7*DAY_MS};
export type AccessKind='charges'|'day'|'week';
export type StrategyAccess={charges:number;expiresAtMs:number;passKind?:'day'|'week'};
export type RewardId=ActiveCardId|DailyBuffId;
export type Reward=
  | {kind:'charges';cardId:ActiveCardId;charges:2|3}
  | {kind:'daily';buffId:DailyBuffId};
export function rewardIdOf(reward:Reward):RewardId{
  return reward.kind==='daily'?reward.buffId:reward.cardId;
}
export interface Choice {id:string;options:Reward[];rerolled?:true}
// Legacy records with timed passes remain readable until expiry; new active cards are charges-only.
export function accessKind(card:StrategyAccess,now:number):AccessKind{
  if(card.expiresAtMs<=now)return 'charges';
  return card.passKind??(card.expiresAtMs-now>DAY_MS?'week':'day');
}
export interface Match {
  battle:Battle;firstBattle:boolean;cardKinds?:Partial<Record<ActiveCardId,AccessKind>>;
  // Earlier matches were paid on entry and must never be billed again on resume.
  chargeOnUse?:true;
  // This card is equipped for the current battle only. cardKinds retains the opening deck.
  temporaryCard?:ActiveCardId;
}
export interface Settlement {
  matchId:string;sides:number;cities:number;won:boolean;firstWin:boolean;atMs:number;claimed:Reward|null;
  stats?:{camps:number;troops:number};
  /** Absent only for pending results saved before military pay. */
  coinsEarned?:number;
  /** One bonus charge, independent of the victory choice. */
  shareCard?:ActiveCardId;
  battleVideo?:true;
}
export const DEFAULT_SETTINGS={sound:true,music:true,vibration:true,reducedMotion:false,doubleUpgrade:true,slowAim:true};
export interface Profile {
  generation:string;
  nextMatchSequence:number;
  maxObservedTime:number;
  settings:typeof DEFAULT_SETTINGS;
  careerWins:number;
  /** Rank progression points; deducts on defeat/forfeit/restart with current-rank floor. */
  rankPoints?:number;
  coins:number;
  /** Natural results in settlement order, oldest first. */
  recentResults:boolean[];
  adBreak?:{games:number;lastAtMs:number};
  lastField?:Battlefield;
  wonBefore:boolean;
  dryWins:number;
  strategies:Record<ActiveCardId,StrategyAccess>;
  strategyLoadout:ActiveCardId[];
  /** Same-day stackable military buffs, reset strictly at local midnight. */
  dailyBuffs?:DailyBuffState;
  shop?:{matchId:string;offers:RewardId[];purchased?:RewardId};
  // Ignored on opening a new battle, including profiles with an empty manual deck.
  manualLoadout?:true;
  activeMatch:Match|null;
  latestResult:Settlement|null;
  choice:Choice|null;
}
export function rankPointsOf(p:Pick<Profile,'careerWins'|'rankPoints'>):number{
  return p.rankPoints??p.careerWins;
}
export const RECENT_MATCHES=10;
export const INTERSTITIAL_GAMES=3;
export function recentForm(results:readonly boolean[]){
  const window=results.slice(-RECENT_MATCHES);
  const games=window.length,wins=window.filter(Boolean).length;
  const last=window[games-1];
  let streak=0;
  for(let i=games-1;i>=0&&window[i]===last;i--)streak++;
  return {games,wins,winRate:games?wins/games:null,winStreak:last?streak:0,lossStreak:last?0:streak};
}
export const STARTER_CARD={id:'feint',charges:2} as const;
export function freshProfile(now:number,generation:string):Profile{
  const strategies=Object.fromEntries(SELECTABLE_ACTIVE_IDS.map(id=>[id,{charges:0,expiresAtMs:0}])) as Profile['strategies'];
  strategies[STARTER_CARD.id].charges=STARTER_CARD.charges;
  return {generation,nextMatchSequence:1,maxObservedTime:now,settings:{...DEFAULT_SETTINGS},careerWins:0,coins:0,recentResults:[],wonBefore:false,dryWins:0,
    strategies,strategyLoadout:[],activeMatch:null,latestResult:null,choice:null};
}
export function availableStrategies(p:Profile,now:number):ActiveCardId[]{
  return SELECTABLE_ACTIVE_IDS.filter(id=>{
    const card=p.strategies[id];
    return card.charges>0||card.expiresAtMs>now;
  });
}
export function strategyLoadoutOf(p:Profile,now:number):ActiveCardId[]{
  return availableStrategies(p,now);
}

/** Keep the opening deck and cast history intact for AI, combos and ongoing effects. */
export function removeSpentOrders(p:Profile):void{
  const match=p.activeMatch;
  if(!match?.chargeOnUse)return;
  const orders=match.battle.factions.find(f=>f.id==='P')!.orders!;
  orders.equipped=orders.equipped.filter(id=>{
    if(match.cardKinds?.[id]!=='charges'||p.strategies[id].charges>0)return true;
    orders.readyAt[id]=0;
    return false;
  });
}

// The optional video loan still requires a trade on a crowded rack.
export const LOAN_SWAP_THRESHOLD=6;
// Defensive and recall orders only. Granting a card never applies its effect.
export const TEMPORARY_CARDS:readonly ActiveCardId[]=['rampart','recall'];
function temporaryOffer(match:Match){
  const b=match.battle;
  if(match.chargeOnUse!==true||!match.cardKinds||match.temporaryCard!==undefined||b.status!=='paused'||b.result)return null;
  const orders=b.factions.find(f=>f.id==='P'&&!f.eliminated)?.orders;
  if(!orders||!validStrategyLoadout(orders.equipped))return null;
  const deck=orders.equipped;
  const full=deck.length>=LOAN_SWAP_THRESHOLD;
  const replacements=full?deck.filter(id=>!b.maneuverUses?.[id]&&orders.readyAt[id]===0):[];
  if(full&&!replacements.length)return null;
  // A borrowed wall must not enable the extra troops from the supply combo.
  const withSupply=deck.includes('supply')||!!b.maneuverUses?.supply;
  const choices=TEMPORARY_CARDS.filter(id=>!deck.includes(id)&&!b.maneuverUses?.[id]&&
    (id!=='rampart'||!withSupply||replacements.includes('supply')));
  return choices.length?{choices,replacements,withSupply}:null;
}
export function temporaryChoices(match:Match):ActiveCardId[]{
  return temporaryOffer(match)?.choices??[];
}
export function replaceableCards(match:Match):ActiveCardId[]{
  return temporaryOffer(match)?.replacements??[];
}
export function canGrantTemporaryCard(match:Match,card:ActiveCardId,replace?:ActiveCardId):boolean{
  const offer=temporaryOffer(match);
  if(!offer?.choices.includes(card))return false;
  if(card==='rampart'&&offer.withSupply)return replace==='supply';
  return replace===undefined?!offer.replacements.length:offer.replacements.includes(replace);
}
export function grantTemporaryCard(match:Match,card:ActiveCardId,replace?:ActiveCardId):boolean{
  if(!canGrantTemporaryCard(match,card,replace))return false;
  const orders=match.battle.factions.find(f=>f.id==='P')!.orders!;
  orders.equipped=replace===undefined?[...orders.equipped,card]:orders.equipped.map(id=>id===replace?card:id);
  match.temporaryCard=card;
  return true;
}

const INTRO_CARDS:ActiveCardId[]=['march','feint','barrage','mobilize'];
export const DRY_LIMIT=5;
export function generateRewards(
  firstWin:boolean,
  dryWins:number,
  random:()=>number,
  previous?:readonly Reward[],
  currentStacks?:Partial<Record<DailyBuffId,number>>,
):Reward[]{
  const activePool=SELECTABLE_ACTIVE_IDS.filter(id=>!previous?.some(o=>o.kind==='charges'&&o.cardId===id));
  const nonMaxDaily=DAILY_BUFF_IDS.filter(id=>(currentStacks?.[id]??0)<MAX_DAILY_BUFF_STACKS);
  const freshDaily=nonMaxDaily.filter(id=>!previous?.some(o=>o.kind==='daily'&&o.buffId===id));
  const dailyPool=freshDaily.length?freshDaily:nonMaxDaily;

  const options:Reward[]=[];
  const dailyChance=dryWins>=DRY_LIMIT?1:.35+Math.max(0,dryWins-1)*.12;
  const includeDaily=dailyPool.length>0&&(firstWin||!!previous||dryWins>=DRY_LIMIT||random()<dailyChance);
  if(includeDaily){
    const buffId=dailyPool[Math.floor(random()*dailyPool.length)]!;
    options.push({kind:'daily',buffId});
  }
  while(options.length<3){
    const needIntro=firstWin&&!options.some(o=>o.kind==='charges');
    const candidates=needIntro?INTRO_CARDS.filter(id=>activePool.includes(id)):activePool;
    const source=candidates.length?candidates:activePool;
    const cardId=source[Math.floor(random()*source.length)]!;
    activePool.splice(activePool.indexOf(cardId),1);
    options.push({kind:'charges',cardId,charges:random()<.5?2:3});
  }
  return options;
}
export function rerollChoice(p:Profile,id:string,random:()=>number):boolean{
  const receipt=p.latestResult,choice=p.choice;
  if(p.activeMatch||!receipt?.won||receipt.matchId!==id||receipt.claimed||!choice||choice.id!==id||choice.rerolled)return false;
  const stacks=activeDailyBuffs(p.dailyBuffs,p.maxObservedTime);
  const options=generateRewards(receipt.firstWin,p.dryWins,random,choice.options,stacks);
  p.choice={id,options,rerolled:true};
  p.dryWins=0;
  return true;
}
// Consume the defeat receipt and issue one charge in the same transaction as replay.
export function grantAssistCard(p:Profile,id:string,now:number,random:()=>number):ActiveCardId|null{
  const receipt=p.latestResult;
  if(p.activeMatch||p.choice||!receipt||receipt.matchId!==id||receipt.won||receipt.claimed)return null;
  const untimed=SELECTABLE_ACTIVE_IDS.filter(key=>p.strategies[key].expiresAtMs<=now);
  const missing=untimed.filter(key=>!p.strategies[key].charges);
  const candidates=missing.length?missing:untimed.length?untimed:SELECTABLE_ACTIVE_IDS;
  const cardId=candidates[Math.floor(random()*candidates.length)];
  if(!cardId||p.strategies[cardId].charges===Number.MAX_SAFE_INTEGER)return null;
  p.strategies[cardId].charges++;
  p.latestResult=null;
  return cardId;
}
export function settleMatch(p:Profile,id:string,random:()=>number):Settlement{
  if(p.latestResult?.matchId===id)return p.latestResult;
  const b=p.activeMatch?.battle;
  if(!b||b.id!==id||b.status!=='finished'||!b.result||p.choice)throw Error('对局尚未结束');
  const won=b.result.independentWinner==='P',firstWin=won&&!p.wonBefore;
  const openingPoints=rankPointsOf(p);
  const coinsEarned=battlePay(openingPoints,won).total;
  if(!Number.isSafeInteger(p.coins+coinsEarned)||!Number.isSafeInteger(p.careerWins+Number(won)))throw Error('战绩或金币超出范围');
  const {camps,troops}=b.result.stats.find(row=>row.faction==='P')!;
  if(won){
    const stacks=activeDailyBuffs(p.dailyBuffs,p.maxObservedTime);
    const options=generateRewards(firstWin,p.dryWins,random,undefined,stacks);
    p.careerWins++;
    p.wonBefore=true;
    p.dryWins=options.every(o=>o.kind==='charges')?Math.min(DRY_LIMIT,p.dryWins+1):0;
    p.choice={id,options};
  }
  p.rankPoints=applyRankOutcome(openingPoints,won);
  p.shop={matchId:id,offers:rollShop(p,random)};
  p.coins+=coinsEarned;
  p.recentResults=[...p.recentResults,won].slice(-RECENT_MATCHES);
  const battleVideo=p.activeMatch?.temporaryCard!==undefined;
  p.activeMatch=null;
  return p.latestResult={matchId:id,sides:b.factions.length,cities:b.camps.length,
    atMs:b.gameMs,won,firstWin,coinsEarned,claimed:null,stats:{camps,troops},...(battleVideo?{battleVideo:true}:{})};
}
function addStrategy(p:Profile,id:RewardId,now:number,charges:number):void{
  if(isDailyBuffId(id)){
    const stacks=activeDailyBuffs(p.dailyBuffs,now);
    stacks[id]=Math.min(MAX_DAILY_BUFF_STACKS,(stacks[id]??0)+1);
    p.dailyBuffs={dayKey:localDayKey(now),stacks};
  }else p.strategies[id].charges+=charges;
}

export function drawSharedStrategy(p:Profile,matchId:string,random:()=>number):boolean{
  const receipt=p.latestResult;
  if(!receipt||p.activeMatch||receipt.matchId!==matchId||receipt.shareCard!==undefined)return false;
  // Reserve room for an outstanding three-way choice, even for a nearly full inventory.
  const pool=SELECTABLE_ACTIVE_IDS.filter(id=>Number.isSafeInteger(p.strategies[id].charges+1+(p.choice?3:0)));
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)return false;
  const card=pool[Math.floor(roll*pool.length)];
  if(!card)return false;
  addStrategy(p,card,p.maxObservedTime,1);
  receipt.shareCard=card;
  return true;
}

export const SHOP_SIZE=3;
export const SHOP_PRICES={charges:10,daily:30} as const;
function rollShop(p:Profile,random:()=>number):RewardId[]{
  const stacks=activeDailyBuffs(p.dailyBuffs,p.maxObservedTime);
  const daily=DAILY_BUFF_IDS.filter(id=>{
    const reserved=p.choice?.options.some(o=>o.kind==='daily'&&o.buffId===id);
    return (stacks[id]??0)+Number(!!reserved)<MAX_DAILY_BUFF_STACKS;
  });
  const active=SELECTABLE_ACTIVE_IDS.filter(id=>Number.isSafeInteger(p.strategies[id].charges+1+(p.choice?3:0)));
  const offers:RewardId[]=[];
  function take(pool:RewardId[]){
    if(pool.length)offers.push(pool.splice(Math.floor(random()*pool.length),1)[0]!);
  }
  take(active);
  take(daily);
  const rest:RewardId[]=[...active,...daily];
  while(offers.length<SHOP_SIZE&&rest.length)take(rest);
  // Even a saturated inventory must not prevent a result from settling.
  if(offers.length<SHOP_SIZE){
    const fallback=SELECTABLE_ACTIVE_IDS.filter(id=>!offers.includes(id));
    while(offers.length<SHOP_SIZE)take(fallback);
  }
  return offers;
}

export function shopOffer(p:Profile,id:RewardId,now:number){
  const daily=isDailyBuffId(id);
  if(!p.shop?.offers.includes(id)||(!daily&&!SELECTABLE_ACTIVE_IDS.includes(id)))return null;
  const price=daily?SHOP_PRICES.daily:SHOP_PRICES.charges;
  const owned=daily?activeDailyBuffs(p.dailyBuffs,now)[id]??0:p.strategies[id].charges;
  const reserved=p.choice?.options.find(o=>rewardIdOf(o)===id);
  const full=daily?owned+Number(!!reserved)>=MAX_DAILY_BUFF_STACKS:
    !Number.isSafeInteger(owned+1+(reserved?.kind==='charges'?reserved.charges:0));
  return {price,owned,full,affordable:p.coins>=price};
}

/** Always price from the catalogue and recheck inventory inside the save transaction. */
export function purchaseStrategy(p:Profile,id:RewardId,now:number):boolean{
  if(!p.shop||p.shop.purchased!==undefined||p.activeMatch||
    (p.latestResult&&p.shop.matchId!==p.latestResult.matchId)||!Number.isSafeInteger(now)||now<p.maxObservedTime)return false;
  const offer=shopOffer(p,id,now);
  if(!offer||offer.full||!offer.affordable||!Number.isSafeInteger(p.coins))return false;
  p.shop.purchased=id;
  p.coins-=offer.price;
  addStrategy(p,id,now,1);
  return true;
}

export function claimChoice(p:Profile,id:string,rewardId:RewardId,now:number):boolean{
  const receipt=p.latestResult;
  if(!receipt?.won||receipt.matchId!==id||receipt.claimed||p.choice?.id!==id)return false;
  const reward=p.choice.options.find(option=>rewardIdOf(option)===rewardId);
  if(!reward)return false;
  addStrategy(p,rewardId,now,reward.kind==='charges'?reward.charges:1);
  receipt.claimed=reward;
  p.choice=null;
  return true;
}
