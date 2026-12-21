import type { Point } from '../core/types.ts';
import { segmentDistance } from '../core/topology.ts';

// The same normal must be used in both directions, including on a horizontal road.
function curvature(dx:number,dy:number,chain:boolean):number {
  return 4*(chain?.052:.063)*((dy||dx)>0?1:-1);
}

export function roadPoint(a:Point,b:Point,t:number,chain=false):Point{
  const dx=b.x-a.x,dy=b.y-a.y,bend=t*(1-t)*curvature(dx,dy,chain);
  return {x:a.x+t*dx-dy*bend,y:a.y+t*dy+dx*bend};
}

export function roadAngle(a:Point,b:Point,t:number,chain=false):number{
  const dx=b.x-a.x,dy=b.y-a.y,slope=(1-2*t)*curvature(dx,dy,chain);
  return Math.atan2(dy+dx*slope,dx-dy*slope);
}

// Restrict the original quadratic to the visible interval, preserving its tangent.
export function traceRoad(c:CanvasRenderingContext2D,a:Point,b:Point,lo=0,hi=1,chain=false):void{
  const p=roadPoint(a,b,lo,chain),q=roadPoint(a,b,hi,chain),m=roadPoint(a,b,(lo+hi)/2,chain);
  c.beginPath();c.moveTo(p.x,p.y);
  c.quadraticCurveTo(2*m.x-(p.x+q.x)/2,2*m.y-(p.y+q.y)/2,q.x,q.y);
}

export function roadDistance(finger:Point,a:Point,b:Point,padding:number,chain=false):number{
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  if(!(length>2*padding))return Infinity;
  const inset=padding/length;
  let last=roadPoint(a,b,inset,chain),best=Infinity;
  for(let i=1;i<=8;i++){
    const next=roadPoint(a,b,inset+(1-2*inset)*i/8,chain);
    best=Math.min(best,segmentDistance(finger,last,next));last=next;
  }
  return best;
}
