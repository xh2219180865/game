import type {BattleEvent} from '../core/types.ts';
export type FeedbackEvent='combo'|'capture'|'tactic'|'victory'|'defeat'|'upgrade'|'tap'|'snap'|'dispatch';
/** Platform effects only; receives already committed session events. */
export interface FeedbackPort {playFeedback(event:FeedbackEvent):void}
export const silentFeedback:FeedbackPort={playFeedback(){}};
export class BattleFeedback {
  private context='';private seen=0;
  private lastCaptureMs=-Infinity;
  private port:FeedbackPort;
  constructor(port:FeedbackPort){this.port=port;}
  consume(events:readonly BattleEvent[],match:string,restoration:number):void{
    const key=`${match}:${restoration}`;if(key!==this.context){this.context=key;this.seen=0;this.lastCaptureMs=-Infinity;}
    // A defensive combo can be attached to the attacker's arrival or a burn.
    // Give the hit one heavy pulse, even when a capture shares this batch.
    const combo=events.some(e=>e.id>this.seen&&e.combo);
    let struck=false;
    for(const e of events){
      if(e.id<=this.seen)continue;this.seen=e.id;
      if(combo&&e.type!=='result'&&(!e.combo||struck))continue;
      if(e.combo)struck=true;
      let type:FeedbackEvent|null=null;
      if(e.type==='result')type=e.faction==='P'?'victory':'defeat';
      else if(e.combo)type='combo';
      else if(e.faction==='P'){
        if(e.type==='capture'){
          const rapid=e.atMs-this.lastCaptureMs<=3000;
          this.lastCaptureMs=e.atMs;
          type=rapid?'combo':'capture';
        }else if(e.type==='upgrade')type='upgrade';
        else if(e.type==='card'||e.type==='dispatch'&&e.reason==='march')type='tactic';
        else if(e.type==='dispatch')type='dispatch';
      }
      if(type)try{this.port.playFeedback(type);}catch{/* Feedback failure never interrupts a saved action. */}
    }
  }
}
export function feedbackPort(options:{enabled:()=>boolean;now:()=>number;vibrate:(type:'light'|'medium'|'heavy')=>void;playSound?:(event:FeedbackEvent)=>void}):FeedbackPort{
  let last=-Infinity,previous:FeedbackEvent|undefined;
  return {playFeedback(event){
    options.playSound?.(event);
    if(!options.enabled())return;
    const now=options.now();
    // Keep tactile pulses crisp while avoiding buzz overlap on dense frames.
    const interval=event!==previous&&(event==='capture'||event==='tactic')?90:120;
    if(now-last<interval&&event!=='combo'&&event!=='victory'&&event!=='defeat')return;
    last=now;previous=event;
    try{options.vibrate(event==='combo'?'heavy':event==='victory'||event==='capture'?'medium':'light');}catch{/* Unsupported native capability. */}
  }};
}
