import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {battleMap} from '../src/core/maps.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {PRESET_SEEDS} from '../src/core/topology.ts';
import type {Battle,TopologySpec} from '../src/core/types.ts';
import {CITY_ABILITIES} from '../src/core/city-abilities.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function setup(random=()=>.3){
  const data=new Map<string,string>();
  const s=new GameSession({
    storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random,notify(){},events(){},
  });
  await s.load();
  const p=s.profile!;p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];
  p.conquest!.inherited=3;p.passiveLevels.fortification=2;
  s.page='prepare';
  return s;
}
const sites=(b:Battle)=>b.camps.map(c=>[c.x,c.y]).sort();
async function checkStart(s:GameSession){
  const preview=s.formalPreview,copy=structuredClone(preview),map=structuredClone(battleMap(preview));
  const code=s.preparationCode();
  assert.deepEqual(parseCampaign(code),campaignFromBattle(preview));
  assert.equal(s.formalPreview,preview,'redrawing or sharing reuses the snapshot');
  assert.equal(await s.startFormal(),true,s.error);
  const b=s.match!.battle;
  assert.notEqual(b.camps,preview.camps);
  assert.deepEqual(b,{...copy,id:b.id},'all game-time-zero fields other than the match id must agree');
  assert.deepEqual(battleMap(b),map);
  assert.equal(s.rerollMap(),false);
}

for(const template of ['radial','pass','poisson'] as const){
  test(template+' presets stay fixed through code import and editing match settings',async()=>{
    const s=await setup();s.selectMap(template,'preset');
    const fixed=s.formalPreview,code=s.preparationCode()!;
    s.selectMap(template,'random');
    assert.ok(s.importCampaign('同图挑战\n战役令：'+code));assert.equal(s.mapMode,'preset');
    assert.equal(s.rerollMap(),false);assert.equal(s.preparationCode(),code);
    assert.deepEqual(s.nextTopology,{version:4,template,seed:PRESET_SEEDS[template]});
    s.selectDuration(240000);s.selectDifficulty('normal');
    assert.equal(s.challenge,null);assert.deepEqual(s.formalPreview.camps,fixed.camps);
    assert.deepEqual(s.nextTopology,fixed.topology);await checkStart(s);
  });
  test(template+' reroll changes actual sites, keeps template and shares the same opening',async()=>{
    const s=await setup();s.selectMap(template,'random');s.selectDuration(240000);s.selectDifficulty('normal');
    const before=s.formalPreview,oldCode=s.preparationCode();
    assert.equal(before.topology!.version,5);
    assert.match(oldCode!,/^MD4\./);
    assert.ok(s.rerollMap(),'even when the random source repeats');
    const next=s.formalPreview;
    assert.notEqual(next.topology!.seed,before.topology!.seed);
    assert.notDeepEqual(sites(next),sites(before),'reassigning the same cities to different factions is not a new map');
    assert.equal(next.topology!.template,template);assert.deepEqual(next.ai,before.ai);assert.deepEqual(next.pace,before.pace);
    assert.notEqual(s.preparationCode(),oldCode);
    const friend=await setup(),code=s.preparationCode()!;
    assert.ok(friend.receiveChallenge(code));assert.ok(await friend.acceptChallenge(code));
    assert.deepEqual(friend.match!.battle.camps,next.camps);assert.deepEqual(battleMap(friend.match!.battle),battleMap(next));
    await checkStart(s);
  });
}

function invitation(topology:TopologySpec){
  return encodeCampaign({engagementVersion:1,tuningVersion:1,topology,aiVersion:1,difficulty:'normal',durationMs:240000,passives:{farming:10,fortification:0,logistics:0},
    score:{atMs:200000,camps:4,troops:94,rank:1,won:true}});
}
test('legacy generator, zero and maximum seeds survive challenge import, comparison exit and sharing',async()=>{
  for(const topology of [{version:1,template:'pass',seed:0},{version:2,template:'pass',seed:0xffffffff},{version:3,template:'pass',seed:PRESET_SEEDS.pass}] as const){
    const s=await setup();assert.ok(s.importCampaign(invitation(topology)));assert.equal(s.mapMode,'random');
    const preview=s.formalPreview;
    assert.deepEqual(preview.topology,topology);
    const shared=parseCampaign(s.preparationCode())!;
    assert.equal(shared.score,undefined);assert.deepEqual(shared.passives,s.profile!.passiveLevels);
    assert.equal(shared.aiVersion,1);assert.equal(shared.tuningVersion,1);
    s.selectDifficulty('beginner');
    assert.deepEqual(s.formalPreview.camps,preview.camps);assert.deepEqual(s.nextTopology,topology);
    await checkStart(s);
  }
});

test('manual input, cancellation and a deferred invitation are distinct controls',async()=>{
  const s=await setup(),code=invitation({template:'poisson',version:2,seed:20});
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:16,bottom:12};
  let input:string|null=null,calls=0;
  v.sharing={async share(){return 'opened';},async copy(){return 'copied';},async requestCode(){calls++;return input;}};
  s.deferredChallenge=code;
  const run=async(id:string)=>{
    v.wheel(-10000);v.draw(1);
    for(let i=0;i<30;i++){
      const r=v.regions.find(r=>r.id===id);
      if(r){r.run();await new Promise(resolve=>setImmediate(resolve));return;}
      v.wheel(20);v.draw(i+2);
    }
    assert.fail('unreachable '+id);
  };
  const before=s.preparationCode();
  await run('prepare-options');
  for(input of [null,'','   ','MD1.broken','战役令：'+code+'\n战役令：'+code]){
    await run('campaign-import');
    assert.equal(s.preparationCode(),before);assert.equal(s.deferredChallenge,code);
  }
  await run('campaign-deferred');assert.equal(calls,5);assert.equal(s.deferredChallenge,null);
  assert.deepEqual(s.formalPreview.topology,parseCampaign(code)!.topology);
  await checkStart(s);assert.equal(s.match!.challengeCode,code);
});

test('the miniature draws all roads, river and counts without roof labels even on the short board',async()=>{
  const s=await setup();
  for(const [width,height,top,bottom] of [[390,844,47,34],[320,568,16,12],[280,508,44,28]] as const){
    const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};
    let roads=0,water=0;
    d.ctx.fill=()=>{
      if(['#35221138','#373C3B38','#51301638'].includes(String(d.ctx.fillStyle)))roads++;
      if(['#367D80DB','#538093E0','#468A83D9'].includes(String(d.ctx.fillStyle)))water++;
    };
    for(const template of ['radial','pass','poisson'] as const){
      s.selectMap(template,'preset');
      if(template==='poisson')s.importCampaign(invitation({version:3,template,seed:20}));
      const preview=structuredClone(s.formalPreview),profile=structuredClone(s.profile);
      d.texts.length=0;roads=0;water=0;v.draw(0);
      const labels=d.texts.filter(t=>t.visible&&/^\d+$/.test(t.text));
      assert.deepEqual(labels.map(t=>t.text),preview.camps.map(c=>String(c.garrison)));
      assert.deepEqual(d.texts.filter(t=>t.visible&&/^(?:步|弓|骑|卫|铁卫)(?:\s*·|$)/.test(t.text)),[]);
      for(const camp of preview.camps){
        const region=v.regions.find(r=>r.id==='preview-'+camp.id);
        assert.ok(region&&region.w>=44&&region.h>=44);
        if(camp.ability)assert.ok(region.label.includes(CITY_ABILITIES[camp.ability].name));
      }
      assert.equal(roads,battleMap(preview).roads.length);assert.equal(water,1);
      assert.deepEqual(s.formalPreview,preview);assert.deepEqual(s.profile,profile);assert.equal(d.depth(),0);
    }
  }
});

test('old preset invitations keep v1 even after editing conditions, then new games use v4',async()=>{
  for(const template of ['radial','pass','poisson'] as const){
    const s=await setup(),original={version:1 as const,template,seed:PRESET_SEEDS[template]};
    assert.ok(s.importCampaign(invitation(original)));assert.equal(s.mapMode,'preset');
    s.selectDuration(180000);
    assert.deepEqual(s.formalPreview.topology,original);
    assert.deepEqual(parseCampaign(s.preparationCode())!.topology,original);
    await checkStart(s);
    assert.deepEqual(s.nextTopology,{...original,version:4});
  }
});

test('reroll leaves a legacy challenge, even if the random source hits the reserved preset seed',async()=>{
  const s=await setup(()=>PRESET_SEEDS.pass/2**32);
  assert.ok(s.importCampaign(invitation({version:3,template:'pass',seed:0})));
  assert.ok(s.rerollMap());
  assert.equal(s.nextTopology.version,5);
  assert.notEqual(s.nextTopology.seed,PRESET_SEEDS.pass);
  s.selectMap('pass','preset');s.selectMap('pass','random');
  const friend=await setup();
  assert.ok(friend.importCampaign(s.preparationCode()));
  assert.equal(friend.mapMode,'random');
  assert.deepEqual(friend.formalMap,s.formalMap);
});
