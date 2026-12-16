import type { CampType, CityAbility } from '../core/types.ts';
import { BATTLE_SPRITE_CROPS, type BattleSpriteId } from './battle-sprite-regions.ts';
import { SAMPLE_SPRITE_CROPS, type SampleSpriteId } from './sample-sprite-regions.ts';
import { TROOP_MOTION_CROPS, type MotionSpriteId } from './troop-motion-regions.ts';
import { PLAQUE_FRAME } from './plaque-material.ts';

/** Local, shared artwork. Platform entries supply images; rules never wait for art. */
export const ART_SOURCES = {
  home:'assets/art/warfront-home.jpg',
  'field-tent':'assets/art/field-tent.jpg',
  'war-table':'assets/art/war-table.jpg',
  'drill-yard':'assets/art/drill-yard.jpg',
  'order-archive':'assets/art/order-archive.jpg',
  'terrain-plains':'assets/art/field-plains.jpg',
  'terrain-snow':'assets/art/field-snow.jpg',
  'terrain-desert':'assets/art/field-desert.jpg',
  cards:'assets/art/strategy-props.png',
  orders:'assets/art/strategy-orders.png',
  battlefield:'assets/art/siege-camps.png',
  sample:'assets/art/warfront-infantry.png',
  motion:'assets/art/warfront-foot.png',
  cavalry:'assets/art/warfront-cavalry.png',
  landforms:'assets/art/warfront-landforms.png',
  'plaque-frame':'assets/art/plaque-frame.png',
  'panel-frame':'assets/art/panel-frame.png',
  'upgrade-arrow':'assets/art/upgrade-arrow.png',
  bridges:'assets/art/warfront-bridges.png',
  'home-nav':'assets/art/home-nav.png',
  'capture-flags':'assets/art/capture-flags.png',
} as const;
// Transparent PNGs, bottom-centred within each side of the existing city box.
export const CITY_ART_SLOTS={
  barracks:'assets/art/city-camp-infantry.png',
  archery:'assets/art/city-camp-archer.png',
  relay:'assets/art/city-camp-cavalry.png',
  fort:'assets/art/city-camp-guard.png',
  tower:'assets/props/prop_tower.png',
  stone:'assets/props/prop_stone.png',
  fire:'assets/props/prop_fire.png',
  wood:'assets/props/prop_wood.png',
  drum:'assets/props/prop_drum.png',
  grain:'assets/props/prop_grain.png',
} as const satisfies Record<CampType|CityAbility,string>;
// The detail panel can display an independent defence badge.
export const CITY_BADGE_SLOTS={
  'badge-tower':'assets/art/ability_tower.png',
  'badge-stone':'assets/art/ability_stone.png',
  'badge-fire':'assets/art/ability_fire.png',
  'badge-wood':'assets/art/ability_wood.png',
  'badge-drum':'assets/art/ability_drum.png',
  'badge-grain':'assets/art/ability_grain.png',
} as const satisfies Record<`badge-${CityAbility}`,string>;
export const CITY_SLOTS={...CITY_ART_SLOTS,...CITY_BADGE_SLOTS};
type CitySlot=keyof typeof CITY_SLOTS;
declare const __CITY_ART__:Partial<Record<CitySlot,string>>;
const sources={...ART_SOURCES,...(typeof __CITY_ART__==='undefined'?{}:__CITY_ART__)};

export const LANDFORM_SPRITE_CROPS={
  "landform-plains-0": [
    0.001953125,
    0.1474609375,
    0.3313802083333333,
    0.2998046875
  ],
  "landform-snow-0": [
    0.3352864583333333,
    0.1484375,
    0.326171875,
    0.2880859375
  ],
  "landform-desert-0": [
    0.6666666666666666,
    0.1689453125,
    0.3333333333333333,
    0.279296875
  ],
  "landform-plains-1": [
    0.0078125,
    0.6181640625,
    0.3209635416666667,
    0.2646484375
  ],
  "landform-snow-1": [
    0.3352864583333333,
    0.6318359375,
    0.3229166666666667,
    0.24609375
  ],
  "landform-desert-1": [
    0.6666666666666666,
    0.640625,
    0.330078125,
    0.2431640625
  ]
} as const;
export type LandformSpriteId=keyof typeof LANDFORM_SPRITE_CROPS;
const BRIDGE_ROWS={'bridge-plains':0,'bridge-snow':1,'bridge-desert':2} as const;
const FLAG_COLUMNS={'flag-P':0,'flag-E':1,'flag-E1':1,'flag-E2':2,'flag-E3':3} as const;
const NAV_COLUMNS={'nav-lessons':0,'nav-library':1,'nav-mansion':2} as const;
type SourceId=keyof typeof sources;
type CardKind='mobilize'|'march'|'supply'|'feint'|'farming'|'logistics'|'fortification';
export type ArtId=SourceId|`card-${CardKind}`|keyof typeof ORDER_CROPS|BattleSpriteId|SampleSpriteId|MotionSpriteId|LandformSpriteId|keyof typeof BRIDGE_ROWS|keyof typeof NAV_COLUMNS|keyof typeof FLAG_COLUMNS|'silk-texture'|'fx-flame';
export type ArtImage=Pick<HTMLImageElement,'src'|'width'|'height'|'onload'|'onerror'>;
export type ArtImageFactory=()=>ArtImage;
type SourceState={image:ArtImage|null;loading:Promise<void>|null;failed:boolean};
const states=new Map<SourceId,SourceState>(Object.keys(sources).map(id=>[id as SourceId,{image:null,loading:null,failed:false}]));
const cardKinds:CardKind[]=['mobilize','march','supply','feint','farming','logistics','fortification'];
const FLAME_CROP=[520/576,0,48/576,36/288] as const; // Lit fuse above the jar, clear of the rim.
// Optical bounds in the 320px release sheet, including transparent gutters for interpolation.
const ORDER_CROPS={
  'card-barrage':[21/320,10/320,136/320,147/320],
  'card-rampart':[162/320,21/320,155/320,130/320],
  'card-recall':[5/320,167/320,147/320,146/320],
  'card-ambush':[161/320,166/320,156/320,144/320],
} as const;
let imageFactory:ArtImageFactory|undefined;
let artRevision=0;
/** Changes only when available artwork changes, so held input cannot cross layouts. */
export function getArtRevision():number{return artRevision;}

export function getArtStatus():{ready:number;loading:number;failed:number;total:number}{
  const values=[...states.values()];
  return {ready:values.filter(s=>s.image!==null).length,loading:values.filter(s=>s.loading!==null).length,failed:values.filter(s=>s.failed).length,total:values.length};
}

export function loadArt(createImage:ArtImageFactory):Promise<void>{
  imageFactory=createImage;
  return loadSources(createImage,states.keys());
}

function loadSources(createImage:ArtImageFactory,ids:Iterable<SourceId>):Promise<void>{
  const pending=Array.from(ids,id=>{
    const state=states.get(id)!;
    if(state.image)return Promise.resolve();
    if(state.loading)return state.loading;
    state.failed=false;
    state.loading=Promise.resolve().then(()=>new Promise<void>(resolve=>{
      let image:ArtImage|undefined,timer:ReturnType<typeof setTimeout>|undefined,settled=false;
      const finish=(success:boolean)=>{
        if(settled)return;settled=true;
        if(timer!==undefined)clearTimeout(timer);
        if(image){image.onload=null;image.onerror=null;}
        if(states.get(id)!==state){resolve();return;}
        const next=success&&image?image:null;if(next!==state.image)artRevision++;
        state.image=next;state.failed=!success;resolve();
      };
      try{
        image=createImage();
        image.onload=()=>finish(Number.isFinite(image!.width)&&Number.isFinite(image!.height)&&image!.width>0&&image!.height>0);
        image.onerror=()=>finish(false);
        timer=setTimeout(()=>finish(false),15000);
        image.src=sources[id]!;
      }catch{finish(false);}
    })).finally(()=>{state.loading=null;});
    return state.loading;
  });
  return Promise.all(pending).then(()=>{});
}

/** Local previews only. Version changes invalidate just that bitmap, including in-flight decodes. */
export async function refreshCityArt(versions:Partial<Record<CitySlot,string>>):Promise<boolean>{
  if(!imageFactory)return false;
  const pending:CitySlot[]=[];
  let changed=false;
  for(const id of Object.keys(CITY_SLOTS) as CitySlot[]){
    const stamp=versions[id];
    const url=stamp?CITY_SLOTS[id]+'?v='+encodeURIComponent(stamp):undefined;
    if(sources[id]===url)continue;
    changed=true;
    if(states.get(id)?.image)artRevision++;
    if(!url){states.delete(id);delete sources[id];continue;}
    sources[id]=url;
    states.set(id,{image:null,loading:null,failed:false});
    pending.push(id);
  }
  await loadSources(imageFactory,pending);
  return changed;
}

/** Explicit retry and foreground recovery reuse the platform's last image factory. */
export function retryArt():Promise<void>{return imageFactory?loadArt(imageFactory):Promise.resolve();}

/** Pixel cuts verified against panel-frame.json; corners render at half resolution. */
export const PANEL_FRAME={width:400,height:176,top:60,right:60,bottom:60,left:60} as const;
export function drawPanelFrame(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):boolean{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return false;
  const state=states.get('panel-frame')!,image=state.image;if(!image)return false;
  // Small destinations shrink all corners uniformly, never overlap or invert slices.
  const f=PANEL_FRAME,k=Math.min(.5,w/(f.left+f.right),h/(f.top+f.bottom));
  try{
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const sx=col===0?0:col===1?f.left:f.width-f.right,sy=row===0?0:row===1?f.top:f.height-f.bottom;
      const sw=col===0?f.left:col===1?f.width-f.left-f.right:f.right,sh=row===0?f.top:row===1?f.height-f.top-f.bottom:f.bottom;
      const dx=col===0?x:col===1?x+f.left*k:x+w-f.right*k,dy=row===0?y:row===1?y+f.top*k:y+h-f.bottom*k;
      const dw=col===0?f.left*k:col===1?w-(f.left+f.right)*k:f.right*k,dh=row===0?f.top*k:row===1?h-(f.top+f.bottom)*k:f.bottom*k;
      // Each region draws once. Fixed corner cuts keep rivets out of stretched edges.
      if(dw>0&&dh>0)ctx.drawImage(image as CanvasImageSource,sx,sy,sw,sh,dx,dy,dw,dh);
    }
    return true;
  }catch{state.image=null;state.failed=true;artRevision++;return false;}
}

/** Reuse the platform image cache; fixed-aspect end caps, horizontally stretched centre. */
export function drawPlaqueFrame(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,height:number):boolean{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(width)||!Number.isFinite(height)||height<=0)return false;
  const f=PLAQUE_FRAME,scale=height/f.height,left=f.left*scale,right=f.right*scale;
  if(width<=left+right)return false;
  const state=states.get('plaque-frame')!,image=state.image;if(!image)return false;
  try{
    ctx.drawImage(image as CanvasImageSource,0,0,f.left,f.height,x,y,left,height);
    ctx.drawImage(image as CanvasImageSource,f.left,0,f.width-f.left-f.right,f.height,x+left,y,width-left-right,height);
    ctx.drawImage(image as CanvasImageSource,f.width-f.right,0,f.right,f.height,x+width-right,y,right,height);
    return true;
  }catch{state.image=null;state.failed=true;artRevision++;return false;}
}

const contactShadows=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
function drawContactShadow(ctx:CanvasRenderingContext2D,x:number,y:number,radius:number):void{
  let shadow=contactShadows.get(ctx);
  if(!shadow){
    shadow=ctx.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'#281909AB');shadow.addColorStop(.55,'#31220F64');shadow.addColorStop(1,'#38260F00');
    contactShadows.set(ctx,shadow);
  }
  ctx.save();ctx.translate(x,y);ctx.scale(radius,radius*.32);
  ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

export function drawCityAttachment(ctx:CanvasRenderingContext2D,kind:CampType|CityAbility,x:number,bottom:number,size:number):boolean{
  if(!states.get(kind)?.image)return false;
  ctx.save();
  if(kind==='wood'){
    // Follow the curved foot of the continuous stockade.
    drawContactShadow(ctx,x-size*.30,bottom-size*.45,size*.18);
    drawContactShadow(ctx,x,bottom-size*.414,size*.27);
    drawContactShadow(ctx,x+size*.30,bottom-size*.45,size*.18);
  }else{
    drawContactShadow(ctx,x+size*.04,bottom-size*.1,size*(kind==='tower'?.34:.50));
  }
  ctx.globalAlpha*=.96;
  ctx.shadowColor='#27190788';ctx.shadowBlur=2;ctx.shadowOffsetX=1;ctx.shadowOffsetY=1.5;
  const drawn=drawArt(ctx,kind,x-size/2,bottom-size,size,size,'bottom');
  ctx.restore();return drawn;
}

function region(id:ArtId):{source:SourceId;column:number;row:number;columns:number;rows:number}|null{
  if(states.has(id as SourceId))return {source:id as SourceId,column:0,row:0,columns:1,rows:1};
  if(Object.prototype.hasOwnProperty.call(FLAG_COLUMNS,id))return {source:'capture-flags',column:FLAG_COLUMNS[id as keyof typeof FLAG_COLUMNS],row:0,columns:4,rows:1};
  if(Object.prototype.hasOwnProperty.call(NAV_COLUMNS,id))return {source:'home-nav',column:NAV_COLUMNS[id as keyof typeof NAV_COLUMNS],row:0,columns:3,rows:1};
  if(Object.prototype.hasOwnProperty.call(BRIDGE_ROWS,id))return {source:'bridges',column:0,row:BRIDGE_ROWS[id as keyof typeof BRIDGE_ROWS],columns:1,rows:3};
  if(id.startsWith('card-')){
    const index=cardKinds.indexOf(id.slice(5) as CardKind);
    if(index>=0)return {source:'cards',column:index%4,row:Math.floor(index/4),columns:4,rows:2};
  }
  return null;
}

export function drawArt(ctx:CanvasRenderingContext2D,id:ArtId,x:number,y:number,width:number,height:number,fit:'cover'|'contain'|'bottom'|'stretch'='contain'):boolean{
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return false;
  const sample=Object.prototype.hasOwnProperty.call(SAMPLE_SPRITE_CROPS,id)?SAMPLE_SPRITE_CROPS[id as SampleSpriteId]:undefined;
  const motion=Object.prototype.hasOwnProperty.call(TROOP_MOTION_CROPS,id)?TROOP_MOTION_CROPS[id as MotionSpriteId]:undefined;
  const landform=Object.prototype.hasOwnProperty.call(LANDFORM_SPRITE_CROPS,id)?LANDFORM_SPRITE_CROPS[id as LandformSpriteId]:undefined;
  const order=Object.prototype.hasOwnProperty.call(ORDER_CROPS,id)?ORDER_CROPS[id as keyof typeof ORDER_CROPS]:undefined;
  // Reuse the unmarked centre of the silk map; no extra bitmap or baked text.
  const silk=id==='silk-texture';
  const sprite=id==='fx-flame'?FLAME_CROP:silk?[.16,.25,.60,.43]:order??landform??sample??motion??(Object.prototype.hasOwnProperty.call(BATTLE_SPRITE_CROPS,id)?BATTLE_SPRITE_CROPS[id as BattleSpriteId]:undefined);
  const crop=sprite?{source:id==='fx-flame'?'cards' as const:silk?'war-table' as const:order?'orders' as const:landform?'landforms' as const:sample?'sample' as const:motion?(id.startsWith('motion-cavalry-')?'cavalry' as const:'motion' as const):'battlefield' as const,column:0,row:0,columns:1,rows:1}:region(id);if(!crop)return false;
  const state=states.get(crop.source),image=state?.image;if(!image)return false;
  let sw=image.width/crop.columns,sh=image.height/crop.rows,sx=crop.column*sw,sy=crop.row*sh;
  if(sprite){[sx,sy,sw,sh]=[sprite[0]*image.width,sprite[1]*image.height,sprite[2]*image.width,sprite[3]*image.height];}
  if(fit==='cover'){
    const ratio=width/height;
    if(sw/sh>ratio){const next=sh*ratio;sx+=(sw-next)/2;sw=next;}
    else {const next=sw/ratio;sy+=(sh-next)/2;sh=next;}
  }else if(fit!=='stretch'){
    const scale=Math.min(width/sw,height/sh),w=sw*scale,h=sh*scale;
    x+=(width-w)/2;y+=fit==='bottom'?height-h:(height-h)/2;width=w;height=h;
  }
  // drawImage itself does not change transforms, alpha, clipping, or paint styles.
  try{ctx.drawImage(image as CanvasImageSource,sx,sy,sw,sh,x,y,width,height);return true;}
  catch{state!.image=null;state!.failed=true;artRevision++;return false;}
}
