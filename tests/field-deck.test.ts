import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {AIM_SPEED_PERCENT,DECISIVE_START_MS,DECISIVE_SIEGE} from '../src/core/pace.ts';
import {drawFieldHeader} from '../src/render/battlefield-ui.ts';
import {CARDS,freshProfile,removeSpentOrders} from '../src/core/progress.ts';
import {SELECTABLE_ACTIVE_IDS,tacticCooldown} from '../src/core/tactics.ts';
import {battlefield,TEMPLATE_MAPS,type SideCount} from '../src/core/topology.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {loadPaintedFixture} from './painted-fixture.ts';

const phone={width:390,height:844,top:89,bottom:34};
function field(count:number,sides:SideCount=2,notify:(text:string)=>void=()=>{}){
  const s=new GameSession({
    storage:{async read(){return null;},async write(){assert.fail();},async remove(){assert.fail();}},
    now:()=>0,random:()=>.32,notify,events(){},
  });
  const ids=SELECTABLE_ACTIVE_IDS.slice(0,count),topology=battlefield(sides,5,'standard');
  const b=createBattle(TEMPLATE_MAPS[topology.template],{id:'field',topology,strategyLoadout:ids});
  s.profile=freshProfile(0,'field');s.profile.activeMatch={battle:b,firstBattle:false};s.page='battle';
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport=phone;
  function draw(frame:number){
    d.texts.length=0;v.draw(frame);
    assert.equal(d.depth(),0);
    return d.texts.filter(t=>t.visible).map(t=>t.text);
  }
  return {s,b,v,d,ids,draw};
}

test('fast forward resumes at the aim deadline, including a split frame and cooldown reselection',()=>{
  for(const split of [false,true]){
    const {s,v,b,ids,draw}=field(1);
    draw(0);s.toggleFastForward();v.card=ids[0]!;
    const step=(ms:number)=>s.tick(ms,v.aiming);
    for(let i=0;i<9;i++)step(250);
    assert.ok(draw(2250).includes('×'+AIM_SPEED_PERCENT/100));
    step(150);
    if(split)step(100);
    step(split?100:200);
    // 2300 ms at aim speed, a 200 ms linear ramp, then 100 ms at double speed.
    assert.equal(b.gameMs,2400*AIM_SPEED_PERCENT/100+100+200);
    assert.ok(!s.slowing&&v.aiming&&draw(2600).includes('×2'));
    const before=b.gameMs;step(250);
    assert.equal(b.gameMs-before,500);
    v.card=null;step(50);v.card=ids[0]!;step(50);
    assert.equal(b.gameMs-before,700);
    assert.ok(!s.slowing&&draw(2950).includes('×2'));
  }
});

test('cancelling slow aim or disabling it restores the selected speed immediately',()=>{
  for(const fast of [false,true]){
    const {s,v,b,ids}=field(1);
    if(fast)s.toggleFastForward();
    v.card=ids[0]!;s.tick(200,v.aiming);assert.ok(s.slowing);
    v.card=null;const before=b.gameMs;s.tick(100,v.aiming);
    assert.equal(b.gameMs-before,fast?200:100);
    s.profile!.settings.slowAim=false;v.card=ids[0]!;s.tick(100,v.aiming);
    assert.equal(b.gameMs-before,fast?400:200);
  }
});

test('a malformed right inset never passes a nonpositive text width to Canvas',()=>{
  const {ctx}=canvasRecorder();
  const widths:number[]=[];
  ctx.fillText=(label,_x,_y,max)=>{if(label.includes('占城')||label.startsWith('敌'))widths.push(max!);};
  for(const inset of [110,240,360])drawFieldHeader(ctx,360,48,false,[{faction:'P',camps:1}],null,{gameMs:DECISIVE_START_MS},false,7,inset);
  assert.deepEqual(widths.filter((_,i)=>i%2===1),[52,1,1]);
});

test('three-sided progress clears the gamepad left of the WeChat capsule throughout the battle',()=>{
  for(const [width,left] of [[360,258],[375,270],[390,294],[414,318]] as const){
    const {v,b,d,draw}=field(3,3);
    v.viewport={...phone,width,top:48,rightInset:width-left+8};
    for(const [time,pct,seconds] of [[64999,0,0],[65000,0,10],[65999,0,10],[66000,0,9],[74999,0,1],
      [DECISIVE_START_MS,DECISIVE_SIEGE.basePercent,0],[90000,30,0],[105000,40,0],[120000,DECISIVE_SIEGE.maxPercent,0]] as const){
      b.gameMs=time;
      const labels=draw(time);
      const progress=d.texts.filter(t=>t.visible&&/^(余敌|占城)/.test(t.text));
      assert.ok(progress.some(t=>t.text.includes('余敌'))&&progress.some(t=>t.text.includes('占城')));
      for(const goal of progress)assert.ok(goal.left>=(pct||seconds?154:108)&&goal.right<=left-52,goal.text);
      assert.equal(labels.includes('距总攻'),seconds>0);
      assert.ok(!labels.includes('0秒'));
      if(seconds){
        const toggle=v.regions.find(r=>r.id==='speed-toggle')!;
        for(const text of ['距总攻',seconds+'秒']){
          const badge=d.texts.find(t=>t.visible&&t.text===text)!;
          assert.ok(badge.left>toggle.x+toggle.w&&badge.right<=148);
        }
      }
      assert.equal(labels.includes('总攻'),pct>0);
      if(pct)assert.ok(labels.includes('+'+pct+'%'));
    }
  }
});

test('decisive countdown follows double speed and freezes while paused',()=>{
  const {b,s,draw}=field(1);
  advanceBattle(b,65800);
  for(const f of b.factions)f.nextAiAtMs=80000;
  Object.assign(s,{checkpoint:b.gameMs});
  s.toggleFastForward();
  assert.ok(draw(0).includes('10秒'));
  s.tick(100);
  assert.ok(draw(100).includes('9秒'));
  b.status='paused';
  s.tick(250);
  assert.ok(draw(5000).includes('9秒'));
});

test('decisive badge clears speed, progress and native menu, with one announcement',()=>{
  for(const [width,rightInset] of [[360,110],[360,105],[375,105],[390,104]] as const){
    const messages:string[]=[];
    const {s,v,b,d,draw}=field(1,2,text=>messages.push(text));
    v.viewport={...phone,width,rightInset};
    advanceBattle(b,DECISIVE_START_MS-1);
    for(const f of b.factions)f.nextAiAtMs=DECISIVE_START_MS+5000;
    Object.assign(b.camps.find(c=>c.owner==='P')!,{garrison:40});
    draw(0);
    // Keep this synthetic late-game frame out of the session checkpoint writer.
    Object.assign(s,{checkpoint:b.gameMs});
    s.tick(1);
    for(const speed of ['×1','×2']){
      const labels=draw(100);
      assert.ok(labels.includes(speed)&&!labels.includes('▲'));
      assert.equal(labels.filter(t=>t.startsWith('决战总攻')&&t.includes('攻城+'+DECISIVE_SIEGE.basePercent+'%')).length,1);
      const toggle=v.regions.find(r=>r.id==='speed-toggle')!;
      const badge=d.texts.find(t=>t.text==='总攻')!,goal=d.texts.find(t=>t.text.includes('占城')||t.text.startsWith('敌'))!;
      assert.ok(toggle.x+toggle.w<badge.left&&badge.right<goal.left&&goal.right<=width-rightInset);
      toggle.run();
    }
    assert.deepEqual(messages,[]);
  }
});

test('time alone never settles an idle field and elapsed time is only visible on pause',()=>{
  for(const sides of [2,3,4] as const){
    const {b,s,draw}=field(0,sides);
    for(const at of [0,DECISIVE_START_MS-1,DECISIVE_START_MS,3_600_000]){
      advanceBattle(b,at);
      assert.equal(b.status,'running');assert.equal(b.result,null);
      const labels=draw(at);
      assert.ok(!labels.some(t=>/\d+:\d{2}/.test(t)));
      assert.ok(labels.includes('×1')&&labels.some(t=>t.includes('占城')));
      assert.equal(labels.includes('总攻'),at>=DECISIVE_START_MS);
    }
    s.page='pause';b.status='paused';
    assert.ok(draw(3_601_000).some(t=>t.includes('60:00')));
  }
});

test('card size and baseline depend on the viewport alone, including both ends of a scrolling rack',()=>{
  for(const vp of [phone,{width:280,height:394,top:0,bottom:0},{width:320,height:568,top:44,bottom:34},{width:430,height:932,top:59,bottom:34}]){
    let expected:number[]|undefined;
    for(let n=1;n<=SELECTABLE_ACTIVE_IDS.length;n++){
      const {v,draw,ids}=field(n);v.viewport=vp;
      const check=(time:number)=>{
        draw(time);
        const cards=v.regions.filter(r=>r.id.startsWith('card-'));
        assert.equal(cards.length,Math.min(5,n));
        const first=cards[0]!,last=cards.at(-1)!;
        assert.equal(first.x+last.x+last.w,vp.width);
        expected??=[first.w,first.h,first.y];
        for(const [i,r] of cards.entries()){
          assert.deepEqual([r.w,r.h,r.y],expected);
          if(vp===phone)assert.deepEqual([r.w,r.h],[70,86]);
          if(i)assert.equal(r.x-cards[i-1]!.x-r.w,5);
        }
        return cards;
      };
      assert.equal(check(0)[0]!.id,'card-'+ids[0]);
      v.wheel(1000);
      assert.equal(check(10).at(-1)!.id,'card-'+ids.at(-1));
    }
  }
});

test('depleted cards close the gap with matching hit targets, respecting reduced motion and scroll bounds',()=>{
  for(const reduced of [false,true])for(const count of [5,6,7]){
    const {s,b,v,draw,ids,d}=field(count);
    s.profile!.settings.reducedMotion=reduced;
    s.match!.chargeOnUse=true;
    const spent=ids.at(-1)!,tracked=ids.at(-2)!;
    s.match!.cardKinds={[spent]:'charges'};
    s.profile!.strategies[spent].charges=1;
    const slot=()=>v.regions.find(r=>r.id==='card-'+tracked)!;
    draw(0);v.wheel(1000);draw(1);
    const old=slot();
    s.profile!.strategies[spent].charges=0;
    removeSpentOrders(s.profile!);
    draw(2);
    assert.ok(!v.regions.some(r=>r.id==='card-'+spent));
    const target=old.x+(count===5?37.5:75);
    assert.equal(slot().x,reduced?target:old.x);
    b.gameMs=60;draw(62);
    const mid=slot();
    if(!reduced)assert.ok(mid.x>old.x&&mid.x<target);
    const label=d.texts.find(t=>t.text===CARDS[tracked].name&&t.y>=mid.y)!;
    assert.equal(label.x,mid.x+mid.w/2);
    b.gameMs=160;draw(162);
    const last=slot();
    assert.deepEqual([last.x,last.y,last.w,last.h],[target,old.y,old.w,old.h]);
    const x=last.x+last.w/2,y=last.y+last.h/2;
    v.down(1,x,y);v.up(1,x,y);assert.equal(v.card,tracked);
  }
});

test('no table strip in the safe area, no empty tray, and 1–8 orders fit both viewports',async()=>{
  await loadPaintedFixture();
  for(const vp of [phone,{width:280,height:394,top:0,bottom:0}])for(let count=0;count<=8;count++){
    const {s,v,d,ids,draw}=field(count);v.viewport=vp;
    ids.forEach((id,i)=>s.profile!.strategies[id].charges=i+9);
    const image=d.ctx.drawImage.bind(d.ctx),rect=d.ctx.fillRect.bind(d.ctx);
    const strips:string[]=[];
    d.ctx.drawImage=(source,...coords:number[])=>{
      const [,y,w]=coords.slice(-4);
      if(y!==undefined&&w!==undefined&&y>=vp.height-vp.bottom-12&&w>=vp.width)strips.push('image');
      Reflect.apply(image,d.ctx,[source,...coords]);
    };
    d.ctx.fillRect=(x,y,w,h)=>{
      if(!count&&y>=vp.height-vp.bottom-40&&w>=vp.width)strips.push('empty tray');
      rect(x,y,w,h);
    };
    draw(100);
    assert.deepEqual(strips,[]);
    const cards=v.regions.filter(r=>r.id.startsWith('card-'));
    const rows=[...new Set(cards.map(r=>r.y))].map(y=>cards.filter(r=>r.y===y));
    assert.equal(rows.length,count?1:0,'strategy rack stays single-row');
    if(count<=5){
      assert.equal(cards.length,count);
      if(count){
        const last=cards.at(-1)!;
        assert.ok(Math.abs(cards[0]!.x+last.x+last.w-vp.width)<.01);
      }
    }else{
      assert.ok(cards.length>=4&&cards.length<=5);
    }
    for(const [i,r] of cards.entries()){
      const id=r.id.slice(5) as typeof ids[number],idx=ids.indexOf(id);
      assert.ok(r.label.includes(CARDS[id].name)&&r.label.includes(`剩 ${idx+9} 次`));
      const labels=d.texts.filter(t=>t.visible&&t.y>=r.y&&t.y<=r.y+r.h&&t.x>=r.x&&t.x<r.x+r.w);
      const badge=labels.find(t=>t.text===String(idx+9));
      assert.ok(badge,'stock badge visible');
      assert.equal(labels.length,2,'full name + stock badge');
      const title=labels.find(t=>t.text===CARDS[id].name)!;
      assert.ok(title.left>=r.x+3&&title.right<=r.x+r.w-3&&title.y>badge.y);
      assert.ok(badge.x>r.x+r.w/2&&badge.right<=r.x+r.w-2&&badge.y<r.y+r.h/2);
      assert.ok(r.w>=44&&r.h>=44&&r.y+r.h<=vp.height-vp.bottom);
      for(const other of cards.slice(0,i))assert.ok(other.y+other.h<=r.y||other.x+other.w<=r.x+.001);
      const prev=cards[i-1];
      assert.ok(r.x>=(prev&&r.y===prev.y?prev.x+prev.w-.001:0)&&r.x+r.w<=vp.width);
    }
    if(count>=6){
      const seen=new Set(cards.map(r=>r.id));
      for(let sIdx=0;sIdx<6;sIdx++){v.wheel(140);draw(110+sIdx);for(const r of v.regions)if(r.id.startsWith('card-'))seen.add(r.id);}
      assert.equal(seen.size,count,'all cards reachable via horizontal scroll');
    }
  }
});

test('cooldown stays centred and keeps the remaining count visible, advancing only on battle time',async()=>{
  await loadPaintedFixture();
  for(const count of [1,6,7,8]){
    const {s,b,draw,ids,v,d}=field(count),id=ids[count>6?4:0]!,total=tacticCooldown(b,id);
    s.profile!.strategies[id].charges=3;
    factionOf(b,'P')!.orders!.readyAt[id]=total;
    const arc=d.ctx.arc.bind(d.ctx),rings:number[]=[];
    d.ctx.arc=(...args)=>{
      const [,y,,start,end]=args;
      if(y>phone.height-150&&start===-Math.PI/2)rings.push(end-start);
      arc(...args);
    };
    advanceBattle(b,total/2);
    const snapshot=structuredClone(b);
    for(const frame of [500,50_000]){
      rings.length=0;
      const labels=draw(frame);
      const slot=v.regions.find(r=>r.id==='card-'+id)!;
      assert.ok(labels.includes(CARDS[id].name));
      const dial=d.texts.find(t=>t.text===Math.ceil(total/2000)+'秒')!;
      assert.ok(Math.abs(dial.x-slot.x-slot.w/2)<1&&Math.abs(dial.y-slot.y-slot.h/2)<1);
      assert.ok(d.texts.some(t=>t.text==='3'&&t.x>dial.x&&t.y>=slot.y&&t.y<dial.y));
      assert.ok(rings.some(n=>Math.abs(n-Math.PI)<1e-6));
      assert.deepEqual(b,snapshot);
    }
    advanceBattle(b,total-1);
    assert.ok(draw(50_001).includes('1秒'));
    advanceBattle(b,total);
    const labels=draw(50_002);
    assert.ok(!labels.includes('0秒')&&!labels.includes('1秒')&&!labels.includes('次卡'));
    assert.ok(d.texts.some(t=>t.text==='3'&&t.y>=v.regions.find(r=>r.id==='card-'+id)!.y));
    assert.ok(v.regions.some(r=>r.id==='card-'+id&&r.label.includes('可使用')));
  }
});

test('both rows keep their targets when combo tabs appear, including at minimum height',async()=>{
  await loadPaintedFixture();
  for(const vp of [phone,{width:280,height:394,top:0,bottom:0}])for(const count of [7,8]){
    const {b,v,draw,ids}=field(count);v.viewport=vp;
    const cards=()=>v.regions.filter(r=>r.id.startsWith('card-'));
    draw(0);
    const before=cards().map(({x,y,w,h})=>({x,y,w,h}));
    const enemy=b.camps.find(c=>c.owner==='E1')!;
    const result=applyBattleAction(b,{kind:'card',cardId:'feint',targetId:enemy.id,faction:'P',sequence:1});
    assert.ok(result.ok);
    const labels=draw(100);
    assert.ok(labels.includes('烈焰奇袭'));
    assert.ok(labels.includes('火矢焚天')||v.regions.some(r=>r.id==='combo-jump-barrage'));
    assert.deepEqual(cards().map(({x,w,y,h})=>({x,w,bottom:y+h})),before.map(({x,w,y,h})=>({x,w,bottom:y+h})));
    for(const id of ['march','barrage',ids.at(-1)!]){
      let r=cards().find(r=>r.id==='card-'+id);
      if(!r){v.wheel(400);draw(120);r=cards().find(r=>r.id==='card-'+id);}
      assert.ok(r,`card-${id} should be reachable`);
      const x=r.x+r.w/2,y=r.y+6;
      v.down(1,x,y);v.up(1,x,y);
      assert.equal(v.card,id);v.escape();v.wheel(-400);draw(150);
    }
  }
});

test('holding a named card shows details without selecting or using a charge on release',()=>{
  const {s,v,ids,draw}=field(3),id=ids[0]!;
  s.profile!.strategies[id].charges=2;
  draw(0);
  const r=v.regions.find(r=>r.id==='card-'+id)!;
  const x=r.x+r.w/2,y=r.y+r.h/2;
  v.down(1,x,y);
  const details=draw(510);
  assert.ok(details.some(t=>t.startsWith(CARDS[id].name+' · 冷却')));
  assert.ok(details.join('').includes(CARDS[id].description));
  v.up(1,x,y);
  assert.equal(v.card,null);
  assert.equal(s.profile!.strategies[id].charges,2);
});

test('remaining charge, passes and loans keep distinct badges and show the name when selected',async()=>{
  await loadPaintedFixture();
  const {b,s,v,d,draw}=field(3);
  s.profile!.strategies.mobilize.charges=1;
  s.match!.cardKinds={mobilize:'charges',march:'day'};
  s.profile!.strategies.march.charges=2;
  factionOf(b,'P')!.orders!.equipped=['mobilize','march','rampart'];
  s.match!.temporaryCard='rampart';
  draw(100);
  const slot=v.regions.find(r=>r.id==='card-mobilize')!;
  assert.deepEqual(d.texts.filter(t=>t.y>=slot.y).map(t=>t.text),[CARDS.mobilize.name,'1',CARDS.march.name,'∞',CARDS.rampart.name,'本局']);
  assert.match(slot.label,/次卡剩 1 次，可使用/);
  slot.run();draw(200);
  const hint=v.regions.find(r=>r.id==='card-hint')!;
  assert.ok(hint.label.includes(CARDS.mobilize.name));
  assert.ok(d.texts.some(t=>t.text===CARDS.mobilize.name&&t.y>=hint.y&&t.y<=hint.y+hint.h));
  assert.equal(s.profile!.strategies.mobilize.charges,1);
});
