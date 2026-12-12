import { readFileSync } from 'node:fs';
import { loadArt, type ArtImage } from '../src/render/assets.ts';

/** Supply the original PNG dimensions to Canvas recorders for source and placement checks. */
export function loadPaintedFixture(){
  return loadArt(()=>{
    let src='';
    const img:ArtImage={width:1,height:1,onload:null,onerror:null,get src(){return src;},set src(value){
      src=value;
      if(value.endsWith('.png')){
        const png=readFileSync(value);
        img.width=png.readUInt32BE(16);img.height=png.readUInt32BE(20);
      }
      img.onload?.(new Event('load'));
    }};
    return img;
  });
}
