import { sampleBezier } from '../core/topology.ts';
import { drawArt } from './assets.ts';
import type { SceneryPoint, SceneryRoute } from './battlefield-scenery.ts';

export interface MapGeography {river:readonly SceneryPoint[];scale:number}
export interface MountainLandform {x:number;y:number;width:number;height:number;seed:number}
export interface RiverLandform {points:readonly SceneryPoint[];width:number;bank:number}
export interface BridgeLandform {x:number;y:number;angle:number;routeAngle:number;length:number;width:number;routeIndex:number}
export interface AmbientLandform {x:number;y:number;radius:number;kind:'grove'|'rock'|'grass';seed:number}
export interface BattlefieldLandforms {river:RiverLandform|null;bridges:readonly BridgeLandform[];mountains:readonly MountainLandform[];details:readonly AmbientLandform[];scale:number}
const empty=():BattlefieldLandforms=>({river:null,bridges:[],mountains:[],details:[],scale:1});
const finite=(p:SceneryPoint)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function landformSegmentDistance(p:SceneryPoint,a:SceneryPoint,b:SceneryPoint):number {
  const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/d,0,1):0;
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}
/** Exact cubic intersections, split at derivative extrema so tangent-only contacts create no bridge. */
export function bridgeCrossings(route:SceneryRoute,control:readonly SceneryPoint[]):{x:number;y:number;t:number;tangent:number;sin:number}[]{
  if(control.length!==4||control.some(p=>!finite(p))||!finite(route.from)||!finite(route.to))return [];
  const dx=route.to.x-route.from.x,dy=route.to.y-route.from.y,length=Math.hypot(dx,dy);if(length<1e-8)return [];
  const q=control.map(p=>((p.x-route.from.x)*dy-(p.y-route.from.y)*dx)/length),[a,b,c,d]=[q[3]!-3*q[2]!+3*q[1]!-q[0]!,3*(q[2]!-2*q[1]!+q[0]!),3*(q[1]!-q[0]!),q[0]!];
  const f=(t:number)=>((a*t+b)*t+c)*t+d,split=[0,1],disc=4*b*b-12*a*c;
  if(Math.abs(a)>1e-10&&disc>=0)split.push((-2*b-Math.sqrt(disc))/(6*a),(-2*b+Math.sqrt(disc))/(6*a));
  else if(Math.abs(b)>1e-10)split.push(-c/(2*b));
  const cuts=[...new Set(split.filter(t=>t>=0&&t<=1))].sort((a,b)=>a-b),found:ReturnType<typeof bridgeCrossings>=[];
  for(let i=1;i<cuts.length;i++){
    let lo=cuts[i-1]!,hi=cuts[i]!;if(f(lo)*f(hi)>=0)continue;
    const positive=f(lo)>0;for(let j=0;j<48;j++){const mid=(lo+hi)/2;if((f(mid)>0)===positive)lo=mid;else hi=mid;}
    const t=(lo+hi)/2,u=1-t,[p0,p1,p2,p3]=control as [SceneryPoint,SceneryPoint,SceneryPoint,SceneryPoint];
    const x=u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,y=u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y;
    const along=((x-route.from.x)*dx+(y-route.from.y)*dy)/(length*length);if(along<=0||along>=1)continue;
    const tx=3*u*u*(p1.x-p0.x)+6*u*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x),ty=3*u*u*(p1.y-p0.y)+6*u*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y);
    const norm=Math.hypot(tx,ty);if(norm<1e-8)continue;const sin=Math.abs(dx*ty-dy*tx)/(length*norm);if(sin<1e-6)continue;
    found.push({x,y,t,tangent:Math.atan2(ty,tx),sin});
  }
  return found;
}
function crossingDeck(at:ReturnType<typeof bridgeCrossings>[number],route:SceneryRoute,routeIndex:number,water:number,bank:number,scale:number):BridgeLandform{
  const routeAngle=Math.atan2(route.to.y-route.from.y,route.to.x-route.from.x),angle=at.tangent+Math.PI/2;
  // An oblique route still crosses the deck, without turning a narrow bridge into a long riverside fence.
  return {x:at.x,y:at.y,angle,routeAngle,length:water+2*bank+6*scale,width:Math.max(14*scale,(water+2*bank)*Math.sqrt(Math.max(0,1-at.sin*at.sin))/at.sin+4*scale),routeIndex};
}
function polylineDistance(p:SceneryPoint,points:readonly SceneryPoint[]):number {
  let distance=Infinity;for(let i=1;i<points.length;i++)distance=Math.min(distance,landformSegmentDistance(p,points[i-1]!,points[i]!));return distance;
}
function boxClear(m:MountainLandform,camps:readonly SceneryPoint[],routes:readonly SceneryRoute[],river:RiverLandform|null,scale:number):boolean {
  const left=m.x-m.width/2,right=m.x+m.width/2,top=m.y-m.height,bottom=m.y;
  if(camps.some(c=>Math.hypot(Math.max(left-c.x,0,c.x-right),Math.max(top-c.y,0,c.y-bottom))<43*scale))return false;
  // Expanded box clipping, including both ends; never paint a cliff over a legal road.
  for(const r of routes){let lo=0,hi=1;for(const [o,d,min,max]of [[r.from.x,r.to.x-r.from.x,left-13*scale,right+13*scale],[r.from.y,r.to.y-r.from.y,top-13*scale,bottom+13*scale]] as const){if(d===0){if(o<min||o>max){lo=2;break;}continue;}const a=(min-o)/d,b=(max-o)/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}if(lo<=hi)return false;}
  if(river){const gap=river.width/2+river.bank+5*scale;for(let y=top;y<=bottom;y+=Math.max(2,5*scale))for(let x=left;x<=right;x+=Math.max(2,5*scale))if(polylineDistance({x,y},river.points)<gap)return false;}
  return true;
}

/** Geographic expression of the existing road graph, never new collision or line-of-sight rules. */
export function planBattlefieldLandforms(width:number,height:number,camps:readonly SceneryPoint[],routes:readonly SceneryRoute[],mapId:string,geography?:MapGeography):BattlefieldLandforms {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<120||height<160||camps.some(c=>!finite(c))||routes.some(r=>!finite(r.from)||!finite(r.to)||Math.hypot(r.to.x-r.from.x,r.to.y-r.from.y)<1))return empty();
  if(geography&&(!Number.isFinite(geography.scale)||geography.scale<=0||geography.river.length!==4||geography.river.some(p=>!finite(p))))return empty();
  // No supplied graph means no certified crossing. Thumbnails must supply their real roads too.
  if((!routes.length&&!geography)||camps.length<2)return empty();
  const scale=geography?.scale??Math.min(1.2,width/375,height/540),seed=Array.from(mapId).reduce((n,c)=>n+c.charCodeAt(0),0);
  const riverWidth=(mapId==='A03'||mapId==='L03'?14:20)*scale,bank=4*scale;
  const minY=Math.min(...camps.map(c=>c.y)),maxY=Math.max(...camps.map(c=>c.y));
  let river:RiverLandform|null=null,bridges:BridgeLandform[]=[],best=-Infinity;
  for(const f of geography?[]:[.34,.66,.27,.73,.42,.58,.2,.8])for(const amplitude of [12,28])for(const phase of [0,Math.PI]){
    const center=minY+(maxY-minY)*f,control=[{x:-20*scale,y:center},{x:width*.28,y:center+Math.cos(phase)*amplitude*scale*2},{x:width*.72,y:center-Math.cos(phase)*amplitude*scale*2},{x:width+20*scale,y:center}],points=sampleBezier(control,64);
    if(points.some(p=>p.y<65*scale||p.y>height-22*scale))continue;
    if(camps.some(c=>polylineDistance(c,points)<43*scale+riverWidth/2+bank))continue;
    const crossings:BridgeLandform[]=[];let valid=true;
    for(const [index,r]of routes.entries()){
      for(const at of bridgeCrossings(r,control)){
        if(crossings.some(b=>b.routeIndex===index&&Math.hypot(b.x-at.x,b.y-at.y)<scale))continue;
        if(at.sin<.4){valid=false;break;}
        const length=(riverWidth+2*bank+6*scale)/at.sin;
        if(Math.min(Math.hypot(at.x-r.from.x,at.y-r.from.y),Math.hypot(at.x-r.to.x,at.y-r.to.y))<length/2+30*scale){valid=false;break;}
        crossings.push(crossingDeck(at,r,index,riverWidth,bank,scale));
      }
      if(!valid)break;
      // A road hugging the bank without a crossing would look half submerged.
      for(let i=1;i<12;i++){const p={x:r.from.x+(r.to.x-r.from.x)*i/12,y:r.from.y+(r.to.y-r.from.y)*i/12};if(polylineDistance(p,points)<riverWidth/2+bank+7*scale&&!crossings.some(b=>b.routeIndex===index&&Math.hypot(p.x-b.x,p.y-b.y)<Math.hypot(b.length,b.width)/2+8*scale)){valid=false;break;}}
    }
    if(!valid||!crossings.length||crossings.length>2)continue;
    const score=100-crossings.length*7-Math.abs(f-.5)*10+(amplitude?2:0);
    if(score>best){best=score;river={points,width:riverWidth,bank};bridges=crossings;}
  }
  if(geography){
    // These curves are part of the generated topology, not a second decorative graph.
    const points=sampleBezier(geography.river),water=12*scale,shore=3*scale;
    if(points.every(p=>Math.hypot(p.x-points[0]!.x,p.y-points[0]!.y)<1e-8))return empty();
    // Extend offscreen tails, including small thumbnails with wide side margins.
    const first=points[0]!,second=points[1]!,last=points.at(-1)!,penultimate=points.at(-2)!,reach=Math.max(width,height)*2;
    const extend=(a:SceneryPoint,b:SceneryPoint)=>{const length=Math.hypot(a.x-b.x,a.y-b.y);return{x:a.x+(a.x-b.x)/length*reach,y:a.y+(a.y-b.y)/length*reach};};
    points.unshift(extend(first,second));points.push(extend(last,penultimate));
    const crossings=routes.flatMap((r,routeIndex)=>bridgeCrossings(r,geography.river).map(at=>crossingDeck(at,r,routeIndex,water,shore,scale)));
    if(crossings.length<=2&&crossings.every(c=>Number.isFinite(c.length)&&Number.isFinite(c.width))){river={points,width:water,bank:shore};bridges=crossings;}
  }
  const mountains:MountainLandform[]=[];
  // Large clear pockets between roads become ridges; tiny residual slivers stay as open soil.
  for(const size of [1.35,1,.78,.58])for(const v of [.22,.36,.5,.64,.78,.9,.28,.42,.56,.7,.84])for(const u of [.12,.3,.5,.7,.88,.2,.4,.6,.8,.25,.35,.65,.75]){
    if(mountains.length>=5)break;
    const m={x:width*u,y:height*v+Math.sin(seed+u*19)*8*scale,width:68*scale*size,height:45*scale*size,seed:seed+Math.round(u*100+v*100)};
    if(m.x-m.width/2<3||m.x+m.width/2>width-3||m.y-m.height<8||m.y>height-8)continue;
    if(mountains.some(a=>Math.abs(a.x-m.x)<(a.width+m.width)/2+12*scale&&Math.abs(a.y-a.height/2-(m.y-m.height/2))<(a.height+m.height)/2+14*scale))continue;
    if(boxClear(m,camps,routes,river,scale))mountains.push(m);
  }
  // Local, reproducible randomness: never consume gameplay RNG or vary with the render clock.
  let state=(seed+Math.round(camps.reduce((n,c)=>n+c.x*13+c.y*7,0)))>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const details:AmbientLandform[]=[];
  for(let i=0;i<180&&details.length<18;i++){
    const radius=(5+random()*4)*scale,x=12*scale+random()*(width-24*scale),y=80*scale+random()*(height-94*scale);
    const p={x,y},edge=x<width*.15||x>width*.85||y>height*.89;
    if(!edge&&(!river||polylineDistance(p,river.points)>river.width/2+river.bank+35*scale))continue;
    if(camps.some(c=>Math.abs(x-c.x)<46*scale+radius&&y>c.y-100*scale-radius&&y<c.y+40*scale+radius))continue;
    if(routes.some(r=>landformSegmentDistance(p,r.from,r.to)<14*scale+radius))continue;
    if(river&&polylineDistance(p,river.points)<river.width/2+river.bank+radius+2*scale)continue;
    if(bridges.some(b=>Math.hypot(x-b.x,y-b.y)<b.length/2+b.width/2+radius))continue;
    if(mountains.some(m=>Math.abs(x-m.x)<m.width/2+radius&&y>m.y-m.height-radius&&y<m.y+radius))continue;
    if(details.some(d=>Math.hypot(d.x-x,d.y-y)<d.radius+radius+9*scale))continue;
    details.push({x,y,radius,kind:(['grove','rock','grass'] as const)[details.length%3]!,seed:Math.floor(random()*1000)});
  }
  return {river,bridges,mountains,details,scale};
}

// Fixed-size cache: geometry only, no army, ownership, clock or stored game state.
const cache=new Map<string,BattlefieldLandforms>();
export function battlefieldLandforms(width:number,height:number,camps:readonly SceneryPoint[],routes:readonly SceneryRoute[],mapId:string,geography?:MapGeography):BattlefieldLandforms {
  const key=JSON.stringify([width,height,mapId,camps,routes,geography]);const existing=cache.get(key);if(existing)return existing;
  const plan=planBattlefieldLandforms(width,height,camps,routes,mapId,geography);if(cache.size>=12)cache.delete(cache.keys().next().value!);cache.set(key,plan);return plan;
}
function riverBand(ctx:CanvasRenderingContext2D,river:RiverLandform,halfWidth:number,color:string,wetEdge=false):void {
  ctx.fillStyle=color;ctx.beginPath();let started=false;
  const steps=(river.points.length-1)*2;
  for(const side of [-1,1])for(let j=0;j<=steps;j++){
    const index=side<0?j:steps-j,i=Math.min(river.points.length-2,Math.floor(index/2)),t=index/2-i;
    const a=river.points[i]!,b=river.points[i+1]!,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
    // Roughness stays inside the planned bank envelope, away from camps and bridge endpoints.
    const w=halfWidth*(.85+.1*Math.sin(index*1.63+side)+.05*Math.sin(index*.71));
    const x=a.x+dx*t-dy/d*w*side,y=a.y+dy*t+dx/d*w*side;if(started)ctx.lineTo(x,y);else{ctx.moveTo(x,y);started=true;}
  }
  ctx.closePath();ctx.fill();
  if(wetEdge){ctx.strokeStyle='#59433499';ctx.lineWidth=1;ctx.stroke();}
}


/** Beneath roads/camps. Still water and etched rock need no particles or animation clock. */
export function drawBattlefieldLandforms(ctx:CanvasRenderingContext2D,plan:BattlefieldLandforms,mapId:string,paintedTerrain=false):void {
  const snow=mapId==='A02'||mapId==='L02',sand=mapId==='A03'||mapId==='L03',s=plan.scale;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(plan.river){const r=plan.river;
    riverBand(ctx,r,r.width/2+r.bank+2*s,snow?'#353C3B35':'#38352A25');
    riverBand(ctx,r,r.width/2+r.bank,snow?'#7C847B50':sand?'#96826152':'#8C836252');
    riverBand(ctx,r,r.width/2,snow?'#687C7EAD':sand?'#73765BAD':'#63766FAD',true);
    riverBand(ctx,r,r.width*.30,snow?'#7C969545':'#8A9C8740');
    // Fine still-water strokes stay within the certified channel, below real crossing decks.
    ctx.lineWidth=.65*s;ctx.strokeStyle=snow?'#DAE5D92C':'#DEE0B92C';ctx.beginPath();
    for(let i=1;i<r.points.length-1;i++)for(const side of [-1,1]){
      const p=r.points[i]!,shift=Math.sin(i*2.7+side)*3*s,yy=p.y+side*r.width*.19;
      ctx.moveTo(p.x-5*s+shift,yy);ctx.quadraticCurveTo(p.x+shift,yy+.8*s,p.x+(3+i%4)*s+shift,yy);
    }ctx.stroke();
    // Broken reflections replace the full-length light stripe; the river's planned path stays intact.
    ctx.lineWidth=2.4*s;ctx.strokeStyle=snow?'#8D9B9429':'#A3A58B20';ctx.beginPath();
    for(let i=2;i<r.points.length-2;i+=3){const p=r.points[i]!,offset=Math.sin(i*1.7)*r.width*.13;ctx.moveTo(p.x-5*s,p.y+offset);ctx.lineTo(p.x+3*s,p.y+offset+.5*s);}ctx.stroke();
    ctx.lineWidth=.6*s;ctx.strokeStyle=snow?'#ABB6AE55':'#A6AA9140';ctx.beginPath();
    for(let i=2;i<r.points.length-2;i+=2){const p=r.points[i]!,offset=Math.sin(i)*r.width*.18;ctx.moveTo(p.x-4*s,p.y+offset);ctx.quadraticCurveTo(p.x,p.y+offset+1*s,p.x+2*s,p.y+offset);}ctx.stroke();
  }
  // The new landscape already supplies full-size rock faces; loose miniature piles are fallback scenery only.
  for(const m of paintedTerrain?[]:plan.mountains){
    const climate=snow?'snow':sand?'desert':'plains';
    if(drawArt(ctx,`landform-${climate}-${m.seed%2===0?0:1}`,m.x-m.width/2,m.y-m.height,m.width,m.height,'bottom'))continue;
    ctx.save();ctx.translate(m.x-m.width/2,m.y-m.height);ctx.scale(m.width/68,m.height/45);
    const shadow=sand?'#75674A':'#53634F',stone=snow?'#7D8D87':sand?'#9A8967':'#7C8669',face=snow?'#B9C5B9':sand?'#BCAE8C':'#ABA98A';
    ctx.fillStyle=shadow+'70';ctx.beginPath();ctx.ellipse(34,39,32,5,0,0,Math.PI*2);ctx.fill();
    // Unequal overlapping flanks, a broken summit and lower rock shoulders.
    ctx.fillStyle=stone;ctx.beginPath();ctx.moveTo(1,39);ctx.lineTo(11,26);ctx.lineTo(18,21);ctx.lineTo(27,4);ctx.lineTo(32,1);ctx.lineTo(39,12);ctx.lineTo(44,10);ctx.lineTo(53,26);ctx.lineTo(62,29);ctx.lineTo(67,40);ctx.quadraticCurveTo(32,45,1,39);ctx.fill();
    ctx.fillStyle=face;ctx.beginPath();ctx.moveTo(8,35);ctx.lineTo(18,21);ctx.lineTo(27,4);ctx.lineTo(32,1);ctx.lineTo(27,22);ctx.lineTo(32,26);ctx.lineTo(24,38);ctx.closePath();ctx.fill();
    ctx.fillStyle=shadow+'B0';ctx.beginPath();ctx.moveTo(32,2);ctx.lineTo(39,12);ctx.lineTo(44,10);ctx.lineTo(53,26);ctx.lineTo(62,29);ctx.lineTo(67,40);ctx.lineTo(39,39);ctx.lineTo(34,24);ctx.closePath();ctx.fill();
    ctx.strokeStyle=snow?'#596F69':'#666B50';ctx.lineWidth=.7;
    for(let i=0;i<5;i++){const x=18+i*7;ctx.beginPath();ctx.moveTo(x,22+i%2*5);ctx.lineTo(x-3,29+i%2*3);ctx.lineTo(x+1,35);ctx.stroke();}
    if(snow){ctx.fillStyle='#DBE1D3';ctx.beginPath();ctx.moveTo(21,15);ctx.lineTo(27,4);ctx.lineTo(32,1);ctx.lineTo(39,12);ctx.lineTo(33,10);ctx.lineTo(30,14);ctx.lineTo(27,10);ctx.closePath();ctx.fill();}
    ctx.strokeStyle=sand?'#8D8059':'#5B7050';ctx.lineWidth=1.4;ctx.beginPath();for(const x of [7,15,52,60]){ctx.moveTo(x,40);ctx.lineTo(x-2,36);ctx.moveTo(x,40);ctx.lineTo(x+3,37);}ctx.stroke();ctx.restore();
  }
  for(const d of plan.details){
    ctx.save();ctx.translate(d.x,d.y);ctx.scale(d.radius/9,d.radius/9);
    // Tiny silhouettes stay within the certified nine-unit radius, even on the raster landscape.
    ctx.fillStyle='#302D2420';ctx.beginPath();ctx.ellipse(0,4,8,2,0,0,Math.PI*2);ctx.fill();
    if(d.kind==='grove'){
      for(const [x,y,r]of [[-4,1,3.3],[3,2,3.7],[0,-3,4.3]] as const){
        ctx.strokeStyle='#62543C';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+4);ctx.stroke();
        ctx.fillStyle=snow?'#435F54':'#354F36';ctx.beginPath();ctx.ellipse(x,y,r,r*.85,-.2,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=snow?'#ABB9A5':'#73804F';ctx.beginPath();ctx.ellipse(x-.7,y-1,r*.6,r*.35,-.3,0,Math.PI*2);ctx.fill();
      }
    }else if(d.kind==='rock'){
      for(const [x,y,r]of [[-3,2,4.8],[4,3,2.7]] as const){
        ctx.fillStyle=snow?'#758680':sand?'#8B795D':'#777A60';ctx.beginPath();ctx.moveTo(x-r,y+2);ctx.lineTo(x-r*.6,y-r*.7);ctx.lineTo(x+r*.2,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x+r*.6,y+2);ctx.closePath();ctx.fill();
        ctx.fillStyle=snow?'#C3CCC0':'#B6A681';ctx.beginPath();ctx.moveTo(x-r,y+2);ctx.lineTo(x-r*.6,y-r*.7);ctx.lineTo(x+r*.2,y-r);ctx.lineTo(x,y+1);ctx.closePath();ctx.fill();
      }
    }else{
      ctx.strokeStyle=snow?'#888673':'#8B7545';ctx.lineWidth=.9;ctx.beginPath();
      for(let j=0;j<7;j++){const x=-6+j*2;ctx.moveTo(x,3);ctx.lineTo(x+Math.sin(d.seed+j)*2,-2-(j%3)*1.5);}ctx.stroke();
      ctx.strokeStyle='#C0A575';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(-5,1);ctx.lineTo(-7,-3);ctx.moveTo(2,2);ctx.lineTo(3,-4);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Above the earth roads, below troops: every deck lies on one real road crossing. */
export function drawBattlefieldBridges(ctx:CanvasRenderingContext2D,plan:BattlefieldLandforms,activeRoutes:readonly number[]=[]):void {
  const s=plan.scale;ctx.save();
  for(const b of plan.bridges){ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.angle);const start=-b.length/2,end=b.length/2,w=b.width/2;
    ctx.fillStyle='#433C2A66';ctx.fillRect(start-2*s,-w-2*s,b.length+4*s,b.width+5*s);
    ctx.fillStyle='#665339';ctx.fillRect(start,-w,b.length,b.width);
    // Low stone sills join the road to the deck; they introduce no extra crossing or obstacle.
    ctx.fillStyle='#7B766266';ctx.fillRect(start-1*s,-w-1*s,3*s,b.width+2*s);ctx.fillRect(end-2*s,-w-1*s,3*s,b.width+2*s);
    ctx.strokeStyle='#A18D6B';ctx.lineWidth=.85*s;ctx.beginPath();ctx.moveTo(start,-w+1*s);ctx.lineTo(end,-w+1*s);ctx.moveTo(start,w-1*s);ctx.lineTo(end,w-1*s);ctx.stroke();
    ctx.strokeStyle='#28221980';ctx.lineWidth=.8*s;ctx.beginPath();for(let x=start+3*s;x<end;x+=4*s){const wear=Math.sin(x/s*1.3)*.6*s;ctx.moveTo(x,-w+1.5*s);ctx.lineTo(x+wear,w-1.5*s);}ctx.stroke();
    // Low timber rails indicate a deck, without hiding a squad or creating a new hit target.
    ctx.strokeStyle='#4D402D';ctx.lineWidth=1.2*s;ctx.beginPath();const relative=b.routeAngle-b.angle;
    for(const y of [-w-s,w+s]){
      const opening=Math.abs(Math.sin(relative))>.001?y*Math.cos(relative)/Math.sin(relative):Infinity;
      if(opening>start-4*s&&opening<end+4*s){
        ctx.moveTo(start,y);ctx.lineTo(clamp(opening-5*s,start,end),y);ctx.moveTo(clamp(opening+5*s,start,end),y);ctx.lineTo(end,y);
      }else{ctx.moveTo(start,y);ctx.lineTo(end,y);}
      for(let x=start;x<=end;x+=8*s){if(Math.abs(x-opening)<5*s)continue;ctx.moveTo(x,y+2*s);ctx.lineTo(x,y-3*s);}
    }ctx.stroke();
    if(activeRoutes.includes(b.routeIndex)){
      ctx.save();ctx.beginPath();ctx.rect(start,-w,b.length,b.width);ctx.clip();const span=Math.hypot(b.length,b.width);
      ctx.strokeStyle='#6D6654';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-Math.cos(relative)*span,-Math.sin(relative)*span);ctx.lineTo(Math.cos(relative)*span,Math.sin(relative)*span);ctx.stroke();ctx.strokeStyle='#E8D4A680';ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }ctx.restore();
  }
  ctx.restore();
}
