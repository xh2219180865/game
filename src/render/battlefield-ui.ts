import { factionColor } from './faction-palette.ts';
import { decisiveCountdownSeconds, decisiveSiegePercent } from '../core/pace.ts';
import type { BattleResult, FactionId } from '../core/types.ts';
import { displayFont } from './typography.ts';
import { drawMobileIcon } from './mobile-icons.ts';
export function formatTime(ms:number):string{
  return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export const FIELD_SIDE:Record<FactionId,string>={P:'我方',E:'蓝方',E1:'蓝方',E2:'绿方',E3:'黄方'};

/** Keep the board and its input anchors fixed; tall screens lend unused lower ground to the orders. */
export function fieldOrderLift(height:number,top:number,bottom:number):number{
  return Math.max(0,Math.min(12,(height-top-bottom-540)*.2));
}

type FieldScore={faction:FactionId;camps:number;troops?:number};

interface FieldGradientCache {
  headerTop:number;headerShade:CanvasGradient|null;
  pauseY:number;pauseGrad:CanvasGradient|null;
  rackY:number;rackBottom:number;rackShade:CanvasGradient|null;
}
const fieldGradients=new WeakMap<CanvasRenderingContext2D,FieldGradientCache>();
function gradientCache(c:CanvasRenderingContext2D):FieldGradientCache{
  let entry=fieldGradients.get(c);
  if(!entry){entry={headerTop:-1,headerShade:null,pauseY:-1,pauseGrad:null,rackY:-1,rackBottom:-1,rackShade:null};fieldGradients.set(c,entry);}
  return entry;
}

export function drawFieldHeader(c:CanvasRenderingContext2D,w:number,top:number,pressed:boolean,stats:readonly FieldScore[],final:BattleResult|null,clock?:{gameMs:number},dispatching=false,cityCount?:number,rightInset=0,pulse=0):void{
  c.save();c.setLineDash([]);c.lineJoin='round';
  const cache=gradientCache(c);
  if(cache.headerTop!==top||!cache.headerShade){
    const shade=c.createLinearGradient(0,0,0,top+94);
    shade.addColorStop(0,'#120B07EC');shade.addColorStop(.58,'#19110CD9');shade.addColorStop((top+80)/(top+94),'#18110BA8');shade.addColorStop(1,'#18110B00');
    cache.headerTop=top;cache.headerShade=shade;
  }
  c.fillStyle=cache.headerShade;c.fillRect(0,0,w,top+94);
  if(!final){
    const y=top+1+(pressed?1:0),px=16,ps=32;
    c.fillStyle='#100805B8';c.fillRect(px+1,y+3,ps,ps);
    if(cache.pauseY!==y||!cache.pauseGrad){
      const pb=c.createLinearGradient(0,y,0,y+ps);pb.addColorStop(0,'#3D2B1E');pb.addColorStop(1,'#1B120C');
      cache.pauseY=y;cache.pauseGrad=pb;
    }
    c.fillStyle=cache.pauseGrad;c.fillRect(px,y,ps,ps);
    c.strokeStyle='#B58E55';c.lineWidth=1.2;c.strokeRect(px+.6,y+.6,ps-1.2,ps-1.2);
    c.fillStyle='#FFE9B545';c.fillRect(px+2,y+1.5,ps-4,1);
    drawMobileIcon(c,px+ps/2,y+ps/2,15,'pause','#F3DFB4');
  }
  c.textBaseline='middle';
  // Reserve the speed toggle's entire touch area even when showing slow aim.
  const bx=108,bw=40;
  const siegePercent=clock?decisiveSiegePercent(clock):0;
  const countdown=clock&&!final?decisiveCountdownSeconds(clock.gameMs):0;
  const showBadge=siegePercent>0||countdown>0;
  if(showBadge){
    const by=top+1,bh=32;
    c.save();
    c.fillStyle=countdown?'#493111E8':'#5A1A10E8';c.fillRect(bx,by,bw,bh);
    c.strokeStyle=countdown?'#DEB260':'#FF9C59CC';c.lineWidth=1;c.strokeRect(bx+.5,by+.5,bw-1,bh-1);
    c.font=`700 ${countdown?11:12}px ${displayFont()}`;c.fillStyle=countdown?'#FFE1A0':'#FFB478';c.textAlign='center';
    c.fillText(countdown?'距总攻':'总攻',bx+bw/2,by+9,bw-6);
    if(pulse>0){
      c.save();c.globalAlpha*=pulse;c.lineWidth=2;c.strokeStyle='#FFF0A4';c.strokeRect(bx+1,by+1,bw-2,bh-2);c.restore();
      c.fillStyle='#FFEAA0';
    }
    c.font=`700 ${11+2*pulse}px sans-serif`;
    c.fillText(countdown?countdown+'秒':'+'+siegePercent+'%',bx+bw/2,by+23,bw-4);
    c.restore();
  }
  const rivals=stats.filter(s=>s.faction!=='P'&&s.camps>0).length;
  // WeChat's gamepad sits to the left of the reported menu capsule.
  // A zero inset means the row is already below it, or this is the web build.
  const rightEdge=w-(rightInset>0?rightInset+44:14);
  const space=Math.max(1,rightEdge-(showBadge?bx+bw+6:bx));
  const compact=space<144;
  const owned=stats.find(s=>s.faction==='P')?.camps??0;
  const enemies=compact?'余敌'+rivals:'余敌 '+rivals+' 家';
  const cities=cityCount?(compact?'占城':'占城 ')+owned+'/'+cityCount:'';
  const fontSize=space<54?10:space<64?11:compact?12:Math.min(16,Math.floor(space/11.5));
  c.textAlign='right';c.font=`650 ${fontSize}px ${displayFont()}`;
  const line=(text:string,y:number)=>{
    c.fillStyle='#0E0602CC';c.fillText(text,rightEdge,y+1.5,space);
    c.fillStyle='#FFE7B1';c.fillText(text,rightEdge,y,space);
  };
  if(space<96&&cities){
    line(enemies,top+9);line(cities,top+24);
  }else line(cities?enemies+(compact?' ':' · ')+cities:enemies,top+17);
  if(dispatching){c.restore();return;}
  const total=stats.reduce((n,s)=>n+s.camps,0),barWidth=w-28;
  let offset=14;
  const slot=barWidth/stats.length;
  for(const [i,side]of stats.entries()){
    const id=side.faction,count=side.camps;
    const span=total?barWidth*count/total:0;
    c.fillStyle=factionColor(id);if(span)c.fillRect(offset,top+35,span,4);offset+=span;
    const label=FIELD_SIDE[id][0]+' '+(count?`${count}城·${side?.troops??0}`:'淘汰');
    c.font=`${id==='P'?700:500} 11px "Courier New", sans-serif`;
    const slotLeft=14+i*slot;
    if(id==='P'&&count){
      c.fillStyle='#5A1E13A8';c.fillRect(slotLeft+1,top+42,slot-3,15);
      c.strokeStyle='#DFB26288';c.lineWidth=1;c.strokeRect(slotLeft+1.5,top+42.5,slot-4,14);
    }
    const max=slot-12,x=slotLeft+slot/2-(Math.min(max,c.measureText(label).width)+9)/2;
    c.fillStyle=count?factionColor(id):'#8D8983';
    c.fillRect(x,top+46,6,7);
    c.strokeStyle='#140B06CC';c.lineWidth=.8;c.strokeRect(x,top+46,6,7);
    c.fillStyle=!count?'#B6ACA1':id==='P'?'#FFE8AC':'#F2E7D1';c.textAlign='left';
    c.fillText(label,x+9,top+50,max);
  }
  c.restore();
}

/** Fade the map under the cards, continuing through the bottom safe area. */
export function drawFieldOrderRack(c:CanvasRenderingContext2D,w:number,y:number,bottom:number):void{
  c.save();
  const cache=gradientCache(c);
  if(cache.rackY!==y||cache.rackBottom!==bottom||!cache.rackShade){
    const shade=c.createLinearGradient(0,y-26,0,bottom);
    shade.addColorStop(0,'#190E0600');shade.addColorStop(.42,'#21130970');shade.addColorStop(1,'#100804D9');
    cache.rackY=y;cache.rackBottom=bottom;cache.rackShade=shade;
  }
  c.fillStyle=cache.rackShade;c.fillRect(0,y-26,w,bottom-y+26);
  c.restore();
}
