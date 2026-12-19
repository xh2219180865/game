import { checksum } from '../src/app/storage.ts';
import { advanceBattle, applyBattleAction, factionOf, createBattle } from '../src/core/battle.ts';
import { BASE_ACTIVE_IDS } from '../src/core/config.ts';
import type { AiDifficulty } from '../src/core/ai-config.ts';
import type { ActionResult, Battle, BattleAction, BattleEvent, Camp, FactionId } from '../src/core/types.ts';

export const HOLD_MS=90000;
export const CORE='A01-N5', SOUTH='A01-N4', REAR='A01-P1';
const north='A01-N1',west='A01-N2',east='A01-N3';
export const names:Record<string,string>={
  [CORE]:'长坂桥',[SOUTH]:'南营',[REAR]:'后营',[west]:'西路',[north]:'北路',[east]:'东路',
  'A01-E1':'东渡','A01-E2':'西岭','A01-E3':'东岭',
};

// Reuse the nine-site road graph. Each attack spends half the actual garrison.
// Taking an enemy's staging camp cancels its later orders.
const orders=[
  [5,north],[13,west],[21,east],[28,west,REAR],[33,north],[38,west],[43,east],
  [49,north],[54,east],[59,west],[64,north],[69,east],[74,west],[79,north],[85.7,east],
] as const;
function waves(difficulty:AiDifficulty){
  return orders.flatMap(([second,from,to=CORE])=>
    difficulty==='beginner'&&[38,59,74].includes(second)?[]:[{atMs:second*1000,from,to}]);
}
type Command=Omit<Extract<BattleAction,{kind:'dispatch'}>,'sequence'|'faction'|'relayTargetId'> |
  Omit<Extract<BattleAction,{kind:'card'}>,'sequence'|'faction'>;
type Outcome='held'|'lost'|'cleared'|'quit';
export interface Trial {
  difficulty:AiDifficulty;
  battle:Battle;
  schedule:ReturnType<typeof waves>;
  log:{atMs:number;command:Command}[];
  report:null|{outcome:Outcome;atMs:number;won:boolean;garrison:number;cities:number};
}
export function createTrial(difficulty:AiDifficulty):Trial{
  if(difficulty!=='beginner'&&difficulty!=='normal')throw new RangeError('难度无效');
  const battle=createBattle('A01',{id:'changban',strategyLoadout:BASE_ACTIVE_IDS});
  battle.deadlineMs=HOLD_MS;
  function site(id:string,x:number,y:number,owner:Camp['owner'],type:Camp['type'],garrison:number){
    const c=battle.camps.find(c=>c.id===id)!;
    Object.assign(c,{x,y,owner,type,garrison,tier:id===CORE?2:1,nextShotAtMs:null});
    delete c.ability;
    if(id===CORE)c.ability='wood';
    if(id===SOUTH)c.ability='grain';
  }
  site('A01-E2',58,110,null,'archery',8);
  site(north,180,110,'E1','barracks',32);
  site('A01-E3',302,110,null,'archery',8);
  site(west,58,270,'E2','barracks',32);
  // Stacked guard and wood armour keeps the third wave decisive with 23 defenders.
  site(CORE,180,270,'P','fort',23);
  site(east,302,270,'E3','barracks',32);
  site(REAR,58,430,'P','barracks',18);
  site(SOUTH,180,430,'P','relay',24);
  site('A01-E1',302,430,null,'barracks',8);
  return {difficulty,battle,schedule:waves(difficulty),log:[],report:null};
}
function issue(b:Battle,faction:FactionId,command:Command){
  return applyBattleAction(b,{...command,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
}
export function act(t:Trial,command:Command):ActionResult{
  const valid=command.kind==='card'
    ? BASE_ACTIVE_IDS.some(id=>id!=='march'&&id===command.cardId)
    : command.kind==='dispatch'&&!('relayTargetId' in command)&&(command.march===undefined||typeof command.march==='boolean');
  if(!valid)return {ok:false,reason:'试局指令无效',events:[]};
  const result=issue(t.battle,'P',command);
  if(result.ok)t.log.push({atMs:t.battle.gameMs,command:{...command}});
  return result;
}
function finish(t:Trial,outcome:Outcome){
  const b=t.battle,core=b.camps.find(c=>c.id===CORE)!;
  // Never expose the arena tiebreaker as a defence result.
  b.status='finished';b.result=null;
  for(const f of b.factions)f.rank=null;
  t.report={outcome,won:outcome==='held'||outcome==='cleared',atMs:b.gameMs,
    garrison:core.owner==='P'?core.garrison:0,cities:b.camps.filter(c=>c.owner==='P').length};
}
export function quit(t:Trial){if(!t.report)finish(t,'quit');}

export function advance(t:Trial,toMs:number):BattleEvent[]{
  const b=t.battle,events:BattleEvent[]=[];
  if(!Number.isSafeInteger(toMs)||toMs<b.gameMs)throw new RangeError('时间无效');
  while(b.status==='running'&&b.gameMs<toMs){
    const wave=t.schedule.find(w=>w.atMs>b.gameMs);
    // Stop at each arrival group so even a transient loss ends the trial.
    const next=Math.min(toMs,HOLD_MS,wave?.atMs??Infinity,...b.armies.map(a=>a.arrivalAtMs));
    events.push(...advanceBattle(b,next).filter(e=>e.type!=='result'));
    if(!b.camps.some(c=>c.id===CORE&&c.owner==='P'))finish(t,'lost');
    else if(b.gameMs===HOLD_MS)finish(t,'held');
    else if(b.factions.every(f=>f.id==='P'||f.eliminated))finish(t,'cleared');
    else if(wave?.atMs===b.gameMs){
      const owner=b.camps.find(c=>c.id===wave.from)!.owner;
      if(owner&&owner!=='P')events.push(...issue(b,owner,{kind:'dispatch',sourceId:wave.from,targetId:wave.to}).events);
    }
  }
  return events;
}

// Save only player input and the clock. Recompute armies, cooldowns and verdict.
export function snapshot(t:Trial){
  const body=JSON.stringify({difficulty:t.difficulty,atMs:t.battle.gameMs,log:t.log,quit:t.report?.outcome==='quit'});
  return checksum(body)+body;
}
export function restore(raw:string):Trial{
  const body=raw.slice(8);
  if(checksum(body)!==raw.slice(0,8))throw Error('试局校验失败');
  const saved=JSON.parse(body);
  if(!Array.isArray(saved.log)||!Number.isSafeInteger(saved.atMs)||saved.atMs<0||saved.atMs>HOLD_MS||
    typeof saved.quit!=='boolean')throw Error('试局记录无效');
  const t=createTrial(saved.difficulty);
  for(const {atMs,command} of saved.log){
    if(atMs>saved.atMs)throw Error('试局指令无效');
    advance(t,atMs);
    if(!act(t,command).ok)throw Error('试局无法复现');
  }
  advance(t,saved.atMs);
  if(t.battle.gameMs!==saved.atMs||saved.quit&&t.report)throw Error('试局已结束');
  if(saved.quit)quit(t);
  if(!t.report)t.battle.status='paused';
  return t;
}
