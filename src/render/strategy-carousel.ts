import type { CardId } from '../core/types.ts';

/** Presentation only: selection and drag position never own inventory or grant rewards. */
export class StrategyCarousel {
  ids:readonly CardId[]=[];
  focus:CardId|null=null;
  position=0;
  private key='';
  private motion:{from:number;to:number;at:number}|null=null;
  configure(key:string,ids:readonly CardId[],preferred:CardId|null):void{
    if(key===this.key)return;
    this.key=key;this.ids=[...ids];this.focus=preferred&&ids.includes(preferred)?preferred:ids[Math.floor(ids.length/2)]??null;
    this.position=Math.max(0,this.focus?ids.indexOf(this.focus):0);this.motion=null;
  }
  select(id:CardId,now:number,reduced:boolean):void{
    if(!this.ids.includes(id))return;
    this.focus=id;const target=this.ids.indexOf(id);
    this.motion=reduced?null:{from:this.position,to:target,at:now};if(reduced)this.position=target;
  }
  sample(now:number,reduced:boolean):number{
    const m=this.motion;if(m){const t=reduced?1:Math.min(1,Math.max(0,(now-m.at)/210));this.position=m.from+(m.to-m.from)*(1-(1-t)**3);if(t===1)this.motion=null;}
    return this.position;
  }
  drag(start:number,dx:number,scale:number):void{
    this.motion=null;let next=start-dx/(132*scale),last=this.ids.length-1;
    if(next<0)next=Math.max(-.25,next*.2);if(next>last)next=Math.min(last+.25,last+(next-last)*.2);this.position=next;
  }
  release(start:number,dx:number,scale:number,now:number,reduced:boolean):CardId|null{
    const step=Math.abs(dx)>=45*scale?(dx<0?1:-1):0;
    const id=this.ids[Math.max(0,Math.min(this.ids.length-1,start+step))]??null;if(id)this.select(id,now,reduced);return id;
  }
  cancel(now:number,reduced:boolean):void{if(this.focus)this.select(this.focus,now,reduced);}
}
