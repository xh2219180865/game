import {linkedShips,liveLink,SPREAD} from '../core/chibi.ts';
import {MAIN_ROUTE,openStages} from '../core/conquest.ts';
import { recallSpeed, validManeuverState } from '../core/maneuvers.ts';
import {betterScore,STARTER_WINS,weeklyMerit} from '../core/weekly-honors.ts';
import { validPace } from '../core/pace.ts';
import {parseCampaign,sameCampaign,scoreOf} from '../core/campaign.ts';
import {HIGHLIGHT_RULES,selectHighlight,validReview,validStrategyStats} from '../core/battle-review.ts';
import {bonusAvailable,SKIN_IDS,validCosmetics} from '../core/cosmetics.ts';
import {COMBO_RULES,COMBOS} from '../core/strategy-combos.ts';
import {DAILY_DIFFICULTY,DAILY_DURATION,dailyChallenge,isDailyAffix} from '../core/daily.ts';
import { ELITE_ORDERS, validAi } from '../core/ai-config.ts';
import { bulwarkLayers, cityAbilityLayout, weaponOf, STONE, weaponInterval } from '../core/city-abilities.ts';
import { isPreset, roadKind, sameTopology, validTopology, TEMPLATE_MAPS } from '../core/topology.ts';
import { BARRAGE, FEINT, MARCH, MOVEMENT, ROAD_SPEED, RAMPART, RECALL, RANK_MERIT, isRankedPassive, movementSpeed, campCapacity, mobilizeCapacity } from '../core/config.ts';
import { compare, isFraction, ONE, ZERO } from '../core/fraction.ts';
import { travelTime, volleyOffset } from '../core/geometry.ts';
import { battleMap, connected, MAPS } from '../core/maps.ts';
import { ALL_PASSIVE_IDS, HIGHLIGHTS, TUTORIAL_LESSONS, beijingDateAt, unlockedCards, PASSIVE_IDS, tieredMerit, weekIdAt } from '../core/progress.ts';
import { ALL_ACTIVE_IDS, SELECTABLE_ACTIVE_IDS, validStrategyLoadout, tacticCooldown } from '../core/tactics.ts';
import { DRILL_MERIT, FIRST_RANDOM_MERIT, dailyFirstWinAward, firstRandomAward, type Profile } from '../core/progress.ts';
import type { Battle } from '../core/types.ts';

function requireValue(ok:unknown,reason:string):asserts ok { if(!ok)throw new Error(reason); }
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const week=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&weekIdAt(Date.parse(`${v}T00:00:00+08:00`))===v;
function counts(value:unknown,ids:readonly string[]):boolean {return record(value)&&Object.keys(value).length===ids.length&&ids.every(id=>integer(value[id]));}

function passiveSnapshot(value:unknown,ranked:boolean):boolean{
  return record(value)&&PASSIVE_IDS.every(id=>integer(value[id]))&&Object.keys(value).every(id=>
    PASSIVE_IDS.some(key=>key===id)||ranked&&isRankedPassive(id)&&integer(value[id]));
}

export function validateBattle(value:unknown):asserts value is Battle {
  requireValue(record(value),'战场格式不完整');const b=value as unknown as Battle;
  requireValue(text(b.id)&&b.rulesetId==='tc-v1'&&b.ruleRevision==='1.8'&&Object.prototype.hasOwnProperty.call(MAPS,b.mapId),'战场规则不兼容');
  const drill=b.mapId==='L04',tactical=drill||!MAPS[b.mapId].tutorial;
  if(b.mapId==='A04'||b.mapId==='A05'||b.mapId==='A06'||b.topology!==undefined)requireValue(validTopology(b.topology)&&TEMPLATE_MAPS[b.topology.template]===b.mapId,'地图生成版本或种子异常');
  if(b.ai!==undefined)requireValue(record(b.ai)&&Object.keys(b.ai).length===2&&validAi(b.ai.version,b.ai.difficulty)&&!MAPS[b.mapId].tutorial,'电脑难度配置异常');
  if(b.pace!==undefined)requireValue(validPace(b.pace)&&!MAPS[b.mapId].tutorial,'对战节奏配置异常');
  const expected=tactical?1:undefined;
  requireValue(b.tuningVersion===expected&&b.engagementVersion===expected&&b.passiveMilestoneVersion===expected,'战斗调校版本异常');
  requireValue(MAPS[b.mapId].tutorial?b.strategyVersion===undefined&&b.strategyStats===undefined:
    b.strategyVersion===1&&validStrategyStats(b.strategyStats),'策略规则或贡献记录异常');
  if(b.dailyAffix!==undefined)requireValue(isDailyAffix(b.dailyAffix)&&b.tuningVersion===1&&b.topology?.version===5&&
    b.ai?.version===2&&b.ai.difficulty===DAILY_DIFFICULTY&&b.pace?.durationMs===DAILY_DURATION,'每日一图词缀或赛制异常');
  if(b.playerSkin!==undefined)requireValue(!MAPS[b.mapId].tutorial&&SKIN_IDS.includes(b.playerSkin),'皮肤配置异常');
  const map=battleMap(b);
  requireValue(integer(b.gameMs)&&integer(b.nextEntityId)&&b.nextEntityId>0&&integer(b.nextEventId)&&b.nextEventId>0,'战场时钟或序号异常');
  requireValue(['running','paused','finished'].includes(b.status)&&typeof b.awaitingFirstDispatch==='boolean'&&typeof b.hasPlayerDispatch==='boolean','战场状态异常');
  requireValue(b.deadlineMs===(map.tutorial?null:b.pace?.durationMs??240000)&&(b.deadlineMs===null||b.gameMs<=b.deadlineMs),'战场截止时间异常');
  requireValue(!b.awaitingFirstDispatch||((b.mapId==='L01'||drill)&&b.gameMs===0&&!b.hasPlayerDispatch),'练兵引导状态异常');
  if(drill)requireValue(b.awaitingFirstDispatch!==b.hasPlayerDispatch,'奇策破敌引导状态异常');
  if(b.highlights!==undefined){
    const h=b.highlights;
    requireValue(!map.tutorial&&record(h)&&integer(h.blocked)&&typeof h.diversion==='boolean'&&integer(h.barrageArmies)&&
      (h.barrageArmies===0||h.barrageArmies>=HIGHLIGHT_RULES.armies&&h.barrageArmies<=BARRAGE.armies),'单局高光记录异常');
  }
  requireValue(Array.isArray(b.camps)&&b.camps.length===map.camps.length&&Array.isArray(b.factions)&&Array.isArray(b.armies),'战场实体异常');
  const ids=[...new Set(map.camps.flatMap(c=>c.owner?[c.owner]:[]))];
  requireValue(b.factions.length===ids.length&&new Set(b.factions.map(f=>f.id)).size===ids.length,'阵营重复或缺失');
  for(const f of b.factions){
    if(f.aiLastUpgradeAt!==undefined)requireValue(!!b.ai&&f.id!=='P'&&integer(f.aiLastUpgradeAt)&&f.aiLastUpgradeAt<=b.gameMs,'电脑升级时钟异常');
    requireValue(f.tuningVersion===expected&&ids.includes(f.id)&&typeof f.eliminated==='boolean'&&passiveSnapshot(f.passives,tactical&&f.id==='P'),'阵营资产异常');
    if(tactical){
      requireValue(record(f.orders)&&validStrategyLoadout(f.orders.equipped),'策阵配置异常');
      if(b.ai?.difficulty==='elite'&&f.id!=='P')requireValue(ELITE_ORDERS.every((card,i)=>f.orders!.equipped[i]===card),'精锐电脑策阵异常');
      requireValue(counts(f.orders.readyAt,SELECTABLE_ACTIVE_IDS),'策略冷却异常');
      for(const id of SELECTABLE_ACTIVE_IDS)requireValue(f.orders.readyAt[id]<=b.gameMs+tacticCooldown(b,id,f.passives)&&
        (f.orders.equipped.includes(id)||f.orders.readyAt[id]===0),'策略冷却与携带不一致');
    }else requireValue(f.orders===undefined,'基础练兵不使用策略');
    requireValue(integer(f.lastActionSequence)&&integer(f.nextAiAtMs)&&(f.rank===null||(integer(f.rank)&&f.rank>=1&&f.rank<=ids.length)),'阵营序号或名次异常');
    if(f.id!=='P'&&!f.eliminated&&b.status!=='finished')requireValue(f.nextAiAtMs>b.gameMs,'电脑事件已过期');
  }
  if(b.maneuverUses!==undefined){
    const player=b.factions.find(f=>f.id==='P')!;
    const equipped=player.orders?.equipped??[];
    requireValue(record(b.maneuverUses)&&Object.entries(b.maneuverUses).every(([id,n])=>
      equipped.some(key=>key===id)&&integer(n)&&n>0)&&
      Object.values(b.maneuverUses).reduce((sum,n)=>sum+n,0)<=player.lastActionSequence,'单局策略施放记录异常');
  }
  requireValue(new Set(b.camps.map(c=>c.id)).size===b.camps.length,'营地 ID 重复');
  const campSeeds=map.camps;
  const eventId=(id:unknown)=>integer(id)&&id>0&&id<b.nextEventId;
  const abilities=cityAbilityLayout(map,b.topology?.seed,b.topology?.version);
  for(const c of b.camps){
    const seed=campSeeds.find(s=>s.id===c.id);requireValue(seed,'未知营地');
    requireValue(c.x===seed.x&&c.y===seed.y&&c.type===seed.type&&[1,2,3].includes(c.tier),'营地配置异常');
    requireValue(c.owner===null||ids.includes(c.owner),'营地归属异常');
    const owner=b.factions.find(f=>f.id===c.owner);
    requireValue(integer(c.garrison)&&c.garrison<=mobilizeCapacity(campCapacity(c,owner)),'驻军数量异常');
    requireValue(isFraction(c.credit)&&compare(c.credit,ZERO)>=0&&compare(c.credit,ONE)<0,'生产余量异常');
    requireValue(isFraction(c.bonusBudget)&&compare(c.bonusBudget,ZERO)>=0,'增募预算异常');
    requireValue(integer(c.mobilizeUntil)&&integer(c.feintUntil),'效果时刻异常');
    requireValue((c.mobilizeUntil===0||c.mobilizeUntil>b.gameMs)&&(c.feintUntil===0||c.feintUntil>b.gameMs),'效果已过期');
    requireValue(c.mobilizeUntil>0||compare(c.bonusBudget,ZERO)===0,'无鼓令却存在预算');
    requireValue(c.garrison<campCapacity(c,owner)||(c.mobilizeUntil>b.gameMs&&c.garrison<mobilizeCapacity(campCapacity(c,owner)))||compare(c.credit,ZERO)===0,'满营不应保留生产额度');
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
    if(c.fireHit!==undefined){
      const hit=c.fireHit;
      requireValue(record(hit)&&eventId(hit.eventId)&&c.playerFire&&c.playerFire[0]!<=b.gameMs&&
        ['burn','arrows','both'].includes(hit.kind)&&(hit.kind==='burn'||b.strategyStats?.barrage)&&
        (hit.kind==='arrows'||b.strategyStats?.burned&&c.playerFire[0]!+1000<=b.gameMs),'火攻组合记录异常');
    }
    if(c.returnEvent!==undefined)requireValue(c.owner==='P'&&c.recallUntil&&eventId(c.returnEvent)&&b.maneuverUses?.recall,'回防组合记录异常');
    if(c.recallUntil!==undefined)requireValue(b.strategyVersion===1&&!!owner&&owner.orders?.equipped?.includes('recall')&&
      integer(c.recallUntil)&&c.recallUntil>b.gameMs&&c.recallUntil<=b.gameMs+RECALL.guardMs+COMBO_RULES.return.extendMs,'收兵守城期限异常');
    requireValue(c.ability===abilities.get(c.id)&&integer(c.defenseCredit)&&c.defenseCredit<10000&&(b.engagementVersion===1&&c.type==='fort'||c.ability==='wood'||(c.rampartUntil??0)>b.gameMs||c.recallUntil!==undefined||bulwarkLayers(b,c)>0||c.defenseCredit===0),'城池能力或减伤余量异常');
    requireValue(integer(c.rampartUntil)&&(c.rampartUntil===0||c.owner!==null&&c.rampartUntil>b.gameMs&&c.rampartUntil<=b.gameMs+RAMPART.durationMs+COMBO_RULES.fortress.extendMs),'铁壁期限异常');
    if(c.controlHits!==undefined)requireValue(!map.tutorial&&c.owner&&record(c.controlHits)&&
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
        w.atMs<=b.gameMs+SPREAD.delayMs&&w.atMs<b.deadlineMs!&&(!i||w.atMs>=warnings[i-1]!.atMs),'连船预警异常');
      const source=b.camps.find(c=>c.id===w.sourceId)!,cast=w.atMs-SPREAD.delayMs;
      const actor=b.factions.find(f=>f.id===w.faction),key=w.sourceId+w.targetId;
      requireValue(!pairs.has(key)&&actor?.lastActionSequence&&actor.orders?.equipped.includes('feint')&&
        (source.feintUntil-cast)%1000===0&&(source.playerFire?.[0]===cast)===(w.faction==='P')&&
        warnings.filter(v=>v?.sourceId===w.sourceId).every(v=>v.faction===w.faction&&v.atMs===w.atMs),'连船火源异常');
      pairs.add(key);
    }
  }
  for(const f of b.factions)requireValue(f.eliminated===!b.camps.some(c=>c.owner===f.id)&&(!f.eliminated||f.rank!==null),'阵营存活状态异常');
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
    if(a.relayTargetId!==undefined){
      const end=b.camps.find(c=>c.id===a.relayTargetId);
      requireValue(a.faction==='P'&&source.owner==='P'&&target.owner==='P'&&end&&end!==source&&end!==target&&connected(b,target.id,end.id),'续派路线异常');
      requireValue(b.armies.filter(other=>other.relayTargetId&&other.targetId===target.id).length===1,'中转续派重复');
    }
    requireValue(integer(a.initialCount)&&integer(a.remainingCount)&&a.remainingCount>0&&a.remainingCount<=a.initialCount,'在途人数异常');
    requireValue(record(a.from)&&record(a.to)&&a.from.x===source.x&&a.from.y===source.y&&a.to.x===target.x&&a.to.y===target.y,'在途路径异常');
    const minimumSpeed=map.tutorial?MOVEMENT.lessonBase:MOVEMENT.base*ROAD_SPEED[roadKind(b.topology,source.id,target.id)]/100;
    const maximumSpeed=map.tutorial?MOVEMENT.lessonBase*MOVEMENT.lessonCavalry*MARCH.multiplier:MARCH.speedLimit;
    requireValue(Number.isFinite(a.speed)&&a.speed>=minimumSpeed&&a.speed<=maximumSpeed&&integer(a.departedAtMs)&&a.departedAtMs<=b.gameMs&&integer(a.arrivalAtMs)&&a.arrivalAtMs>b.gameMs,'在途时间或速度异常');
    if(a.interceptedAt!==undefined)requireValue(b.engagementVersion===1&&integer(a.interceptedAt)&&a.interceptedAt>a.departedAtMs&&a.interceptedAt<=b.gameMs&&a.remainingCount<a.initialCount&&
      (a.maneuver?.returning?source:target).type==='archery','迎击记录异常');
    const home=a.maneuver?.returning?b.camps.find(c=>c.id===a.maneuver!.homeId)!:source;
    const troop={barracks:'infantry',archery:'archer',relay:'cavalry',fort:'guard'}[home.type];
    requireValue(typeof a.inspired==='boolean'&&(!a.inspired||home.ability==='drum'),'出征鼓舞异常');
    if(a.charging!==undefined){
      requireValue(a.charging===true&&b.tuningVersion===1&&!a.maneuver?.returning&&f.orders?.equipped?.includes('march')!==false,'急行突击异常');
    }
    if(a.charging||(b.topology?.version??0)>=6){
      const departure={...b,gameMs:a.departedAtMs},returning=a.maneuver?.returning;
      const speed=(march:boolean)=>movementSpeed(departure,home,f,march,returning?source.id:target.id);
      // Recall clears charging, so either legal departure speed can be the original one.
      requireValue(returning?a.speed===recallSpeed(speed(false))||a.speed===recallSpeed(speed(true)):
        a.speed===speed(!!a.charging),a.charging?'急行出发速度异常':'道路速度异常');
    }
    requireValue(a.troopType===troop&&(!!a.maneuver||a.arrivalAtMs-a.departedAtMs===travelTime(source,target,a.speed)),'在途兵种或旅时异常');
    if(a.troopType==='archer'&&!a.maneuver?.returning){
      requireValue(a.maneuver?integer(a.volleyCheckAtMs):a.volleyCheckAtMs===a.departedAtMs+volleyOffset(source,target,a.arrivalAtMs-a.departedAtMs),'齐射时刻异常');
      requireValue(a.volleyState==='pending'||a.volleyState==='fired'||a.volleyState==='skipped','齐射状态异常');
      requireValue(a.volleyState==='pending'?a.volleyCheckAtMs!>b.gameMs:a.volleyCheckAtMs!<=b.gameMs,'齐射阶段异常');
      requireValue(a.volleyState==='skipped'?['friendly','empty','zeroDamage'].includes(a.volleySkipReason!):a.volleySkipReason===null,'齐射跳过原因异常');
    }else requireValue(a.volleyCheckAtMs===null&&a.volleyState===null&&a.volleySkipReason===null,'非弓兵携带齐射状态');
  }
  requireValue((b.status==='finished')===(b.result!==null),'终局状态不一致');
  if(b.result)requireValue(integer(b.result.playerRank)&&b.result.playerRank>=1&&b.result.playerRank<=ids.length&&b.result.atMs===b.gameMs&&['last-camp','deadline','eliminated'].includes(b.result.reason),'终局记录异常');
}

function validWeekBest(v:unknown):boolean{
  if(!record(v))return false;
  return integer(v.rank)&&v.rank>=1&&v.rank<=4&&typeof v.won==='boolean'&&(!v.won||v.rank===1)&&integer(v.camps)&&v.camps<=12&&integer(v.troops)&&integer(v.atMs)&&v.atMs<=240000;
}
function uniqueIds(value:unknown,valid:(id:string)=>boolean):value is string[]{
  return Array.isArray(value)&&new Set(value).size===value.length&&value.every(id=>typeof id==='string'&&valid(id));
}
function passiveId(id:string):boolean {
  return /^[a-z][a-zA-Z0-9_-]{0,47}$/.test(id)&&!Object.prototype.hasOwnProperty.call(Object.prototype,id)&&!SELECTABLE_ACTIVE_IDS.some(active=>active===id);
}
function validDay(date:unknown,now:number):boolean {
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const start=Date.parse(`${date}T00:00:00+08:00`);
  return integer(start)&&start<=now&&beijingDateAt(start)===date;
}
function validateProgress(p:Profile):void {
  const route=p.conquest;
  if(route!==undefined){
    requireValue(record(route)&&[1,2,3].includes(route.inherited)&&record(route.best)&&
      Object.entries(route.best).every(([key,score])=>MAIN_ROUTE.some(t=>key===t)&&validWeekBest(score)),'征战舆图记录异常');
    requireValue((!route.best.radial||openStages(p)>=1)&&(!route.best.pass||route.inherited>=2||(route.best.radial?.rank??Infinity)<=2)&&
      (!route.best.poisson||openStages(p)>=3)&&(!route.best.guandu||openStages(p)>=4)&&(!route.best.chibi||openStages(p)>=5)&&
      (!route.best.hulao||openStages(p)>=6),'征战舆图顺序异常');
  }
  if(p.firstRandomUsedOn!==undefined)requireValue(validDay(p.firstRandomUsedOn,p.maxObservedTime),'随机首图日期异常');
  const active=p.unlockedActiveManeuvers,mastery=p.maneuverMastery,lessons=p.tutorialLessons;
  requireValue(uniqueIds(active,id=>SELECTABLE_ACTIVE_IDS.some(key=>key===id))&&ALL_ACTIVE_IDS.every(id=>active.includes(id)),'主动策略解锁记录异常');
  requireValue(record(mastery)&&Object.keys(mastery).length===SELECTABLE_ACTIVE_IDS.length&&SELECTABLE_ACTIVE_IDS.every(id=>{
    const m=mastery[id];
    return record(m)&&integer(m.uses)&&integer(m.qualifiedTriggers)&&typeof m.masteryMark==='boolean';
  }),'主动策略专精记录异常');
  requireValue(uniqueIds(p.unlockedPassives,passiveId)&&
    p.unlockedPassives.every(id=>isRankedPassive(id)?p.tutorialFirstWins.includes('L01')&&p.highestRankPoints>=RANK_MERIT[id]:
      !PASSIVE_IDS.some(key=>key===id)||p.tutorialFirstWins.includes('L01')),'被动兵法解锁记录异常');
  requireValue(record(p.extraPassiveLevels)&&Object.entries(p.extraPassiveLevels).every(([id,n])=>
    passiveId(id)&&!PASSIVE_IDS.some(key=>key===id)&&integer(n)&&(n===0||p.unlockedPassives?.includes(id))),'扩展被动兵法层数异常');
  const h=p.highlightCounts;
  requireValue(record(h)&&Object.keys(h).length===Object.keys(HIGHLIGHTS).length&&
    Object.keys(HIGHLIGHTS).every(id=>integer(h[id as keyof typeof HIGHLIGHTS])),'高光战绩次数异常');
  requireValue(uniqueIds(p.medals,id=>Object.prototype.hasOwnProperty.call(HIGHLIGHTS,id)),'生涯勋章异常');
  const first=p.firstHighlightAt;
  if(first!==undefined)requireValue(record(first)&&Object.entries(first).every(([id,at])=>
    p.medals.some(key=>key===id&&h[key]>0)&&integer(at)&&at<=p.maxObservedTime),'高光首次获得时间异常');
  const last=p.lastHighlightAt;
  if(last!==undefined)requireValue(record(last)&&Object.entries(last).every(([id,at])=>
    p.medals.some(key=>key===id&&h[key]>0)&&integer(at)&&at<=(p.maxObservedTime)&&at>=(first?.[id as keyof typeof h]??0)),'高光最近时间异常');
  if(p.comboCounts!==undefined)requireValue(record(p.comboCounts)&&Object.entries(p.comboCounts).every(([id,n])=>
    Object.hasOwn(COMBOS,id)&&integer(n)),'连携次数异常');
  if(p.dailyChallenge!==null)requireValue(record(p.dailyChallenge)&&validDay(p.dailyChallenge.date,p.maxObservedTime)&&validWeekBest(p.dailyChallenge.best),'每日一图记录异常');
  requireValue(typeof p.weeklyStarterBonusClaimed==='boolean','新周起步礼记录异常');
  requireValue(Array.isArray(lessons)&&lessons.every((id,i)=>id===TUTORIAL_LESSONS[i]&&p.tutorialFirstWins.includes(id)),'练兵课程记录异常');
}
export function validateProfile(value:unknown):asserts value is Profile {
  requireValue(record(value),'存档数据格式异常');const p=value as unknown as Profile;
  requireValue(text(p.generation)&&integer(p.nextMatchSequence)&&p.nextMatchSequence>0,'本地会话编号异常');
  requireValue(integer(p.rankPoints)&&integer(p.highestRankPoints)&&p.highestRankPoints>=p.rankPoints&&integer(p.formalCompleted),'永久军功或进度异常');
  requireValue(validCosmetics(p.cosmetics),'永久外观记录异常');
  requireValue(Array.isArray(p.tutorialFirstWins)&&p.tutorialFirstWins.every(id=>TUTORIAL_LESSONS.some(key=>key===id))&&new Set(p.tutorialFirstWins).size===p.tutorialFirstWins.length,'练兵进度异常');
  requireValue(!p.tutorialFirstWins.includes('L04')||p.tutorialFirstWins.includes('L03'),'练兵解锁顺序异常');
  requireValue(!p.tutorialFirstWins.includes('L03')||p.tutorialFirstWins.includes('L02'),'练兵解锁顺序异常');
  requireValue(!p.tutorialFirstWins.includes('L02')||p.tutorialFirstWins.includes('L01'),'练兵解锁顺序异常');
  requireValue(typeof p.firstDragCompleted==='boolean'&&(!p.tutorialFirstWins.length||p.firstDragCompleted),'拖拽教学记录异常');
  const unlocked=p.unlockedCardIds;
  const expected=unlockedCards(p.tutorialFirstWins);
  requireValue(Array.isArray(unlocked)&&new Set(unlocked).size===unlocked.length&&expected.length===unlocked.length&&unlocked.every(id=>expected.includes(id)),'永久卡池与练兵记录不一致');
  requireValue(week(p.weekId)&&week(p.maxObservedWeek)&&p.weekId===p.maxObservedWeek&&integer(p.maxObservedTime)&&weekIdAt(p.maxObservedTime)===p.weekId,'周与时钟记录异常');
  validateProgress(p);
  requireValue(counts(p.passiveLevels,PASSIVE_IDS)&&integer(p.qualifiedArenaWins),'本周资产异常');
  if(p.strategyLoadout!==undefined)requireValue(validStrategyLoadout(p.strategyLoadout),'策阵配置异常');
  if(p.manualLoadout!==undefined)requireValue(p.strategyLoadout&&validStrategyLoadout(p.manualLoadout)&&
    p.manualLoadout.every(id=>p.unlockedActiveManeuvers.includes(id)),'手配策略异常');
  if(p.weeklyRecord!==undefined){
    const r=p.weeklyRecord;
    requireValue(record(r)&&integer(r.archivedWeeks)&&r.archivedWeeks>0&&integer(r.totalWins)&&integer(r.bestWins)&&integer(r.lastWeekWins)
      &&r.totalWins>=r.bestWins&&r.bestWins>=r.lastWeekWins&&week(r.lastWeekId)&&r.lastWeekId<p.weekId,'永久周战绩异常');
  }
  if(p.weekBest!==undefined)requireValue(validWeekBest(p.weekBest),'本周最佳战绩异常');
  if(p.weeklyHonors!==undefined){
    const r=p.weeklyHonors;
    requireValue(record(r)&&(r.version===2)&&week(r.weekId)&&r.weekId<p.weekId&&r.weekId===p.weeklyRecord?.lastWeekId&&integer(r.champions)&&r.champions===p.weeklyRecord.lastWeekWins&&passiveSnapshot(r.passiveLevels,r.version===2)&&(r.best===null||validWeekBest(r.best))&&typeof r.acknowledged==='boolean','周封赏记录异常');
    if(r.starterBonus!==undefined)requireValue(PASSIVE_IDS.includes(r.starterBonus)&&r.acknowledged&&r.champions>=STARTER_WINS&&
      p.weeklyStarterBonusClaimed&&p.passiveLevels[r.starterBonus]>0,'新周起步礼发放异常');
    requireValue([r.requestedMerit,r.appliedMerit,r.meritBefore,r.meritAfter].every(integer)&&r.requestedMerit===weeklyMerit(r.champions,r.passiveLevels)&&r.appliedMerit===Math.min(r.requestedMerit,Number.MAX_SAFE_INTEGER-r.meritBefore)&&r.meritAfter===r.meritBefore+r.appliedMerit&&p.highestRankPoints>=r.meritAfter,'周封赏军功异常');
  }
  for(const id of PASSIVE_IDS)requireValue(p.passiveLevels[id]===0||unlocked.includes(id),'未解锁被动存在层数');
  requireValue(record(p.settings)&&['sound','music','vibration','reducedMotion'].every(k=>typeof (p.settings as unknown as Record<string,unknown>)[k]==='boolean')&&
    [p.settings.doubleUpgrade,p.settings.slowAim,p.settings.compactDamage].every(v=>v===undefined||typeof v==='boolean'),'设置异常');
  requireValue(record(p.leaderboard)&&typeof p.leaderboard.optedIn==='boolean'&&['off','pending','synced','error'].includes(p.leaderboard.syncStatus)
    &&(p.leaderboard.pendingWins===null||integer(p.leaderboard.pendingWins))&&(p.leaderboard.lastSuccessAt===null||integer(p.leaderboard.lastSuccessAt)),'榜单偏好异常');
  if(p.activeMatch!==null){
    requireValue(record(p.activeMatch),'单局封套异常');const m=p.activeMatch;validateBattle(m.battle);
    if(m.battle.mapId==='L04')requireValue(p.tutorialFirstWins.includes('L03'),'奇策破敌尚未解锁');
    requireValue(m.modeId==='arena-four'?validReview(m.review,m.battle.gameMs)&&m.review.lastEventId<m.battle.nextEventId&&
      !m.review.combos?.some(item=>!m.battle.camps.some(c=>c.id===item.targetId)):m.review===undefined,'战报过程记录异常');
    if(m.challengeCode!==undefined||m.battle.topology?.version===6){const code=parseCampaign(m.challengeCode);requireValue(code&&sameCampaign(code,m.battle),'挑战地图与快照不一致');}
    requireValue(integer(m.realStartedAt)&&m.realStartedAt<=p.maxObservedTime&&week(m.startWeekId)&&weekIdAt(m.realStartedAt)===m.startWeekId,'单局现实时间异常');
    if(m.battle.dailyAffix!==undefined){
      const expected=dailyChallenge(beijingDateAt(m.realStartedAt));
      requireValue(m.firstRandom===undefined&&m.challengeCode===undefined&&
        m.battle.dailyAffix===expected.affix&&sameTopology(expected.topology,m.battle.topology),'每日一图与开局日期不一致');
    }
    if(m.firstRandom!==undefined)requireValue(m.firstRandom===true&&m.modeId==='arena-four'&&
      m.battle.topology?.version===5&&m.challengeCode===undefined&&p.firstRandomUsedOn===beijingDateAt(m.realStartedAt),'随机首图资格异常');
    requireValue(m.modeId===(MAPS[m.battle.mapId].tutorial?'tutorial':'arena-four')&&m.rankedCommitment===(m.modeId==='arena-four'),'单局模式异常');
  }
  const rewardCard=(id:unknown)=>typeof id==='string'&&ALL_PASSIVE_IDS.some(key=>key===id)&&(isRankedPassive(id)?p.unlockedPassives.includes(id):unlocked.some(key=>key===id));
  if(p.latestResult!==null){
    requireValue(record(p.latestResult),'结果格式异常');const r=p.latestResult;
    if(r.durationMs!==undefined)requireValue(r.modeId==='arena-four'&&(r.durationMs===180000||r.durationMs===240000)&&
      (!r.result||r.result.atMs<=r.durationMs)&&(!r.campaignCode||parseCampaign(r.campaignCode)?.durationMs===r.durationMs),'战报时长异常');
    if(r.highlight!==undefined){
      const h=r.highlight;
      requireValue(record(h)&&Object.prototype.hasOwnProperty.call(HIGHLIGHTS,h.id)&&r.modeId==='arena-four'&&r.settlementKind==='natural'&&
        r.result&&Array.isArray(r.result.stats)&&p.highlightCounts[h.id]>0&&p.medals.includes(h.id),'战报高光异常');
      const blocked=h.id==='ironWall'?h.blocked:0,barrageArmies=h.id==='sharpshooter'?h.armies:0;
      requireValue(integer(blocked)&&integer(barrageArmies)&&barrageArmies<=BARRAGE.armies&&
        selectHighlight(r.result,{blocked,barrageArmies,diversion:h.id==='diversion'},r.review?.reversed)?.id===h.id,'战报高光条件异常');
    }
    if(r.firstRandomMerit!==undefined)requireValue(integer(r.firstRandomMerit)&&r.firstRandomMerit>0&&r.firstRandomMerit<=FIRST_RANDOM_MERIT&&r.modeId==='arena-four'&&
      r.settlementKind==='natural'&&r.playerDispatched===true&&r.challengeCode===undefined&&
      p.firstRandomUsedOn!==undefined&&parseCampaign(r.campaignCode)?.topology.version===5,'随机首图军功异常');
    if(r.daily!==undefined)requireValue(record(r.daily)&&validDay(r.daily.date,p.maxObservedTime)&&integer(r.daily.merit)&&
      r.modeId==='arena-four'&&r.durationMs===DAILY_DURATION&&
      r.mapId===TEMPLATE_MAPS[dailyChallenge(r.daily.date).topology.template]&&r.campaignCode===undefined&&
      r.challengeCode===undefined&&r.firstRandomMerit===undefined,'每日一图战报异常');
    if(r.bonusMerit!==undefined)requireValue(integer(r.bonusMerit)&&r.bonusMerit>0&&r.bonusMerit===bonusAvailable({...r,bonusMerit:undefined}),'激励军功记录异常');
    requireValue(r.modeId==='arena-four'?validReview(r.review,r.result?.atMs??r.durationMs)&&validStrategyStats(r.review.strategyStats):r.review===undefined,'战报过程记录异常');
    if(r.newManeuvers!==undefined){
      requireValue((r.modeId==='arena-four'||r.mapId==='L04'&&r.rankDeltaApplied>0)&&r.settlementKind==='natural'&&uniqueIds(r.newManeuvers,id=>
        !ALL_ACTIVE_IDS.some(key=>key===id)&&!!p.unlockedActiveManeuvers?.some(key=>key===id)),'战报策略解锁异常');
    }
    if(r.newCosmetics!==undefined){
      const owned=[...p.cosmetics?.unlockedTitles??[],...p.cosmetics?.unlockedSkins??[]];
      requireValue(Array.isArray(r.newCosmetics)&&new Set(r.newCosmetics).size===r.newCosmetics.length&&r.newCosmetics.every(id=>owned.includes(id)),'战报外观异常');
    }
    if(r.newBanners!==undefined){
      const owned=p.cosmetics?.unlockedBanners??['plain'];
      requireValue(Array.isArray(r.newBanners)&&new Set(r.newBanners).size===r.newBanners.length&&r.newBanners.every(id=>owned.includes(id)),'战报军旗异常');
    }
    if(r.campaignCode!==undefined){const code=parseCampaign(r.campaignCode);requireValue(code&&(!code.fair||r.challengeCode!==undefined)&&r.result&&TEMPLATE_MAPS[code.topology.template]===r.mapId&&JSON.stringify(code.score)===JSON.stringify(scoreOf(r.result)),'战役令与结算不一致');}
    if(r.challengeCode!==undefined){const code=parseCampaign(r.challengeCode),own=parseCampaign(r.campaignCode);requireValue(code&&own&&code.fair===own.fair&&sameTopology(code.topology,own.topology)&&code.durationMs===own.durationMs&&code.aiVersion===own.aiVersion&&code.difficulty===own.difficulty&&code.engagementVersion===own.engagementVersion&&code.tuningVersion===own.tuningVersion,'挑战战报配置异常');}
    requireValue(text(r.matchId)&&Object.prototype.hasOwnProperty.call(MAPS,r.mapId)&&integer(r.settledAt)&&week(r.settlementWeek)&&typeof r.resultAcknowledged==='boolean'&&typeof r.qualified==='boolean','结果基础字段异常');
    requireValue(['natural','forfeit','technical_void'].includes(r.settlementKind)&&['arena-four','tutorial'].includes(r.modeId),'结果分类异常');
    requireValue([r.rankPointsBefore,r.rankPointsAfter,r.highestRankPointsAfter,r.winsBefore,r.winsAfter,r.formalCompletedBefore,r.formalCompletedAfter].every(integer)
      &&integer(r.rankDeltaRequested)&&r.rankDeltaApplied===r.rankDeltaRequested&&r.rankPointsAfter===r.rankPointsBefore+r.rankDeltaApplied,'结果军功异常');
    if(r.firstDrill!==undefined)requireValue(r.firstDrill===true&&r.mapId==='L04'&&r.settlementKind==='natural'&&
      r.result?.independentWinner==='P'&&p.tutorialFirstWins.includes('L04'),'奇策破敌首通记录异常');
    const drillReward=r.firstDrill?Math.min(DRILL_MERIT,Number.MAX_SAFE_INTEGER-r.rankPointsBefore):0;
    if(r.mapId==='L04')requireValue(r.modeId==='tutorial'&&r.rankDeltaRequested===drillReward&&!r.qualified&&Array.isArray(r.fixedChoices)&&!r.fixedChoices.length,'奇策破敌军功异常');
    {
      const natural=r.modeId==='arena-four'&&r.settlementKind==='natural';
      if(natural)requireValue(record(r.result)&&Array.isArray(r.result.stats)&&r.result.stats.some(s=>s.faction==='P')&&integer(r.result.atMs)&&[1,2,3,4].includes(r.result.playerRank),'阶梯军功终局异常');
      requireValue(typeof r.playerDispatched==='boolean','阶梯军功派兵记录异常');
      const participated=r.playerDispatched;
      requireValue(!r.qualified||(natural&&participated&&r.result?.independentWinner==='P'&&r.result.playerRank===1),'冠军资格异常');
      const base=natural?tieredMerit(r.result,r.qualified,participated,r.durationMs,r.review?.combos?.length??0):drillReward;
      if(r.firstRandomMerit!==undefined)requireValue(r.firstRandomMerit===firstRandomAward(r.rankPointsBefore,base),'随机首图军功异常');
      if(r.daily){
        const {date,merit}=r.daily,sameDay=date===beijingDateAt(r.settledAt);
        const score=natural&&r.result&&Array.isArray(r.result.stats)?scoreOf(r.result):null;
        requireValue((natural?validWeekBest(score):r.result===null)&&r.qualified===(natural&&participated&&score?.won===true),'每日一图终局异常');
        if(sameDay&&date===beijingDateAt(p.maxObservedTime)&&participated&&score){
          requireValue(p.dailyChallenge?.date===date&&!betterScore(score,p.dailyChallenge.best,true),'每日一图最佳战绩异常');
        }
        requireValue(!merit||sameDay&&r.qualified&&merit===dailyFirstWinAward(r.rankPointsBefore,base),'每日一图首胜军功异常');
        requireValue(r.rankDeltaRequested===Math.min(base,Number.MAX_SAFE_INTEGER-r.rankPointsBefore)+merit,'每日一图军功结果异常');
      }else requireValue(r.rankDeltaRequested===base+(r.firstRandomMerit??0),'阶梯军功结果异常');
    }
    if(r.openedStage!==undefined){
      const code=parseCampaign(r.campaignCode);
      requireValue(r.modeId==='arena-four'&&r.settlementKind==='natural'&&r.playerDispatched&&!r.challengeCode&&!r.daily&&
        (!code||isPreset(code.topology))&&
        (r.openedStage==='pass'&&r.mapId==='A01'&&r.result&&r.result.playerRank<=2&&p.conquest?.best.radial&&p.conquest.best.radial.rank<=2||
         r.openedStage==='poisson'&&r.mapId==='A02'&&r.qualified&&p.conquest?.best.pass?.won||
         r.openedStage==='guandu'&&r.mapId==='A03'&&r.qualified&&p.conquest?.best.poisson?.won||
         r.openedStage==='chibi'&&r.mapId==='A04'&&r.qualified&&p.conquest?.best.guandu?.won||
         r.openedStage==='hulao'&&r.mapId==='A05'&&r.qualified&&p.conquest?.best.chibi?.won),'舆图解锁战报异常');
    }
    requireValue(Array.isArray(r.fixedChoices)&&r.fixedChoices.every(rewardCard)&&r.fixedChoices.length<=3,'结果候选异常');
  }
  if(p.choice!==null){
    requireValue(record(p.choice),'奖励格式异常');const c=p.choice;
    requireValue(text(c.choiceId)&&text(c.matchId)&&c.kind==='passive'&&c.grantQuantity===1&&week(c.weekId),'奖励标识异常');
    requireValue(['pending','claimed','abandoned','expired'].includes(c.state)&&Array.isArray(c.candidateIds)&&c.candidateIds.length>=1&&c.candidateIds.length<=3
      &&new Set(c.candidateIds).size===c.candidateIds.length&&Array.isArray(c.unlockSnapshot)&&c.unlockSnapshot.every(rewardCard)&&c.candidateIds.every(id=>c.unlockSnapshot.includes(id)),'固定候选异常');
    if(c.refreshed!==undefined)requireValue(c.refreshed===true&&c.candidateIds.length>=2&&c.candidateIds.every(id=>ALL_PASSIVE_IDS.some(key=>key===id))&&
      (p.latestResult?.matchId!==c.matchId||JSON.stringify(p.latestResult.fixedChoices)===JSON.stringify(c.candidateIds)),'封赏刷新记录异常');
    requireValue(c.state==='claimed'?c.selected!==null&&c.candidateIds.includes(c.selected):c.selected===null,'领取状态异常');
    requireValue(c.state!=='pending'||c.weekId===p.weekId,'旧周奖励未到期');
  }
}
