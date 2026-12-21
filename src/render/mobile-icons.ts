export type MobileIcon='close'|'back'|'pause';
type Point=readonly [number,number];

/** Centered glyph only: the caller owns its button background, label and hit area. */
export function drawMobileIcon(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,icon:MobileIcon,color='#286C5C'):void{
  if(![x,y,size,x-size/2,x+size/2,y-size/2,y+size/2].every(Number.isFinite)||size<=0)return;
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=.085;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.setLineDash([]);ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  const line=(points:readonly Point[],closed=false,filled=false):void=>{
    ctx.beginPath();points.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
    if(closed)ctx.closePath();if(filled)ctx.fill();else ctx.stroke();
  };
  switch(icon){
    case 'close':
      line([[-.29,-.29],[.29,.29]]);line([[.29,-.29],[-.29,.29]]);break;
    case 'back':
      line([[-.36,0],[-.045,-.32],[.055,-.22],[-.11,-.075],[.35,-.075],[.35,.075],[-.11,.075],[.055,.22],[-.045,.32]],true,true);break;
    case 'pause':
      line([[-.25,-.33],[-.10,-.33],[-.10,.33],[-.25,.33]],true,true);
      line([[.10,-.33],[.25,-.33],[.25,.33],[.10,.33]],true,true);break;
  }
  ctx.restore();
}
