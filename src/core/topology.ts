import {CHIBI,chibiLayout} from './chibi.ts';
import type { CampSeed, FactionId, MapDefinition, MapId, MatchPool, Point, RoadKind, TopologySpec, TopologyTemplate } from './types.ts';

export const TOPOLOGY_NAMES:Record<TopologyTemplate,string>={radial:'逐鹿中原',pass:'渡江争锋',poisson:'群雄连营',guandu:'官渡之战',chibi:'赤壁之战',hulao:'虎牢关'};
export const TEMPLATE_MAPS:Record<TopologyTemplate,MapId>={radial:'A01',pass:'A02',poisson:'A03',guandu:'A04',chibi:'A05',hulao:'A06'};
export const PRESET_SEEDS:Record<TopologyTemplate,number>={radial:101,pass:202,poisson:303,guandu:404,chibi:CHIBI.seed,hulao:606};
export const HULAO={version:11,template:'hulao',seed:PRESET_SEEDS.hulao} as const;
export const GATE_ID='A06-E3';
export const GUANDU={version:9,template:'guandu',seed:PRESET_SEEDS.guandu} as const;
export const RANDOM_TEMPLATES=['radial','pass','poisson'] as const;
type RandomTemplate=typeof RANDOM_TEMPLATES[number];
export const CURRENT_TOPOLOGY=5;
export const PRESET_TOPOLOGY=4;
export const spacedSites=(spec?:TopologySpec)=>(spec?.version??0)>=4;
export function isPreset({version,template,seed}:TopologySpec):boolean{
  if(template==='hulao'||version===11)return template==='hulao'&&version===11&&seed===HULAO.seed;
  if(template==='chibi'||version===10)return template==='chibi'&&version===10&&seed===CHIBI.seed;
  if(template==='guandu'||version===9)return template==='guandu'&&version===9&&seed===GUANDU.seed;
  return (version===1||version===4||version===6||version===7||version===8)&&seed===PRESET_SEEDS[template];
}
// v1–3 use the original ellipse. Never change the sampler behind a saved seed.
export const NODE_SPACING=88;
// Tall buildings plus floating HUD need more vertical space on a 320px screen.
export const NODE_VERTICAL_SPACING=124;
export const MAP_SIZE={width:360,height:540} as const;
export const MAX_MAP_AFFIXES=8;
const mapOptionId=(id:unknown)=>typeof id==='number'&&Number.isInteger(id)&&id>0&&id<=0xffff;
export function hasMapOptions(s:TopologySpec):boolean {
  return s.themeId!==undefined||s.specialNeutralCityId!==undefined||s.affixIds!==undefined;
}
export function copyTopology(s:TopologySpec):TopologySpec {
  return s.affixIds?{...s,affixIds:[...s.affixIds]}:{...s};
}
export function sameTopology(a:TopologySpec,b:TopologySpec|undefined):boolean {
  return !!b&&a.version===b.version&&a.template===b.template&&a.seed===b.seed&&a.pool===b.pool&&a.themeId===b.themeId&&
    a.specialNeutralCityId===b.specialNeutralCityId&&a.affixIds?.length===b.affixIds?.length&&
    (!a.affixIds||a.affixIds.every((id,i)=>id===b.affixIds?.[i]));
}
function validFields(value:unknown):value is TopologySpec {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const s=value as TopologySpec;
  if(s.version===12)return isBattlefield(s);
  if('pool' in s)return false;
  // Special layouts are tied to one template and seed, without random map options.
  if(s.version===9||s.version===10||s.version===11||s.template==='hulao'||s.template==='guandu'||s.template==='chibi')return isPreset(s)&&Object.keys(s).length===3&&!hasMapOptions(s);
  if(s.version===6||s.version===7||s.version===8){
    const template=s.version===8?'poisson':'pass';
    return s.template===template&&s.seed===PRESET_SEEDS[template]&&Object.keys(s).length===3&&!hasMapOptions(s);
  }
  if(![1,2,3,4,5].includes(s.version)||typeof s.template!=='string'||!Object.prototype.hasOwnProperty.call(TOPOLOGY_NAMES,s.template)||!Number.isSafeInteger(s.seed)||s.seed<0||s.seed>0xffffffff)return false;
  let fields=3;
  for(const id of [s.themeId,s.specialNeutralCityId])if(id!==undefined){if(!mapOptionId(id))return false;fields++;}
  if(s.affixIds!==undefined){
    const a=s.affixIds;
    if(!Array.isArray(a)||!a.length||a.length>MAX_MAP_AFFIXES||new Set(a).size!==a.length||!Array.from(a).every(mapOptionId))return false;
    fields++;
  }
  return Object.keys(s).length===fields;
}
export function validTopology(value:unknown):value is TopologySpec {
  return validFields(value)&&(value.version!==5||!!checkedRoll(value));
}
export function seededRandom(seed:number):()=>number {
  let state=seed>>>0;
  return ()=>{state=(state+0x6d2b79f5)>>>0;let n=state;n=Math.imul(n^(n>>>15),n|1);n^=n+Math.imul(n^(n>>>7),n|61);return ((n^(n>>>14))>>>0)/4294967296;};
}
export const MAP_THEMES=[
  {id:1,name:'均衡常规',troop:null,ability:null},
  {id:2,name:'重防铁壁',troop:'fort',ability:'wood'},
  {id:3,name:'奔袭平原',troop:'relay',ability:'drum'},
  {id:4,name:'高产拉锯',troop:'barracks',ability:'grain'},
] as const;
export function mapTheme(seed:number){
  // Separate streams keep site count, retry count, faction shuffle and abilities independent.
  return MAP_THEMES[Math.floor(seededRandom(seed^0x2ac73bf1)()*MAP_THEMES.length)]!;
}
export const OUTPOST_GARRISON=4;
export function randomTopology(template:TopologyTemplate,seed:number):TopologySpec{
  if(template==='hulao'||template==='guandu'||template==='chibi'||typeof template!=='string'||!Object.prototype.hasOwnProperty.call(TOPOLOGY_NAMES,template)||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Invalid random map');
  return {...seededRoll(template,seed).spec};
}
export function sampleBezier(control:readonly Point[],steps=64):Point[]{
  if(control.length!==4||control.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))||!Number.isInteger(steps)||steps<1||steps>256)throw new RangeError('Invalid Bézier curve');
  const [a,b,c,d]=control as [Point,Point,Point,Point];
  return Array.from({length:steps+1},(_,i)=>{const t=i/steps,u=1-t;return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};});
}
export function segmentDistance(p:Point,a:Point,b:Point):number{
  const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/length)):0;
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
export function riverDistance(p:Point,points:readonly Point[]):number{return Math.min(...points.slice(1).map((b,i)=>segmentDistance(p,points[i]!,b)));}
export function riverCrossings(a:Point,b:Point,points:readonly Point[]):{x:number;y:number;sin:number}[]{
  const found:{x:number;y:number;sin:number}[]=[];
  for(let i=1;i<points.length;i++){
    const c=points[i-1]!,d=points[i]!,ux=b.x-a.x,uy=b.y-a.y,vx=d.x-c.x,vy=d.y-c.y,det=ux*vy-uy*vx;
    if(Math.abs(det)<1e-9)continue;
    const t=((c.x-a.x)*vy-(c.y-a.y)*vx)/det,u=((c.x-a.x)*uy-(c.y-a.y)*ux)/det;
    if(t<0||t>1||u<0||u>1)continue;
    const p={x:a.x+t*ux,y:a.y+t*uy,sin:Math.abs(det)/(Math.hypot(ux,uy)*Math.hypot(vx,vy))};
    if(!found.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6))found.push(p);
  }
  return found;
}

/** Bridson active-list sampling, with the four spawn anchors inserted first. */
export function poissonPoints(seed:number,count:number,anchors:readonly Point[],clear:(p:Point)=>boolean=()=>true):Point[]{
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(count)||count<9||count>12||anchors.length!==4)throw new RangeError('Invalid Poisson parameters');
  const random=seededRandom(seed),points=anchors.map(p=>({...p})),active=points.map((_,i)=>i);
  const inside=(p:Point)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=46&&p.x<=MAP_SIZE.width-46&&p.y>=100&&p.y<=MAP_SIZE.height-76;
  if(points.some((p,i)=>!inside(p)||!clear(p)||points.slice(0,i).some(q=>Math.hypot(p.x-q.x,p.y-q.y)<=NODE_SPACING)))throw new RangeError('Invalid spawn anchors');
  // At most 12 points: a direct distance scan is simpler than a spatial grid.
  while(active.length&&points.length<count){
    const index=Math.floor(random()*active.length),origin=points[active[index]!]!;let placed=false;
    for(let attempt=0;attempt<30;attempt++){
      const angle=random()*Math.PI*2,r=NODE_SPACING*Math.sqrt(1+3*random()),p={x:Math.round(origin.x+Math.cos(angle)*r),y:Math.round(origin.y+Math.sin(angle)*r)};
      if(!inside(p)||!clear(p)||points.some(q=>Math.hypot((p.x-q.x)/NODE_SPACING,(p.y-q.y)/NODE_VERTICAL_SPACING)<=1))continue;
      points.push(p);active.push(points.length-1);placed=true;break;
    }
    if(!placed)active.splice(index,1);
  }
  return points;
}

type Edge=readonly [number,number];
/** Bowyer–Watson insertion. Stable index ordering resolves cocircular ties. */
export function delaunayEdges(input:readonly Point[]):Edge[]{
  if(input.length<3||input.length>64||input.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))||new Set(input.map(p=>`${p.x},${p.y}`)).size!==input.length)throw new RangeError('Invalid triangulation points');
  const xs=input.map(p=>p.x),ys=input.map(p=>p.y),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),1)*32,n=input.length;
  const points=[...input,{x:cx-size,y:cy-size},{x:cx,y:cy+size},{x:cx+size,y:cy-size}];
  type Triangle=readonly [number,number,number];let triangles:Triangle[]=[[n,n+1,n+2]];
  const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=0;i<n;i++){
    const p=points[i]!,bad=triangles.filter(([ia,ib,ic])=>{
      const a=points[ia]!,b=points[ib]!,c=points[ic]!,ax=a.x-p.x,ay=a.y-p.y,bx=b.x-p.x,by=b.y-p.y,cx=c.x-p.x,cy=c.y-p.y;
      const det=(ax*ax+ay*ay)*(bx*cy-by*cx)-(bx*bx+by*by)*(ax*cy-ay*cx)+(cx*cx+cy*cy)*(ax*by-ay*bx);
      return det*cross(a,b,c)>1e-7;
    });
    const boundary=new Map<string,{edge:Edge;count:number}>();
    for(const [a,b,c]of bad)for(const [x,y]of [[a,b],[b,c],[c,a]] as Edge[]){const edge:Edge=x<y?[x,y]:[y,x],key=edge.join(':');const old=boundary.get(key);if(old)old.count++;else boundary.set(key,{edge,count:1});}
    triangles=triangles.filter(t=>!bad.includes(t));
    for(const {edge:[a,b],count}of boundary.values())if(count===1&&Math.abs(cross(points[a]!,points[b]!,p))>1e-8)triangles.push([a,b,i]);
  }
  const edges=new Map<string,Edge>();
  for(const triangle of triangles.filter(t=>t.every(i=>i<n)))for(let i=0;i<3;i++){const a=triangle[i]!,b=triangle[(i+1)%3]!,edge:Edge=a<b?[a,b]:[b,a];edges.set(edge.join(':'),edge);}
  // Collinear input has no triangles; its 1D Delaunay graph is the sorted chain.
  if(!edges.size){const order=input.map((_,i)=>i).sort((a,b)=>input[a]!.x-input[b]!.x||input[a]!.y-input[b]!.y);for(let i=1;i<n;i++)edges.set(`${i}`, [order[i-1]!,order[i]!]);}
  return [...edges.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
}

const gorgeRiver:readonly Point[]=[{x:-160,y:175},{x:80,y:110},{x:245,y:390},{x:520,y:345}];
function shortRoads(points:readonly Point[],river:readonly Point[]):Edge[]|null{
  const candidates=delaunayEdges(points).map(edge=>{const [a,b]=edge;return{edge,length:Math.hypot(points[a]!.x-points[b]!.x,points[a]!.y-points[b]!.y),crossings:riverCrossings(points[a]!,points[b]!,river)};})
    .filter(e=>e.length<=235&&e.crossings.length<=1&&e.crossings.every(c=>c.sin>=.5&&Math.min(Math.hypot(c.x-points[e.edge[0]]!.x,c.y-points[e.edge[0]]!.y),Math.hypot(c.x-points[e.edge[1]]!.x,c.y-points[e.edge[1]]!.y))>=48))
    .sort((a,b)=>a.length-b.length||a.edge[0]-b.edge[0]||a.edge[1]-b.edge[1]);
  const parent=points.map((_,i)=>i),root=(i:number):number=>{while(parent[i]!==i)i=parent[i]!;return i;},roads:Edge[]=[],degree=points.map(()=>0);let crossings=0;
  const add=(e:typeof candidates[number])=>{roads.push(e.edge);degree[e.edge[0]]!++;degree[e.edge[1]]!++;crossings+=e.crossings.length;parent[root(e.edge[0])]=root(e.edge[1]);};
  // Connect each bank before opening up to two scarce river crossings.
  for(const e of [...candidates.filter(e=>!e.crossings.length),...candidates.filter(e=>e.crossings.length)])if(root(e.edge[0])!==root(e.edge[1])&&crossings+e.crossings.length<=2)add(e);
  if(roads.length!==points.length-1||!crossings)return null;
  for(const e of candidates)if(!roads.includes(e.edge)&&e.length<=190&&roads.length<points.length+3&&degree[e.edge[0]]!<4&&degree[e.edge[1]]!<4&&crossings+e.crossings.length<=2)add(e);
  return roads;
}
type CachedMap={map:MapDefinition;spec:TopologySpec}|{map:MapDefinition;spec:undefined};
const cache=new Map<string,CachedMap>();
/** Generate the map and its MD4 fields together. Only the template and seed are inputs. */
function seededRoll(template:TopologyTemplate,seed:number){
  const key=`${CURRENT_TOPOLOGY}:${template}:${seed}`,cached=cache.get(key);
  if(cached?.spec)return cached;
  const spec:TopologySpec={version:CURRENT_TOPOLOGY,template,seed,themeId:mapTheme(seed).id};
  const map=constrainedTopology(spec),town=map.camps.find(c=>!c.owner&&c.tier===2);
  if(town)spec.specialNeutralCityId=Number(town.id.split('-N')[1]);
  rememberTopology(key,map,spec);
  return {map,spec};
}
function checkedRoll(spec:TopologySpec){
  if(!spec.themeId)return;
  const roll=seededRoll(spec.template,spec.seed);
  // Even a checksummed campaign cannot override a roll, including on a cache hit.
  if(sameTopology(spec,roll.spec))return roll.map;
}
function hulaoPass():MapDefinition{
  // The garrison is a regular faction. Both flanks stay connected without the gate.
  const camps:CampSeed[]=[];
  const add=(key:string,x:number,y:number,owner:FactionId|null,type:CampSeed['type']='barracks',garrison=owner?20:5)=>
    camps.push({id:'A06-'+key,x,y,owner,type,tier:1,garrison});
  add('P1',180,432,'P');add('E1',54,108,'E1','barracks',16);add('E2',306,108,'E2','barracks',16);
  camps.push({id:GATE_ID,x:180,y:270,owner:'E3',type:'fort',tier:3,garrison:14});
  add('N1',180,108,null);add('N2',54,270,null,'archery');add('N3',306,270,null,'archery');
  add('N4',54,432,null,'relay');add('N5',306,432,null,'relay');
  const ring=['P1','N4','N2','E1','N1','E2','N3','N5'];
  const roads:[string,string][]=ring.map((a,i)=>['A06-'+a,'A06-'+ring[(i+1)%ring.length]]);
  for(const id of ['P1','N1','N2','N3'])roads.push([GATE_ID,'A06-'+id]);
  return {id:'A06',name:TOPOLOGY_NAMES.hulao,description:'火攻破关，或借两翼骑兵绕行。',
    tutorial:false,camps,roads,aiFirstAt:8000,aiInterval:3500,aiMinimum:12,aiMargin:2};
}

export function generateTopology(spec:TopologySpec):MapDefinition{
  if(!validFields(spec))throw new RangeError('Invalid topology specification');
  if(spec.version===5){
    const map=checkedRoll(spec);
    if(!map)throw new RangeError('Map options do not match seed');
    return map;
  }
  const key=JSON.stringify([spec.version,spec.template,spec.seed,spec.pool]),cached=cache.get(key);if(cached)return cached.map;
  if(isBattlefield(spec))return rememberTopology(key,standardMap(spec));
  if(spec.version===11)return rememberTopology(key,hulaoPass());
  if(spec.version===10){
    const {camps,roads,river}=chibiLayout(spec.seed);
    return rememberTopology(key,{id:'A05',name:TOPOLOGY_NAMES.chibi,description:'连船传火，可沿岸绕行。',
      tutorial:false,camps,roads,river,aiFirstAt:8000,aiInterval:3500,aiMinimum:12,aiMargin:2});
  }
  if(spec.version===7)return rememberTopology(key,riverPass());
  if(spec.version===8)return rememberTopology(key,linkedCamps());
  if(spec.version!==9&&spec.version>=4&&isPreset(spec))return rememberTopology(key,spacedPreset(spec));
  if(spec.version!==9&&spec.version>=2)return rememberTopology(key,constrainedTopology(spec));
  const id=TEMPLATE_MAPS[spec.template],random=seededRandom(spec.seed),camps:CampSeed[]=[],roads:[string,string][]=[];
  const add=(suffix:string,x:number,y:number,owner:FactionId|null,type:CampSeed['type']='barracks',tier:CampSeed['tier']=1,garrison=owner?20:8)=>camps.push({id:`${id}-${suffix}`,x,y,owner,type,tier,garrison});
  let river:readonly Point[]|undefined;
  if(spec.template==='guandu'){
    add('P1',54,432,'P');add('E1',306,432,'E1');add('E2',54,108,'E2');add('E3',306,108,'E3');
    add('N1',180,108,null,'relay');add('N2',54,270,null);add('N3',306,270,null);
    add('N4',180,432,null,'relay');add('N5',180,270,null,'fort',2,12);
  }else if(spec.template==='radial'){
    // Independent offsets preserve topology without rotating a disguised 3×3 grid.
    const jitter=(v:number)=>v+(spec.seed===PRESET_SEEDS.radial?0:Math.round((random()-.5)*6));
    add('P1',jitter(72),jitter(441),'P');add('E1',jitter(310),jitter(358),'E1');add('E2',jitter(57),jitter(145),'E2');add('E3',jitter(279),jitter(118),'E3');
    add('N1',jitter(165),jitter(110),null);add('N2',jitter(55),jitter(246),null,'archery');add('N3',jitter(313),jitter(250),null,'archery');add('N4',jitter(208),jitter(461),null);add('N5',180,270,null,'fort',3,25);
    river=[{x:-100,y:230},{x:40,y:240},{x:150,y:480},{x:360,y:850}];
  }else if(spec.template==='pass'){
    const jitter=(v:number)=>v+(spec.seed===PRESET_SEEDS.pass?0:Math.round((random()-.5)*10));
    add('P1',jitter(60),jitter(444),'P');add('E1',jitter(297),jitter(112),'E1');add('E2',jitter(58),jitter(117),'E2');add('E3',jitter(305),jitter(435),'E3');
    add('N1',jitter(171),jitter(113),null);add('N2',jitter(92),jitter(331),null,'fort',2,12);add('N3',jitter(302),jitter(224),null,'archery');add('N4',jitter(186),jitter(454),null,'relay');add('N5',jitter(194),jitter(210),null,'fort',2,12);
    for(const [a,b]of [['P1','N2'],['P1','N4'],['N2','N4'],['N4','E3'],['E2','N1'],['N1','E1'],['E1','N3'],['N3','N5'],['N5','N1'],['N5','E2'],['N2','N5']])roads.push([`${id}-${a}`,`${id}-${b}`]);
    river=gorgeRiver;
  }else{
    river=gorgeRiver;const samples=sampleBezier(river),target=9+Math.floor(random()*4);let points:Point[]|undefined,edges:Edge[]|null=null;
    for(let count=target;count>=9&&!points;count--)for(let attempt=0;attempt<120;attempt++){
      const anchors=[{x:60,y:450},{x:300,y:105},{x:60,y:110},{x:300,y:445}];
      const candidate=poissonPoints((spec.seed+Math.imul(attempt,2654435761))>>>0,count,anchors,p=>riverDistance(p,samples)>44);
      if(candidate.length!==count)continue;
      edges=shortRoads(candidate,samples);if(edges){points=candidate;break;}
    }
    if(!points||!edges)throw new Error('Unable to generate a connected map');
    points.forEach((p,i)=>add(i<4?['P1','E1','E2','E3'][i]!: `N${i-3}`,p.x,p.y,i<4?['P','E1','E2','E3'][i] as FactionId:null,i<4?'barracks':random()<.35?'fort':random()<.5?'archery':'barracks'));
    for(const [a,b]of edges)roads.push([camps[a]!.id,camps[b]!.id]);
  }
  if(spec.template==='radial'||spec.template==='guandu'){
    const ring=['P1','N4','E1','N3','E3','N1','E2','N2'];for(let i=0;i<ring.length;i++)roads.push([`${id}-${ring[i]}`,`${id}-${ring[(i+1)%ring.length]}`]);
    for(const n of ['N1','N2','N3','N4'])roads.push([`${id}-N5`,`${id}-${n}`]);
  }
  const map:MapDefinition={id,name:TOPOLOGY_NAMES[spec.template],description:spec.template==='guandu'?'向上夺粮，或向右借骑兵攻主城。':spec.template==='radial'?'抢占中心重城，产兵翻倍。也能绕外圈包抄。':spec.template==='pass'?'一桥连两岸，先抢桥头，再过江攻城。':'沿路夺下相邻营地，抢占过河通道。',tutorial:false,camps,roads,river,aiFirstAt:8000,aiInterval:3500,aiMinimum:12,aiMargin:2};
  return rememberTopology(key,map);
}

function rememberTopology(key:string,map:MapDefinition,spec?:TopologySpec):MapDefinition{
  const {camps,roads,river,roadKinds}=map;
  // Derived definitions never carry mutable battle state; retain only a small replay cache.
  for(const c of camps)Object.freeze(c);for(const r of roads)Object.freeze(r);if(river)for(const p of river)Object.freeze(p);Object.freeze(camps);Object.freeze(roads);Object.freeze(river);if(roadKinds)Object.freeze(roadKinds);Object.freeze(map);
  if(cache.size>=24)cache.delete(cache.keys().next().value!);cache.set(key,{map,spec});return map;
}

function linkedCamps():MapDefinition{
  const base=generateTopology({template:'poisson',seed:PRESET_SEEDS.poisson,version:4});
  const camps=base.camps.map((c):CampSeed=>{
    if(c.id==='A03-N2'||c.id==='A03-N7')return {...c,type:'relay'};
    return c.id==='A03-N6'?{...c,type:'archery'}:c;
  });
  // Mirror the southern triangle on the north bank. Keep both existing crossings.
  return {...base,camps,description:'守住箭塔，或从骑兵营转攻侧翼。',
    roads:[...base.roads,['A03-P1','A03-N2'],['A03-N4','A03-N6'],['A03-N6','A03-N7']]};
}

function riverPass():MapDefinition{
  const base=generateTopology({template:'pass',seed:PRESET_SEEDS.pass,version:4});
  const camps:CampSeed[]=[],roads:[string,string][]=[];
  const add=(name:string,x:number,y:number,owner:FactionId|null=null,type:CampSeed['type']='barracks')=>
    camps.push({id:'A02-'+name,x,y,owner,type,tier:type==='fort'?2:1,garrison:owner?20:type==='fort'?12:8});
  // Keep the original faction order for staggered AI decisions.
  add('P1',54,470,'P');add('E1',306,74,'E1');add('E2',54,74,'E2');add('E3',306,470,'E3');
  for(const south of [true,false]){
    const [left,right,relay,fort,up,down]=south?['P1','E3','N4','N2','N6','N8'] as const:['E2','E1','N1','N5','N7','N3'] as const;
    const front=south?342:202;
    add(relay,180,south?470:74,null,'relay');add(fort,180,south?336:208,null,'fort');
    add(up,54,front);add(down,306,front);
    for(const [a,b] of [[left,relay],[right,relay],[left,up],[right,down],[relay,fort],[up,fort],[down,fort]])
      roads.push(['A02-'+a,'A02-'+b]);
  }
  for(const [a,b] of [['N6','N7'],['N2','N5'],['N8','N3']])roads.push(['A02-'+a,'A02-'+b]);
  return {...base,description:'左桥绕后，中桥强攻，右侧浅滩慢行。',camps,roads,
    river:[{x:-80,y:272},{x:80,y:260},{x:280,y:284},{x:440,y:272}]};
}

export function roadId(a:string,b:string):string{return [a,b].sort().join('|');}
const passRoads:Readonly<Record<string,'post'|'mountain'>>={
  'A02-N4|A02-P1':'post','A02-E3|A02-N4':'post','A02-E1|A02-N1':'post','A02-E2|A02-N1':'post',
  'A02-N2|A02-P1':'mountain','A02-N2|A02-N4':'mountain','A02-E1|A02-N3':'mountain','A02-N3|A02-N5':'mountain',
};
export function roadKind(spec:TopologySpec|undefined,from:string,to:string):RoadKind{
  if(spec?.version===12){
    const custom=generateTopology(spec).roadKinds?.[roadId(from,to)];
    if(custom)return custom;
    return spec.template==='pass'?'post':'plain';
  }
  if(spec?.version===7&&roadId(from,to)==='A02-N3|A02-N8')return 'ford';
  return spec?.version===6?passRoads[roadId(from,to)]??'plain':'plain';
}

// Reuse the frozen opening and road IDs, including the 11 sites of seed 303.
// Only the sites and river change. Coordinates are keyed by suffix, not camp order.
function spacedPreset(spec:TopologySpec):MapDefinition{
  const original=generateTopology({...spec,version:1});
  const layouts:Record<RandomTemplate,{sites:Record<string,[number,number]>;river:Point[]}>={
    radial:{
      sites:{P1:[52,470],E1:[308,398],E2:[55,106],E3:[303,94],
        N1:[180,78],N2:[54,251],N3:[306,244],N4:[188,462],N5:[180,270]},
      river:[{x:-100,y:350},{x:105,y:327},{x:121,y:371},{x:140,y:640}],
    },
    pass:{
      sites:{P1:[54,470],E1:[304,82],E2:[56,78],E3:[306,451],
        N1:[180,76],N2:[89,342],N3:[306,216],N4:[180,470],N5:[182,205]},
      river:[{x:-80,y:214},{x:65,y:292},{x:265,y:252},{x:440,y:358}],
    },
    poisson:{
      sites:{P1:[54,468],E1:[306,78],E2:[53,80],E3:[308,464],
        N1:[92,340],N2:[184,470],N3:[222,335],N4:[184,205],N5:[306,206],N6:[58,208],N7:[178,76]},
      river:[{x:-100,y:242},{x:64,y:310},{x:250,y:239},{x:460,y:302}],
    },
  };
  const {sites,river}=layouts[spec.template as RandomTemplate];
  return {...original,river,camps:original.camps.map(c=>{
    const [x,y]=sites[c.id.slice(4)]!;
    return {...c,x,y};
  })};
}

type RandomGeometry={points:Point[];roads:Edge[];river:Point[];starters:number[];hub:number};
const mapDistance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export const SITE_GAP={x:120,y:128} as const;
export const SITE_BOUNDS={left:52,right:308,top:74,bottom:470} as const;

/** Pick the budget once. Radial needs a central fort AND a later conquest. */
export function siteCount(template:TopologyTemplate,seed:number):number{
  const minimum=template==='radial'?10:9;
  return minimum+Math.floor(seededRandom(seed)()*(13-minimum));
}

/** Stratify the exclusion sampler by bank. Reserve the four spawns first,
 * then distribute the free space instead of painting the last site into a corner. */
function sampleBanks(seed:number,count:number,template:TopologyTemplate):RandomGeometry|null{
  const random=seededRandom(seed),pick=(lo:number,hi:number)=>lo+Math.floor(random()*(hi-lo+1));
  const {x:dx,y:dy}=SITE_GAP;
  const split=Math.floor(count/2)+(count%2)*pick(0,1);
  const points:Point[]=[],extras:Point[]=[];
  const bank=(n:number,south:boolean)=>{
    const triple=n===6||n===5&&(template==='radial'||random()<.5);
    const outer=n===6||n===5&&!triple;
    const row=(inner:boolean,three:boolean)=>{
      const margin=three||triple?8:inner?68:24;
      const left=pick(SITE_BOUNDS.left,SITE_BOUNDS.left+margin),right=pick(SITE_BOUNDS.right-margin,SITE_BOUNDS.right);
      const xs=three?[left,pick(left+dx,right-dx),right]:[left,right];
      return xs.map((x,i)=>{
        // A spare central slot lets the inner city move away from the river.
        const offset=inner&&three&&!outer&&i===1?pick(54,dy+6):inner?pick(dy+3,dy+6):pick(0,3);
        return {x,y:south?SITE_BOUNDS.bottom-offset:SITE_BOUNDS.top+offset};
      });
    };
    const ends=row(false,outer);
    points.push(ends[0]!,ends[ends.length-1]!);
    if(outer)extras.push(ends[1]!);
    extras.push(...row(true,triple));
  };
  bank(split,false);bank(count-split,true);
  points.push(...extras);
  const mid=pick(269,275),slope=(random()-.5)*.14,bend=pick(-22,22);
  const river=[{x:-100,y:mid-280*slope},{x:60,y:mid-120*slope+bend},{x:300,y:mid+120*slope-bend},{x:460,y:mid+280*slope}];
  const samples=sampleBezier(river);
  if(points.some((p,i)=>riverDistance(p,samples)<60||points.slice(0,i).some(q=>Math.abs(p.x-q.x)<dx&&Math.abs(p.y-q.y)<dy)))return null;
  return connectGeometry(points,river,samples,random,template,true,true);
}

function spacedGeometry(spec:TopologySpec,seed:number):RandomGeometry|null{
  const count=siteCount(spec.template,spec.seed);
  for(let attempt=0;attempt<32;attempt++){
    const geometry=sampleBanks((seed+Math.imul(attempt,0x9e3779b9))>>>0,count,spec.template);
    if(geometry)return geometry;
  }
  // Seed 561 passes the same river, road and fairness checks for all 11 template/size pairs.
  return sampleBanks(561,count,spec.template);
}

/** Original v2/3 sampling and random stream, including partial samples. */
function randomGeometry(seed:number,template:TopologyTemplate,reserveWeapon=false):RandomGeometry|null{
  const random=seededRandom(seed),jitter=(n:number,span:number)=>n+Math.round((random()-.5)*span);
  const anchors=[{x:jitter(60,24),y:jitter(450,24)},{x:jitter(300,24),y:jitter(112,24)},{x:jitter(60,24),y:jitter(112,24)},{x:jitter(300,24),y:jitter(450,24)}];
  const mid=jitter(270,44),slope=(random()-.5)*.7,bend=jitter(0,32);
  const river=[{x:-160,y:mid-slope*340},{x:80,y:mid-slope*100-bend},{x:245,y:mid+slope*65+bend},{x:520,y:mid+slope*340}];
  const samples=sampleBezier(river);
  const points=poissonPoints(seed,9+Math.floor(random()*4),anchors,p=>riverDistance(p,samples)>42);
  if(points.length<9)return null;
  return connectGeometry(points,river,samples,random,template,reserveWeapon,false);
}

function connectGeometry(points:Point[],river:Point[],samples:Point[],random:()=>number,template:TopologyTemplate,reserveWeapon:boolean,spaced:boolean):RandomGeometry|null{
  const anchors=points.slice(0,4);
  const candidates=delaunayEdges(points).flatMap(edge=>{
    const [a,b]=edge,length=mapDistance(points[a]!,points[b]!),crossings=riverCrossings(points[a]!,points[b]!,samples);
    if(a<4&&b<4||length>235||crossings.length>1||crossings.length&&(a<4||b<4))return [];
    if(crossings.some(c=>c.sin<(spaced?.7:.5)||Math.min(mapDistance(c,points[a]!),mapDistance(c,points[b]!))<(spaced?62:46)))return [];
    if(points.some((p,i)=>i!==a&&i!==b&&segmentDistance(p,points[a]!,points[b]!)<(spaced?76:38)))return [];
    return [{edge,length,crossings:crossings.length,weight:length*(.7+random()*.6)}];
  });
  // Four distinct, equally defended first conquests, on the same bank as their source.
  const options=anchors.map((_,a)=>candidates.filter(e=>e.edge.includes(a)&&!e.crossings&&e.length<=175).sort((a,b)=>a.length-b.length));
  const first:typeof candidates=[];
  const match=(a:number):boolean=>{
    if(a===4){const distances=first.map(e=>e.length);return Math.max(...distances)-Math.min(...distances)<=35&&Math.max(...distances)/Math.min(...distances)<=1.35;}
    for(const e of options[a]!){
      const target=e.edge.find(n=>n!==a)!;
      if(first.some((other,i)=>other.edge.find(n=>n!==i)===target))continue;
      if(anchors.some((p,i)=>i!==a&&mapDistance(p,points[target]!)<e.length*.9))continue;
      first.push(e);if(match(a+1))return true;first.pop();
    }
    return false;
  };
  if(!match(0))return null;
  const starters=first.map((e,i)=>e.edge.find(n=>n!==i)!);
  const hub=points.map((_,i)=>i).filter(i=>i>=4&&!starters.includes(i)).sort((a,b)=>mapDistance(points[a]!,{x:180,y:280})-mapDistance(points[b]!,{x:180,y:280}))[0]!;
  if(template==='radial'&&mapDistance(points[hub]!,{x:180,y:280})>100)return null;
  const parent=points.map((_,i)=>i),root=(i:number):number=>{while(parent[i]!==i)i=parent[i]!;return i;};
  const chosen=new Set<typeof candidates[number]>(),degree=points.map(()=>0);let bridges=0;
  const add=(e:typeof candidates[number])=>{chosen.add(e);const [a,b]=e.edge;degree[a]!++;degree[b]!++;parent[root(a)]=root(b);bridges+=e.crossings;};
  for(const e of first)add(e);
  // Give the hub its spokes before the cheaper bank roads use all four exits.
  const radial=spaced&&template==='radial';
  if(radial)for(const e of candidates)if(e.edge.includes(hub))e.weight*=.4;
  const ordered=candidates.filter(e=>template!=='pass'||!e.crossings||starters.includes(e.edge[0])===starters.includes(e.edge[1])).sort((a,b)=>(radial?0:a.crossings-b.crossings)||a.weight-b.weight||a.edge[0]-b.edge[0]||a.edge[1]-b.edge[1]);
  const bridgeLimit=template==='pass'?1:2;
  for(const e of ordered)if(root(e.edge[0])!==root(e.edge[1])&&bridges+e.crossings<=bridgeLimit&&e.edge.every(n=>degree[n]!<4))add(e);
  if(chosen.size!==points.length-1||!bridges)return null;
  for(const e of ordered)if(!chosen.has(e)&&e.length<=195&&chosen.size<points.length+3&&e.edge.every(n=>degree[n]!<4)&&bridges+e.crossings<=bridgeLimit)add(e);
  const roads=[...chosen].map(e=>e.edge);
  if(template==='radial'){
    if(degree[hub]!<3)return null;
    // No faction is more than one extra hop away from the central contest.
    const hops=points.map(()=>Infinity);hops[hub]=0;
    for(let pass=0;pass<points.length;pass++)for(const [a,b]of roads){hops[a]=Math.min(hops[a]!,hops[b]!+1);hops[b]=Math.min(hops[b]!,hops[a]!+1);}
    if(Math.max(...hops.slice(0,4))>3||Math.max(...hops.slice(0,4))-Math.min(...hops.slice(0,4))>1)return null;
  }
  if(reserveWeapon){
    const bridgeheads=new Set(roads.filter(([a,b])=>riverCrossings(points[a]!,points[b]!,samples).length).flat());
    if(!points.some((_,i)=>i>=4&&!starters.includes(i)&&(template!=='radial'||i!==hub)&&(template!=='pass'||!bridgeheads.has(i))))return null;
  }
  return {points,roads,river,starters,hub};
}

function constrainedTopology(spec:TopologySpec):MapDefinition{
  const salt={radial:0x13579bdf,pass:0x2468ace0,poisson:0x31415926}[spec.template as RandomTemplate];let geometry:RandomGeometry|null=null;
  if(spacedSites(spec))geometry=spacedGeometry(spec,(spec.seed+salt)>>>0);
  else for(let attempt=0;attempt<384&&!geometry;attempt++)geometry=randomGeometry((spec.seed+salt+Math.imul(attempt,0x9e3779b9))>>>0,spec.template,spec.version>=3);
  // Certified layouts prevent an unlucky seed from blocking entry; no spacing or fairness rule is relaxed.
  if(!geometry&&!spacedSites(spec)){
    const backups=spec.template==='radial'?(spec.version>=3?[302,444,847,1043]:[62,99,156,302]):[4,8,27,31];
    geometry=randomGeometry(backups[spec.seed%backups.length]!,spec.template,spec.version>=3);
  }
  if(!geometry)throw new Error('Invalid constrained map fallback');
  const {points,roads,river,starters,hub}=geometry,id=TEMPLATE_MAPS[spec.template],random=seededRandom(spec.seed^0x73845ab1);
  const spawnSlots=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(random()*(i+1));[spawnSlots[i],spawnSlots[j]]=[spawnSlots[j]!,spawnSlots[i]!];}
  const owners=['P','E1','E2','E3'] as const,ids=points.map(()=>''),camps:CampSeed[]=[];
  const add=(slot:number,suffix:string,owner:FactionId|null,type:CampSeed['type']='barracks',tier:CampSeed['tier']=1,garrison=owner?20:8)=>{ids[slot]=`${id}-${suffix}`;camps.push({id:ids[slot]!,...points[slot]!,owner,type,tier,garrison});};
  const starterType=(['barracks','archery','relay'] as const)[Math.floor(random()*3)]!;
  for(const [i,slot]of spawnSlots.entries())add(slot,i===0?'P1':owners[i]!,owners[i]!);
  for(const [i,slot]of spawnSlots.entries())add(starters[slot]!,`N${i+1}`,null,starterType);
  if(spec.template==='radial')add(hub,'N5',null,'fort',3,25);
  for(const [slot]of points.entries())if(!ids[slot])add(slot,`N${camps.length-3}`,null,(['barracks','archery','relay','fort'] as const)[Math.floor(random()*4)]!);
  const protectedSites=new Set(starters);
  if(spec.template==='radial')protectedSites.add(hub);
  if(spec.template==='pass'){
    const samples=sampleBezier(river);
    for(const [a,b]of roads)if(riverCrossings(points[a]!,points[b]!,samples).length)for(const slot of [a,b]){
      protectedSites.add(slot);
      if(!starters.includes(slot))camps.find(c=>c.id===ids[slot])!.type='fort';
    }
  }
  if(spec.version===5)applyTheme(spec.seed,camps,geometry,ids,protectedSites);
  return {id,name:TOPOLOGY_NAMES[spec.template],description:spec.template==='radial'?'先占附近营地，再抢产兵翻倍的中心重城。':spec.template==='pass'?'先占本岸营地，再抢唯一的过江大桥。':'沿路抢占中立营地，把自己的城池连成一片。',tutorial:false,camps,roads:roads.map(([a,b])=>[ids[a]!,ids[b]!] as const),river,aiFirstAt:8000,aiInterval:3500,aiMinimum:12,aiMargin:2};
}

function applyTheme(seed:number,camps:CampSeed[],geometry:RandomGeometry,ids:string[],protectedSites:Set<number>):void{
  const {roads,starters}=geometry,theme=mapTheme(seed),troops=seededRandom(seed^0x814e5b37);
  // Roll once for all four first conquests. Iron guards stay at later sites.
  if(theme.troop&&theme.troop!=='fort'&&troops()<.7){
    for(const slot of starters)camps.find(c=>c.id===ids[slot])!.type=theme.troop;
  }
  const sites=camps.filter(c=>!c.owner&&!protectedSites.has(ids.indexOf(c.id)));
  for(const c of sites)if(theme.troop&&troops()<.65)c.type=theme.troop;
  const center={x:180,y:272},distance=(c:CampSeed)=>mapDistance(c,center);
  const exits=(c:CampSeed)=>roads.filter(edge=>edge.includes(ids.indexOf(c.id)));
  const towns=sites.filter(c=>distance(c)<=150&&exits(c).length>=2);
  const townRoll=seededRandom(seed^0x36a87c25);
  if(towns.length&&townRoll()<.4){
    const town=towns.sort((a,b)=>distance(a)-distance(b))[0]!;
    town.tier=2;town.garrison=18+Math.floor(townRoll()*7);
  }
  // A cheap conquest must never be a private shortcut for a single spawn.
  const edges=sites.filter(c=>c.tier===1&&distance(c)>=120&&exits(c).filter(([a,b])=>a<4||b<4).length!==1);
  const scout=seededRandom(seed^0x2d19cb65);
  if(sites.length>1&&edges.length&&scout()<(theme.troop==='relay'?.85:.5)){
    const camp=edges[Math.floor(scout()*edges.length)]!;
    camp.type='relay';camp.garrison=OUTPOST_GARRISON;
  }
}

/** The template identifies the road and facility rules, independently of the artwork. */
export type SideCount=2|3|4;
const families={2:'pass',3:'poisson',4:'radial'} as const;
export type Battlefield={version:12;template:typeof families[SideCount];seed:number;pool?:MatchPool};
export function isBattlefield(s:TopologySpec|undefined):s is Battlefield{
  if(s?.version!==12||!RANDOM_TEMPLATES.some(key=>key===s.template)||
     !Number.isSafeInteger(s.seed)||s.seed<0||s.seed>0xffffffff)return false;
  const pooled=s.pool!==undefined;
  return Object.keys(s).length===(pooled?4:3)&&
    (!pooled||s.pool==='relaxed'||s.pool==='standard'||s.pool==='challenge');
}
export function battlefield(sides:SideCount,seed:number,pool?:MatchPool):Battlefield{
  const spec:Battlefield={version:12,template:families[sides],seed,...(pool===undefined?{}:{pool})};
  if(!isBattlefield(spec))throw RangeError('Invalid battlefield');
  return spec;
}
export function sideCount(spec:Battlefield):SideCount{
  return spec.template==='pass'?2:spec.template==='poisson'?3:4;
}
export function fieldLabel(count:number,cities:number):string{
  return (count===2?'双雄对决':count===3?'三方鼎立':'四方混战')+' · '+cities+' 城';
}

// Randomize a whole symmetry orbit together. Every home has two equally accessible
// neutral exits, and rotation/reflection preserves roads, distances, units and facilities.
export const FIELD_CENTER_Y=272;
const VARIANT_SALT=0x51a7c59e;
function standardMap(spec:Battlefield):MapDefinition{
  const n=sideCount(spec),id=TEMPLATE_MAPS[spec.template],random=seededRandom(spec.seed);
  const variantRoll=seededRandom((spec.seed^VARIANT_SALT)>>>0)();
  const relaxed=spec.pool==='relaxed',challenge=spec.pool==='challenge';
  const sites:CampSeed[]=[],roads:[string,string][]=[],roadKinds:Record<string,RoadKind>={};
  let hasRoadKinds=false;
  const owners=['P','E1','E2','E3'] as const;
  const flip=random()<.5?-1:1;
  const add=(suffix:string,x:number,y:number,owner:FactionId|null,type:CampSeed['type'],garrison:number)=>{
    const key=id+'-'+suffix;
    sites.push({id:key,x:180+flip*x,y:FIELD_CENTER_Y+y,type,owner,garrison,tier:type==='fort'?2:1});
    return key;
  };
  const home=(i:number,x:number,y:number)=>add(i?'E'+i:'P1',x,y,owners[i]!,'barracks',20);
  let serial=0;
  const neutral=(x:number,y:number,type:CampSeed['type'],garrison=7)=>
    add('N'+(++serial),x,y,null,type,relaxed?Math.max(1,garrison-2):garrison);
  const link=(a:string,b:string,kind?:RoadKind)=>{
    roads.push([a,b]);
    if(kind){roadKinds[roadId(a,b)]=kind;hasRoadKinds=true;}
  };
  const ring=(keys:string[],kind?:RoadKind)=>keys.forEach((key,i)=>link(key,keys[(i+1)%keys.length]!,kind));
  const pick=<T>(list:readonly T[]):T=>list[Math.floor(variantRoll*list.length)]!;
  const outer=random()<.5?'archery':'relay',inner=outer==='relay'?'archery':'relay';
  const dx=110+Math.floor(random()*19),dy=173+Math.floor(random()*26);
  if(n===2){
    const variant=pick(relaxed
      ?['classic-1','classic-2','hourglass-7','twin-bridges-8'] as const
      :['classic-1','classic-2','classic-3','hourglass-7','twin-bridges-8','staggered-bastions-9'] as const);
    if(variant==='hourglass-7'){
      // 狭关夺隘：中路唯一重城配双侧山道绕后
      const keep=neutral(0,0,'fort',8),lane=87+Math.floor(random()*14);
      const wings:[string,string][]=[];
      for(const i of [0,1]){
        const sign=i?-1:1,base=home(i,0,sign*dy);
        const left=neutral(-dx,sign*lane,outer,5),right=neutral(dx,sign*lane,'barracks',5);
        wings.push([left,right]);
        link(base,left,'post');link(base,right,'post');
        link(left,keep,'post');link(right,keep,'post');
      }
      link(wings[0]![0],wings[1]![0],'mountain');
      link(wings[0]![1],wings[1]![1],'mountain');
    }else if(variant==='twin-bridges-8'){
      // 双桥争渡：无中路直通，分东西两桥争夺
      const midL=neutral(-dx,0,'archery',6),midR=neutral(dx,0,'relay',6);
      const lane=92+Math.floor(random()*9);
      for(const i of [0,1]){
        const sign=i?-1:1,base=home(i,0,sign*dy);
        const left=neutral(-dx,sign*lane,'barracks',5),right=neutral(dx,sign*lane,outer,5);
        link(base,left,'post');link(base,right,'post');
        link(left,right,'plain');
        link(left,midL,'post');link(right,midR,'post');
      }
    }else if(variant==='staggered-bastions-9'){
      // 错位烽燧：180°中心对称斜向要塞攻防
      const dyS=184+Math.floor(random()*15);
      const center=neutral(0,0,'barracks',6);
      const bastionS=neutral(-dx,42,'fort',7),bastionN=neutral(dx,-42,'fort',7);
      const p=home(0,0,dyS),e=home(1,0,-dyS);
      const sNear=neutral(-dx,134,outer,5),sFar=neutral(dx,92,'barracks',5);
      const nNear=neutral(dx,-134,outer,5),nFar=neutral(-dx,-92,'barracks',5);
      link(p,sNear,'post');link(p,sFar,'post');link(p,center,'plain');
      link(e,nNear,'post');link(e,nFar,'post');link(e,center,'plain');
      link(sNear,bastionS,'post');link(bastionS,center,'post');link(bastionS,nFar,'post');
      link(nNear,bastionN,'post');link(bastionN,center,'post');link(bastionN,sFar,'post');
    }else{
      const count=variant==='classic-1'?1:variant==='classic-2'?2:3;
      const middle=count===1?[neutral(0,0,'fort',7)]:
        [neutral(-dx,0,'relay',6),neutral(dx,0,'relay',6)];
      const keep=count===3?neutral(0,0,'fort',7):null;
      if(keep){
        for(const key of middle)link(key,keep);
      }else if(count===2)link(middle[0]!,middle[1]!);
      const lane=87+Math.floor(random()*14);
      for(const i of [0,1]){
        const sign=i?-1:1,base=home(i,0,sign*dy);
        const left=neutral(-dx,sign*lane,outer,5),right=neutral(dx,sign*lane,'barracks',5);
        link(base,left);link(base,right);link(left,middle[0]!);link(right,middle[middle.length-1]!);
        // One open central approach prevents the two side lanes from becoming a closed front.
        if(keep){link(base,keep);link(left,keep);link(right,keep);}
        else for(const key of middle)link(base,key);
      }
    }
  }else if(n===3){
    const variant=pick(relaxed
      ?['classic-ring','tri-citadel-9'] as const
      :challenge
        ?['classic-hub','trident-rush-10','tri-citadel-9'] as const
        :['classic-hub','classic-ring','trident-rush-10','tri-citadel-9'] as const);
    if(variant==='tri-citadel-9'){
      // 品字孤岛：外环边境+山道进入品字内城驿道三角
      const rOut=141+random()*3,rIn=52+random()*2,angle=(random()-.5)*.19;
      const polar=(r:number,theta:number):[number,number]=>[r*Math.sin(theta),r*Math.cos(theta)];
      const outerRing:string[]=[],citadels:string[]=[];
      for(let i=0;i<3;i++){
        const theta=angle+2*Math.PI*i/3;
        const base=home(i,...polar(rOut,theta));
        const border=neutral(...polar(rOut,theta+Math.PI/3),outer,7);
        const citadel=neutral(...polar(rIn,theta+Math.PI/3),'fort',12);
        outerRing.push(base,border);citadels.push(citadel);
        link(border,citadel,'mountain');
      }
      ring(outerRing,'plain');
      ring(citadels,'post');
    }else{
      // Three equal sectors of a regular nonagon. Keep one front per neighbour.
      const radius=135+random()*9,angle=(random()-.5)*.19;
      const at=(j:number):[number,number]=>{
        const theta=angle+2*Math.PI*j/9;
        return [radius*Math.sin(theta),radius*Math.cos(theta)];
      };
      const perimeter:string[]=[],junctions:string[]=[];
      for(let i=0;i<3;i++){
        const base=home(i,...at(3*i)),a=neutral(...at(3*i+1),outer),z=neutral(...at(3*i+2),inner);
        perimeter.push(base,a,z);junctions.push(a);
      }
      ring(perimeter);
      if(variant==='trident-rush-10'){
        // 三叉快攻：三方主城经驿道直插中路低防骑兵营
        const hub=neutral(0,0,'relay',6);
        for(let i=0;i<3;i++){
          link(perimeter[3*i]!,hub,'post');
          link(junctions[i]!,hub,'plain');
        }
      }else if(variant==='classic-hub'){
        const keep=neutral(0,0,'fort',15);
        perimeter.forEach((key,i)=>{if(i%3)link(key,keep);});
      }else ring(junctions);
    }
  }else{
    const variant=pick(relaxed
      ?['classic-hub','quadrant-fords-10'] as const
      :['classic-hub','classic-grid','concentric-12','quadrant-fords-10'] as const);
    if(variant==='concentric-12'){
      // 回字内城：外环八城+内环四重城驿道闭环
      const dxC=122+Math.floor(random()*7),dyC=182+Math.floor(random()*15);
      const p=home(0,-dxC,dyC),blue=home(1,dxC,dyC),green=home(2,-dxC,-dyC),yellow=home(3,dxC,-dyC);
      const north=neutral(0,-dyC,inner,4),west=neutral(-dxC,0,outer,4),east=neutral(dxC,0,outer,4),south=neutral(0,dyC,inner,4);
      ring([p,south,blue,east,yellow,north,green,west],'plain');
      const inSW=neutral(-47,68,'fort',8),inSE=neutral(47,68,'fort',8);
      const inNE=neutral(47,-68,'fort',8),inNW=neutral(-47,-68,'fort',8);
      ring([inSW,inSE,inNE,inNW],'post');
      link(p,inSW,'plain');link(blue,inSE,'plain');link(yellow,inNE,'plain');link(green,inNW,'plain');
    }else if(variant==='quadrant-fords-10'){
      // 四象限割据：南北正路与东西浅滩夹击双中坚要塞
      const dxQ=114+Math.floor(random()*15),dyQ=178+Math.floor(random()*19);
      const p=home(0,-dxQ,dyQ),blue=home(1,dxQ,dyQ),green=home(2,-dxQ,-dyQ),yellow=home(3,dxQ,-dyQ);
      const north=neutral(0,-dyQ,inner,4),west=neutral(-dxQ,0,outer,4),east=neutral(dxQ,0,outer,4),south=neutral(0,dyQ,inner,4);
      ring([p,south,blue,east,yellow,north,green,west],'plain');
      const midS=neutral(0,58,'fort',10),midN=neutral(0,-58,'fort',10);
      link(south,midS,'plain');link(north,midN,'plain');link(midS,midN,'post');
      link(west,midS,'ford');link(west,midN,'ford');link(east,midS,'ford');link(east,midN,'ford');
    }else{
      const p=home(0,-dx,dy),blue=home(1,dx,dy),green=home(2,-dx,-dy),yellow=home(3,dx,-dy);
      const north=neutral(0,-dy,inner);
      if(variant==='classic-hub'){
        const west=neutral(-dx,0,outer),east=neutral(dx,0,outer),south=neutral(0,dy,inner);
        const keep=neutral(0,0,'fort',16);
        ring([p,south,blue,east,yellow,north,green,west]);
        for(const key of [west,east,north,south])link(key,keep);
      }else{
        const mid=52+Math.floor(random()*15);
        const rows=[[green,north,yellow],...[-mid,mid].map(y=>[
          neutral(-dx,y,outer),neutral(0,y,'fort',13),neutral(dx,y,outer)
        ]),[p,neutral(0,dy,inner),blue]];
        rows.forEach((row,i)=>row.forEach((key,j)=>{
          if(j)link(row[j-1]!,key);
          if(i)link(rows[i-1]![j]!,key);
        }));
      }
    }
  }
  return {id,name:fieldLabel(n,sites.length),description:'先占邻城，再合围敌军',tutorial:false,
    camps:sites,roads,...(hasRoadKinds?{roadKinds}:{}),aiFirstAt:0,aiInterval:0,aiMinimum:12,aiMargin:2};
}
