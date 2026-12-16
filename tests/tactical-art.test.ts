import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from '../src/core/battle.ts';
import { MAPS, neighbors } from '../src/core/maps.ts';
import { drawRoads, marchTrail, roadSegment, shotAccent, tacticalAccent, tacticalDuration, upgradeAccent } from '../src/render/tactical-art.ts';
import { battleAccentCost, placeUpgradeCost } from '../src/render/battle-presentation.ts';
import { arrivalAccent, departureAccent } from '../src/render/art.ts';

type Call={op:string;args:unknown[];style:Record<string,unknown>};
function drawing(){
  const calls:Call[]=[],initial={fillStyle:'#123456',strokeStyle:'#654321',lineWidth:7,lineCap:'butt',lineJoin:'miter',globalAlpha:.8};
  let state:Record<string,unknown>={...initial};const stack:Record<string,unknown>[]=[];
  const ctx=new Proxy({}, {
    get(_target,key){if(key in state)return state[String(key)];return (...args:unknown[])=>{
      for(const arg of args)if(typeof arg==='number')assert.ok(Number.isFinite(arg),'all canvas coordinates remain finite');
      calls.push({op:String(key),args,style:{...state}});
      if(key==='save')stack.push({...state});
      if(key==='restore'){assert.ok(stack.length);state=stack.pop()!;}
    };},
    set(_target,key,value){state[String(key)]=value;return true;},
  }) as CanvasRenderingContext2D;
  return {ctx,calls,balanced(){assert.equal(stack.length,0);assert.deepEqual(state,initial);}};
}

test('upgrade waves share the node centre, expand once and respect reduced motion and field limits',()=>{
  const wave=(age:number,tier=3,reduced=false,scale=1)=>{
    const d=drawing();upgradeAccent(d.ctx,{x:32,y:60},tier,scale,age,reduced);d.balanced();return d.calls;
  };
  const radius=(age:number,tier=3)=>{
    const ops=wave(age,tier),rings=ops.filter(c=>c.op==='ellipse');
    assert.equal(rings.length,1);assert.deepEqual(rings[0]!.args.slice(0,2),[32,60]);
    assert.ok(!ops.some(c=>c.op==='fillText'||c.op==='strokeText'));
    return Number(rings[0]!.args[2]);
  };
  assert.ok(radius(0)<radius(200)&&radius(200)<radius(499)&&radius(499)<=49);
  assert.ok(radius(200,2)<radius(200));
  assert.deepEqual(wave(0,3,true),wave(499,3,true));
  for(const age of [-1,500,NaN,Infinity])assert.deepEqual(wave(age),[]);
  for(const tier of [0,1,2.5,4,NaN])assert.deepEqual(wave(100,tier),[]);
  for(const scale of [0,-1,NaN,Infinity])assert.deepEqual(wave(100,2,false,scale),[]);
  assert.equal(battleAccentCost({id:1,type:'upgrade',atMs:0}),2);
});

test('upgrade costs prefer the roof and avoid nearby marching counts and the top bar',()=>{
  const bounds={x:8,y:100,w:374,h:600};
  const center=placeUpgradeCost('home',160,210,40,bounds,[])!;
  assert.equal(center.x+center.w/2,160);assert.ok(center.y+center.h<210);
  const side=placeUpgradeCost('home',160,210,40,bounds,[center])!;
  assert.ok(side.x>=center.x+center.w&&side.x<=center.x+60);
  assert.equal(placeUpgradeCost('home',10,110,40,bounds,[])!.y,100);
  assert.equal(placeUpgradeCost('home',10,110,40,bounds,[bounds]),undefined);
  const blocked={x:8,y:100,w:374,h:103},roof={x:100,y:210,w:120,h:40};
  assert.equal(placeUpgradeCost('home',160,210,40,bounds,[blocked,{...roof,buildingId:'home'}])!.y,216);
  assert.equal(placeUpgradeCost('home',160,210,40,bounds,[blocked,{...roof,buildingId:'other'}]),undefined);
});

test('roads expose only the selected real exits, stay under cities and leave legacy games unchanged',()=>{
  for(const id of Object.keys(MAPS) as (keyof typeof MAPS)[])for(const scale of [.6,.997,1.15]){
    const b=createBattle(id,{id:'roads',firstDragCompleted:true}),before=JSON.stringify(b),source=b.camps.find(c=>c.owner==='P')!;
    const d=drawing();drawRoads(d.ctx,b,p=>({x:p.x*scale,y:p.y*scale}),source.id,scale);d.balanced();
    assert.equal(d.calls.filter(c=>c.op==='stroke'&&c.style.lineWidth===2.4&&c.style.strokeStyle==='#604021').length,neighbors(b,source.id).length);
    assert.equal(d.calls.filter(c=>c.op==='fill'&&c.style.fillStyle==='#F4CB88CF').length,neighbors(b,source.id).length);
    assert.equal(d.calls.filter(c=>c.op==='fill'&&['#35221138','#373C3B38','#51301638'].includes(String(c.style.fillStyle))).length,MAPS[id].roads.length,'one dark soil envelope for each real route');
    assert.equal(d.calls.filter(c=>c.op==='stroke'&&c.style.lineWidth===1.1*scale).length,MAPS[id].roads.length,'broken wheel tracks stay on each route');
    for(const [a,z]of MAPS[id].roads){
      const from=b.camps.find(c=>c.id===a)!,to=b.camps.find(c=>c.id===z)!;
      const segment=roadSegment(from,to,28)!;
      assert.ok(Math.abs(Math.hypot(segment.from.x-from.x,segment.from.y-from.y)-28)<1e-8);
      assert.ok(Math.abs(Math.hypot(segment.to.x-to.x,segment.to.y-to.y)-28)<1e-8);
    }
    assert.equal(JSON.stringify(b),before,'rendering cannot mutate roads, ownership, armies or game clock');
  }
  assert.equal(roadSegment({x:0,y:0},{x:0,y:0},28),null);
  assert.equal(roadSegment({x:0,y:0},{x:40,y:0},28),null);
});

for(const kind of ['dispatch','arrival','capture'] as const)for(const reduced of [false,true])for(const crowded of [false,true])test(`${kind} feedback survives 300 ms, expires and preserves drawing state; reduced=${reduced}, crowded=${crowded}`,()=>{
  const d=drawing();tacticalAccent(d.ctx,kind,{x:120,y:220},{x:50,y:330},'P',300,reduced,crowded);d.balanced();
  assert.ok(d.calls.some(c=>c.op==='stroke'),'the meaningful marker remains visible beyond the old 160 ms window');
  assert.equal(d.calls.filter(c=>c.op==='fillText').length,0,'decorative feedback invents no damage or troop numbers');
  if(reduced||crowded)assert.ok(!d.calls.some(c=>c.op==='arc'&&c.args[2]===4),'dust is not required for meaning');
  const expired=drawing();tacticalAccent(expired.ctx,kind,{x:120,y:220},null,'P',tacticalDuration(kind),reduced,crowded);assert.equal(expired.calls.length,0);
  const early=drawing();tacticalAccent(early.ctx,kind,{x:120,y:220},null,'P',-1,reduced,crowded);assert.equal(early.calls.length,0);
});

test('reduced motion fixes phase while normal feedback moves with the game clock',()=>{
  const draw=(age:number,reduced:boolean)=>{const d=drawing();tacticalAccent(d.ctx,'arrival',{x:120,y:220},{x:50,y:330},'P',age,reduced,false);return d.calls;};
  assert.deepEqual(draw(80,true),draw(300,true));assert.notDeepEqual(draw(80,false),draw(300,false));
});

test('marching keeps a direction chevron in reduced and crowded modes while removing dust',()=>{
  for(const reduced of [false,true])for(const crowded of [false,true]){
    const d=drawing();marchTrail(d.ctx,{x:180,y:300},1.7,'E2',1300,reduced,crowded);d.balanced();
    assert.equal(d.calls.filter(c=>c.op==='stroke').length,2);
    assert.equal(d.calls.filter(c=>c.op==='ellipse').length,reduced||crowded?0:3);
  }
});

test('projectiles remain short, legible and bounded on both axes, with static reduced-motion direction',()=>{
  for(const volley of [false,true])for(const reduced of [false,true])for(const crowded of [false,true])for(const to of [{x:30,y:260},{x:230,y:40},{x:30,y:40}]){
    const draw=(age:number)=>{const d=drawing();shotAccent(d.ctx,{x:30,y:40},to,'P',age,volley,reduced,crowded);d.balanced();return d.calls;};
    const calls=draw(160),shaftCount=volley&&!crowded?5:1;
    assert.equal(calls.filter(c=>c.op==='stroke').length,shaftCount*2);
    assert.deepEqual(draw(300),[]);
    if(reduced)assert.deepEqual(draw(80),draw(160));
    for(let i=0;i<calls.length;i++)if(calls[i]!.op==='lineTo'&&calls[i-1]?.op==='moveTo'){
      const a=calls[i-1]!.args as number[],z=calls[i]!.args as number[];
      assert.ok(Math.hypot(z[0]!-a[0]!,z[1]!-a[1]!)<=24+1e-8,'arrows cannot become full-route beams');
    }
  }
});

test('departure dust follows all four real exits rather than appearing on a fixed side',()=>{
  const p={x:120,y:220};
  for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
    const d=drawing();departureAccent(d.ctx,p.x,p.y,{x:p.x+dx!*100,y:p.y+dy!*100},'P',40);d.balanced();
    const dust=d.calls.filter(c=>c.op==='arc');assert.equal(dust.length,2);
    for(const c of dust){const [x,y]=c.args as number[];assert.ok((x!-p.x)*dx!+(y!-p.y)*dy!>18,'dust stays on the actual departure side');}
  }
});

test('reinforcements converge from the real source direction before joining the target camp',()=>{
  const p={x:120,y:220};
  for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
    const projections:number[]=[];
    for(const age of [0,80,150]){
      const d=drawing();arrivalAccent(d.ctx,p.x,p.y,'cavalry','archer','P',age,{x:p.x+dx!*100,y:p.y+dy!*100});d.balanced();
      const [x,y]=d.calls.find(c=>c.op==='translate')!.args as number[];
      projections.push((x!-p.x)*dx!+(y!-p.y)*dy!);
    }
    assert.ok(projections[0]!>projections[1]!&&projections[1]!>projections[2]!&&projections[2]!>=18,'the figure approaches on the arrival side without crossing the camp');
  }
});

test('melee sparks only flash during contact, not approach or withdrawal',()=>{
  for(const age of [0,80,120,180,279,280,400,549]){
    const d=drawing();tacticalAccent(d.ctx,'arrival',{x:120,y:220},{x:50,y:330},'P',age,false,false);d.balanced();
    const sparks=d.calls.filter(c=>c.op==='stroke'&&c.style.strokeStyle==='#DFAB4E');
    assert.equal(sparks.length,age>=120&&age<280?3:0,`contact at ${age} ms`);
  }
});

test('hastened marches retain two direction marks with no animated dust in reduced or crowded scenes',()=>{
  for(const reduced of [false,true])for(const crowded of [false,true]){
    const draw=(hastened:boolean)=>{const d=drawing();marchTrail(d.ctx,{x:180,y:300},1.7,'E2',1300,reduced,crowded,hastened);d.balanced();return d.calls;};
    const ordinary=draw(false),hastened=draw(true);
    assert.equal(ordinary.filter(c=>c.op==='moveTo').length,1);
    assert.equal(hastened.filter(c=>c.op==='moveTo').length,reduced||crowded?2:5);
    assert.equal(hastened.filter(c=>c.op==='stroke'&&c.style.strokeStyle==='#FFE5A1').length,reduced||crowded?0:3);
    assert.equal(hastened.filter(c=>c.op==='ellipse').length,reduced||crowded?0:3);
    assert.deepEqual(hastened.filter(c=>['translate','rotate','fillText'].includes(c.op)),ordinary.filter(c=>['translate','rotate','fillText'].includes(c.op)),'speed marker cannot move the army anchor or invent a count');
  }
});

test('local battle accents respect the enclosing scene opacity',()=>{
  const draws=[
    (d:ReturnType<typeof drawing>)=>departureAccent(d.ctx,120,220,{x:220,y:220},'P',40),
    (d:ReturnType<typeof drawing>)=>tacticalAccent(d.ctx,'capture',{x:120,y:220},null,'P',80,false,false),
    (d:ReturnType<typeof drawing>)=>tacticalAccent(d.ctx,'arrival',{x:120,y:220},{x:50,y:220},'P',180,true,false),
    (d:ReturnType<typeof drawing>)=>shotAccent(d.ctx,{x:120,y:220},{x:160,y:220},'P',80,true,false,false),
  ];
  for(const draw of draws){const d=drawing();draw(d);d.balanced();for(const c of d.calls.filter(c=>['fill','stroke'].includes(c.op)))assert.ok(Number(c.style.globalAlpha)<=.8,'effects cannot brighten a fading or dimmed scene');}
});

test('resolved assault keeps only brief bounded silhouettes; quiet, crowded and invalid counts add none',()=>{
  for(const count of [1,2,40,0,-1,NaN])for(const age of [0,180,399,400,550])for(const [reduced,crowded]of [[false,false],[true,false],[false,true]]){
    const d=drawing();tacticalAccent(d.ctx,'arrival',{x:80,y:100},{x:20,y:100},'P',age,reduced!,crowded!,{troop:'infantry',count});d.balanced();
    const people=d.calls.filter(c=>c.op==='scale'&&Math.abs(Number(c.args[0]))===1.25*.72);
    assert.equal(people.length,!reduced&&!crowded&&age<550&&count>0?Math.min(3,count):0);
  }
});
test('capture entrance never depicts more surviving figures than the actual new garrison',()=>{
  for(const survivors of [0,1,2,12]){
    const d=drawing();tacticalAccent(d.ctx,'arrival',{x:80,y:100},{x:20,y:100},'P',400,false,false,{troop:'infantry',count:40,captured:true,survivors});d.balanced();
    assert.equal(d.calls.filter(c=>c.op==='scale'&&c.args[0]===1.25*.72).length,Math.min(3,survivors));
  }
});

test('forced dust follows displacement and never draws a detached trail for invalid motion',()=>{
  const trail=(walked:number,rear=0)=>{
    const d=drawing();marchTrail(d.ctx,{x:60,y:110},-.6,'P',walked,false,false,true,false,rear);
    d.balanced();return d.calls;
  };
  for(const invalid of [-1,NaN,Infinity])assert.deepEqual(trail(invalid),[]);
  assert.deepEqual(trail(24,NaN),[]);
  const dust=trail(24).filter(c=>c.op==='ellipse');
  assert.equal(dust.length,3);
  assert.ok(dust.every(c=>Number(c.args[0])<0));
  const rear=trail(24,22).filter(c=>c.op==='ellipse');
  assert.ok(rear.every((c,i)=>Number(c.args[0])===Number(dust[i]!.args[0])-22));
  assert.notDeepEqual(dust,trail(26).filter(c=>c.op==='ellipse'));
});

test('a resolved charge starts at contact, stays within the arrival budget and is static when quiet',()=>{
  const impact=(age:number,reduced=false,crowded=false)=>{
    const d=drawing();
    tacticalAccent(d.ctx,'arrival',{x:120,y:220},{x:20,y:220},'P',age,reduced,crowded,{count:12,troop:'infantry',charged:true});
    d.balanced();return d.calls.filter(c=>c.op==='ellipse');
  };
  assert.equal(impact(-1).length,0);
  assert.equal(impact(0).length,5);
  assert.ok(Number(impact(100)[0]!.args[2])>Number(impact(0)[0]!.args[2]));
  assert.equal(impact(550).length,0);
  assert.equal(impact(0,true).length,1);
  assert.deepEqual(impact(0,true),impact(500,true));
  assert.deepEqual(impact(0,true),impact(0,false,true));
});
