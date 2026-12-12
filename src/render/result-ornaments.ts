import { displayFont } from './typography.ts';
import { drawStrategyIllustration } from './strategy-illustration.ts';

/** Deterministic etched surfaces: never consume gameplay randomness. */
export function hanVictorySeal(c:CanvasRenderingContext2D,size:number):void{
  const h=size/2;c.save();c.rotate(-.025);c.fillStyle='#9E2A2B';c.shadowColor='#42140D66';c.shadowBlur=2;c.shadowOffsetY=2;
  c.beginPath();for(let side=0;side<4;side++)for(let i=0;i<=20;i++){
    const t=i/20,wear=Math.sin(i*7.1+side*2)*.7;
    const x=side===0?-h+t*size:side===1?h+wear:side===2?h-t*size:-h+wear;
    const y=side===0?-h+wear:side===1?-h+t*size:side===2?h+wear:h-t*size;
    if(side===0&&i===0)c.moveTo(x,y);else c.lineTo(x,y);
  }c.closePath();c.fill();c.shadowBlur=0;c.shadowOffsetY=0;
  c.strokeStyle='#E9C79A';c.lineWidth=size*.025;c.strokeRect(-h+5,-h+5,size-10,size-10);
  c.strokeStyle='#76211F';c.lineWidth=1;c.strokeRect(-h+8,-h+8,size-16,size-16);
  // Vertical columns, read right to left, like a four-character Han seal.
  c.font=`900 ${size*.34}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';
  for(const [letter,x,y]of [['夺',.23,-.23],['城',.23,.23],['告',-.23,-.23],['捷',-.23,.23]] as const){
    c.fillStyle='#611A18';c.fillText(letter,size*x+.7,size*y+1);c.fillStyle='#E8C69C';c.fillText(letter,size*x,size*y);
  }
  c.fillStyle='#D6B18D66';for(let i=0;i<100;i++){const x=-h+3+(i*31.73%(size-6)),y=-h+3+(i*19.19%(size-6));c.fillRect(x,y,.5+i%3*.4,.6);}
  c.strokeStyle='#DDB99580';c.lineWidth=.6;for(let i=0;i<12;i++){const x=-h+4+(i*17%(size-8));c.beginPath();c.moveTo(x,-h);c.lineTo(x+.8,-h+2+i%3);c.stroke();}c.restore();
}

export function bronzeMeritCoin(c:CanvasRenderingContext2D,x:number,y:number,r:number,label='功'):void{
  c.save();c.translate(x,y);c.shadowColor='#25170BA0';c.shadowBlur=3;c.shadowOffsetY=2;
  const bronze=c.createLinearGradient(-r,-r,r,r);bronze.addColorStop(0,'#E1C07A');bronze.addColorStop(.28,'#9C793D');bronze.addColorStop(.55,'#61532F');bronze.addColorStop(.8,'#B59351');bronze.addColorStop(1,'#4D462D');
  c.fillStyle=bronze;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.shadowBlur=0;c.shadowOffsetY=0;
  for(const [radius,color]of [[r-1,'#D2AE66'],[r-3,'#4F3B20'],[r-4,'#B99B5D']] as const){c.strokeStyle=color;c.lineWidth=.8;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();}
  c.strokeStyle='#D0B37766';for(let i=0;i<28;i++){const a=i*Math.PI/14;c.beginPath();c.moveTo(Math.cos(a)*(r-3),Math.sin(a)*(r-3));c.lineTo(Math.cos(a)*(r-1),Math.sin(a)*(r-1));c.stroke();}
  c.fillStyle='#4C665241';for(let i=0;i<12;i++){c.beginPath();c.arc(Math.sin(i*3.7)*r*.72,Math.cos(i*7.9)*r*.72,1+i%2,0,Math.PI*2);c.fill();}
  c.font=`700 ${r*1.08}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';
  c.lineJoin='round';c.lineWidth=2.2;c.strokeStyle='#321D0D';c.strokeText(label,0,0);
  c.fillStyle='#FFF2BD';c.fillText(label,0,0);c.restore();
}

export function recordTag(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,kind:'city'|'troops'|'time'):void{
  c.save();c.fillStyle='rgba(40,28,20,0.6)';c.fillRect(x,y,w,h);c.strokeStyle='#8C6A48';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);
  c.strokeStyle='#B2956730';c.lineWidth=.5;for(let i=0;i<4;i++){c.beginPath();c.moveTo(x+4,y+4+i*7);c.bezierCurveTo(x+w*.3,y+2+i*7,x+w*.7,y+7+i*7,x+w-4,y+4+i*7);c.stroke();}
  if(kind==='troops')drawStrategyIllustration(c,x+3,y+4,20,h-8,'supply');
  else{
    c.translate(x+13,y+h/2);c.strokeStyle='#C8AA78';c.fillStyle='#A98C5A';c.lineWidth=.8;
    if(kind==='city'){
      c.fillRect(-8,-3,16,9);c.fillStyle='#D1B787';for(let i=0;i<4;i++)c.fillRect(-8+i*4,-6,2,4);
      c.fillStyle='#302116';c.fillRect(-2,1,4,5);c.strokeStyle='#745A37';for(let i=0;i<3;i++){c.beginPath();c.moveTo(-7,-1+i*3);c.lineTo(7,-1+i*3);c.stroke();}
      c.strokeStyle='#D1B787';c.beginPath();c.moveTo(0,-6);c.lineTo(0,-13);c.lineTo(6,-11);c.lineTo(0,-9);c.stroke();
    }else{
      for(const yy of [-9,9]){c.fillRect(-7,yy-1,14,2);c.strokeRect(-8,yy-1,16,2);}
      c.beginPath();c.moveTo(-5,-7);c.bezierCurveTo(-5,-2,5,2,5,7);c.moveTo(5,-7);c.bezierCurveTo(5,-2,-5,2,-5,7);c.stroke();
      c.fillStyle='#D2B783';c.beginPath();c.moveTo(-4,6);c.lineTo(0,2);c.lineTo(4,6);c.fill();c.fillRect(0,-2,.7,4);
    }
  }c.restore();
}

export function antiqueCorners(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  c.save();for(const [xx,yy,sx,sy]of [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]]){
    c.save();c.translate(xx!,yy!);c.scale(sx!,sy!);c.fillStyle='#8C6B3C';c.beginPath();c.moveTo(0,0);c.lineTo(14,0);c.lineTo(14,3);c.lineTo(5,3);c.lineTo(3,5);c.lineTo(3,14);c.lineTo(0,14);c.closePath();c.fill();
    c.strokeStyle='#C2A36B';c.lineWidth=.7;c.beginPath();c.moveTo(1,12);c.lineTo(1,1);c.lineTo(12,1);c.stroke();c.fillStyle='#46321D';c.fillRect(3,3,1,1);c.restore();
  }c.restore();
}
