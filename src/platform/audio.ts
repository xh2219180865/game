import { decisiveStart } from '../core/pace.ts';
import type { Battle, BattleEvent } from '../core/types.ts';

interface AudioParamPort {setValueAtTime(value:number,time:number):unknown;exponentialRampToValueAtTime(value:number,time:number):unknown}
interface AudioNodePort {connect(destination:AudioNodePort):unknown;disconnect():void}
interface OscillatorPort extends AudioNodePort {type:string;frequency:AudioParamPort;onended:((...args:never[])=>unknown)|null;start(at:number):void;stop(at?:number):void}
interface GainPort extends AudioNodePort {gain:AudioParamPort}
export interface AudioContextPort {
  state:string;currentTime:number;destination:AudioNodePort;
  createOscillator():OscillatorPort;createGain():GainPort;
  resume():Promise<unknown>;suspend():Promise<unknown>;
}
interface Sound {key:string;frequency:number;end:number;duration:number;priority:number;wave:'sine'|'triangle';pulses?:number;volume?:number}
function tone(key:string,priority:number,frequency:number,end:number,duration:number,wave:Sound['wave']='triangle'):Sound {
  return {key,priority,frequency,end,duration,wave};
}
export function eventSound(event:BattleEvent):Sound|null {
  if((event.rampartBlocked??0)>0)return tone('impact',5,1470,840,.12);
  switch(event.type){
    case 'result':
      return event.faction==='P'?tone('result',9,523,784,.32,'sine'):
        event.amount===1?tone('result',9,330,330,.32,'sine'):tone('result',9,220,165,.32,'sine');
    case 'capture': return tone('capture',8,392,784,.28);
    case 'upgrade': return tone('upgrade',6,1120,1040,.16);
    case 'card':
      switch(event.reason){
        case 'mobilize': return tone('command',6,110,70,.16);
        case 'feint': return tone('command',6,170,80,.21);
        case 'barrage': return {...tone('command',6,1260,135,.24),pulses:4};
        case 'rampart': return tone('command',6,740,560,.15);
        case 'recall': return tone('command',6,990,910,.28);
        case 'ambush': return tone('command',6,205,95,.1);
        default: return tone('command',6,330,440,.16);
      }
    case 'dispatch': return event.reason==='march'?{...tone('command',6,155,435,.2),pulses:2}:tone('dispatch',4,220,290,.09,'sine');
    case 'arrival':
      if((event.chargeBonus??0)>0)return tone('impact',5,250,65,.14);
      return event.reason==='friendly'?tone('arrival',2,330,392,.09):tone('arrival',2,180,130,.09);
    case 'army-loss': return event.reason==='ambush'&&(event.amount??0)>0?tone('impact',5,195,52,.15):null;
    case 'garrison-loss': return event.reason==='feint'&&(event.amount??0)>0?{...tone('burn',1,120,75,.12),volume:.012}:null;
    case 'tower-shot': return tone('arrow',2,650,180,.07);
    case 'volley': return tone('arrow',2,830,240,.1);
    default:return null;
  }
}

// Observe crossings only. A restored clock, a repeated frame or a skipped second has no backlog.
function drum(b:Readonly<Battle>,before:number):Sound|null {
  if(b.status!=='running'||b.deadlineMs===null||b.gameMs<=before||b.gameMs>=b.deadlineMs)return null;
  const start=decisiveStart(b);
  if(start===null||b.gameMs<start)return null;
  const left=Math.ceil((b.deadlineMs-b.gameMs)/1000);
  if(left<=10&&b.deadlineMs-before>left*1000)return tone('drum',3,left<=3?190:145,60,.13,'sine');
  return before<start?tone('drum',7,210,55,.32):null;
}
export class GameAudio {
  private context:AudioContextPort|null=null;
  private playedMatch='';
  private restorationVersion=0;
  private lastEvent=0;
  private previous:number|undefined;
  private lastAt=new Map<string,number>();
  private voices:{osc:OscillatorPort;gain:GainPort;priority:number;end:number}[]=[];
  private createContext:()=>AudioContextPort;
  private now:()=>number;
  private resumePending:Promise<void>|null=null;
  private stopVersion=0;
  private failureReported=false;
  private onFailure:()=>void;
  constructor(createContext:()=>AudioContextPort=()=>new AudioContext(),now:()=>number=()=>Date.now(),onFailure:()=>void=()=>{}){this.createContext=createContext;this.now=now;this.onFailure=onFailure;}
  private reportFailure():void{if(this.failureReported)return;this.failureReported=true;try{this.onFailure();}catch{/* Reporting cannot block input. */}}
  unlock():void {
    try{
      if(this.context?.state==='closed'){this.stop();this.context=null;this.resumePending=null;}
      this.context??=this.createContext();
      if((this.context.state==='suspended'||this.context.state==='interrupted')&&!this.resumePending){
        const ctx=this.context,pending=Promise.resolve(ctx.resume()).then(()=>{if(this.context===ctx&&ctx.state!=='running')this.reportFailure();}).catch(()=>this.reportFailure());
        this.resumePending=pending;void pending.then(()=>{if(this.resumePending===pending)this.resumePending=null;});
      }
    }catch{this.stop();this.context=null;this.resumePending=null;this.reportFailure();}
  }
  click(enabled:boolean):void {
    if(!enabled)return;
    this.afterResume(tone('click',1,420,350,.035,'sine'));
  }
  preview():void {
    // An earlier warning may have disappeared when the player opened settings.
    this.failureReported=false;
    this.unlock();
    this.afterResume(tone('preview',1,523,784,.24));
  }
  warning(enabled:boolean):void {
    if(!enabled)return;
    const match=this.playedMatch,version=this.restorationVersion;
    this.afterResume(tone('warning',10,880,440,.28),()=>this.playedMatch===match&&this.restorationVersion===version);
  }
  private afterResume(sound:Sound,stillCurrent:()=>boolean=()=>true):void {
    try{
      if(this.resumePending&&this.context?.state!=='running'){const version=this.stopVersion;void this.resumePending.then(()=>{if(version===this.stopVersion&&stillCurrent())this.emit(sound);});}
      else this.emit(sound);
    }catch{this.reportFailure();}
  }
  play(events:readonly BattleEvent[],enabled:boolean,matchId='',restorationVersion=0,battle?:Readonly<Battle>):void {
    if(this.playedMatch!==matchId||this.restorationVersion!==restorationVersion){
      if(this.playedMatch)this.stop();
      this.playedMatch=matchId;this.restorationVersion=restorationVersion;this.lastEvent=0;
      this.lastAt.clear();this.previous=undefined;
    }
    let sound=battle&&enabled&&this.previous!==undefined?drum(battle,this.previous):null;
    if(battle)this.previous=battle.gameMs;
    const seen=this.lastEvent;
    let playerCapture=false;
    for(const event of events){
      if(event.id<=seen)continue;
      this.lastEvent=Math.max(this.lastEvent,event.id);
      if(!enabled)continue;
      const candidate=eventSound(event);
      if(candidate&&(!sound||candidate.priority>sound.priority))sound=candidate;
      if(event.type==='capture'&&event.faction==='P')playerCapture=true;
    }
    if(!enabled){this.stop();return;}
    if(!sound)return;
    const current=()=>this.playedMatch===matchId&&this.restorationVersion===restorationVersion;
    this.afterResume(sound,current);
    if(sound.key==='upgrade')this.afterResume(tone('upgrade-ring',6,2630,2500,.10,'sine'),current);
    if(sound.key==='capture'&&playerCapture)this.afterResume(tone('capture-drum',8,140,55,.18,'sine'),current);
  }
  private emit(sound:Sound):void {
    let osc:OscillatorPort|undefined,gain:GainPort|undefined,voice:GameAudio['voices'][number]|undefined;
    try{
      const ctx=this.context,now=this.now();if(!ctx||ctx.state!=='running'||now-(this.lastAt.get(sound.key)??-Infinity)<100)return;
      for(const expired of [...this.voices])if(expired.end<=ctx.currentTime)this.remove(expired,true);
      if(this.voices.length>=4){
        const lowest=[...this.voices].sort((a,z)=>a.priority-z.priority)[0]!;if(lowest.priority>=sound.priority)return;
        this.remove(lowest,true);
      }
      this.lastAt.set(sound.key,now);
      const start=ctx.currentTime;osc=ctx.createOscillator();gain=ctx.createGain();voice={osc,gain,priority:sound.priority,end:start+sound.duration+.01};
      osc.type=sound.wave;osc.frequency.setValueAtTime(sound.frequency,start);osc.frequency.exponentialRampToValueAtTime(sound.end,start+sound.duration);
      // Repeated attacks share a single voice and end with the same oscillator.
      const pulses=sound.pulses??1,step=sound.duration/pulses;
      gain.gain.setValueAtTime(.0001,start);
      for(let i=0;i<pulses;i++){
        gain.gain.exponentialRampToValueAtTime(sound.volume??.045,start+i*step+(sound.key.startsWith('upgrade')?.002:.01));
        gain.gain.exponentialRampToValueAtTime(.0001,start+(i+1)*step);
      }
      osc.connect(gain);gain.connect(ctx.destination);this.voices.push(voice);const active=voice;osc.onended=()=>this.remove(active,false);osc.start(start);osc.stop(voice.end);this.failureReported=false;
    }catch{
      if(voice)this.remove(voice,true);else{if(osc)this.releaseOscillator(osc,true);try{gain?.disconnect();}catch{/* Best-effort native cleanup. */}}
      this.reportFailure();
    }
  }
  private releaseOscillator(osc:OscillatorPort,stop:boolean):void {
    try{osc.onended=null;}catch{/* Best-effort native cleanup. */}
    if(stop)try{osc.stop();}catch{/* A native node may already have ended. */}
    try{osc.disconnect();}catch{/* Best-effort native cleanup. */}
  }
  private remove(voice:GameAudio['voices'][number],stop:boolean):void {
    this.voices=this.voices.filter(v=>v!==voice);this.releaseOscillator(voice.osc,stop);try{voice.gain.disconnect();}catch{/* Best-effort native cleanup. */}
  }
  stop():void {this.stopVersion++;for(const voice of [...this.voices])this.remove(voice,true);}
  suspend():void {this.stop();try{if(this.context?.state==='running')void this.context.suspend().catch(()=>{});}catch{/* Audio failure cannot block a game pause. */}}
}
