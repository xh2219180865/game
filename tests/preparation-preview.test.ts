import {fairCode} from './fair-code.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {battleMap} from '../src/core/maps.ts';
import {CARD_IDS} from '../src/core/progress.ts';
import {PRESET_SEEDS,randomTopology} from '../src/core/topology.ts';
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
  assert.deepEqual(parseCampaign(code),parseCampaign(fairCode(encodeCampaign(campaignFromBattle(preview)!))));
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
    assert.deepEqual(s.nextTopology,{version:{radial:4,pass:7,poisson:8}[template],template,seed:PRESET_SEEDS[template]});
    s.selectDuration(240000);s.selectDifficulty('normal');
    assert.equal(s.challenge,null);assert.deepEqual(s.formalPreview.camps,fixed.camps);
    assert.deepEqual(s.nextTopology,fixed.topology);await checkStart(s);
  });
  test(template+' reroll changes actual sites, keeps template and shares the same opening',async()=>{
    const s=await setup();s.selectMap(template,'random');s.selectDuration(240000);s.selectDifficulty('normal');
    const before=s.formalPreview,oldCode=s.preparationCode();
    assert.equal(before.topology!.version,5);
    assert.match(oldCode!,/^MF1\./);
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
    assert.equal(shared.score,undefined);assert.deepEqual(shared.passives,{fortification:0,farming:0,logistics:0});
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
  await run('prepare-options');v.draw(1);
  assert.ok(v.regions.some(r=>r.id==='campaign-deferred'));
  assert.ok(!v.regions.some(r=>r.id==='campaign-import'));
  await run('campaign-advanced');
  for(input of [null,'','   ','MD1.broken','战役令：'+code+'\n战役令：'+code]){
    await run('campaign-import');
    assert.equal(s.preparationCode(),before);assert.equal(s.deferredChallenge,code);
  }
  await run('campaign-deferred');assert.equal(calls,5);assert.equal(s.deferredChallenge,null);
  assert.deepEqual(s.formalPreview.topology,parseCampaign(code)!.topology);
  await checkStart(s);assert.equal(s.match!.challengeCode,fairCode(code));
});

test('fixed radial previews explain both routes and the same tower that opens in battle',async()=>{
  const s=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width:390,height:844,top:47,bottom:34};
  const route='争中心箭塔（本城产兵 ×2）或沿外圈包抄';
  const inspect=(id:string)=>{
    v.draw(0);v.regions.find(r=>r.id==='preview-A01-'+id)!.run();
    const info=v.modal!;v.escape();return info;
  };
  s.selectMap('radial','random');
  assert.doesNotMatch(inspect('P1').body,/上方弓兵营/);
  assert.ok(!d.texts.some(t=>t.text===route));
  s.selectMap('radial','preset');
  assert.match(inspect('P1').body,/先占上方弓兵营，增援后再争中心/);
  assert.ok(d.texts.some(t=>t.visible&&t.text===route));
  assert.ok(v.regions.find(r=>r.id==='prepare-atlas')!.label.includes(route));
  const first=inspect('N4'),center=inspect('N5');
  assert.equal(first.title,'步兵营 · 投石车');
  assert.match(first.body,/相邻，可以尝试先攻/);
  assert.equal(center.title,'铁卫营 · 箭塔');
  assert.match(center.body,/占领后.*本城产兵 ×2.*射程 120/);
  assert.match(center.body,/与主城不相邻/);
  v.viewport={width:280,height:508,top:16,bottom:12};
  d.texts.length=0;v.draw(1);
  assert.ok(!d.texts.some(t=>t.visible&&t.text===route));
  assert.ok(v.regions.find(r=>r.id==='prepare-atlas')!.label.includes(route));
  v.regions.find(r=>r.id==='prepare-info')!.run();
  assert.ok(v.modal!.body.includes(route));v.escape();
  await checkStart(s);
  v.draw(100);v.regions.find(r=>r.id==='ability-A01-N5')!.run();
  d.texts.length=0;v.draw(101);
  assert.match(d.texts.map(t=>t.text).join(''),/铁卫营 .*箭塔.*占领后.*本城产兵 ×2.*射程 120/);
});

test('the miniature draws all roads, river and counts without roof labels even on the short board',async()=>{
  const s=await setup();
  for(const [width,height,top,bottom] of [[390,844,47,34],[320,568,16,12],[280,508,44,28]] as const){
    const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};
    let roads=0,water=0;
    d.ctx.stroke=()=>{if(d.ctx.strokeStyle==='#AA8C63')roads++;};
    d.ctx.fill=()=>{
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
      assert.equal(roads,battleMap(preview).roads.length*6);assert.equal(water,1);
      assert.deepEqual(s.formalPreview,preview);assert.deepEqual(s.profile,profile);assert.equal(d.depth(),0);
    }
  }
});

test('old preset invitations keep v1 even after editing conditions, then new games use the current preset',async()=>{
  for(const template of ['radial','pass','poisson'] as const){
    const s=await setup(),original={version:1 as const,template,seed:PRESET_SEEDS[template]};
    assert.ok(s.importCampaign(invitation(original)));assert.equal(s.mapMode,'preset');
    s.selectDuration(180000);
    assert.deepEqual(s.formalPreview.topology,original);
    assert.deepEqual(parseCampaign(s.preparationCode())!.topology,original);
    await checkStart(s);
    assert.deepEqual(s.nextTopology,{...original,version:{radial:4,pass:7,poisson:8}[template]});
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

test('fixed pass preview keeps the ford clear and identifies both bridge towers and the first cavalry camp',async()=>{
  const s=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,s);
  s.selectMap('pass','preset');
  for(const [width,height,top,bottom] of [[390,844,47,34],[280,508,16,12]] as const){
    v.viewport={width,height,top,bottom};d.texts.length=0;v.draw(0);
    const ford=d.texts.find(t=>t.visible&&t.text==='浅滩')!;
    assert.ok(ford&&ford.size>=10);
    const site=(id:string)=>v.regions.find(r=>r.id==='preview-A02-'+id)!;
    assert.match(v.regions.find(r=>r.id==='prepare-atlas')!.label,/左桥绕后.*中桥箭塔.*右侧浅滩 75%/);
    assert.match(site('N4').label,/骑兵营.*战鼓/);
    for(const id of ['N2','N5'])assert.match(site(id).label,/铁卫营.*箭塔/);
    assert.ok(Math.abs(ford.x-site('N3').x-22)<1);
    assert.ok(ford.y>site('N3').y+19&&ford.y<site('N8').y+19);
    site('P1').run();assert.match(v.modal!.body,/先占右侧骑兵营/);v.escape();
  }
  s.selectMap('pass','random');d.texts.length=0;v.draw(1);
  assert.ok(!d.texts.some(t=>t.text.includes('浅滩')));
  assert.doesNotMatch(v.regions.find(r=>r.id==='prepare-atlas')!.label,/左桥绕后/);
});

test('only the linked preset advertises a cavalry exit, including after switching invitations',async()=>{
  const s=await setup(),d=canvasRecorder(),v=new GameView(d.ctx,s);
  for(const width of [390,280]){
    v.viewport=width===390?{width,height:844,top:47,bottom:34}:{width,height:508,top:16,bottom:12};
    for(const spec of [{version:8,template:'poisson',seed:303},{version:4,template:'poisson',seed:303},
      randomTopology('poisson',12),randomTopology('poisson',42)] as const){
      assert.ok(s.importCampaign(invitation(spec)));
      d.texts.length=0;v.draw(0);
      const label=(id:string)=>v.regions.find(r=>r.id===id)!.label;
      const cavalry=s.formalPreview.camps.filter(c=>c.type==='relay');
      assert.equal(cavalry.length,spec.version===8||spec.seed===42?2:0);
      if(spec.version===8){
        assert.match(label('preview-A03-N1'),/弓兵营.*箭塔/);
        assert.match(label('preview-A03-N2'),/骑兵营.*战鼓/);
        assert.match(label('preview-A03-N3'),/弓兵营.*投石车/);
        const counts=d.texts.filter(t=>t.visible&&/^\d+$/.test(t.text));
        assert.deepEqual(counts.map(t=>t.text),s.formalPreview.camps.map(c=>String(c.garrison)));
        if(width===280){
          const tower=v.regions.find(r=>r.id==='preview-A03-N6')!;
          const badge=counts[s.formalPreview.camps.findIndex(c=>c.id==='A03-N6')]!;
          assert.ok(badge.x>tower.x+32&&badge.y<tower.y+31,'keep the west bridge below the tower clear');
        }
      }else if(!cavalry.length){
        assert.ok(!d.texts.some(t=>t.visible&&t.text.includes('骑兵')));
      }
      assert.equal(label('prepare-atlas').includes('战鼓骑兵突袭'),spec.version===8);
      assert.doesNotMatch(label('prepare-atlas'),/向右夺骑兵营|向上抢箭塔/);
      v.regions.find(r=>r.id==='preview-A03-P1')!.run();
      assert.equal(v.modal!.body.includes('骑兵'),spec.version===8);
      assert.doesNotMatch(v.modal!.body,/向右夺|向上抢/);
      v.escape();
    }
  }
});

test('weekly upgrades apply only to regular non-elite games or explicit entertainment matches',async()=>{
  for(const level of ['beginner','normal','elite'] as const){
    const s=await setup();s.selectDifficulty(level);
    const player=()=>s.formalPreview.factions.find(f=>f.id==='P')!;
    assert.equal(player().passives.fortification,level==='elite'?0:2);
    const code=s.preparationCode()!;assert.equal(parseCampaign(code)!.fair,true);
    assert.ok(s.importCampaign(code));assert.equal(player().passives.fortification,0);
    s.toggleFairChallenge();assert.equal(player().passives.fortification,level==='elite'?0:2);
    assert.ok(await s.startFormal(),s.error);
    assert.equal(s.match!.battle.factions.find(f=>f.id==='P')!.passives.fortification,level==='elite'?0:2);
  }
});
