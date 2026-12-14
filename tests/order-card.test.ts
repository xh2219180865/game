import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_STYLE, drawCardGround, drawOrderCard, drawOrderCooldown, drawRackGround } from '../src/render/order-card.ts';
import { SELECTABLE_ACTIVE_IDS } from '../src/core/tactics.ts';
import { ALL_PASSIVE_IDS } from '../src/core/progress.ts';
import { UI } from '../src/render/ui-theme.ts';
import { strategyPageArt } from '../src/render/strategy-pages.ts';
import { loadArt, type ArtImage } from '../src/render/assets.ts';
import type { ActiveCardId } from '../src/core/types.ts';
import { canvasRecorder } from './canvas-recorder.ts';

type Call={op:string;args:unknown[];alpha:number;fill:unknown;stroke:unknown;lineWidth:unknown};
function canvas(failImage=false){
  const initial={globalAlpha:.7,fillStyle:'#123',strokeStyle:'#456',lineWidth:4,lineCap:'butt',lineJoin:'miter',shadowBlur:8,shadowOffsetX:4,shadowOffsetY:-3};
  let state:Record<string,unknown>={...initial};const stack:Record<string,unknown>[]=[];
  const calls:Call[]=[],styles:[string,unknown][]=[];
  const ctx=new Proxy({}, {
    get(_target,key){if(key in state)return state[String(key)];return(...args:unknown[])=>{
      calls.push({op:String(key),args,alpha:Number(state.globalAlpha),fill:state.fillStyle,stroke:state.strokeStyle,lineWidth:state.lineWidth});
      if(key==='save')stack.push({...state});if(key==='restore')state=stack.pop()!;
      if(key==='createRadialGradient')return {addColorStop(){}};
      if(key==='measureText')return {width:String(args[0]).length*7};
      if(key==='drawImage'&&failImage)throw Error('image lost');
    };},
    set(_target,key,value){state[String(key)]=value;styles.push([String(key),value]);return true;},
  }) as CanvasRenderingContext2D;
  return {ctx,calls,styles,balanced(){assert.equal(stack.length,0);assert.deepEqual(state,initial);}};
}
async function loaded(){
  await loadArt(()=>{
    const image={width:1600,height:800,onload:null,onerror:null} as unknown as ArtImage;
    Object.defineProperty(image,'src',{set(value:string){Object.defineProperty(image,'src',{value,configurable:true});queueMicrotask(()=>image.onload?.(new Event('load')));},configurable:true});
    return image;
  });
}
const ids=['mobilize','march','supply','feint'] as const;

test('field cards use the painted strategy objects without painting inventory or names',async()=>{
  await loaded();
  for(const id of ids)for(const w of [60,70,83.75,97.5])for(const h of [54,92]){
    const d=canvas();drawOrderCard(d.ctx,10,20,w,h,id,false,false,true);d.balanced();
    const images=d.calls.filter(c=>c.op==='drawImage');assert.equal(images.length,2);
    assert.deepEqual(images.map(c=>(c.args[0] as ArtImage).src),['assets/art/war-table.jpg','assets/art/strategy-props.png']);
    const size=Math.min(w*.36,h-12);assert.ok(d.calls.some(c=>c.op==='rect'&&JSON.stringify(c.args)===JSON.stringify([16,20+(h-size)/2,size,size])),'wide lesson card uses a centered square illustration');
    assert.ok(d.calls.some(c=>c.op==='clip'));
    assert.ok(!d.calls.some(c=>c.op==='fillRect'&&c.args[1]===25&&c.args[3]===16),'no stock strip');
    assert.ok(!d.calls.some(c=>c.op==='fillText'||c.op==='strokeText'));
  }
});

test('selection remains geometric, pressing shifts the whole face, and unavailable cards retain their identity',async()=>{
  await loaded();const base=canvas(),selected=canvas(),pressed=canvas(),unavailable=canvas();
  drawOrderCard(base.ctx,10,20,70,54,'supply',false,false,true);
  drawOrderCard(selected.ctx,10,20,70,54,'supply',true,false,true);
  drawOrderCard(pressed.ctx,10,20,70,54,'supply',false,true,true,false);
  drawOrderCard(unavailable.ctx,10,20,70,54,'supply',false,false,false);
  for(const d of [base,selected,pressed,unavailable])d.balanced();
  assert.ok(selected.styles.some(([key,value])=>key==='shadowColor'&&value==='#D69742A6'));
  assert.ok(selected.styles.some(([key,value])=>key==='shadowBlur'&&value===3));
  assert.ok(selected.styles.some(([key,value])=>key==='strokeStyle'&&value==='#E0B56F'));
  assert.ok(!base.styles.some(([key])=>key==='shadowColor'));
  assert.ok(!selected.calls.some(c=>c.op==='fillRect'&&c.args[2]===10&&c.args[3]===10),'selection leaves the title free of the old seal');
  const image=(d:ReturnType<typeof canvas>)=>d.calls.find(c=>c.op==='drawImage'&&(c.args[0] as ArtImage).src==='assets/art/strategy-props.png')!;
  const origin=(d:ReturnType<typeof canvas>)=>d.calls.find(c=>c.op==='translate')!.args;
  assert.deepEqual(origin(pressed),[45,47]);assert.ok(pressed.calls.some(c=>c.op==='scale'&&c.args[0]===.975&&c.args[1]===.975));
  assert.equal(image(unavailable).alpha,.35,'when filters are unavailable the original image is muted');
  assert.ok(unavailable.calls.some(c=>c.op==='fill'));assert.equal(image(base).alpha,.7);
  for(const [key,value] of unavailable.styles as [string,unknown][]){if(key==='fillStyle'||key==='strokeStyle'){const color=String(value);if(/^#[0-9A-F]{6,8}$/i.test(color))assert.equal(color.slice(1,3).toLowerCase(),color.slice(3,5).toLowerCase());}}
  assert.notDeepEqual(pressed.styles,base.styles);
});

test('all 11 orders use three active families and a separate passive scroll, cached by Canvas and restored after drawing',()=>{
  const d=canvas();
  for(const [accent,ids] of [
    ['offensive',['feint','barrage']],['support',['mobilize','supply','rampart']],
    ['tactical',['march','recall','ambush']],['passive',['farming','fortification','logistics']],
  ] as const)for(const id of ids){
    assert.equal(CARD_STYLE[id].accent,accent);
    const start=d.styles.length;
    drawCardGround(d.ctx,0,0,62,66,id);d.balanced();
    const paint=d.styles.slice(start) as [string,unknown][];
    const thread={offensive:'#FF9154',support:'#91CCF0',tactical:'#77E2B6',passive:'#F4D18D'}[accent];
    assert.ok(paint.some(([key,value])=>key==='strokeStyle'&&value===thread),'rim and binding agree');
    assert.equal(paint.some(([key,value])=>key==='fillStyle'&&value==='#FCE1A97A'),accent==='passive','only passive cards use parchment');
    assert.ok(paint.some(([key,value])=>key==='fillStyle'&&value===thread),'dyed binding retains the category');
  }
  assert.equal(d.calls.filter(c=>c.op==='createRadialGradient').length,4);
  assert.deepEqual([CARD_STYLE.farming.tag,CARD_STYLE.logistics.tag,CARD_STYLE.fortification.tag],['内政','兵势','筑城']);
});

test('library orders share dark grain with family colours confined to the rim, while passive scrolls keep their parchment',async()=>{
  await loaded();
  for(const id of SELECTABLE_ACTIVE_IDS){
    const d=canvas();drawRackGround(d.ctx,24,87,107,150,id,'library');d.balanced();
    assert.deepEqual(d.calls.filter(c=>c.op==='fill').map(c=>c.fill),['#1B1612'],id);
    assert.deepEqual(d.calls.filter(c=>c.op==='stroke').map(c=>c.stroke),[UI.orders[CARD_STYLE[id].accent].thread],id);
    assert.deepEqual(d.calls.filter(c=>c.op==='drawImage').map(c=>(c.args[0] as ArtImage).src),['assets/art/war-table.jpg'],id);
    assert.ok(!d.calls.some(c=>c.op==='createRadialGradient'||c.op==='fillRect'),id);
  }
  for(const id of ALL_PASSIVE_IDS){
    const d=canvas();drawRackGround(d.ctx,24,87,107,150,id,'library');d.balanced();
    assert.ok(d.calls.some(c=>c.op==='fill'&&c.fill==='#FCE1A97A'),id);
  }
  const missing=canvas(true);drawRackGround(missing.ctx,24,87,107,150,'march','library');missing.balanced();
  assert.ok(missing.calls.some(c=>c.op==='stroke'&&c.stroke===UI.orders.tactical.thread));
});

test('reward cards keep the library background and rim under the selected gold frame',async()=>{
  await loaded();
  const face=(calls:Call[])=>({
    fills:calls.filter(c=>c.op==='fill').map(c=>c.fill),
    textureAlpha:calls.find(c=>c.op==='drawImage')?.alpha,
    glow:calls.some(c=>c.op==='createRadialGradient'),
    rim:calls.find(c=>c.op==='stroke')?.stroke,
  });
  for(const id of [...SELECTABLE_ACTIVE_IDS,...ALL_PASSIVE_IDS]){
    const library=canvas(),reward=canvas();
    drawRackGround(library.ctx,0,0,165,250,id,'library');
    strategyPageArt(reward.ctx).card(id,0,0,165,250,true);
    library.balanced();reward.balanced();
    const focus=reward.calls.findIndex(c=>c.op==='stroke'&&c.stroke==='#E0B56F');
    assert.ok(focus>0,id);
    assert.deepEqual(face(reward.calls.slice(0,focus)),face(library.calls),id);
  }
});

test('compact orders share a textured charcoal face and only the two-pixel top rule varies',async()=>{
  await loaded();
  const threads={mobilize:'#96794C',supply:'#96794C',rampart:'#96794C',march:'#577A77',recall:'#577A77',ambush:'#577A77',feint:'#914F3D',barrage:'#914F3D'};
  for(const id of Object.keys(threads) as ActiveCardId[]){
    const d=canvas();drawOrderCard(d.ctx,10,20,62,66,id,false,false,true,true,'compact');d.balanced();
    assert.deepEqual(d.calls.filter(c=>c.op==='fill').map(c=>c.fill),['#1B1612']);
    assert.deepEqual(d.calls.filter(c=>c.op==='stroke').map(c=>c.stroke),['#725C40']);
    assert.deepEqual(d.calls.filter(c=>c.op==='fillRect').map(c=>[c.fill,...c.args]),[[threads[id],14,21,54,2]]);
    assert.equal(d.calls.filter(c=>c.op==='drawImage').length,2);
    assert.ok(!d.calls.some(c=>c.op==='createRadialGradient'));
  }
  const cool=canvas();
  drawOrderCard(cool.ctx,10,20,62,66,'supply',false,false,false,true,'compact');cool.balanced();
  assert.equal(cool.calls.filter(c=>c.op==='drawImage').at(-1)!.alpha,.7*.8,'filter-free fallback dims the PNG');
  const web=canvas();web.ctx.filter='none';
  drawOrderCard(web.ctx,10,20,62,66,'supply',false,false,false,true,'compact');
  assert.equal(web.ctx.filter,'none');
  assert.ok(web.styles.some(([key,value])=>key==='filter'&&value==='saturate(70%)'));
  const missing=canvas(true);
  drawOrderCard(missing.ctx,10,20,62,66,'supply',false,false,false,true,'compact');missing.balanced();
  assert.ok(missing.calls.some(c=>c.op==='drawImage'));
  assert.ok(!missing.calls.some(c=>c.op==='fillText'),'no duplicate fallback text underneath the timer');
});

test('compact cooldown reveals clockwise with a dark sweep, steady backing and elapsed gold arc',()=>{
  for(const left of [25000,24000,21600,12000,2400,1]){
    const render=(reduced:boolean)=>{
      const d=canvas();drawOrderCooldown(d.ctx,10,20,62,66,left,24000,30000,30000-left,reduced,'compact');
      d.balanced();return d.calls;
    };
    const calls=render(false),arcs=calls.filter(c=>c.op==='arc').map(c=>c.args);
    const start=-Math.PI/2,angle=start+Math.PI*2*(1-Math.min(1,left/24000));
    assert.deepEqual(calls.filter(c=>c.op==='fill').map(c=>c.fill),['#100F0E69','#0504039C','#171411']);
    assert.deepEqual(arcs[0],[41,62,Math.hypot(62,66),angle,start+Math.PI*2]);
    assert.deepEqual(arcs[1],[41,62,20*.79,0,Math.PI*2]);
    const strokes=calls.filter(c=>c.op==='stroke');
    assert.ok(strokes.every(c=>c.lineWidth===2));
    if(left<24000){
      assert.deepEqual(arcs.at(-1),[41,62,20,start,angle]);
      assert.equal(strokes.at(-1)!.stroke,'#BF9B5E');
    }else assert.equal(strokes.length,1);
    assert.deepEqual(render(true),calls,'functional countdown survives reduced motion');
  }
});

test('compact seconds and smaller suffix fit inside the dark centre on short and tall screens',()=>{
  for(const [w,h] of [[44,54],[62,66],[69,66]] as const)for(const left of [1,9999,10001,34000]){
    const d=canvasRecorder();drawOrderCooldown(d.ctx,10,20,w,h,left,34000,34000,34000-left,false,'compact');
    assert.equal(d.depth(),0);assert.deepEqual(d.texts.map(t=>t.text),[String(Math.ceil(left/1000)),'s']);
    const [number,unit]=d.texts,cx=10+w/2,r=Math.min(w/2-5,(h-26)/2);
    assert.ok(number!.size>unit!.size&&number!.right<unit!.left);
    assert.ok(number!.left>cx-r*.79&&unit!.right<cx+r*.79);
    assert.ok(Math.abs((number!.left+unit!.right)/2-cx)<1e-6);
  }
});

test('compact ready edge fades once over 300 game milliseconds, never on startup or reduced motion',()=>{
  const draw=(now:number,reduced=false,deadline=24000,left=0,total=24000)=>{
    const d=canvas();drawOrderCooldown(d.ctx,0,0,62,66,left,total,deadline,now,reduced,'compact');d.balanced();return d.calls;
  };
  for(const age of [0,150,299]){
    const calls=draw(24000+age),edge=calls.filter(c=>c.op==='stroke');
    assert.equal(edge.length,1);assert.equal(edge[0]!.alpha,.7*(.8*(1-age/300)**2));
    assert.deepEqual(draw(24000+age),calls,'paused game time keeps the same highlight');
  }
  for(const calls of [draw(23999),draw(24300),draw(24000,true),draw(0,false,0),draw(NaN),draw(0,false,1,-1),draw(0,false,1,1,0)])assert.deepEqual(calls,[]);
});

test('lesson wide dial tracks fractional milliseconds, then a single gold frame fades out in 200 ms',()=>{
  function frame(left:number,deadline:number,now:number,reduced=false){
    const d=canvas();drawOrderCooldown(d.ctx,10,20,62,66,left,24000,deadline,now,reduced,'wide');d.balanced();return d.calls;
  }
  for(const left of [25000,24000,12345,12000,11999,1]){
    const calls=frame(left,30000,30000-left);
    assert.deepEqual(calls.find(c=>c.op==='fillRect')!.args,[11,21,60,64],'even the last millisecond dims the entire order');
    const arcs=calls.filter(c=>c.op==='arc').map(c=>c.args);
    const dial=[41,62,20.5,-Math.PI/2,-Math.PI/2+2*Math.PI*Math.min(1,left/24000)];
    assert.deepEqual(arcs,[[41,62,20.5,0,2*Math.PI],dial,dial],'remaining sector and rim follow authoritative time');
    assert.deepEqual(frame(left,30000,30000-left,true),calls,'reduced motion keeps the functional time display');
  }
  for(const age of [0,100,199]){
    const border=frame(0,30000,30000+age).find(c=>c.op==='stroke')!;
    assert.equal(border.alpha,.7*(1-age/200));
  }
  for(const calls of [frame(NaN,1,0),frame(-1,1,0),frame(0,0,0),frame(0,30000,30200),frame(0,30000,40000),frame(0,30000,30000,true)])
    assert.deepEqual(calls,[]);
});

test('lost artwork falls back in the same frame, keeps distinct props and restores Canvas state',async()=>{
  const shapes=new Set<string>();
  for(const id of ids){
    await loaded();const d=canvas(true);drawOrderCard(d.ctx,10,20,70,54,id,false,false,true);d.balanced();
    assert.ok(d.calls.some(c=>c.op==='drawImage'));
    assert.ok(d.calls.some(c=>c.op==='translate'),'a failed image draws the existing prop immediately');
    const fallback=canvas();drawOrderCard(fallback.ctx,10,20,70,54,id,false,false,true);fallback.balanced();
    assert.ok(!fallback.calls.some(c=>c.op==='drawImage'));
    shapes.add(JSON.stringify(fallback.calls));
  }
  assert.equal(shapes.size,4);
});

test('invalid geometry or a foreign card cannot produce a malformed field order',()=>{
  for(const geometry of [[NaN,0,70,54],[0,Infinity,70,54],[0,0,-1,54],[0,0,70,0],[0,0,39,54],[0,0,70,39],[0,0,70,Infinity],[Number.MAX_VALUE,0,Number.MAX_VALUE,54]]){
    const d=canvas();drawOrderCard(d.ctx,geometry[0]!,geometry[1]!,geometry[2]!,geometry[3]!,'supply',false,false,true);assert.equal(d.calls.length,0);d.balanced();
  }
  const d=canvas();drawOrderCard(d.ctx,0,0,70,54,'unknown' as ActiveCardId,false,false,true);assert.equal(d.calls.length,0);d.balanced();
});
