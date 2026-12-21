import type { CampType, CityAbility, } from '../core/types.ts';
import { BATTLE_SPRITE_CROPS, type BattleSpriteId } from './battle-sprite-regions.ts';
import { SAMPLE_SPRITE_CROPS, type SampleSpriteId } from './sample-sprite-regions.ts';
import { TROOP_MOTION_CROPS, type MotionSpriteId } from './troop-motion-regions.ts';
import { PLAQUE_FRAME } from './plaque-material.ts';
import { isSubpackageArt } from './subpackage-art.ts';

/** Local, shared artwork. Platform entries supply images; rules never wait for art. */
export const ART_SOURCES = {
  home:'assets/art/warfront-home.jpg',
  snowCities:'assets/art/cities-snow.png',
  cities:'assets/art/cities.png',
  fleet:'assets/art/fleet.png',
  court:'assets/art/court.png',
  river:'assets/art/chibi-river.jpg',
  'field-tent':'assets/art/field-tent.jpg',
  'war-table':'assets/art/war-table.jpg',
  'order-archive':'assets/art/order-archive.jpg',
  'terrain-plains':'assets/art/field-plains.jpg',
  'terrain-snow':'assets/art/field-snow.jpg',
  'terrain-desert':'assets/art/field-desert.jpg',
  'terrain-marsh':'assets/art/field-marsh.jpg',
  'terrain-autumn':'assets/art/field-autumn.jpg',
  'terrain-night':'assets/art/field-night.jpg',
  cards:'assets/art/strategy-props.png',
  orders:'assets/art/strategy-orders.png',
  'orders-extra':'assets/art/strategy-orders-extra.png',
  'daily-buffs':'assets/art/strategy-daily.png',
  'daily-buffs-extra':'assets/art/strategy-daily-extra.png',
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
  'rank-banners':'assets/art/rank-banners.png',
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
// Normalized source rectangles come from the actual hand-painted sheets, not an assumed grid.
const COURT={
  'landmark-radial':[0,0,411,353],'landmark-pass':[420,0,413,354],'landmark-poisson':[845,0,409,355],
  'landmark-guandu':[0,379,411,322],'landmark-chibi':[420,370,412,328],'landmark-hulao':[842,363,412,341],
  'bronze-action':[10,765,417,154],'switch-track':[447,775,428,138],'switch-thumb':[939,726,219,213],
  'wood-dialog':[9,1014,488,198],'bronze-lock':[537,978,196,254],'bronze-frame':[754,1017,500,194],
} as const;
const FLEET={
  'ship-1':[30,4,312,241],'ship-2':[388,5,363,246],'ship-3':[772,1,365,250],'iron-chain':[1164,109,359,56],
  'prop-tower':[111,260,167,274],'stone-low':[402,318,340,203],'stone-high':[795,260,346,263],'prop-wood':[1158,320,356,186],
  'prop-fire':[64,539,259,280],'prop-drum':[445,539,257,285],'prop-grain':[803,535,292,288],milestone:[1226,538,233,278],
  'road-dirt':[9,850,364,150],'road-post':[393,850,364,150],'road-mountain':[777,850,364,150],'road-ford':[1161,850,364,150]
} as const;
export const CITIES={
  barracks:[[28,84,315,222],[16,389,340,270],[5,758,352,286]],
  archery:[[409,7,157,299],[393,318,185,341],[385,663,195,392]],
  relay:[[621,85,420,201],[599,396,453,246],[585,749,471,279]],
  fort:[[1076,53,352,246],[1058,349,388,310],[1059,714,387,331]]
} as const;
type Painting=keyof typeof FLEET|`${'citadel'|'snow'}-${CampType}-${1|2|3}`|'fx-arrival'|'fx-flame'|'fx-arrow'|'flag-victory'|'flag-promotion'|'flag-defeat';
const paintings=new Map<string,{source:SourceId;column:number;row:number;columns:number;rows:number}>();
function register(id:string,source:SourceId,width:number,height:number,[x,y,w,h]:readonly [number,number,number,number]){
  paintings.set(id,{source,column:x/w,row:y/h,columns:width/w,rows:height/h});
}
for(const [id,box] of Object.entries(FLEET))register(id,'fleet',1536,1024,box);
for(const [type,boxes] of Object.entries(CITIES))boxes.forEach((box,i)=>{
  register(`citadel-${type}-${i+1}`,'cities',1448,1086,box);
  register(`snow-${type}-${i+1}`,'snowCities',1448,1086,box);
});
// Keep combat cues independent of the strategy illustrations in the first row.
register('fx-arrival','cards',576,288,[441,180,72,72]);
register('fx-flame','cards',576,288,[522,198,48,36]);
register('fx-arrow','cards',576,288,[434,255,140,30]);
register('flag-victory','rank-banners',768,512,[309,260,148,248]);
register('flag-promotion','rank-banners',768,512,[574,260,134,248]);
register('flag-defeat','rank-banners',768,512,[56,4,148,248]);
export type ArtId=Painting|keyof typeof COURT|SourceId|`card-${CardKind}`|keyof typeof ORDER_CROPS|keyof typeof ORDER_EXTRA_CROPS|keyof typeof DAILY_BUFF_CROPS|keyof typeof DAILY_BUFF_EXTRA_CROPS|BattleSpriteId|SampleSpriteId|MotionSpriteId|LandformSpriteId|keyof typeof BRIDGE_ROWS|keyof typeof NAV_COLUMNS|keyof typeof FLAG_COLUMNS|`${keyof typeof FLAG_COLUMNS}-${1|2}`|'silk-texture';
export type ArtImage=Pick<HTMLImageElement,'src'|'width'|'height'|'onload'|'onerror'>;
export type ArtImageFactory=()=>ArtImage;
type SourceState={image:ArtImage|null;loading:Promise<void>|null;failed:boolean};
const states=new Map<SourceId,SourceState>(Object.keys(sources).map(id=>[id as SourceId,{image:null,loading:null,failed:false}]));
const cardKinds:CardKind[]=['mobilize','march','supply','feint','farming','logistics','fortification'];
// Optical bounds in the 320px release sheet, including transparent gutters for interpolation.
const ORDER_CROPS={
  'card-barrage':[0,0,0.5,0.5],
  'card-rampart':[162/320,21/320,155/320,130/320],
  'card-recall':[5/320,167/320,147/320,146/320],
  'card-ambush':[161/320,166/320,156/320,144/320],
} as const;
const ORDER_EXTRA_CROPS={
  'card-defection':[0,0,1/3,1],
  'card-surrender':[1/3,0,1/3,1],
  'card-breach':[2/3,0,1/3,1],
} as const;
const DAILY_BUFF_CROPS={
  'buff-strike':[0,0,0.5,1],
  'buff-cooldown':[0.5,0,0.5,1],
} as const;
const DAILY_BUFF_EXTRA_CROPS={
  'buff-spoils':[0,0,0.5,0.5],
  'buff-thrift':[0.5,0,0.5,0.5],
  'buff-granary':[0,0.5,0.5,0.5],
  'buff-ordnance':[0.5,0.5,0.5,0.5],
} as const;
let imageFactory:ArtImageFactory|undefined;
let artRevision=0;
let subpackagePrefix='';
let subpackageReady=true;
/** Changes only when available artwork changes, so held input cannot cross layouts. */
export function getArtRevision():number{return artRevision;}

export function setArtSubpackagePrefix(prefix:string,deferred=false):void{
  subpackagePrefix=prefix;
  subpackageReady=!deferred;
}

function resolveArtPath(raw:string):string{
  return subpackagePrefix&&isSubpackageArt(raw)?subpackagePrefix+raw:raw;
}

export function getArtStatus():{ready:number;loading:number;failed:number;total:number}{
  const values=[...states.values()];
  return {ready:values.filter(s=>s.image!==null).length,loading:values.filter(s=>s.loading!==null).length,failed:values.filter(s=>s.failed).length,total:values.length};
}

export function loadArt(createImage:ArtImageFactory):Promise<void>{
  imageFactory=createImage;
  const ids=subpackageReady?states.keys():[...states.keys()].filter(id=>!isSubpackageArt(sources[id]!));
  return loadSources(createImage,ids);
}

export function loadSubpackageArt():Promise<void>{
  subpackageReady=true;
  if(!imageFactory)return Promise.resolve();
  const ids=[...states.keys()].filter(id=>isSubpackageArt(sources[id]!));
  return loadSources(imageFactory,ids);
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
        image.src=resolveArtPath(sources[id]!);
      }catch{finish(false);}
    })).finally(()=>{state.loading=null;});
    return state.loading;
  });
  return Promise.all(pending).then(()=>{});
}

// Local replacements take precedence once a designer refreshes an individual slot.
const previewOverrides=new Set<CitySlot>();
export const hasPreviewArt=(slot:CitySlot)=>previewOverrides.has(slot)&&!!states.get(slot)?.image;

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
    if(!url){previewOverrides.delete(id);states.delete(id);delete sources[id];continue;}
    previewOverrides.add(id);sources[id]=url;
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
export function drawPanelFrame(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,wood=false):boolean{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return false;
  const state=states.get(wood?'court':'panel-frame')!,image=state.image;if(!image)return false;
  // Small destinations shrink all corners uniformly, never overlap or invert slices.
  const f=wood?{width:488,height:198,left:86,right:86,top:78,bottom:78}:PANEL_FRAME,k=Math.min(.5,w/(f.left+f.right),h/(f.top+f.bottom));
  try{
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const sx=col===0?0:col===1?f.left:f.width-f.right,sy=row===0?0:row===1?f.top:f.height-f.bottom;
      const sw=col===0?f.left:col===1?f.width-f.left-f.right:f.right,sh=row===0?f.top:row===1?f.height-f.top-f.bottom:f.bottom;
      const dx=col===0?x:col===1?x+f.left*k:x+w-f.right*k,dy=row===0?y:row===1?y+f.top*k:y+h-f.bottom*k;
      const dw=col===0?f.left*k:col===1?w-(f.left+f.right)*k:f.right*k,dh=row===0?f.top*k:row===1?h-(f.top+f.bottom)*k:f.bottom*k;
      // Each region draws once. Fixed corner cuts keep rivets out of stretched edges.
      if(dw<=0||dh<=0)continue;
      if(wood){
        const u=image.width/1254,v=image.height/1254;
        ctx.drawImage(image as CanvasImageSource,(COURT['wood-dialog'][0]+sx)*u,(COURT['wood-dialog'][1]+sy)*v,sw*u,sh*v,dx,dy,dw,dh);
      }else ctx.drawImage(image as CanvasImageSource,sx,sy,sw,sh,dx,dy,dw,dh);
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
  const drawn=drawArt(ctx,kind,x-size/2,bottom-size,size,size,'bottom');
  ctx.restore();return drawn;
}

function region(id:ArtId):{source:SourceId;column:number;row:number;columns:number;rows:number}|null{
  const painted=paintings.get(id);if(painted)return painted;
  if(Object.prototype.hasOwnProperty.call(COURT,id)){
    const [x,y,w,h]=COURT[id as keyof typeof COURT];
    return {source:'court',column:x/w,row:y/h,columns:1254/w,rows:1254/h};
  }
  if(states.has(id as SourceId))return {source:id as SourceId,column:0,row:0,columns:1,rows:1};
  if(id.startsWith('flag-')){
    const animated=id.endsWith('-1')||id.endsWith('-2');
    const column=FLAG_COLUMNS[(animated?id.slice(0,-2):id) as keyof typeof FLAG_COLUMNS];
    if(column!==undefined)return {source:'capture-flags',column,row:animated?Number(id.slice(-1)):0,columns:4,rows:3};
  }
  if(Object.prototype.hasOwnProperty.call(NAV_COLUMNS,id))return {source:'home-nav',column:NAV_COLUMNS[id as keyof typeof NAV_COLUMNS],row:0,columns:3,rows:1};
  if(Object.prototype.hasOwnProperty.call(BRIDGE_ROWS,id))return {source:'bridges',column:0,row:BRIDGE_ROWS[id as keyof typeof BRIDGE_ROWS],columns:1,rows:3};
  if(id.startsWith('card-')){
    const index=cardKinds.indexOf(id.slice(5) as CardKind);
    if(index>=0)return {source:'cards',column:index%4,row:Math.floor(index/4),columns:4,rows:2};
  }
  return null;
}

export function drawArt(ctx:CanvasRenderingContext2D,id:ArtId,x:number,y:number,width:number,height:number,fit:'cover'|'contain'|'bottom'|'stretch'='contain',slice=0,slices=1):boolean{
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return false;
  const sample=Object.prototype.hasOwnProperty.call(SAMPLE_SPRITE_CROPS,id)?SAMPLE_SPRITE_CROPS[id as SampleSpriteId]:undefined;
  const motion=Object.prototype.hasOwnProperty.call(TROOP_MOTION_CROPS,id)?TROOP_MOTION_CROPS[id as MotionSpriteId]:undefined;
  const landform=Object.prototype.hasOwnProperty.call(LANDFORM_SPRITE_CROPS,id)?LANDFORM_SPRITE_CROPS[id as LandformSpriteId]:undefined;
  const order=Object.prototype.hasOwnProperty.call(ORDER_CROPS,id)?ORDER_CROPS[id as keyof typeof ORDER_CROPS]:undefined;
  const orderExtra=Object.prototype.hasOwnProperty.call(ORDER_EXTRA_CROPS,id)?ORDER_EXTRA_CROPS[id as keyof typeof ORDER_EXTRA_CROPS]:undefined;
  const dailyBuff=Object.prototype.hasOwnProperty.call(DAILY_BUFF_CROPS,id)?DAILY_BUFF_CROPS[id as keyof typeof DAILY_BUFF_CROPS]:undefined;
  const dailyBuffExtra=Object.prototype.hasOwnProperty.call(DAILY_BUFF_EXTRA_CROPS,id)?DAILY_BUFF_EXTRA_CROPS[id as keyof typeof DAILY_BUFF_EXTRA_CROPS]:undefined;
  // Reuse the unmarked centre of the silk map; no extra bitmap or baked text.
  const silk=id==='silk-texture';
  const sprite=silk?[.16,.25,.60,.43]:order??orderExtra??dailyBuff??dailyBuffExtra??landform??sample??motion??(Object.prototype.hasOwnProperty.call(BATTLE_SPRITE_CROPS,id)?BATTLE_SPRITE_CROPS[id as BattleSpriteId]:undefined);
  const crop=sprite?{source:silk?'war-table' as const:order?'orders' as const:orderExtra?'orders-extra' as const:dailyBuff?'daily-buffs' as const:dailyBuffExtra?'daily-buffs-extra' as const:landform?'landforms' as const:sample?'sample' as const:motion?(id.startsWith('motion-cavalry-')?'cavalry' as const:'motion' as const):'battlefield' as const,column:0,row:0,columns:1,rows:1}:region(id);if(!crop)return false;
  const state=states.get(crop.source),image=state?.image;if(!image)return false;
  let sw=image.width/crop.columns,sh=image.height/crop.rows,sx=crop.column*sw,sy=crop.row*sh;
  if(sprite){[sx,sy,sw,sh]=[sprite[0]*image.width,sprite[1]*image.height,sprite[2]*image.width,sprite[3]*image.height];}
  if(slices>1){sw/=slices;sx+=slice*sw;}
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
