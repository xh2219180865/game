import {TITLES,SKINS,type TitleId,type SkinId} from '../core/cosmetics.ts';

/** Small bronze seals and short trails: faction colours, units and hit regions are preserved. */
export function drawCommanderSeal(c:CanvasRenderingContext2D,x:number,y:number,r:number,id:TitleId):void{
  const t=TITLES.find(t=>t.id===id)??TITLES[0];c.save();c.translate(x,y);c.scale(r/20,r/20);
  const metal=c.createLinearGradient(-18,-18,18,20);metal.addColorStop(0,'#544331');metal.addColorStop(.5,'#28231E');metal.addColorStop(1,'#423323');
  c.fillStyle=metal;c.strokeStyle=t.color;c.lineWidth=1.2;c.beginPath();c.moveTo(-18,-13);c.lineTo(-12,-19);c.lineTo(12,-19);c.lineTo(18,-13);c.lineTo(18,12);c.lineTo(0,21);c.lineTo(-18,12);c.closePath();c.fill();c.stroke();
  c.strokeStyle='#8B734E';c.lineWidth=.6;c.strokeRect(-13,-13,26,24);c.fillStyle='#E4CD9F';
  const shape=(points:number[][])=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));c.closePath();c.fill();};
  if(id==='firelord')shape([[-9,8],[-10,1],[-4,-5],[-2,-14],[4,-8],[5,-2],[9,-6],[11,2],[7,11],[-3,13]]);
  else if(id==='tiger')shape([[-10,11],[-6,3],[-10,-2],[-4,-5],[-2,-13],[3,-9],[8,-10],[7,-2],[12,4],[8,7],[3,3],[5,13]]);
  else if(id==='stargazer'){
    for(let i=-2;i<=2;i++){c.save();c.rotate(i*.28);shape([[-1,12],[-4,-7],[0,-13],[4,-7],[1,12]]);c.restore();}
  }else{shape([[-10,3],[-8,-7],[0,-12],[8,-7],[10,3],[6,1],[6,10],[2,12],[2,0],[-2,0],[-2,12],[-6,10],[-6,1]]);}
  c.fillStyle='#A78B59';for(const px of [-15,15]){c.beginPath();c.arc(px,-10,1,0,Math.PI*2);c.fill();}c.restore();
}
export function drawCosmeticTrail(c:CanvasRenderingContext2D,x:number,y:number,angle:number,id:SkinId,clock:number,reduced:boolean):void{
  if(id==='iron')return;c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha=reduced?.55:.65;
  const silver=id==='silver',color=SKINS.find(s=>s.id===id)!.color;
  c.fillStyle=color;
  for(let i=0;i<3;i++){
    const pulse=reduced?0:Math.sin(clock/210+i*2)*1.6,tail=-10-i*6;
    c.beginPath();c.moveTo(tail+3,i%2?3:-3);c.lineTo(tail-5-pulse,i%2?6:-6);c.lineTo(tail-1,i%2?1:-1);c.closePath();c.fill();
  }
  if(silver){c.strokeStyle='#9BAEAD';c.lineWidth=.7;c.beginPath();c.moveTo(-10,0);c.lineTo(-27,0);c.stroke();}
  else if(!reduced){c.fillStyle='#C66A3E';c.beginPath();c.arc(-29,Math.sin(clock/300)*3,1,0,Math.PI*2);c.fill();}
  c.restore();
}
