import type { CampType, CityAbility, FactionId, Tier } from '../core/types.ts';
import { CITIES,drawArt } from './assets.ts';
import { drawCampCaption } from './scheme-a-buildings.ts';

/** Shared by the bottom-aligned sprite, hit bounds and label layout. */
export const CAMP_ART_BOX={
  1:{width:46,height:39},
  2:{width:51,height:44},
  3:{width:55,height:49},
} as const;

// Local coordinates use a 28px building scale and y=22 at the feet.
// Optional troop art stays on the right.
export const CITY_PROP_ANCHORS={
  1:{x:13,bottom:10,size:14},
  2:{x:15,bottom:10,size:16},
  3:{x:17,bottom:10,size:18},
} as const;

// The six square cutouts use their centre, including the transparent gutters.
// Keep the middle rail on the same baseline as the gate at every tier.
export const FENCE_LIFT=8;
const fence=(size:number)=>({x:0,y:22-FENCE_LIFT+size*.02,size});
export const CITY_FITTINGS={
  1:{
    tower:{x:-20,y:3,size:26},stone:{x:19,y:6,size:22},fire:{x:-18,y:8,size:19},
    wood:fence(51),drum:{x:0,y:7,size:21},grain:{x:-18,y:8,size:21},
  },
  2:{
    tower:{x:-22,y:1,size:29},stone:{x:20,y:5,size:24},fire:{x:-20,y:7,size:21},
    wood:fence(56),drum:{x:0,y:6,size:23},grain:{x:-20,y:7,size:23},
  },
  3:{
    tower:{x:-23,y:0,size:32},stone:{x:21,y:4,size:26},fire:{x:-21,y:6,size:23},
    wood:fence(60),drum:{x:0,y:5,size:25},grain:{x:-21,y:6,size:25},
  },
} as const satisfies Record<Tier,Record<CityAbility,{x:number;y:number;size:number}>>;

// Field dimensions also drive roof flags, hit testing and the short-screen fit.
export function campSize(type:CampType,tier:Tier){
  const factor=tier===1?.88:tier===2?1:1.15;
  const crop=CITIES[type][tier-1]!,ratio=crop[2]/crop[3];
  const width=52*factor*(type==='relay'?1.13:1),height=44*factor*(type==='archery'?1.25:1);
  return {width,height,paintHeight:Math.min(height,width/ratio)};
}

export function drawCampArchitecture(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,type:CampType,tier:number,owner:FactionId|null,aim?:number,mode:'card'|'lesson'|'field'='card',mapId?:string):void{
  if(![x,y,size].every(Number.isFinite)||size<=0||!['barracks','archery','relay','fort'].includes(type))return;
  const level=(Number.isFinite(tier)?Math.max(1,Math.min(3,Math.floor(tier))):1) as Tier;
  const k=size/28,{width,height}=CAMP_ART_BOX[level];
  ctx.save();ctx.translate(x,y);ctx.scale(k,k);
  const {width:w,height:h}=campSize(type,level);
  const snow=mapId==='A02'||mapId==='L02',sand=mapId==='A03'||mapId==='L03';
  if(sand&&'filter' in ctx)ctx.filter='sepia(.45) brightness(1.13)';
  const painted=mode!=='card'&&(snow&&drawArt(ctx,`snow-${type}-${level}`,-w/2,22-h,w,h,'bottom')||
    drawArt(ctx,`citadel-${type}-${level}`,-w/2,22-h,w,h,'bottom'))||
    drawArt(ctx,`camp-${type}-${level}`,-width/2,22-height,width,height,'bottom');
  if(!painted&&mode==='card')drawCampCaption(ctx,type,level);
  // A real lesson shot still indicates its direction. Never invent a shaft for an idle tower.
  if(type==='fort'&&mode!=='field'&&aim!==undefined&&Number.isFinite(aim)){
    const length=Math.hypot(24,5);
    ctx.lineCap='round';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(0,0);
    ctx.lineTo(Math.cos(aim)*length,Math.sin(aim)*length);
    ctx.strokeStyle='#E0C493';ctx.stroke();
  }
  ctx.restore();
}
