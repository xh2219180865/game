import { readFile, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { ART_SOURCES } from '../src/render/assets.ts';

// The second row contains three painted wind poses with the same gold embroidery.
// Pack them vertically so all other flag users can still take the first pose.
const sheet=PNG.sync.read(await readFile('assets/art/flags.png'));
if(sheet.width!==768||sheet.height!==922)throw new Error('Unexpected standard sheet dimensions');
const colors=[[246,45,32],[37,131,255],[18,199,103],[255,204,18]];
const width=80,height=56,scale=3;
const atlas=new PNG({width:width*colors.length,height:height*3});
for(let frame=0;frame<3;frame++){
  const pixels=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let alpha=0;
    const rgb=[0,0,0];
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
      const sy=147+y*scale+dy;
      if(sy<154||sy>=306)continue;
      const i=4*(sy*sheet.width+frame*256+14+x*scale+dx);
      const [r,g,b,a]=sheet.data.subarray(i,i+4);
      if(g>r&&g>b)continue;
      alpha+=a;
      rgb[0]+=r*a;rgb[1]+=g*a;rgb[2]+=b*a;
    }
    pixels.push({alpha:alpha/(scale*scale),rgb:rgb.map(c=>alpha?c/alpha:0)});
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,{alpha,rgb}=pixels[i],[r,g,b]=rgb;
    // Extend the silhouette by one dark texel for the edge against snow and sand.
    const edge=[-width,-1,1,width].some(d=>pixels[i+d]?.alpha>100);
    if(!alpha&&!edge)continue;
    const cloth=r>g*1.65&&g-b<27;
    const shade=Math.min(1,.28+r/185),highlight=Math.max(0,r-138)*.9;
    for(const [column,tint] of colors.entries()){
      const j=4*((frame*height+y)*atlas.width+column*width+x);
      for(let c=0;c<3;c++){
        const paint=cloth?tint[c]*shade+highlight:rgb[c];
        const value=edge?24+(paint-24)*alpha/255:paint;
        atlas.data[j+c]=Math.min(255,Math.round(value/8)*8);
      }
      atlas.data[j+3]=edge?255:Math.round(alpha);
    }
  }
}
await writeFile(ART_SOURCES['capture-flags'],PNG.sync.write(atlas,{deflateLevel:9,deflateStrategy:0}));
