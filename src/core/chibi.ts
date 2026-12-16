import type { Battle, Camp, CampSeed, FireWarning, MapDefinition } from './types.ts';

export const CHIBI_SEED=505;
export const CHIBI={version:10,template:'chibi',seed:CHIBI_SEED} as const;
export const SPREAD={delayMs:2000,durationMs:3000,limit:2} as const;
type Roads=MapDefinition['roads'];
const chain:Roads=[['A05-N5','A05-N6'],['A05-N6','A05-N7'],['A05-N7','A05-N8']];

// Fixed links are undirected. Reject duplicates, omissions and any ordinary road
// masquerading as a link. Never take target order from an imported list.
export function validChibiLinks(value:unknown):value is Roads{
  if(!Array.isArray(value)||value.length!==chain.length)return false;
  const remaining=new Set(chain);
  for(const pair of value){
    if(!Array.isArray(pair)||pair.length!==2)return false;
    const edge=chain.find(([a,b])=>a===pair[0]&&b===pair[1]||a===pair[1]&&b===pair[0]);
    if(!edge||!remaining.delete(edge))return false;
  }
  return true;
}

export function linkedShips(id:string):string[]{
  return chain.flatMap(([a,b])=>id===a?[b]:id===b?[a]:[]);
}

export function chibiLayout(seed:number){
  if(seed!==CHIBI_SEED)throw new RangeError('Invalid Chibi seed');
  const camps:CampSeed[]=[];
  const add=(suffix:string,x:number,y:number,owner:CampSeed['owner'],type:CampSeed['type']='barracks')=>{
    camps.push({id:'A05-'+suffix,x,y,owner,type,tier:1,garrison:owner?20:8});
  };
  add('P1',54,465,'P');add('E1',306,465,'E1');add('E2',54,75,'E2');add('E3',306,75,'E3');
  add('N1',54,335,null,'relay');add('N2',306,335,null,'relay');
  add('N3',54,205,null,'relay');add('N4',306,205,null,'relay');
  add('N5',180,75,null);add('N6',180,205,null,'archery');
  add('N7',180,335,null,'archery');add('N8',180,465,null);

  // Both banks remain traversable even if every ship is inaccessible.
  const banks=[['P1','N1'],['N1','N3'],['N3','E2'],['E1','N2'],['N2','N4'],['N4','E3']] as const;
  const ferries=[['P1','N8'],['E1','N8'],['N1','N7'],['N2','N7'],['N3','N6'],['N4','N6'],['E2','N5'],['E3','N5']] as const;
  const roads:[string,string][]=[...banks,...ferries].map(([a,b])=>['A05-'+a,'A05-'+b]);
  const links=chain.map(([a,b])=>[a,b] as const);
  const river=[{x:180,y:-80},{x:153,y:130},{x:207,y:410},{x:180,y:620}];
  return {seed,camps,river,roads:[...roads,...links],links};
}

export function spreadTargets(b:Battle,source:Camp):Camp[]{
  if(b.mapId!=='A05'||!source.owner||source.feintUntil>b.gameMs||
    b.gameMs+SPREAD.delayMs>=(b.deadlineMs??Infinity))return [];
  return linkedShips(source.id).flatMap(id=>{
    const target=b.camps.find(c=>c.id===id);
    return target&&target.owner===source.owner&&target.feintUntil<=b.gameMs?[target]:[];
  }).slice(0,SPREAD.limit);
}

// The chain is fixed by topology. Captures cancel edges immediately, even if
// the original owner retakes a ship before the warning would expire.
export function liveLink(b:Battle,w:FireWarning):boolean{
  const source=b.camps.find(c=>c.id===w.sourceId),target=b.camps.find(c=>c.id===w.targetId);
  return b.mapId==='A05'&&!!source&&!!target&&!!w.owner&&w.owner!==w.faction&&
    source.owner===w.owner&&target.owner===w.owner&&source.feintUntil>w.atMs&&
    !source.spreadUntil&&!target.feintUntil&&linkedShips(source.id).includes(target.id);
}
