import {COMBO_RULES,COMBO_WINDOW_MS} from '../core/strategy-combos.ts';
import {linkedShips,liveLink,SPREAD} from '../core/chibi.ts';
import { armyRoadSpeed, recallSpeed, validManeuverState } from '../core/maneuvers.ts';
import {validStrategyStats} from '../core/battle-review.ts';
import {careerStage,fieldForProfile,preset} from '../core/conquest.ts';
import { computerOrders } from '../core/ai-config.ts';
import { cityAbilityLayout, weaponOf, STONE, weaponInterval } from '../core/city-abilities.ts';
import { roadKind, isBattlefield, sameTopology, validTopology, TEMPLATE_MAPS } from '../core/topology.ts';
import { FEINT, MARCH, MOVEMENT, ROAD_SPEED, RAMPART, RECALL, SURRENDER, campCapacity, mobilizeCapacity } from '../core/config.ts';
import { compare, isFraction, ONE, ZERO } from '../core/fraction.ts';
import { travelTime, volleyOffset } from '../core/geometry.ts';
import { battleMap, connected, MAPS } from '../core/maps.ts';
import { SELECTABLE_ACTIVE_IDS, validStrategyLoadout, tacticCooldown } from '../core/tactics.ts';
import { dailyBuffBonus, isDailyBuffId, MAX_DAILY_BUFF_STACKS, validDayKey } from '../core/daily-buffs.ts';
import {LOAN_SWAP_THRESHOLD,SHOP_PRICES,SHOP_SIZE,DEFAULT_SETTINGS,DRY_LIMIT,INTERSTITIAL_GAMES,rankPointsOf,RECENT_MATCHES,rewardIdOf,TEMPORARY_CARDS,type Profile,type Reward} from '../core/progress.ts';
import type { ActiveCardId, Battle, Faction } from '../core/types.ts';
import {battlePay} from '../core/ranks.ts';

function requireValue(ok:unknown,reason:string):asserts ok { if(!ok)throw new Error(reason); }
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function counts(value:unknown,ids:readonly string[]):boolean {return record(value)&&Object.keys(value).length===ids.length&&ids.every(id=>integer(value[id]));}

export function validateBattle(value:unknown):asserts value is Battle {
  requireValue(record(value),'战场格式不完整');const b=value as unknown as Battle;
  requireValue(text(b.id)&&b.rulesetId==='tc-v1'&&b.ruleRevision==='1.8'&&Object.prototype.hasOwnProperty.call(MAPS,b.mapId),'战场规则不兼容');
  if(b.mapId==='A04'||b.mapId==='A05'||b.mapId==='A06'||b.topology!==undefined)requireValue(validTopology(b.topology)&&TEMPLATE_MAPS[b.topology.template]===b.mapId,'地图生成版本或种子异常');
  requireValue(!('ai' in b)&&!('difficulty' in b)&&(b.aiStage===undefined||!b.topology?.pool&&integer(b.aiStage)&&b.aiStage<=3),'战场配置异常');
  requireValue(b.tuningVersion===1&&b.engagementVersion===1&&b.strategyVersion===1&&validStrategyStats(b.strategyStats),'战斗规则或策略统计异常');
  if(b.playerBuffs!==undefined){
    requireValue(record(b.playerBuffs)&&Object.entries(b.playerBuffs).every(([k,v])=>isDailyBuffId(k)&&integer(v)&&v>0&&v<=MAX_DAILY_BUFF_STACKS),'当日军阵加成异常');
  }
  const map=battleMap(b);
  requireValue(integer(b.gameMs)&&integer(b.nextEntityId)&&b.nextEntityId>0&&integer(b.nextEventId)&&b.nextEventId>0,'战场时钟或序号异常');
  requireValue(['running','paused','finished'].includes(b.status)&&typeof b.hasPlayerDispatch==='boolean','战场状态异常');
  requireValue(Array.isArray(b.camps)&&b.camps.length===map.camps.length&&Array.isArray(b.factions)&&Array.isArray(b.armies),'战场实体异常');
  const ids=[...new Set(map.camps.flatMap(c=>c.owner?[c.owner]:[]))];
  requireValue(b.factions.length===ids.length&&new Set(b.factions.map(f=>f.id)).size===ids.length,'阵营重复或缺失');
  for(const f of b.factions){
    if(f.aiLastUpgradeAt!==undefined)requireValue(f.id!=='P'&&integer(f.aiLastUpgradeAt)&&f.aiLastUpgradeAt<=b.gameMs,'电脑升级时钟异常');
    requireValue(f.tuningVersion===1&&ids.includes(f.id)&&typeof f.eliminated==='boolean','阵营资产异常');
    requireValue(record(f.orders)&&validStrategyLoadout(f.orders.equipped),'策略卡配置异常');
    requireValue(counts(f.orders.readyAt,SELECTABLE_ACTIVE_IDS),'策略冷却异常');
    for(const id of SELECTABLE_ACTIVE_IDS)requireValue(f.orders.readyAt[id]<=b.gameMs+tacticCooldown(b,id,f.id)&&
      (f.orders.equipped.includes(id)||f.orders.readyAt[id]===0),'策略冷却与携带不一致');
    requireValue(integer(f.lastActionSequence)&&integer(f.nextAiAtMs),'阵营序号异常');
    if(f.id!=='P'&&!f.eliminated&&b.status!=='finished')requireValue(f.nextAiAtMs>b.gameMs,'电脑事件已过期');
  }
  if(b.maneuverUses!==undefined){
    const player=b.factions.find(f=>f.id==='P')!;
    requireValue(record(b.maneuverUses)&&Object.entries(b.maneuverUses).every(([id,n])=>
      SELECTABLE_ACTIVE_IDS.some(key=>key===id)&&integer(n)&&n>0)&&
      Object.values(b.maneuverUses).reduce((sum,n)=>sum+n,0)<=player.lastActionSequence,'单局策略施放记录异常');
  }
  // A final charge can leave a marching army, fire or recall guard behind.
  const hasOrder=(f:Faction,id:ActiveCardId)=>f.orders!.equipped.includes(id)||f.id==='P'&&!!b.maneuverUses?.[id];
  requireValue(new Set(b.camps.map(c=>c.id)).size===b.camps.length,'营地 ID 重复');
  const campSeeds=map.camps;
  const eventId=(id:unknown)=>integer(id)&&id>0&&id<b.nextEventId;
  const abilities=cityAbilityLayout(map,b.topology?.seed,b.topology?.version);
  for(const c of b.camps){
    const seed=campSeeds.find(s=>s.id===c.id);requireValue(seed,'未知营地');
    requireValue(c.x===seed.x&&c.y===seed.y&&c.type===seed.type&&[1,2,3].includes(c.tier),'营地配置异常');
    requireValue(c.owner===null||ids.includes(c.owner),'营地归属异常');
    const owner=b.factions.find(f=>f.id===c.owner);
    requireValue(integer(c.garrison)&&c.garrison<=mobilizeCapacity(campCapacity(c,owner,b)),'驻军数量异常');
    requireValue(isFraction(c.credit)&&compare(c.credit,ZERO)>=0&&compare(c.credit,ONE)<0,'生产余量异常');
    requireValue(isFraction(c.bonusBudget)&&compare(c.bonusBudget,ZERO)>=0,'增募预算异常');
    requireValue(integer(c.mobilizeUntil)&&integer(c.feintUntil),'效果时刻异常');
    requireValue((c.mobilizeUntil===0||c.mobilizeUntil>b.gameMs)&&(c.feintUntil===0||c.feintUntil>b.gameMs),'效果已过期');
    requireValue(c.mobilizeUntil>0||compare(c.bonusBudget,ZERO)===0,'无鼓令却存在预算');
    requireValue(c.garrison<campCapacity(c,owner,b)||(c.mobilizeUntil>b.gameMs&&c.garrison<mobilizeCapacity(campCapacity(c,owner,b)))||compare(c.credit,ZERO)===0,'满营不应保留生产额度');
    requireValue(c.owner!==null||(compare(c.credit,ZERO)===0&&c.mobilizeUntil===0&&c.feintUntil===0),'中立营地不能生产或携带效果');
    if(c.spreadUntil!==undefined)requireValue(b.mapId==='A05'&&linkedShips(c.id).length&&integer(c.spreadUntil)&&
      c.spreadUntil>b.gameMs&&c.spreadUntil<=b.gameMs+SPREAD.durationMs&&c.spreadUntil>=SPREAD.delayMs+SPREAD.durationMs&&
      c.feintUntil>=c.spreadUntil&&(c.feintUntil-c.spreadUntil)%1000===0,'连船燃烧时段异常');
    if(c.playerFire!==undefined)requireValue(b.strategyVersion===1&&!!c.owner&&c.owner!=='P'&&Array.isArray(c.playerFire)&&
      c.playerFire.length>0&&c.playerFire.length<=(b.maneuverUses?.feint??0)&&c.playerFire.every((from,i,starts)=>
        integer(from)&&(!i||from>starts[i-1]!)&&(
          c.spreadUntil===from+SPREAD.durationMs||
          from>=(c.spreadUntil??0)&&from+FEINT.durationMs<=c.feintUntil&&
          (c.feintUntil-from)%1000===0)),'火攻时段异常');
    if(c.comboTag!==undefined)requireValue(record(c.comboTag)&&SELECTABLE_ACTIVE_IDS.includes(c.comboTag.card)&&integer(c.comboTag.atMs)&&c.comboTag.atMs<=b.gameMs,'连携标记异常');
    if(c.surrenderUntil!==undefined||c.surrenderFaction!==undefined)requireValue(!!c.owner&&integer(c.surrenderUntil)&&c.surrenderUntil>b.gameMs&&c.surrenderUntil<=b.gameMs+SURRENDER.durationMs&&typeof c.surrenderFaction==='string'&&ids.includes(c.surrenderFaction)&&c.surrenderFaction!==c.owner,'招降标记异常');
    if(c.barrageUntil!==undefined)requireValue(!!c.owner&&c.owner!=='P'&&integer(c.barrageUntil)&&c.barrageUntil>b.gameMs&&c.barrageUntil<=b.gameMs+COMBO_WINDOW_MS,'箭雨连携标记异常');
    if(c.fireHit!==undefined){
      const hit=c.fireHit;
      requireValue(record(hit)&&eventId(hit.eventId)&&c.playerFire&&c.playerFire[0]!<=b.gameMs&&
        ['burn','arrows','both'].includes(hit.kind)&&(hit.kind==='burn'||b.strategyStats?.barrage)&&
        (hit.kind==='arrows'||b.strategyStats?.burned&&c.playerFire[0]!+1000<=b.gameMs),'火攻组合记录异常');
    }
    if(c.returnEvent!==undefined)requireValue(c.owner==='P'&&c.recallUntil&&eventId(c.returnEvent)&&b.maneuverUses?.recall,'回防组合记录异常');
    if(c.recallUntil!==undefined)requireValue(b.strategyVersion===1&&!!owner&&hasOrder(owner,'recall')&&
      integer(c.recallUntil)&&c.recallUntil>b.gameMs&&c.recallUntil<=b.gameMs+RECALL.guardMs+COMBO_RULES.return.extendMs,'收兵守城期限异常');
    requireValue(c.ability===abilities.get(c.id)&&integer(c.defenseCredit)&&c.defenseCredit<10000&&(b.engagementVersion===1&&c.type==='fort'||c.ability==='wood'||(c.rampartUntil??0)>b.gameMs||c.recallUntil!==undefined||(c.owner==='P'&&dailyBuffBonus(b.playerBuffs,'guard')>0)||c.defenseCredit===0),'城池能力或减伤余量异常');
    requireValue(integer(c.rampartUntil)&&(c.rampartUntil===0||c.owner!==null&&c.rampartUntil>b.gameMs&&c.rampartUntil<=b.gameMs+RAMPART.durationMs+COMBO_RULES.fortress.extendMs+COMBO_RULES.bulwark.extendMs),'铁壁期限异常');
    if(c.controlHits!==undefined)requireValue(c.owner&&record(c.controlHits)&&
      Object.entries(c.controlHits).every(([id,at])=>id!==c.owner&&['E1','E2','E3'].includes(id)&&integer(at)&&at<=b.gameMs),'控场记录异常');
    const weapon=weaponOf(b,c);
    requireValue(weapon&&c.owner ? integer(c.nextShotAtMs)&&(weapon==='fire'||c.nextShotAtMs>b.gameMs)&&(c.nextShotAtMs<=b.gameMs+weaponInterval(weapon,1)) : c.nextShotAtMs===null,'塔射节拍异常');
    requireValue(c.nextSiegeAtMs===undefined||weapon==='stone'&&c.owner&&integer(c.nextSiegeAtMs)&&c.nextSiegeAtMs>b.gameMs&&c.nextSiegeAtMs<=b.gameMs+STONE.siegeMs,'炮击节拍异常');
  }
  if(b.fireWarnings!==undefined){
    const warnings=b.fireWarnings;
    requireValue(b.mapId==='A05'&&b.status!=='finished'&&Array.isArray(warnings)&&warnings.length>0&&warnings.length<=3,'连船预警异常');
    const pairs=new Set<string>();
    for(const [i,w] of warnings.entries()){
      requireValue(record(w)&&liveLink(b,w)&&integer(w.atMs)&&w.atMs>=SPREAD.delayMs&&w.atMs>b.gameMs&&
        w.atMs<=b.gameMs+SPREAD.delayMs&&(!i||w.atMs>=warnings[i-1]!.atMs),'连船预警异常');
      const source=b.camps.find(c=>c.id===w.sourceId)!,cast=w.atMs-SPREAD.delayMs;
      const actor=b.factions.find(f=>f.id===w.faction),key=w.sourceId+w.targetId;
      requireValue(!pairs.has(key)&&actor?.lastActionSequence&&hasOrder(actor,'feint')&&
        (source.feintUntil-cast)%1000===0&&(source.playerFire?.[0]===cast)===(w.faction==='P')&&
        warnings.filter(v=>v?.sourceId===w.sourceId).every(v=>v.faction===w.faction&&v.atMs===w.atMs),'连船火源异常');
      pairs.add(key);
    }
  }
  for(const f of b.factions)requireValue(f.eliminated===!b.camps.some(c=>c.owner===f.id),'阵营存活状态异常');
  requireValue(new Set(b.armies.map(a=>a.id)).size===b.armies.length,'兵团 ID 重复');
  requireValue(validManeuverState(b),'调度机制或路线异常');
  for(const a of b.armies){
    const source=b.camps.find(c=>c.id===a.sourceId),target=b.camps.find(c=>c.id===a.targetId),f=b.factions.find(f=>f.id===a.faction);
    requireValue(source&&target&&source!==target&&f&&!f.eliminated&&text(a.id),'在途兵团归属异常');
    requireValue(connected(b,source.id,target.id),'在途道路不相连');
    if(a.targetChanged!==undefined)requireValue(b.strategyVersion&&a.targetChanged===true,'目标易主记录异常');
    if(a.suppliedAgainst!==undefined||a.rushedAgainst!==undefined)requireValue(b.strategyVersion&&target.owner==='P'&&a.faction!=='P'&&
      (a.suppliedAgainst===undefined||eventId(a.suppliedAgainst)&&b.strategyStats?.supplied)&&
      (a.rushedAgainst===undefined||eventId(a.rushedAgainst)&&b.maneuverUses?.march),'援军组合记录异常');
    if(a.route!==undefined){
      const r=a.route;
      requireValue(record(r)&&a.faction==='P'&&a.relayTargetId===undefined&&Array.isArray(r.ids)&&
        r.ids.length>=3&&r.ids.length<=b.camps.length&&new Set(r.ids).size===r.ids.length&&
        integer(r.index)&&r.index+1<r.ids.length&&integer(r.startedAtMs)&&
        (r.index===0?r.startedAtMs===a.departedAtMs:r.startedAtMs<a.departedAtMs)&&
        r.ids[r.index]===(a.maneuver?.returning?target:source).id&&
        r.ids[r.index+1]===(a.maneuver?.returning?source:target).id&&
        r.ids.every((id,i)=>text(id)&&(!i||connected(b,r.ids[i-1]!,id))),'跨城路线异常');
    }
    if(a.relayTargetId!==undefined){
      const end=b.camps.find(c=>c.id===a.relayTargetId);
      requireValue(a.faction==='P'&&source.owner==='P'&&target.owner==='P'&&end&&end!==source&&end!==target&&connected(b,target.id,end.id),'续派路线异常');
      requireValue(b.armies.filter(other=>other.relayTargetId&&other.targetId===target.id).length===1,'中转续派重复');
    }
    requireValue(integer(a.initialCount)&&integer(a.remainingCount)&&a.remainingCount>0&&a.remainingCount<=a.initialCount,'在途人数异常');
    requireValue(record(a.from)&&record(a.to)&&a.from.x===source.x&&a.from.y===source.y&&a.to.x===target.x&&a.to.y===target.y,'在途路径异常');
    const minimumSpeed=MOVEMENT.base*ROAD_SPEED[roadKind(b.topology,source.id,target.id)]/100;
    const maximumSpeed=MARCH.speedLimit;
    requireValue(Number.isFinite(a.speed)&&a.speed>=minimumSpeed&&a.speed<=maximumSpeed&&integer(a.departedAtMs)&&a.departedAtMs<=b.gameMs&&integer(a.arrivalAtMs)&&a.arrivalAtMs>b.gameMs,'在途时间或速度异常');
    if(a.interceptedAt!==undefined)requireValue(b.engagementVersion===1&&integer(a.interceptedAt)&&a.interceptedAt>a.departedAtMs&&a.interceptedAt<=b.gameMs&&a.remainingCount<a.initialCount&&
      (a.maneuver?.returning?source:target).type==='archery','迎击记录异常');
    const home=b.camps.find(c=>c.id===(a.route?.ids[0]??a.maneuver?.homeId??source.id))!;
    const troop={barracks:'infantry',archery:'archer',relay:'cavalry',fort:'guard'}[home.type];
    requireValue(typeof a.inspired==='boolean'&&(!a.inspired||home.ability==='drum'),'出征鼓舞异常');
    if(a.defected!==undefined)requireValue(a.defected===true&&!!a.maneuver,'倒戈兵团记录异常');
    if(a.charging!==undefined){
      requireValue(a.charging===true&&b.tuningVersion===1&&!a.maneuver?.returning&&hasOrder(f,'march'),'急行突击异常');
    }
    if(a.route||a.charging||(b.topology?.version??0)>=6){
      const returning=a.maneuver?.returning;
      const speed=(march:boolean)=>armyRoadSpeed(b,a,f,march);
      // Recall clears charging, so either legal departure speed can be the original one.
      requireValue(returning?a.speed===recallSpeed(speed(false))||a.speed===recallSpeed(speed(true)):
        a.speed===speed(!!a.charging),a.charging?'急行出发速度异常':'道路速度异常');
    }
    requireValue((a.defected||a.troopType===troop)&&(!!a.maneuver||a.arrivalAtMs-a.departedAtMs===travelTime(source,target,a.speed)),'在途兵种或旅时异常');
    if(a.troopType==='archer'&&!a.maneuver?.returning&&!a.defected){
      requireValue(a.maneuver?integer(a.volleyCheckAtMs):a.volleyCheckAtMs===a.departedAtMs+volleyOffset(source,target,a.arrivalAtMs-a.departedAtMs),'齐射时刻异常');
      requireValue(a.volleyState==='pending'||a.volleyState==='fired'||a.volleyState==='skipped','齐射状态异常');
      requireValue(a.volleyState==='pending'?a.volleyCheckAtMs!>b.gameMs:a.volleyCheckAtMs!<=b.gameMs,'齐射阶段异常');
      requireValue(a.volleyState==='skipped'?['friendly','empty','zeroDamage'].includes(a.volleySkipReason!):a.volleySkipReason===null,'齐射跳过原因异常');
    }else requireValue(a.volleyCheckAtMs===null&&a.volleyState===null&&a.volleySkipReason===null,'非弓兵携带齐射状态');
  }
  requireValue((b.status==='finished')===(b.result!==null),'终局状态不一致');
  const live=b.factions.filter(f=>!f.eliminated);
  const lost=!live.some(f=>f.id==='P');
  requireValue(!!b.result===(lost||live.length===1),'战场终局条件不符');
  if(b.result)requireValue(b.result.atMs===b.gameMs&&b.result.reason===(lost?'eliminated':'last-camp')&&
    b.result.independentWinner===(live.length===1?live[0]!.id:null),'终局记录异常');
}

function validReward(value:unknown):value is Reward{
  if(!record(value))return false;
  if(value.kind==='charges')return Object.keys(value).length===3&&SELECTABLE_ACTIVE_IDS.some(id=>value.cardId===id)&&(value.charges===2||value.charges===3);
  if(value.kind==='daily')return Object.keys(value).length===2&&isDailyBuffId(value.buffId);
  return false;
}
export function validateProfile(value:unknown):asserts value is Profile{
  requireValue(record(value),'本地记录格式异常');
  const p=value as unknown as Profile;
  requireValue(text(p.generation)&&integer(p.nextMatchSequence)&&p.nextMatchSequence>0&&integer(p.maxObservedTime),'本地记录序号异常');
  const ad=p.adBreak;
  requireValue(ad===undefined||record(ad)&&Object.keys(ad).length===2&&integer(ad.games)&&ad.games<=INTERSTITIAL_GAMES&&
    integer(ad.lastAtMs)&&ad.lastAtMs<=p.maxObservedTime,'插屏记录异常');
  requireValue(p.lastField===undefined||isBattlefield(p.lastField),'上局战场异常');
  requireValue(record(p.settings)&&Object.keys(DEFAULT_SETTINGS).every(k=>typeof p.settings[k as keyof Profile['settings']]==='boolean'),'设置异常');
  requireValue(record(p.strategies)&&Object.keys(p.strategies).length===SELECTABLE_ACTIVE_IDS.length&&
    validStrategyLoadout(p.strategyLoadout)&&(p.manualLoadout===undefined||p.manualLoadout===true),'策略配置异常');
  for(const id of SELECTABLE_ACTIVE_IDS){
    const card=p.strategies[id];
    requireValue(record(card)&&integer(card.charges)&&integer(card.expiresAtMs)&&
      (card.passKind===undefined||card.passKind==='day'||card.passKind==='week'),'策略次数或有效期异常');
  }
  if(p.dailyBuffs!==undefined){
    requireValue(record(p.dailyBuffs)&&validDayKey(p.dailyBuffs.dayKey)&&record(p.dailyBuffs.stacks)&&
      Object.entries(p.dailyBuffs.stacks).every(([k,v])=>isDailyBuffId(k)&&integer(v)&&v>0&&v<=MAX_DAILY_BUFF_STACKS),'当日军阵记录异常');
  }
  requireValue(integer(p.coins),'金币余额异常');
  requireValue(integer(p.careerWins)&&p.wonBefore===(p.careerWins>0)&&integer(p.dryWins)&&p.dryWins<=DRY_LIMIT&&
    p.dryWins<=Math.max(0,p.careerWins-1)&&!('conquest' in p)&&!('difficulty' in p)&&!('difficulty' in p.settings),'生涯记录异常');
  if(p.rankPoints!==undefined)requireValue(integer(p.rankPoints)&&p.rankPoints<=p.careerWins,'军衔进度异常');
  requireValue(Array.isArray(p.recentResults)&&p.recentResults.length<=RECENT_MATCHES&&
    Array.from(p.recentResults).every(w=>typeof w==='boolean')&&p.recentResults.filter(Boolean).length<=p.careerWins,'近期战绩异常');
  const active=p.activeMatch,r=p.latestResult,choice=p.choice;
  const lastId=p.generation+'-'+(p.nextMatchSequence-1);
  const shop=p.shop;
  if(shop!==undefined){
    requireValue(record(shop)&&typeof shop.matchId==='string'&&Array.isArray(shop.offers)&&shop.offers.length===SHOP_SIZE&&
      new Set(shop.offers).size===SHOP_SIZE&&Array.from(shop.offers).every(id=>isDailyBuffId(id)||SELECTABLE_ACTIVE_IDS.includes(id))&&
      (shop.purchased===undefined||shop.offers.includes(shop.purchased)),'商店记录异常');
    const sequence=Number(shop.matchId.slice(p.generation.length+1));
    requireValue(integer(sequence)&&sequence>0&&sequence<p.nextMatchSequence&&shop.matchId===p.generation+'-'+sequence&&
      (!r||shop.matchId===lastId)&&(!active||shop.matchId!==lastId),'商店对局记录异常');
  }
  if(active!==null){
    requireValue(record(active)&&r===null&&choice===null&&typeof active.firstBattle==='boolean','对局状态异常');
    const b=active.battle;
    validateBattle(b);
    requireValue(b.id===lastId&&b.topology&&(isBattlefield(b.topology)||sameTopology(b.topology,preset(b.topology.template))),'对局地图异常');
    const expected=computerOrders(p.strategyLoadout.length);
    for(const f of b.factions)if(f.id!=='P')requireValue(JSON.stringify(f.orders!.equipped)===JSON.stringify(expected),'电脑策略卡异常');
    const equipped=b.factions.find(f=>f.id==='P')!.orders!.equipped;
    const kinds=active.cardKinds,opening=p.strategyLoadout,temporary=active.temporaryCard;
    const matching=b.topology.pool
      ? sameTopology(b.topology,p.lastField)&&sameTopology(b.topology,fieldForProfile(b.topology.seed,p))
      : b.aiStage===careerStage(p.careerWins);
    requireValue(active.chargeOnUse===undefined&&!b.topology.pool&&b.aiStage===undefined||
      active.chargeOnUse===true&&matching&&kinds!==undefined,'开战规则快照异常');
    if(kinds!==undefined)requireValue(record(kinds)&&Object.keys(kinds).length===opening.length&&
      opening.every(id=>['charges','day','week'].includes(kinds[id]??'')),'上阵卡种异常');
    const spent=(id:ActiveCardId)=>active.chargeOnUse&&kinds?.[id]==='charges'&&p.strategies[id].charges===0;
    requireValue(SELECTABLE_ACTIVE_IDS.every(id=>!b.maneuverUses?.[id]||equipped.includes(id)||opening.includes(id)&&spent(id)),'单局策略施放记录异常');
    // On resume a previously saved zero-stock slot is removed by GameSession.load.
    const expectedDeck=opening.filter(id=>!spent(id)||equipped.includes(id));
    if(temporary!==undefined){
      const slot=equipped.indexOf(temporary);
      requireValue(active.chargeOnUse===true&&TEMPORARY_CARDS.includes(temporary)&&!opening.includes(temporary)&&slot>=0,'本局临时策略异常');
      requireValue(temporary!=='rampart'||!equipped.includes('supply')&&!b.maneuverUses?.supply,'临时的固若金汤不能与奇兵天降同时使用');
      // Other cards may have run out before or after borrowing.
      if(equipped.length===expectedDeck.length&&opening.length>=LOAN_SWAP_THRESHOLD)expectedDeck[slot]=temporary;
      else if(expectedDeck.length<LOAN_SWAP_THRESHOLD)expectedDeck.push(temporary);
    }
    requireValue(JSON.stringify(equipped)===JSON.stringify(expectedDeck),'开战策略快照异常');
    if(active.chargeOnUse)requireValue(opening.every(id=>kinds![id]!=='charges'||p.strategies[id].charges>0||b.maneuverUses?.[id]),'未施放的次卡缺少库存');
  }
  if(r!==null){
    requireValue(record(r)&&r.matchId===lastId&&integer(r.atMs)&&[2,3,4].includes(r.sides)&&integer(r.cities)&&
      r.cities>=r.sides&&r.cities<=16&&typeof r.firstWin==='boolean'&&typeof r.won==='boolean'&&(!r.firstWin||r.won)&&
      (!r.won||p.wonBefore)&&!('unlocked' in r),'战报异常');
    if(r.coinsEarned!==undefined)requireValue(r.coinsEarned===battlePay(rankPointsOf(p)-Number(r.won),r.won).total&&
      r.coinsEarned<=p.coins+(shop?.purchased?(isDailyBuffId(shop.purchased)?SHOP_PRICES.daily:SHOP_PRICES.charges):0),'军饷结算异常');
    if(r.stats!==undefined)requireValue(record(r.stats)&&integer(r.stats.camps)&&integer(r.stats.troops)&&
      r.stats.camps<=r.cities&&(r.stats.camps>0)===r.won,'战绩异常');
    requireValue(r.claimed===null||r.won&&validReward(r.claimed),'领取记录异常');
    if(r.shareCard!==undefined)requireValue(SELECTABLE_ACTIVE_IDS.includes(r.shareCard)&&
      p.strategies[r.shareCard].charges>0,'转发抽卡记录异常');
    requireValue(r.battleVideo===undefined||r.battleVideo===true,'战报视频标记异常');
  }
  requireValue((choice!==null)===!!(r?.won&&!r.claimed),'待领状态异常');
  if(choice!==null){
    requireValue(record(choice)&&choice.id===lastId&&Array.isArray(choice.options)&&choice.options.length===3&&
      choice.options.every(validReward)&&new Set(choice.options.map(rewardIdOf)).size===3,'奖励选项异常');
    requireValue(choice.rerolled===undefined||choice.rerolled===true&&p.dryWins===0,'换批记录异常');
  }
}
