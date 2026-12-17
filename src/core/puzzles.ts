import {advanceSimulation,cloneBattle} from './ai.ts';
import {applyBattleAction,createBattle,factionOf} from './battle.ts';
import {weaponInterval,weaponOf} from './city-abilities.ts';
import {CHIBI} from './chibi.ts';
import {campCapacity} from './config.ts';
import {SELECTABLE_ACTIVE_IDS} from './tactics.ts';
import {GUANDU,isPreset,roadId,PRESET_SEEDS,PRESET_TOPOLOGY,TEMPLATE_MAPS,validTopology} from './topology.ts';
import type {ActiveCardId,Battle,BattleAction,FactionId,TopologySpec} from './types.ts';

export type PlayerOrder=BattleAction extends infer A ? A extends BattleAction ? Omit<A,'sequence'|'faction'> : never : never;
export interface PuzzleStep {atMs:number;move:PlayerOrder}
export interface Puzzle {
  id:string; title:string; topology:TopologySpec; durationMs:number;
  targetId:string; goal:string; hint:string; cards:ActiveCardId[];
  positions:{id:string;owner:FactionId;garrison:number}[];
  raid?:{sourceId:string;targetId:string;waves?:number};
  solution:PuzzleStep[];
}
export interface PuzzleBest {date:string;id:string;moves:number}
export interface PuzzleRun {
  date:string; puzzle:Puzzle; practice:boolean; steps:PuzzleStep[];
  waitingStart?:boolean;
  outcome?:'cleared'|'failed'|'expired';
}

const radial={version:PRESET_TOPOLOGY,template:'radial',seed:PRESET_SEEDS.radial} as const;
const home='A01-P1',west='A01-N2',south='A01-N4',east='A01-E1',tower='A01-N5';
const base='A04-P1',depot='A04-N2',bank='A05-P1',southMiddle='A05-N7',southEnd='A05-N8';
const position=(id:string,owner:FactionId,garrison:number)=>({id,owner,garrison});
const card=(atMs:number,cardId:Exclude<ActiveCardId,'march'>,targetId:string):PuzzleStep=>({atMs,move:{kind:'card',cardId,targetId}});
const send=(atMs:number,sourceId:string,targetId:string,march=false):PuzzleStep=>({atMs,move:{kind:'dispatch',sourceId,targetId,march}});
const attack={sourceId:south,targetId:home},reinforce={sourceId:east,targetId:south};
// Versioned IDs keep scores separate when a position or its rules change.
export const PUZZLES:Puzzle[]=[
  {
    id:'one-v1',title:'一兵之差',topology:radial,durationMs:10000,
    targetId:south,goal:'夺取下方中立营',hint:'先在左下征兵。等能派出的兵超过守军，再向右拖兵。',
    cards:['mobilize'],positions:[position(home,'P',9)],
    solution:[card(1500,'mobilize',home),send(3500,home,south)],
  },
  {
    id:'west-v2',title:'火烧连营',topology:radial,durationMs:10000,
    targetId:west,goal:'占住左中弓兵营',hint:'火攻压住猛火油，再从左下急行北上。',
    cards:['feint','march'],positions:[position(home,'P',26),position(west,'E2',16)],
    solution:[card(1500,'feint',west),send(2400,home,west,true)],
  },
  {
    id:'divert-v1',title:'围魏救赵',topology:radial,durationMs:11000,
    targetId:south,goal:'夺下底部中营',hint:'绿军南下，别死守。趁末城还在，向右急行抢下蓝营。',
    cards:['march'],positions:[position(home,'P',22),position(west,'E2',42),position(south,'E1',4)],
    raid:{sourceId:west,targetId:home},solution:[send(1500,home,south,true)],
  },
  {
    id:'south-v1',title:'绝地反击',topology:radial,durationMs:12000,
    targetId:home,goal:'守住左下步兵营',hint:'蓝军已在路上。点铁壁，再点左下红城，让铁壁覆盖敌人到达的时刻。',
    cards:['rampart','barrage'],positions:[position(home,'P',6),position(south,'E1',36)],
    raid:attack,solution:[card(2000,'rampart',home)],
  },
  {
    id:'cut-v1',title:'断其援路',topology:radial,durationMs:6500,
    targetId:south,goal:'夺下底部中营',hint:'先在底部两座蓝营之间设伏，再从左下急行抢营。',
    cards:['ambush','march'],positions:[position(home,'P',28),position(south,'E1',4),position(east,'E1',24)],
    raid:reinforce,solution:[card(1500,'ambush',roadId(east,south)),send(2500,home,south,true)],
  },
  {
    id:'arrows-v1',title:'箭无虚发',topology:radial,durationMs:9000,
    targetId:south,goal:'夺下底部中营',hint:'先从左下派兵。等蓝军快进营时，对底部中营放箭雨。',
    cards:['barrage'],positions:[position(home,'P',36),position(south,'E1',3)],
    raid:{...reinforce,waves:3},solution:[send(1800,home,south),card(4500,'barrage',south)],
  },
  {
    id:'delay-v1',title:'空城退敌',topology:radial,durationMs:6000,
    targetId:home,goal:'守住左下空营',hint:'空营挡不住大军，尽早在来路设伏，把敌军拖到结算之后。',
    cards:['ambush'],positions:[position(home,'P',0),position(south,'E1',50)],
    raid:attack,solution:[card(1800,'ambush',roadId(south,home))],
  },
  {
    id:'relief-v1',title:'千里驰援',topology:radial,durationMs:8000,
    targetId:south,goal:'守住底部中营',hint:'从左下红城急行增援，抢在箭塔守军之前入营。',
    cards:['march'],positions:[position(home,'P',28),position(south,'P',1),position(tower,'E2',34)],
    raid:{sourceId:tower,targetId:south},solution:[send(3300,home,south,true)],
  },
  {
    id:'grain-v1',title:'乌巢劫粮',topology:GUANDU,durationMs:9000,
    targetId:depot,goal:'抢占左侧西仓',hint:'先用箭雨削弱西仓，再从左下急行攻入，截断供粮。',
    cards:['barrage','march'],positions:[position(base,'P',26),position(depot,'E2',14)],
    solution:[card(1500,'barrage',depot),send(2200,base,depot,true)],
  },
  {
    id:'chain-v1',title:'赤壁借火',topology:CHIBI,durationMs:9000,
    targetId:southEnd,goal:'夺下最南的船',hint:'火攻南中船，沿金线传火。左下派兵向右抢南首船。',
    cards:['feint'],positions:[position(bank,'P',32),position(southMiddle,'E1',22),position(southEnd,'E1',13)],
    solution:[card(1500,'feint',southMiddle),send(2500,bank,southEnd)],
  },
];

function check(ok:unknown):asserts ok {if(!ok)throw new RangeError('残局题面或解法无效');}
export function puzzleCleared(b:Battle,p:Puzzle):boolean{
  return !!b.result&&b.camps.some(c=>c.id===p.targetId&&c.owner==='P');
}

/** Reject a broken puzzle before showing it. Replay uses the live AI, clock and order checks. */
export function preparePuzzle(p:Puzzle):Battle {
  check(p&&[p.id,p.title,p.goal,p.hint].every(s=>typeof s==='string'&&s.trim())&&
    validTopology(p.topology)&&isPreset(p.topology)&&
    p.topology.version===({radial:PRESET_TOPOLOGY,pass:7,poisson:8,guandu:9,chibi:10,hulao:11} as const)[p.topology.template]&&
    Number.isSafeInteger(p.durationMs)&&p.durationMs>0&&p.durationMs<=90000);
  check(Array.isArray(p.cards)&&p.cards.length>0&&p.cards.length<=6&&new Set(p.cards).size===p.cards.length&&
    Array.from(p.cards).every(id=>SELECTABLE_ACTIVE_IDS.includes(id)));
  const b=createBattle(TEMPLATE_MAPS[p.topology.template],{id:p.id,topology:p.topology,ai:{version:2,difficulty:'normal'}});
  b.deadlineMs=p.durationMs;
  factionOf(b,'P')!.orders!.equipped=[...p.cards];
  check(b.camps.some(c=>c.id===p.targetId)&&Array.isArray(p.positions));
  const changed=new Set<string>();
  for(const pos of p.positions){
    const c=b.camps.find(c=>c.id===pos.id),owner=factionOf(b,pos.owner);
    check(c&&owner&&!changed.has(c.id)&&Number.isSafeInteger(pos.garrison)&&pos.garrison>=0&&pos.garrison<=campCapacity(c,owner));
    changed.add(c.id);
    c.owner=owner.id;c.garrison=pos.garrison;
    const kind=weaponOf(b,c);
    c.nextShotAtMs=kind?weaponInterval(kind,c.tier):null;
  }
  check(b.factions.every(f=>b.camps.some(c=>c.owner===f.id)));
  if(p.raid){
    const {sourceId,targetId,waves=1}=p.raid,faction=b.camps.find(c=>c.id===sourceId)?.owner;
    check(faction&&faction!=='P'&&Number.isSafeInteger(waves)&&waves>0);
    for(let sequence=1;sequence<=waves;sequence++){
      check(applyBattleAction(b,{kind:'dispatch',sourceId,targetId,faction,sequence}).ok);
    }
  }
  check(Array.isArray(p.solution)&&p.solution.length);
  const trial=cloneBattle(b);
  for(const {atMs,move} of p.solution){
    check(Number.isSafeInteger(atMs)&&atMs>=trial.gameMs&&atMs<p.durationMs);
    advanceSimulation(trial,atMs);
    check(applyBattleAction(trial,{...move,faction:'P',sequence:factionOf(trial,'P')!.lastActionSequence+1}).ok);
  }
  advanceSimulation(trial,p.durationMs);
  check(puzzleCleared(trial,p));
  const idle=cloneBattle(b);
  advanceSimulation(idle,p.durationMs);
  check(!puzzleCleared(idle,p));
  return b;
}

export function dailyPuzzle(date:string):Puzzle {
  const ms=Date.parse(date+'T00:00:00Z');
  check(Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date);
  const day=ms/86400000;
  return PUZZLES[((day%PUZZLES.length)+PUZZLES.length)%PUZZLES.length]!;
}
