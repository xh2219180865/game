import type { FactionId } from '../core/types.ts';

/** Shared pigments for carved city plaques; deliberately separate from tactical highlights. */
export const PLAQUE={
  wood:'#231d16',shadow:'#18130e',paper:'#efe3c8',ink:'#140f0a',
  iron:'#6e5d44',silver:'#9e9b8e',gold:'#b8944a',relief:'#d8c69e',
  attack:'#5e231c',support:'#25382a',sealText:'#dfd0a8',
  warmRim:'#f0c46c',upgrade:'#e5c87b',
} as const;
/** Source pixels from assets/art/plaque-frame.json; display at @2x. */
export const PLAQUE_FRAME={width:115,height:44,left:15,right:15,top:10,bottom:10} as const;
export const CAMP_RADIUS=17;
export const PLAQUE_ABILITY_WIDTH=22;
const PIGMENTS={P:['#AA3025','#731D18'],E:['#275FC2','#183D83'],E1:['#275FC2','#183D83'],E2:['#206C38','#16522A'],E3:['#9E6C0C','#805409'],neutral:['#525C6B','#343D49']} as const;
export const plaquePigment=(id:FactionId|null)=>PIGMENTS[id??'neutral'];
const CAPACITY_RIM={P:'#CA8E76',E:'#8DA8C9',E1:'#8DA8C9',E2:'#9CAF82',E3:'#EAB447',neutral:'#71808E'} as const;
export const capacityRim=(id:FactionId|null)=>CAPACITY_RIM[id??'neutral'];
export const badgeMetal=(id:FactionId|null)=>id===null||id==='E3'?capacityRim(id):PLAQUE.iron;
const gradients=new WeakMap<CanvasRenderingContext2D,Map<string,CanvasGradient>>();
/** Local coordinates make these five gradients reusable across every frame and camp. */
export function plaqueGradient(c:CanvasRenderingContext2D,id:FactionId|null):CanvasGradient{
  let cache=gradients.get(c);if(!cache){cache=new Map();gradients.set(c,cache);}
  const key=id??'neutral';let gradient=cache.get(key);
  if(!gradient){const [top,bottom]=plaquePigment(id);gradient=c.createLinearGradient(0,-12,0,12);gradient.addColorStop(0,top);gradient.addColorStop(1,bottom);cache.set(key,gradient);}
  return gradient;
}
export function chamfer(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,cut=3):void{
  c.beginPath();c.moveTo(x+cut,y);c.lineTo(x+w-cut,y);c.lineTo(x+w,y+cut);c.lineTo(x+w,y+h-cut);c.lineTo(x+w-cut,y+h);c.lineTo(x+cut,y+h);c.lineTo(x,y+h-cut);c.lineTo(x,y+cut);c.closePath();
}
