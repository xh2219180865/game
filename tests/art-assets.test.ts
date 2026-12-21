import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { ART_SOURCES, type ArtImage } from '../src/render/assets.ts';

const ART_COUNT=Object.keys(ART_SOURCES).length;

let sequence=0;
const fresh=()=>import(`../src/render/assets.ts?test=${sequence++}`) as Promise<typeof import('../src/render/assets.ts')>;
function imageFactory(images:ArtImage[],mode:'manual'|'success'|'failure'|'invalid'='manual'){
  return ()=>{
    const image:ArtImage={width:800,height:600,onload:null,onerror:null,
      get src(){return source;},set src(value:string){source=value;if(mode==='success')image.onload?.call(image as HTMLImageElement,new Event('load'));if(mode==='failure')image.onerror?.call(image as HTMLImageElement,new Event('error'));if(mode==='invalid'){image.width=0;image.onload?.call(image as HTMLImageElement,new Event('load'));}},
    };let source='';images.push(image);return image;
  };
}
function succeed(image:ArtImage){image.onload?.call(image as HTMLImageElement,new Event('load'));}
function fail(image:ArtImage){image.onerror?.call(image as HTMLImageElement,new Event('error'));}

test('art: current source manifest adds the polished atlas without reviving retired atlases',async()=>{
  const art=await fresh(),images:ArtImage[]=[];await art.loadArt(imageFactory(images,'success'));
  assert.deepEqual(images.map(image=>image.src),[
    'assets/art/warfront-home.jpg','assets/art/cities-snow.png','assets/art/cities.png','assets/art/fleet.png',
    'assets/art/court.png','assets/art/chibi-river.jpg','assets/art/field-tent.jpg','assets/art/war-table.jpg','assets/art/order-archive.jpg','assets/art/field-plains.jpg','assets/art/field-snow.jpg','assets/art/field-desert.jpg','assets/art/field-marsh.jpg','assets/art/field-autumn.jpg','assets/art/field-night.jpg','assets/art/strategy-props.png','assets/art/strategy-orders.png','assets/art/strategy-orders-extra.png','assets/art/strategy-daily.png','assets/art/strategy-daily-extra.png','assets/art/siege-camps.png','assets/art/warfront-infantry.png','assets/art/warfront-foot.png','assets/art/warfront-cavalry.png','assets/art/warfront-landforms.png','assets/art/plaque-frame.png','assets/art/panel-frame.png',
    'assets/art/upgrade-arrow.png','assets/art/warfront-bridges.png','assets/art/home-nav.png','assets/art/capture-flags.png',
    'assets/art/rank-banners.png',
  ]);
  let draws=0;const ctx={drawImage(){draws++;}} as unknown as CanvasRenderingContext2D;
  for(const id of ['buildings','troops','building-barracks-1','building-archery-2','building-relay-3','building-fort-3','troop-infantry-0','troop-archer-1','troop-cavalry-0','troop-guard-1']){
    assert.equal(art.drawArt(ctx,id as never,0,0,40,40),false,id);
  }
  assert.equal(draws,0);assert.equal(images.length,ART_COUNT);
});

test('art: home tiles have transparent margins, smooth edges and red accents on the drum, bamboo and banner',async()=>{
  const art=await fresh(),factory=imageFactory([],'success');
  const {width,height,data}=PNG.sync.read(await readFile(new URL('../'+ART_SOURCES['home-nav'],import.meta.url)));
  assert.equal(width,3*height);assert.ok(height>=32*3);
  await art.loadArt(()=>{const image=factory();image.width=width;image.height=height;return image;});
  for(const [index,id] of (['nav-lessons','nav-library','nav-mansion'] as const).entries()){
    let opaque=0,edges=0,shadows=0,highlights=0,crimson=0;
    for(let y=0;y<height;y++)for(let x=0;x<height;x++){
      const i=(y*width+index*height+x)*4,alpha=data[i+3]!;
      if(!x||!y||x===height-1||y===height-1)assert.equal(alpha,0);
      if(alpha>32&&alpha<224)edges++;
      if(alpha!==255)continue;
      opaque++;
      const red=data[i]!,green=data[i+1]!,blue=data[i+2]!;
      assert.ok(red>green&&green>blue,id);
      if(green<60)shadows++;
      const isRed=red>green*1.6&&green-blue<28;
      if(isRed&&red>=90)crimson++;
      // Red cloth catches light in the red channel, unlike pale hide and bamboo.
      if(id==='nav-mansion'?isRed&&red>=150:green>=150)highlights++;
    }
    assert.ok(opaque>height*height*.3&&edges>height,id);
    assert.ok(shadows>opaque*.1&&highlights>opaque*.03,id);
    assert.ok(crimson>opaque*.05,id);
    assert.equal(crimson>opaque*.35,id==='nav-mansion',id);
    const crops:number[][]=[];
    const ctx={drawImage(image:ArtImage,...coords:number[]){assert.equal(image.src,ART_SOURCES['home-nav']);crops.push(coords);}} as unknown as CanvasRenderingContext2D;
    assert.ok(art.drawArt(ctx,id,8,10,32,32));
    assert.deepEqual(crops,[[index*height,0,height,height,8,10,32,32]]);
  }
});

test('art: each bridge has a clear gutter and an opaque continuous crossing at 3x',async()=>{
  const {width,height,data}=PNG.sync.read(await readFile(new URL('../'+ART_SOURCES.bridges,import.meta.url)));
  const rows=height/3;
  assert.ok(Number.isInteger(rows)&&width>=28*3&&rows>=21*3);
  for(let row=0;row<3;row++){
    const alpha=(x:number,y:number)=>data[((row*rows+y)*width+x)*4+3]!;
    for(let x=0;x<width;x++){
      assert.equal(alpha(x,0)+alpha(x,rows-1),0,'filtering must never sample the neighbouring bridge');
      if(x>width*.05&&x<width*.95)assert.ok(alpha(x,Math.floor(rows/2))>240,'no gaps above water');
    }
    for(let y=0;y<rows;y++)assert.equal(alpha(0,y)+alpha(width-1,y),0);
  }
});

test('art: the gold upgrade arrow has a solid centre and transparent corners',async()=>{
  const {width,height,data}=PNG.sync.read(await readFile(new URL('../'+ART_SOURCES['upgrade-arrow'],import.meta.url)));
  assert.equal(width,height);assert.ok(width>=36);
  for(const i of [0,width-1,width*(height-1),width*height-1])assert.equal(data[i*4+3],0);
  assert.ok(data[4*(Math.floor(height/2)*width+Math.floor(width/2))+3]!>240);
});

test('art: arrival, flame and single arrow use separate painted regions outside the seven card cells',async()=>{
  const {width,height,data}=PNG.sync.read(await readFile(new URL('../'+ART_SOURCES.cards,import.meta.url)));
  const art=await fresh(),factory=imageFactory([],'success');
  await art.loadArt(()=>Object.assign(factory(),{width,height}));
  const boxes:[number,number,number,number][]=[];
  const ctx={drawImage(image:ArtImage,x:number,y:number,w:number,h:number){
    assert.equal(image.src,ART_SOURCES.cards);
    assert.ok(x>=width*.75&&y>=height*.5&&x+w<=width&&y+h<=height);
    for(const [left,top,right,bottom] of boxes)assert.ok(x>=right||x+w<=left||y>=bottom||y+h<=top);
    boxes.push([x,y,x+w,y+h]);
    let visible=0;
    for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++)if(data[4*(v*width+u)+3]!>64)visible++;
    assert.ok(visible>w*h*.1&&visible<w*h*.9);
  }} as unknown as CanvasRenderingContext2D;
  for(const id of ['fx-arrival','fx-flame','fx-arrow'] as const)assert.ok(art.drawArt(ctx,id,0,0,20,20));
  assert.equal(boxes.length,3);
});

test('art: the four new orders retain all visible pixels and transparent gutters inside their own cells',async()=>{
  const sheet=PNG.sync.read(await readFile(new URL('../'+ART_SOURCES.orders,import.meta.url)));
  const side=sheet.width/2;assert.equal(sheet.width,sheet.height);
  const art=await fresh(),factory=imageFactory([],'success');
  await art.loadArt(()=>{const image=factory();image.width=sheet.width;image.height=sheet.height;return image;});
  const frames=['card-barrage','card-rampart','card-recall','card-ambush'] as const;
  for(const [index,id]of frames.entries()){
    const x=index%2*side,y=Math.floor(index/2)*side;
    let checked=false;
    const ctx={drawImage(image:ArtImage,sx:number,sy:number,sw:number,sh:number,dx:number,dy:number,dw:number,dh:number){
      assert.equal(image.src,ART_SOURCES.orders);
      assert.ok(sx>=x&&sy>=y&&sx+sw<=x+side&&sy+sh<=y+side,id);
      assert.ok(Math.abs(dw/dh-sw/sh)<1e-9);
      assert.equal(dx+dw/2,16);assert.equal(dy+dh/2,16);
      let opaque=0,transparent=0;
      for(let v=y;v<y+side;v++)for(let u=x;u<x+side;u++){
        const alpha=sheet.data[4*(v*sheet.width+u)+3]!;
        if(alpha>30)assert.ok(u>sx&&v>sy&&u<sx+sw-1&&v<sy+sh-1,id+' clips a visible edge');
        if(alpha>200)opaque++;
        if(alpha===0)transparent++;
      }
      assert.ok(opaque>side*side*.08&&transparent>side*side*.15,id+' must be a transparent cutout');
      checked=true;
    }} as unknown as CanvasRenderingContext2D;
    assert.ok(art.drawArt(ctx,id,0,0,32,32));assert.ok(checked);
  }
});

test('art: replacement strategy PNGs use the intended cells with transparent margins',async()=>{
  const sheets=[
    ['cards',4,2,[[0,'card-mobilize'],[1,'card-march'],[2,'card-supply'],[5,'card-logistics']]],
    ['orders',2,2,[[0,'card-barrage']]],
    ['orders-extra',3,1,[[0,'card-defection'],[1,'card-surrender'],[2,'card-breach']]],
    ['daily-buffs',2,1,[[0,'buff-strike']]],
    ['daily-buffs-extra',2,2,[[0,'buff-spoils'],[1,'buff-thrift'],[2,'buff-granary'],[3,'buff-ordnance']]],
  ] as const;
  for(const [key,cols,rows,cells] of sheets){
    const path=ART_SOURCES[key];
    const {width,height,data}=PNG.sync.read(await readFile(new URL('../'+path,import.meta.url)));
    const side=width/cols;
    assert.equal(height,side*rows);
    const art=await fresh(),factory=imageFactory([],'success');
    await art.loadArt(()=>Object.assign(factory(),{width,height}));
    for(const [index,id] of cells){
      const left=index%cols*side,top=Math.floor(index/cols)*side;
      const draws:unknown[][]=[];
      const ctx={drawImage(image:ArtImage,...args:number[]){draws.push([image.src,...args.slice(0,4)]);}} as unknown as CanvasRenderingContext2D;
      assert.ok(art.drawArt(ctx,id,0,0,44,44));
      assert.deepEqual(draws,[[path,left,top,side,side]],id);
      let visible=0;
      for(let y=0;y<side;y++)for(let x=0;x<side;x++){
        const alpha=data[4*((top+y)*width+left+x)+3]!;
        if(!x||!y||x===side-1||y===side-1)assert.equal(alpha,0,id);
        if(alpha>128)visible++;
      }
      assert.ok(visible>side*side*.15&&visible<side*side*.85,id);
    }
  }
});

test('art: unavailable, invalid IDs and nonfinite destinations never draw',async()=>{
  const art=await fresh();let draws=0;
  const ctx={drawImage(){draws++;}} as unknown as CanvasRenderingContext2D;
  assert.equal(art.drawArt(ctx,'home',0,0,100,100),false);
  await art.loadArt(imageFactory([],'success'));
  for(const input of [[NaN,0,10,10],[0,Infinity,10,10],[0,0,0,10],[0,0,-1,10],[0,0,10,Infinity]])assert.equal(art.drawArt(ctx,'home',...input as [number,number,number,number]),false);
  assert.equal(art.drawArt(ctx,'card-unknown' as never,0,0,10,10),false);
  assert.equal(art.drawArt(ctx,'building-fort-4' as never,0,0,10,10),false);
  assert.equal(draws,0);
});

test('art: overlapping loads share every registered request, partial successes survive explicit retry',async()=>{
  const art=await fresh(),images:ArtImage[]=[];
  const first=art.loadArt(imageFactory(images)),overlap=art.loadArt(imageFactory(images));
  await Promise.resolve();assert.equal(images.length,ART_COUNT);assert.equal(art.getArtStatus().loading,ART_COUNT);
  assert.deepEqual(images.map(i=>i.src),Object.values(art.ART_SOURCES));
  const failedPaths=new Set<string>([ART_SOURCES.home,ART_SOURCES.cards]);
  images.forEach(image=>failedPaths.has(image.src)?fail(image):succeed(image));
  await Promise.all([first,overlap]);assert.deepEqual(art.getArtStatus(),{ready:ART_COUNT-2,loading:0,failed:2,total:ART_COUNT});
  const retry=art.retryArt();await Promise.resolve();assert.equal(images.length,ART_COUNT+2);
  assert.deepEqual(images.slice(ART_COUNT).map(image=>image.src),[...failedPaths],'only the two failed sources are requested again');
  images.slice(ART_COUNT).forEach(succeed);await retry;
  assert.deepEqual(art.getArtStatus(),{ready:ART_COUNT,loading:0,failed:0,total:ART_COUNT});
  await art.retryArt();assert.equal(images.length,ART_COUNT+2);
  assert.ok(images.every(i=>i.onload===null&&i.onerror===null),'handlers released after settling');
});

test('art: factories throwing, src setters throwing and invalid decoded images remain retryable',async()=>{
  const art=await fresh();await art.loadArt(()=>{throw new Error('factory unavailable');});assert.equal(art.getArtStatus().failed,ART_COUNT);
  await art.loadArt(()=>({width:10,height:10,onload:null,onerror:null,get src(){return '';},set src(_value:string){throw new Error('source unavailable');}}));
  assert.equal(art.getArtStatus().failed,ART_COUNT);
  await art.loadArt(imageFactory([],'invalid'));assert.equal(art.getArtStatus().failed,ART_COUNT);
  await art.loadArt(imageFactory([],'success'));assert.equal(art.getArtStatus().ready,ART_COUNT);
});

test('art: a hung request times out, late events cannot overwrite a successful retry',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const art=await fresh(),images:ArtImage[]=[];
  const loading=art.loadArt(imageFactory(images));await Promise.resolve();
  const oldLoad=images[0]!.onload!;
  t.mock.timers.tick(15000);await loading;assert.equal(art.getArtStatus().failed,ART_COUNT);
  await art.loadArt(imageFactory([],'success'));oldLoad.call(images[0] as HTMLImageElement,new Event('load'));
  assert.deepEqual(art.getArtStatus(),{ready:ART_COUNT,loading:0,failed:0,total:ART_COUNT});
});

test('art: contain/cover crop atlas cells without spilling adjacent artwork or changing ctx state',async()=>{
  const art=await fresh(),draws:unknown[][]=[];
  const factory=imageFactory([],'success');await art.loadArt(()=>{const image=factory();image.width=1448;image.height=1086;return image;});
  const ctx={globalAlpha:.3,fillStyle:'red',drawImage(...args:unknown[]){draws.push(args);}} as unknown as CanvasRenderingContext2D;
  assert.ok(art.drawArt(ctx,'card-mobilize',10,20,100,50));
  const cardWidth=362*(50/543);
  assert.deepEqual(draws.pop()!.slice(1),[0,0,362,543,10+(100-cardWidth)/2,20,cardWidth,50]);
  assert.ok(art.drawArt(ctx,'card-march',0,0,100,50,'cover'));
  assert.deepEqual(draws.pop()!.slice(1),[362,181,362,181,0,0,100,50]);
  assert.ok(art.drawArt(ctx,'card-fortification',0,0,100,100,'cover'));
  assert.deepEqual(draws.pop()!.slice(1),[724,633.5,362,362,0,0,100,100]);
  assert.equal(ctx.globalAlpha,.3);assert.equal(ctx.fillStyle,'red');
});

test('art: a draw failure requests fallback and can recover without a restart',async()=>{
  const art=await fresh();await art.loadArt(imageFactory([],'success'));
  const ctx={drawImage(){throw new Error('native image invalidated');}} as unknown as CanvasRenderingContext2D;
  assert.equal(art.drawArt(ctx,'home',0,0,100,100),false);assert.equal(art.getArtStatus().failed,1);
  await art.retryArt();assert.equal(art.getArtStatus().ready,ART_COUNT);
});

test('art: seven card UVs stay in their own cells at original and scaled resolutions',async()=>{
  const frames=[
    ['card-mobilize',0,0],['card-march',1,0],['card-supply',2,0],['card-feint',3,0],
    ['card-farming',0,1],['card-logistics',1,1],['card-fortification',2,1],
  ] as const;
  for(const factor of [.5,1,2]){
    const art=await fresh(),factory=imageFactory([],'success'),draws:unknown[][]=[];
    await art.loadArt(()=>{const image=factory();image.width=1448*factor;image.height=1086*factor;return image;});
    const ctx={drawImage(...args:unknown[]){draws.push(args);}} as unknown as CanvasRenderingContext2D;
    for(const [id,column,row]of frames){
      const bx=column*362,by=row*543,bw=362,bh=543;
      assert.ok(art.drawArt(ctx,id,12,18,40,40));const draw=draws.pop()!;
      assert.equal((draw[0] as ArtImage).src,ART_SOURCES.cards);
      assert.deepEqual(draw.slice(1,5),[bx*factor,by*factor,bw*factor,bh*factor]);
      const [sx,sy,sw,sh,dx,dy,dw,dh]=draw.slice(1) as number[];
      assert.ok(sx!>=0&&sy!>=0&&sx!+sw!<=1448*factor&&sy!+sh!<=1086*factor,'UV remains within source image');
      assert.ok(sx!>=column*362*factor&&sx!+sw!<=(column+1)*362*factor&&sy!>=row*543*factor&&sy!+sh!<=(row+1)*543*factor,'source does not cross card cells');
      assert.ok(dx!>=12&&dy!>=18&&dx!+dw!<=52&&dy!+dh!<=58,'contain remains in requested bounds');
      assert.ok(Math.abs(dw!/dh!-bw/bh)<1e-12,'contain preserves card proportions');
      assert.ok(art.drawArt(ctx,id,12,18,40,20,'cover'));const cover=draws.pop()!;
      assert.deepEqual(cover.slice(1,5),[bx*factor,(by+(bh-bw/2)/2)*factor,bw*factor,bw*factor/2]);
      assert.deepEqual(cover.slice(5),[12,18,40,20]);
    }
    assert.equal(draws.length,0);
  }
});

test('art: invalid troop types or frame numbers cannot draw any neighboring sprite',async()=>{
  const art=await fresh();await art.loadArt(imageFactory([],'success'));let draws=0;
  const ctx={drawImage(){draws++;}} as unknown as CanvasRenderingContext2D;
  for(const id of ['troop-infantry--1','troop-infantry-2','troop-infantry-01','troop-archer-1.5','troop-cavalry-','troop-guard-10','troop-fort-0','troop-infantry-0-extra'])assert.equal(art.drawArt(ctx,id as never,0,0,40,40),false,id);
  assert.equal(draws,0);
});

test('plaque: metadata matches fixed caps, seamless slices, invalid input and recoverable image failure',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {PLAQUE_FRAME:f}=await import('../src/render/plaque-material.ts');
  const meta=JSON.parse(await readFile(new URL('../assets/art/plaque-frame.json',import.meta.url),'utf8'));
  assert.deepEqual([f.width,f.height,f.left,f.right,f.top,f.bottom],[meta.width,meta.height,meta.slices.left,meta.slices.right,meta.insets.top,meta.insets.bottom]);
  const art=await fresh(),draws:unknown[][]=[];
  const ctx={drawImage(...args:unknown[]){draws.push(args);}} as unknown as CanvasRenderingContext2D;
  assert.equal(art.drawPlaqueFrame(ctx,10,20,40,22),false);
  await art.loadArt(imageFactory([],'failure'));assert.equal(art.drawPlaqueFrame(ctx,10,20,40,22),false);
  await art.loadArt(imageFactory([],'success'));
  for(const width of [39,46,53]){
    draws.length=0;assert.ok(art.drawPlaqueFrame(ctx,10,20,width,22));assert.equal(draws.length,3);
    assert.deepEqual(draws.map(d=>d.slice(1)),[
      [0,0,15,44,10,20,7.5,22],
      [15,0,85,44,17.5,20,width-15,22],
      [100,0,15,44,10+width-7.5,20,7.5,22],
    ]);
    assert.ok(draws.every(d=>(d[0] as ArtImage).src===ART_SOURCES['plaque-frame']));
  }
  draws.length=0;
  for(const args of [[NaN,0,40,22],[0,Infinity,40,22],[0,0,15,22],[0,0,40,0],[0,0,Infinity,22]])assert.equal(art.drawPlaqueFrame(ctx,...args as [number,number,number,number]),false);
  assert.equal(draws.length,0);
  ctx.drawImage=()=>{throw Error('texture lost');};assert.equal(art.drawPlaqueFrame(ctx,10,20,40,22),false);assert.equal(art.getArtStatus().failed,1);
  await art.retryArt();assert.equal(art.getArtStatus().failed,0);
});

test('panel nine-slice covers its destination without stretching corner aspect ratios and recovers from failure',async()=>{
  const art=await fresh(),draws:number[][]=[];const ctx={drawImage(_image:unknown,...coords:number[]){draws.push(coords);}} as unknown as CanvasRenderingContext2D;
  assert.equal(art.drawPanelFrame(ctx,10,20,296,340),false);await art.loadArt(imageFactory([],'success'));
  for(const [w,h] of [[296,340],[248,460],[30,20]]){
    draws.length=0;assert.ok(art.drawPanelFrame(ctx,10,20,w!,h!));
    let area=0;for(const [sx,sy,sw,sh,dx,dy,dw,dh] of draws){assert.ok(sx!>=0&&sy!>=0&&sx!+sw!<=400&&sy!+sh!<=176);assert.ok(dx!>=10&&dy!>=20&&dx!+dw!<=10+w!&&dy!+dh!<=20+h!);area+=dw!*dh!;}
    assert.ok(Math.abs(area-w!*h!)<1e-8);const first=draws[0]!;assert.equal(first[6],first[7]);if(w!>60)assert.equal(draws.length,9);
  }
  draws.length=0;assert.equal(art.drawPanelFrame(ctx,0,0,NaN,30),false);assert.equal(art.drawPanelFrame(ctx,0,0,30,0),false);assert.equal(draws.length,0);
  ctx.drawImage=()=>{throw Error('lost texture');};assert.equal(art.drawPanelFrame(ctx,0,0,296,340),false);await art.retryArt();assert.equal(art.getArtStatus().failed,0);
  const {readFile}=await import('node:fs/promises');const m=JSON.parse(await readFile(new URL('../assets/art/panel-frame.json',import.meta.url),'utf8'));
  assert.deepEqual(art.PANEL_FRAME,{width:m.width,height:m.height,...m.slices});
});

test('city previews invalidate only changed slots, reject stale decodes and recover from corrupt replacements',async()=>{
  const art=await fresh(),images:ArtImage[]=[];
  await art.loadArt(imageFactory(images,'success'));
  await art.loadArt(imageFactory(images));
  const initial=art.getArtRevision();
  const old=art.refreshCityArt({'badge-wood':'one'});
  await Promise.resolve();const first=images.at(-1)!;
  const current=art.refreshCityArt({'badge-wood':'two'});
  await Promise.resolve();const second=images.at(-1)!;
  assert.equal(images.length,ART_COUNT+2);
  assert.equal(second.src,'assets/art/ability_wood.png?v=two');
  succeed(second);await current;
  succeed(first);await old;
  assert.equal(art.getArtRevision(),initial+1);
  const seen:string[]=[];
  const ctx={drawImage(img:ArtImage){seen.push(img.src);}} as unknown as CanvasRenderingContext2D;
  const draw=()=>art.drawArt(ctx,'badge-wood',0,0,16,16);
  assert.ok(draw());assert.deepEqual(seen,[second.src]);
  const broken=art.refreshCityArt({'badge-wood':'three'});await Promise.resolve();
  fail(images.at(-1)!);await broken;
  assert.equal(draw(),false);assert.equal(art.getArtStatus().failed,1);
  const fixed=art.refreshCityArt({'badge-wood':'four'});await Promise.resolve();
  succeed(images.at(-1)!);await fixed;assert.ok(draw());assert.equal(art.getArtStatus().failed,0);
  assert.ok(await art.refreshCityArt({}));assert.equal(draw(),false);
  assert.equal(art.getArtStatus().total,ART_COUNT);
  assert.equal(art.getArtStatus().ready,ART_COUNT);
  assert.equal(await art.refreshCityArt({}),false);
});

test('forked standards retain the three cloth silhouettes and four distinct palettes',async()=>{
  const art=await fresh(),atlas=PNG.sync.read(await readFile(ART_SOURCES['capture-flags']));
  const size=atlas.width/4,height=atlas.height/3;
  assert.deepEqual([size,height],[80,56]);
  const poses=new Set<string>();
  for(let row=0;row<3;row++){
    const masks:string[]=[],cloth=[0,0,0,0];
    for(let column=0;column<4;column++){
      let mask='',rim=0;
      for(let y=0;y<height;y++)for(let x=0;x<size;x++){
        const i=4*((row*height+y)*atlas.width+column*size+x);
        const [r,g,b,a]=atlas.data.subarray(i,i+4);
        if(!x||!y||x===size-1||y===height-1)assert.equal(a,0);
        mask+=a!>128?'1':'0';
        if(a!<200)continue;
        if(Math.max(r!,g!,b!)<40)rim++;
        if([r!>g!*3,b!>r!*3,g!>r!*3,r!>g!&&g!>b!*3][column])cloth[column]!++;
      }
      assert.ok(rim>100&&cloth[column]!>800);
      // At least two notches in the flying end, preserving the forked pennant.
      assert.ok(Array.from({length:12},(_,dx)=>Array.from({length:height},(_,y)=>mask[y*size+60+dx]).join('')).some(s=>(s.match(/01/g)?.length??0)>=3));
      masks.push(mask);
    }
    assert.equal(new Set(masks).size,1);poses.add(masks[0]!);
  }
  assert.equal(poses.size,3);
  const factory=imageFactory([],'success');
  await art.loadArt(()=>Object.assign(factory(),{width:atlas.width,height:atlas.height}));
  const columns:number[]=[];
  const ctx={drawImage(_image:unknown,sx:number){columns.push(sx/size);}} as unknown as CanvasRenderingContext2D;
  for(const id of ['flag-P','flag-E1','flag-E2','flag-E3','flag-E'] as const)assert.ok(art.drawArt(ctx,id,0,0,24,24));
  assert.deepEqual(columns,[0,1,2,3,1]);
});

test('the same simulation time freezes wind, quiet mode always uses the first pose',async()=>{
  const {loadArt}=await import('../src/render/assets.ts');
  const {drawCaptureFlag}=await import('../src/render/battle-polish.ts');
  const factory=imageFactory([],'success');
  await loadArt(()=>Object.assign(factory(),{width:320,height:168}));
  const frame=(age:number,quiet=false)=>{
    let row=-1;
    const ctx=new Proxy({drawImage(_image:unknown,sx:number,sy:number,sw:number,sh:number){
      assert.equal(sx/sw,1);row=sy/sh;
    }},{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    drawCaptureFlag(ctx,0,30,'E',{previous:null,last:false},age,quiet,1);
    return row;
  };
  const times=[1440,1620,1620,1800,1980,2160];
  assert.deepEqual(times.map(t=>frame(t)),[0,1,1,2,1,0]);
  assert.deepEqual(times.map(t=>frame(t,true)),[0,0,0,0,0,0]);
});
