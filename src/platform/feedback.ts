import type {BattleEvent} from '../core/types.ts';
export type FeedbackEvent='combo'|'capture'|'tactic'|'victory'|'defeat'|'upgrade';
/** Platform effects only; receives already committed session events. */
export interface FeedbackPort {playFeedback(event:FeedbackEvent):void}
export const silentFeedback:FeedbackPort={playFeedback(){}};
export class BattleFeedback {
  private context='';private seen=0;
  private port:FeedbackPort;
  constructor(port:FeedbackPort){this.port=port;}
  consume(events:readonly BattleEvent[],match:string,restoration:number):void{
    const key=`${match}:${restoration}`;if(key!==this.context){this.context=key;this.seen=0;}
    // A defensive combo can be attached to the attacker's arrival or a burn.
    // Give the hit one heavy pulse, even when a capture shares this batch.
    const combo=events.some(e=>e.id>this.seen&&e.combo);
    let struck=false;
    for(const e of events){
      if(e.id<=this.seen)continue;this.seen=e.id;
      if(combo&&e.type!=='result'&&(!e.combo||struck))continue;
      if(e.combo)struck=true;
      const type:FeedbackEvent|null=e.type==='result'?(e.faction==='P'?'victory':'defeat'):e.combo?'combo':e.faction!=='P'?null:e.type==='capture'?'capture':e.type==='upgrade'?'upgrade':e.type==='card'||e.type==='dispatch'&&e.reason==='march'?'tactic':null;
      if(type)try{this.port.playFeedback(type);}catch{/* Feedback failure never interrupts a saved action. */}
    }
  }
}
export function feedbackPort(options:{enabled:()=>boolean;now:()=>number;vibrate:(type:'light'|'medium'|'heavy')=>void;playSound?:(event:FeedbackEvent)=>void}):FeedbackPort{
  let last=-Infinity;
  return {playFeedback(event){
    options.playSound?.(event);
    if(!options.enabled())return;
    const now=options.now();if(now-last<500&&event!=='combo'&&event!=='victory'&&event!=='defeat')return;last=now;
    try{options.vibrate(event==='combo'?'heavy':event==='victory'||event==='capture'?'medium':'light');}catch{/* Unsupported native capability. */}
  }};
}
