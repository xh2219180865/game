import {createBattle} from '../src/core/battle.ts';
import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import {MAPS} from '../src/core/maps.ts';
import type {MapId,MapDefinition,CampSeed} from '../src/core/types.ts';

// Small deterministic graphs for isolated timing, volley, and two-sided combat checks.
type Graph='duel'|'fork'|'front';
const roads:Record<Graph,string[][]>={
  duel: [['P1','N1'],['N1','E1']],
  fork: [['P1','N1'],['N1','E1'],['E1','N2'],['N2','P1'],['N1','N3'],['N3','N2']],
  front: [['P1','P2'],['P2','N2'],['N2','E1'],['E1','E2'],['E2','N1'],['N1','P1'],['N1','N3'],['N3','N2']],
};
type Row=[string,number,number,CampSeed['owner'],CampSeed['type'],CampSeed['tier'],number];
function graph(id:Graph,rows:Row[],timing=[3000,1500,12,2]){
  const [aiFirstAt,aiInterval,aiMinimum,aiMargin]=timing;
  const data:MapDefinition={id:id as MapId,name:id,description:'',tutorial:false,aiFirstAt:aiFirstAt!,aiInterval:aiInterval!,aiMinimum:aiMinimum!,aiMargin:aiMargin!,
    camps:rows.map(([key,x,y,owner,type,tier,garrison])=>({id:id+'-'+key,x,y,owner,type,tier,garrison})),
    roads:roads[id].map(([a,b])=>[id+'-'+a,id+'-'+b] as const)};
  Object.defineProperty(MAPS,id,{value:data});
}
graph('duel',[
    ['P1',180,430,'P','barracks',1,24], ['N1',110,285,null,'barracks',1,6], ['E1',225,110,'E','barracks',1,8],
  ], [8000,2500,16,4]);
graph('fork',[
    ['P1',85,425,'P','barracks',1,30], ['E1',275,115,'E','barracks',1,26], ['N1',75,220,null,'archery',1,8],
    ['N2',285,325,null,'fort',1,12], ['N3',180,275,null,'relay',1,8],
  ], [4000,2000,14,3]);
graph('front',[
    ['P1',90,425,'P','barracks',2,28], ['P2',270,425,'P','archery',1,16], ['E1',270,115,'E','barracks',2,28],
    ['E2',90,115,'E','archery',1,16], ['N1',75,275,null,'relay',2,10], ['N2',285,275,null,'relay',2,10], ['N3',180,270,null,'fort',2,18],
  ]);
// Give actors the orders being exercised, independent of the automatic loadout.
export function scenario(id:MapId|Graph,options:Parameters<typeof createBattle>[1]){
  const b=createBattle(id as MapId,{strategyLoadout:BASE_ACTIVE_IDS,...options});
  for(const f of b.factions)if(f.id!=='P')f.orders!.equipped=[...BASE_ACTIVE_IDS];
  if(id==='duel'||id==='fork'||id==='front'){
    // These graphs have no map bonuses. Isolate the suppression clock from periodic fire damage.
    for(const c of b.camps)if(c.type!=='fort')delete c.ability;
    delete b.tuningVersion;
    for(const f of b.factions)f.orders!.equipped=[];
  }
  return b;
}
