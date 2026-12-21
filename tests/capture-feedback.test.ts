import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {BASE_ACTIVE_IDS,ENGAGEMENT_V1,NEUTRAL_REFUND_MS} from '../src/core/config.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile} from '../src/core/progress.ts';
import {tacticCooldown} from '../src/core/tactics.ts';
import {GameView} from '../src/render/game.ts';
import {drawCaptureGlow} from '../src/render/battle-polish.ts';
import {factionColor} from '../src/render/faction-palette.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {loadPaintedFixture} from './painted-fixture.ts';

test('the initial wave matches the new owner, with no moving stroke in quiet mode',()=>{
  for(const owner of ['P','E1','E2','E3'] as const){
    const {ctx,depth}=canvasRecorder(),colors:string[]=[];
    ctx.stroke=()=>{colors.push(String(ctx.strokeStyle));};
    drawCaptureGlow(ctx,{x:55,y:70},owner,80,false);
    assert.equal(colors[0],factionColor(owner));
    colors.length=0;
    drawCaptureGlow(ctx,{x:55,y:70},owner,80,true);
    drawCaptureGlow(ctx,{x:55,y:70},owner,NaN,false);
    assert.deepEqual(colors,[]);assert.equal(depth(),0);
  }
});

for(const quiet of [false,true])for(const enemy of [false,true]){
  test(`capture feedback uses actual ${enemy?'enemy':'neutral'} reductions, skips duplicate events and freezes with the battle (quiet=${quiet})`,async()=>{
    await loadPaintedFixture();
    const s=new GameSession({
      storage:{async read(){return null;},async write(){assert.fail();},async remove(){assert.fail();}},
      now:()=>0,random:()=>.5,notify(){},events(){},
    });
    const b=createBattle('A02',{id:'receipt',topology:{version:12,template:'pass',seed:100},strategyLoadout:enemy?['feint']:BASE_ACTIVE_IDS});
    s.profile=freshProfile(0,'fx');s.profile.settings.reducedMotion=quiet;
    s.profile.activeMatch={battle:b,firstBattle:false};s.page='battle';
    const d=canvasRecorder(),v=new GameView(d.ctx,s),arc=d.ctx.arc.bind(d.ctx);
    const gains:number[]=[];
    d.ctx.arc=(...args)=>{
      if(d.ctx.strokeStyle==='#FFE795')gains.push(args[4]-args[3]);
      arc(...args);
    };
    v.viewport=enemy?{width:390,height:844,top:46,bottom:32}:{width:280,height:508,top:44,bottom:28};
    const from=b.camps.find(c=>c.id==='A02-P1')!,to=b.camps.find(c=>c.id===neighbors(b,from.id)[0])!;
    from.garrison=44;to.garrison=7;if(enemy)to.owner='E1';
    v.draw(0);
    const action=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:from.id,targetId:to.id});
    assert.ok(action.ok);v.events(action.events);
    const at=b.armies[0]!.arrivalAtMs,ready=factionOf(b,'P')!.orders!.readyAt;
    ready.feint=at+9000;
    if(!enemy)ready.march=at+1750;
    v.events(advanceBattle(b,at-1));
    const events=advanceBattle(b,at);
    assert.ok(events.some(e=>e.type==='capture'));
    v.events(events);v.events(events);
    const frame=(age:number,clock:number)=>{
      b.gameMs=at+age;
      const before=structuredClone(b);d.texts.length=gains.length=0;
      v.draw(clock);
      assert.deepEqual(b,before);assert.equal(d.depth(),0);
      const visible=d.texts.filter(t=>t.visible),labels=visible.map(t=>t.text);
      assert.equal(labels.some(t=>t.includes('连夺二城')),false);
      return {city:visible.filter(t=>t.text==='+1 城'),refunds:labels.filter(t=>/^-\d+(\.\d+)?s$/.test(t)),
        prefix:labels.includes('冷却'),sweeps:[...gains]};
    };
    const base=enemy?ENGAGEMENT_V1.captureCooldownMs:NEUTRAL_REFUND_MS;
    const amounts=enemy?[`-${base/1000}s`]:['-1.75s',`-${base/1000}s`];
    const hit=frame(80,500);
    assert.equal(hit.city.length,1);assert.deepEqual(hit.refunds,quiet?amounts:[]);
    assert.deepEqual(frame(80,5000),hit);
    const credit=frame(650,6000);
    assert.deepEqual(credit.refunds,amounts);assert.equal(credit.prefix,enemy);
    if(quiet){assert.deepEqual(credit.city,hit.city);assert.deepEqual(credit.sweeps,[]);}
    else{
      assert.ok(hit.city[0]!.size>credit.city[0]!.size);
      const expected=2*Math.PI*base/tacticCooldown(b,'feint');
      assert.ok(Math.abs(credit.sweeps.at(-1)!-expected)<1e-8);
    }
    const expired=frame(1250,7000);
    assert.deepEqual(expired.city,[]);assert.deepEqual(expired.refunds,[]);assert.deepEqual(expired.sweeps,[]);
  });
}
