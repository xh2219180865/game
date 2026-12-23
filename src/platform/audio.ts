import { CLIPS, clipPath, eventClip, type Clip } from './sound-bank.ts';
import { DECISIVE_START_MS, isDecisive } from '../core/pace.ts';
import type { Battle, BattleEvent } from '../core/types.ts';

const CAMP_NOTES=[293.7,349.2,392,440,392,349.2,293.7,220] as const;
const BATTLE_NOTES=[146.8,220,174.6,196,220,261.6,293.7,220] as const;

interface AudioParamPort {setValueAtTime(value:number,time:number):unknown;exponentialRampToValueAtTime(value:number,time:number):unknown}
interface AudioNodePort {connect(destination:AudioNodePort):unknown;disconnect():void}
interface VoiceNode extends AudioNodePort {onended:((...args:never[])=>unknown)|null;start(at:number):void;stop(at?:number):void}
interface OscillatorPort extends VoiceNode {type:string;frequency:AudioParamPort}
interface SampleNode extends VoiceNode {buffer:AudioBuffer|null;loop:boolean;playbackRate:{value:number}}
interface GainPort extends AudioNodePort {gain:AudioParamPort}
export interface AudioContextPort {
  state:string;currentTime:number;destination:AudioNodePort;
  createBufferSource?():SampleNode;
  decodeAudioData?(data:ArrayBuffer,ok:(value:AudioBuffer)=>void,fail:()=>void):Promise<AudioBuffer>|void;
  createOscillator():OscillatorPort;createGain():GainPort;
  resume():Promise<unknown>;suspend():Promise<unknown>;
}
interface Sound {key:string;clip?:Clip;frequency:number;end:number;duration:number;priority:number;wave:'sine'|'triangle';pulses?:number;volume?:number}
function tone(key:string,priority:number,frequency:number,end:number,duration:number,wave:Sound['wave']='triangle'):Sound {
  return {key,priority,frequency,end,duration,wave};
}
const comboPitch:Record<NonNullable<BattleEvent['combo']>,number>={
  raid:440,firestorm:587.33,fortress:392,muster:523.25,cutoff:493.88,return:659.25,relief:349.23,
  mutiny:554.37,sweeping:622.25,ruin:369.99,bulwark:415.3,flank:466.16,pierce:698.46,
};
export function eventSound(event:BattleEvent):Sound|null {
  if(event.combo){
    const pitch=comboPitch[event.combo];
    return {...tone('combo',8.5,pitch,pitch*2,.36,'triangle'),pulses:3,volume:.085};
  }
  if((event.rampartBlocked??0)>0)return tone('impact',5,1470,840,.12);
  switch(event.type){
    case 'result':
      return event.faction==='P'?tone('result',9,523,784,.32,'sine'):
        event.amount===1?tone('result',9,330,330,.32,'sine'):tone('result',9,220,165,.32,'sine');
    case 'capture': return tone('capture',8,392,784,.28);
    case 'upgrade': return tone('upgrade',6,1120,1040,.16);
    case 'card':
      switch(event.reason){
        case 'supply': return tone('command',6,494,988,.17,'sine');
        case 'mobilize': return tone('command',6,110,70,.16);
        case 'feint': return tone('command',6,170,80,.21);
        case 'barrage': return {...tone('command',6,1260,135,.24),pulses:4};
        case 'rampart': return tone('command',6,740,560,.15);
        case 'recall': return tone('command',6,990,910,.28);
        case 'ambush': return tone('command',6,205,95,.1);
        case 'defection': return {...tone('command',6,310,620,.22),pulses:2};
        case 'surrender': return tone('command',6,523,784,.2,'sine');
        case 'breach': return tone('command',6,160,55,.26);
        default: return tone('command',6,330,440,.16);
      }
    case 'dispatch': return event.reason==='march'?{...tone('command',6,155,435,.2),pulses:2}:tone('dispatch',4,220,290,.09,'sine');
    case 'arrival':
      if((event.chargeBonus??0)>0)return tone('impact',5,250,65,.14);
      return event.reason==='friendly'?tone('arrival',2,330,392,.09):tone('arrival',2,180,130,.09);
    case 'army-loss': return event.reason==='ambush'&&(event.amount??0)>0?tone('impact',5,195,52,.15):null;
    case 'garrison-loss': return event.reason==='feint'&&(event.amount??0)>0?{...tone('burn',1,120,75,.12),volume:.012}:null;
    case 'fire-spread': return tone('chain',6,670,140,.2);
    case 'tower-shot': return tone('arrow',2,650,180,.07);
    case 'volley': return tone('arrow',2,830,240,.1);
    default:return null;
  }
}

// Observe crossings only. A restored clock, a repeated frame or a skipped second has no backlog.
function drum(b:Readonly<Battle>,before:number):Sound|null {
  if(b.status!=='running'||b.gameMs<=before||!isDecisive(b))return null;
  return before<DECISIVE_START_MS?tone('drum',7,210,55,.32):null;
}
export class GameAudio {
  private context:AudioContextPort|null=null;
  private playedMatch='';
  private restorationVersion=0;
  private lastEvent=0;
  private previous:number|undefined;
  private lastAt=new Map<string,number>();
  private buffers=new Map<Clip,AudioBuffer>();
  private readClip?: (path:string)=>Promise<ArrayBuffer>;
  private loadingContext?:AudioContextPort;
  private musicSource?:SampleNode;
  private voices:{osc:VoiceNode;gain:GainPort;priority:number;end:number}[]=[];
  private bgmVoices:{osc:OscillatorPort;gain:GainPort;end:number}[]=[];
  private bgmStep=0;
  private bgmNextAt=0;
  private bgmMode='';
  private createContext:()=>AudioContextPort;
  private now:()=>number;
  private resumePending:Promise<void>|null=null;
  private stopVersion=0;
  private failureReported=false;
  private onFailure:()=>void;
  constructor(createContext:()=>AudioContextPort=()=>new AudioContext(),now:()=>number=()=>Date.now(),onFailure:()=>void=()=>{}){this.createContext=createContext;this.now=now;this.onFailure=onFailure;}
  private reportFailure():void{if(this.failureReported)return;this.failureReported=true;try{this.onFailure();}catch{/* Reporting cannot block input. */}}
  setSampleLoader(read:(path:string)=>Promise<ArrayBuffer>):void{
    this.readClip=read;this.loadClips();
  }
  private loadClips():void{
    const ctx=this.context,read=this.readClip;
    if(!ctx?.decodeAudioData||!ctx.createBufferSource||!read||this.loadingContext===ctx)return;
    this.loadingContext=ctx;this.buffers.clear();
    // Decode off the input path. An unavailable file only affects its own cue.
    const queue=[...CLIPS];
    const worker=async()=>{
      while(queue.length&&this.context===ctx){
        const key=queue.shift()!;
        try{
          const bytes=await read(clipPath(key));
          const buffer=await new Promise<AudioBuffer>((ok,fail)=>{
            const result=ctx.decodeAudioData!(bytes,ok,fail);
            result?.then(ok,fail);
          });
          if(this.context===ctx&&buffer.duration>0)this.buffers.set(key,buffer);
        }catch(err){if(typeof console!=='undefined'&&console.warn)console.warn(`[audio] failed to load ${key}:`,err);}
      }
    };
    void worker();void worker();
  }
  unlock():void {
    try{
      if(this.context?.state==='closed'){this.stop();this.context=null;this.resumePending=null;}
      this.context??=this.createContext();this.loadClips();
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
    let playerCapture=false,chosen:BattleEvent|undefined;
    for(const event of events){
      if(event.id<=seen)continue;
      this.lastEvent=Math.max(this.lastEvent,event.id);
      if(!enabled)continue;
      const candidate=eventSound(event);
      if(candidate&&(!sound||candidate.priority>sound.priority||candidate.key==='capture'&&sound.key==='capture'&&event.faction==='P')){
        sound=candidate;chosen=event;
      }
      if(event.type==='capture'&&event.faction==='P')playerCapture=true;
    }
    if(!enabled){this.stopEffects();return;}
    if(!sound)return;
    if(sound.key==='result')this.stopMusic();
    const current=()=>this.playedMatch===matchId&&this.restorationVersion===restorationVersion;
    if(chosen){
      const clip=eventClip(chosen);
      sound.clip=chosen.combo?'combo_trigger':clip;
      if(chosen.combo){
        if(this.buffers.has(clip))this.afterResume({...sound,key:'finisher',clip},current);
        // Layer a distinct rising interval over the recorded hit. Without the sample
        // the main voice already synthesizes that interval.
        if(this.buffers.has('combo_trigger'))this.afterResume({...sound,key:'overtone',clip:undefined,volume:.042},current);
      }
      if(chosen.reason==='feint'&&battle?.fireWarnings?.some(w=>w.sourceId===chosen!.targetId)&&this.buffers.has('fire_chain'))
        this.afterResume({...sound,key:'chain',clip:'fire_chain'},current);
    }
    this.afterResume(sound,current);
    if(sound.clip&&this.buffers.has(sound.clip)){
      // Give committed player orders a short attack over the recorded sample.
      if(chosen?.faction==='P'&&sound.key==='command'){
        const pitch=740+sound.frequency*.55;
        this.afterResume({...tone('overtone',6,pitch,pitch*1.5,.09,'sine'),volume:.028},current);
      }
      return;
    }
    if(sound.key==='upgrade')this.afterResume(tone('upgrade-ring',6,2630,2500,.10,'sine'),current);
    if(sound.key==='capture'&&playerCapture)this.afterResume(tone('capture-drum',8,140,55,.18,'sine'),current);
  }
  private emit(sound:Sound):void {
    let osc:VoiceNode|undefined,gain:GainPort|undefined,voice:GameAudio['voices'][number]|undefined;
    try{
      const ctx=this.context,now=this.now();if(!ctx||ctx.state!=='running'||now-(this.lastAt.get(sound.key)??-Infinity)<100)return;
      for(const expired of [...this.voices])if(expired.end<=ctx.currentTime)this.remove(expired,true);
      if(this.voices.length>=4){
        const lowest=[...this.voices].sort((a,z)=>a.priority-z.priority)[0]!;if(lowest.priority>=sound.priority)return;
        this.remove(lowest,true);
      }
      this.lastAt.set(sound.key,now);
      const start=ctx.currentTime;
      const key=sound.clip??(sound.key==='drum'?'capture_flag':sound.key==='warning'?'tactic_mobilize':'ui_click');
      const buffer=sound.key==='overtone'?undefined:this.buffers.get(key);
      if(buffer&&ctx.createBufferSource){
        const node=ctx.createBufferSource();osc=node;node.buffer=buffer;gain=ctx.createGain();
        gain.gain.setValueAtTime(sound.key==='burn'?.04:sound.key==='click'?.19:sound.key==='finisher'?.24:.44,start);
        voice={osc,gain,priority:sound.priority,end:start+buffer.duration};
        osc.connect(gain);gain.connect(ctx.destination);this.voices.push(voice);
        const active=voice;osc.onended=()=>this.remove(active,false);osc.start(start);this.failureReported=false;return;
      }
      const synth=ctx.createOscillator();osc=synth;gain=ctx.createGain();voice={osc,gain,priority:sound.priority,end:start+sound.duration+.01};
      synth.type=sound.wave;synth.frequency.setValueAtTime(sound.frequency,start);synth.frequency.exponentialRampToValueAtTime(sound.end,start+sound.duration);
      // Repeated attacks share a single voice and end with the same oscillator.
      const pulses=sound.pulses??1,step=sound.duration/pulses;
      gain.gain.setValueAtTime(.0001,start);
      for(let i=0;i<pulses;i++){
        gain.gain.exponentialRampToValueAtTime(sound.volume??.14,start+i*step+(sound.key.startsWith('upgrade')?.002:.01));
        gain.gain.exponentialRampToValueAtTime(.0001,start+(i+1)*step);
      }
      osc.connect(gain);gain.connect(ctx.destination);this.voices.push(voice);const active=voice;osc.onended=()=>this.remove(active,false);osc.start(start);osc.stop(voice.end);this.failureReported=false;
    }catch{
      if(voice)this.remove(voice,true);else{if(osc)this.releaseOscillator(osc,true);try{gain?.disconnect();}catch{/* Best-effort native cleanup. */}}
      this.reportFailure();
    }
  }
  private releaseOscillator(osc:VoiceNode,stop:boolean):void {
    try{osc.onended=null;}catch{/* Best-effort native cleanup. */}
    if(stop)try{osc.stop();}catch{/* A native node may already have ended. */}
    try{osc.disconnect();}catch{/* Best-effort native cleanup. */}
  }
  private remove(voice:GameAudio['voices'][number],stop:boolean):void {
    this.voices=this.voices.filter(v=>v!==voice);this.releaseOscillator(voice.osc,stop);try{voice.gain.disconnect();}catch{/* Best-effort native cleanup. */}
  }
  private removeBgm(voice:GameAudio['bgmVoices'][number],stop:boolean):void {
    this.bgmVoices=this.bgmVoices.filter(v=>v!==voice);this.releaseOscillator(voice.osc,stop);try{voice.gain.disconnect();}catch{/* Best-effort native cleanup. */}
  }
  private emitBgm(frequency:number,end:number,duration:number,wave:Sound['wave'],volume:number):void {
    let osc:OscillatorPort|undefined,gain:GainPort|undefined,voice:GameAudio['bgmVoices'][number]|undefined;
    try{
      const ctx=this.context;if(!ctx||ctx.state!=='running')return;
      for(const expired of [...this.bgmVoices])if(expired.end<=ctx.currentTime)this.removeBgm(expired,true);
      if(this.bgmVoices.length>=4)this.removeBgm(this.bgmVoices[0]!,true);
      const start=ctx.currentTime;osc=ctx.createOscillator();gain=ctx.createGain();voice={osc,gain,end:start+duration+.02};
      osc.type=wave;osc.frequency.setValueAtTime(frequency,start);osc.frequency.exponentialRampToValueAtTime(end,start+duration);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(volume,start+Math.min(.035,duration*.25));
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(gain);gain.connect(ctx.destination);this.bgmVoices.push(voice);
      const active=voice;osc.onended=()=>this.removeBgm(active,false);osc.start(start);osc.stop(voice.end);
    }catch{
      if(voice)this.removeBgm(voice,true);else{if(osc)this.releaseOscillator(osc,true);try{gain?.disconnect();}catch{/* Best-effort native cleanup. */}}
    }
  }
  musicTick(enabled:boolean,page:string,battle?:Readonly<Battle>):void {
    if(!enabled||page==='pause'||page==='loading'||page==='recovery'||page==='result'||(page==='battle'&&!!battle?.result)){this.stopMusic();return;}
    const ctx=this.context;if(!ctx||ctx.state!=='running')return;
    const mode=page==='battle'&&battle?.status==='running'?(isDecisive(battle)?'decisive':'battle'):'camp';
    const track=mode==='camp'?'camp':'battle',buffer=this.buffers.get(track);
    if(this.musicSource&&(this.bgmMode==='camp')!==(mode==='camp'))this.stopMusic();
    if(buffer&&ctx.createBufferSource){
      try{
        if(!this.musicSource){
          this.stopMusic();
          const node=ctx.createBufferSource();this.musicSource=node;node.buffer=buffer;node.loop=true;
          const gain=ctx.createGain();this.musicGain=gain;
          gain.gain.setValueAtTime(.22,ctx.currentTime);node.connect(gain);gain.connect(ctx.destination);
          node.start(ctx.currentTime);
        }
        if(this.bgmMode!==mode)this.musicSource.playbackRate.value=mode==='decisive'?1.12:1;
        this.bgmMode=mode;return;
      }catch{this.stopMusic();this.buffers.delete(track);}
    }
    const now=this.now();
    if(this.bgmMode!==mode){this.bgmMode=mode;this.bgmStep=0;this.bgmNextAt=now;}
    if(now<this.bgmNextAt)return;
    const step=this.bgmStep++,interval=mode==='camp'?1250:mode==='decisive'?560:780;
    this.bgmNextAt=now+interval;
    const notes=mode==='camp'?CAMP_NOTES:BATTLE_NOTES,freq=notes[step%notes.length]!;
    this.emitBgm(freq,freq*.997,mode==='camp'?.95:.44,'triangle',mode==='camp'?.05:.055);
    if(step%4===0){
      if(mode==='camp')this.emitBgm(step%8===0?146.8:110,step%8===0?146.4:109.7,1.05,'sine',.04);
      else this.emitBgm(96,46,.24,'sine',.065);
    }
  }
  stopEffects():void {this.stopVersion++;for(const voice of [...this.voices])this.remove(voice,true);}
  private musicGain?:GainPort;
  stopMusic():void {
    if(this.musicSource)this.releaseOscillator(this.musicSource,true);
    try{this.musicGain?.disconnect();}catch{/* Native context already disposed. */}
    this.musicSource=undefined;this.musicGain=undefined;
    for(const voice of [...this.bgmVoices])this.removeBgm(voice,true);
    this.bgmNextAt=0;this.bgmMode='';
  }
  stop():void {this.stopEffects();this.stopMusic();}
  suspend():void {this.stop();try{if(this.context?.state==='running')void this.context.suspend().catch(()=>{});}catch{/* Audio failure cannot block a game pause. */}}
  dispose():void {
    this.stop();
    this.buffers.clear();
    this.lastAt.clear();
    this.loadingContext=undefined;
    const ctx=this.context as (AudioContextPort&{close?:()=>Promise<unknown>})|null;
    this.context=null;
    this.resumePending=null;
    try{void ctx?.close?.().catch?.(()=>{});}catch{/* Best-effort native cleanup. */}
  }
}
