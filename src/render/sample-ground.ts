import type {Battle,Point} from '../core/types.ts';
import { terrainPalette } from './terrain.ts';

const COURTS={
  A01:{edge:'#433C3014',earth:'#8C785F26',center:'#756C5640',yard:'#BFA57930',stone:'#8B847555',joint:'#655E4F80',seam:'#645F4166'},
  A02:{edge:'#778D8A20',earth:'#8D9B8826',center:'#7B837340',yard:'#87937B30',stone:'#AAB6B066',joint:'#82989060',seam:'#E4EBE470'},
  A03:{edge:'#8F826E20',earth:'#98866A26',center:'#84745440',yard:'#9D876330',stone:'#A0927266',joint:'#94897360',seam:'#9C927B55'},
  marsh:{edge:'#3A4F4B18',earth:'#6F7E6E28',center:'#5F726740',yard:'#97A69130',stone:'#7E8D8655',joint:'#54655E80',seam:'#5B726466'},
  autumn:{edge:'#543B2418',earth:'#94744F28',center:'#7E5F3E40',yard:'#C29C6830',stone:'#94826955',joint:'#6E594280',seam:'#7D5B3966'},
  night:{edge:'#1C273324',earth:'#42505A2C',center:'#36455046',yard:'#5C6B7230',stone:'#60707A55',joint:'#3B4A5480',seam:'#8FA4AD50'},
} as const;

/** Settled earth and flush stone courts. These marks do not add terrain or rules. */
export function drawSampleGround(ctx:CanvasRenderingContext2D,b:Battle,point:(p:Point)=>Point,scale:number,paletteId=terrainPalette(b)):void{
  if(!(paletteId in COURTS)||!Number.isFinite(scale)||scale<=0)return;
  const palette=COURTS[paletteId as keyof typeof COURTS];
  const centers=b.camps.map(c=>({camp:c,p:point(c)}));
  if(centers.some(({p})=>![p.x,p.y].every(Number.isFinite)))return;
  ctx.save();ctx.lineWidth=1;ctx.setLineDash([]);
  for(const {camp,p}of centers){
    const central=b.topology?.version===12?camp.type==='fort':camp.id===`${b.mapId}-N5`,home=['P1','E1','E2','E3'].some(id=>camp.id===`${b.mapId}-${id}`);
    ctx.save();ctx.translate(p.x,p.y+8*scale);ctx.scale(scale,scale);
    const rx=central?54:home?44:37,ry=central?32:home?27:23;
    // Uneven, softened earth edges anchor each settlement without a circular token base.
    const court=(inset:number,color:string)=>{
      const w=rx-inset,h=ry-inset*.55;
      ctx.fillStyle=color;ctx.beginPath();
      if(!central){
        // Trampled gate approaches have broken, flattened edges rather than round board-game bases.
        ctx.moveTo(-w*.9,-h*.2);ctx.quadraticCurveTo(-w*.52,-h*.54,-w*.05,-h*.65);
        ctx.quadraticCurveTo(w*.45,-h*.63,w*.8,-h*.12);ctx.quadraticCurveTo(w*.98,h*.15,w*.75,h*.48);
        ctx.quadraticCurveTo(w*.3,h*.85,-w*.14,h*.74);ctx.quadraticCurveTo(-w*.65,h*.62,-w*.9,h*.22);
        ctx.quadraticCurveTo(-w,h*.02,-w*.9,-h*.2);ctx.closePath();ctx.fill();return;
      }
      ctx.moveTo(-w*.84,-h*.42);
      ctx.quadraticCurveTo(-w*.53,-h*1.03,-w*.04,-h*.88);
      ctx.quadraticCurveTo(w*.48,-h*1.03,w*.83,-h*.42);
      ctx.quadraticCurveTo(w*1.12,-h*.04,w*.88,h*.45);
      ctx.quadraticCurveTo(w*.65,h*.96,w*.14,h*.91);
      ctx.quadraticCurveTo(-w*.35,h*1.09,-w*.84,h*.53);
      ctx.quadraticCurveTo(-w*1.12,h*.04,-w*.84,-h*.42);ctx.closePath();ctx.fill();
    };
    court(0,palette.edge);court(3,palette.earth);court(7,central?palette.center:palette.yard);
    if(central&&b.topology?.version!==12){
      // A chamfered stone square defines the central objective; paths can meet every side.
      ctx.save();ctx.beginPath();ctx.moveTo(-35,-19);ctx.lineTo(32,-19);ctx.lineTo(43,-10);
      ctx.lineTo(43,13);ctx.lineTo(30,24);ctx.lineTo(-31,24);ctx.lineTo(-43,14);ctx.lineTo(-43,-9);ctx.closePath();
      ctx.fillStyle=palette.stone;ctx.fill();ctx.clip();
      ctx.strokeStyle=palette.joint;ctx.lineWidth=.65;
      for(let row=-2;row<=2;row++){
        const y=row*9;ctx.beginPath();ctx.moveTo(-44,y);ctx.lineTo(44,y);ctx.stroke();
        for(let col=-3;col<=3;col++){const x=col*15+(row%2)*7.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+9);ctx.stroke();}
      }
      ctx.restore();
    }
    // Flat grass, wind-scoured snow or sandstone seams stay inside each court.
    ctx.strokeStyle=palette.seam;ctx.lineWidth=.8;ctx.lineCap='round';
    for(const [x,y]of [[-rx*.72,-ry*.35],[rx*.74,ry*.32],[-rx*.52,ry*.72]] as const){
      ctx.beginPath();
      if(paletteId==='A02'){
        ctx.moveTo(x-4,y);ctx.quadraticCurveTo(x,y-2,x+5,y-1);
        ctx.moveTo(x-2,y+2);ctx.lineTo(x+2,y+1);
      }else if(paletteId==='A03'){
        ctx.moveTo(x-4,y-1);ctx.lineTo(x,y);ctx.lineTo(x+4,y-2);
        ctx.moveTo(x,y);ctx.lineTo(x+1,y+2);
      }else{
        ctx.moveTo(x-2,y+1);ctx.lineTo(x-3,y-2);ctx.moveTo(x,y+1);ctx.lineTo(x+1,y-3);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
