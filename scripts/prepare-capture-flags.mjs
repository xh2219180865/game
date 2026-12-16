import { readFile, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { ART_SOURCES } from '../src/render/assets.ts';
import { factionColor } from '../src/render/faction-palette.ts';

// Downsample the home banner with alpha-weighted colors so transparent edges
// stay clean. Reuse the pole and trim across the four faction palettes.
const tile=PNG.sync.read(await readFile(ART_SOURCES['home-nav']));
const scale=2,size=tile.height/scale;
if(tile.width!==3*tile.height||!Number.isInteger(size))throw new Error('Expected three square home navigation tiles');
const tints=['P','E1','E2','E3'].map(id=>Buffer.from(factionColor(id).slice(1),'hex'));
const atlas=new PNG({width:size*tints.length,height:size});
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let alpha=0;
  const rgb=[0,0,0];
  for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
    const i=4*(tile.width*(y*scale+dy)+2*tile.height+x*scale+dx),a=tile.data[i+3];
    alpha+=a;
    for(let c=0;c<3;c++)rgb[c]+=tile.data[i+c]*a;
  }
  if(!alpha)continue;
  const [r,g,b]=rgb.map(value=>value/alpha);
  const cloth=r>g*1.7&&g-b<24;
  for(const [column,tint] of tints.entries()){
    const j=4*(atlas.width*y+column*size+x);
    for(let c=0;c<3;c++){
      const value=cloth?tint[c]*r/158+Math.max(0,r-140)*.65:rgb[c]/alpha;
      atlas.data[j+c]=Math.min(255,Math.round(value/8)*8);
    }
    atlas.data[j+3]=Math.round(alpha/(scale*scale));
  }
}
await writeFile(ART_SOURCES['capture-flags'],PNG.sync.write(atlas,{filterType:0,deflateLevel:9,deflateStrategy:0}));
