import type { Battle, CampSeed, Point } from '../core/types.ts';
import { isPreset, SITE_BOUNDS } from '../core/topology.ts';

export type FieldProjection=(x:number,y:number)=>Point;

// Each pair of consecutive perimeter sites bounds a triangle with the hub.
// A linear map per triangle keeps every road straight and preserves progress
// along it, including intermediate positions of recalled and slowed armies.
type GridSource=Pick<Battle,'mapId'|'topology'>&{camps:readonly CampSeed[]};
const grids=new WeakMap<GridSource,FieldProjection>();
export function fieldGrid(b:GridSource):FieldProjection|undefined{
  if(b.topology?.version!==4||b.topology.template!=='radial'||!isPreset(b.topology))return;
  const cached=grids.get(b);if(cached)return cached;
  const {left,right,top,bottom}=SITE_BOUNDS,cx=(left+right)/2,cy=(top+bottom)/2;
  const site=(id:string)=>b.camps.find(c=>c.id===b.mapId+'-'+id)!;
  const origin=site('N5');
  const rim=['P1','N4','E1','N3','E3','N1','E2','N2'].map(site);
  const grid=[[left,bottom],[cx,bottom],[right,bottom],[right,cy],[right,top],[cx,top],[left,top],[left,cy]] as const;
  const sectors=rim.map((p,i)=>{
    const j=(i+1)%rim.length,q=rim[j]!,a=grid[i]!,z=grid[j]!;
    const ax=p.x-origin.x,ay=p.y-origin.y,bx=q.x-origin.x,by=q.y-origin.y;
    return {ax,ay,bx,by,det:ax*by-ay*bx,ux:a[0]-cx,uy:a[1]-cy,vx:z[0]-cx,vy:z[1]-cy};
  });
  const project:FieldProjection=(x,y)=>{
    const dx=x-origin.x,dy=y-origin.y;
    for(const s of sectors){
      const u=(dx*s.by-dy*s.bx)/s.det,v=(dy*s.ax-dx*s.ay)/s.det;
      if(u>=-1e-9&&v>=-1e-9)return {x:cx+u*s.ux+v*s.vx,y:cy+u*s.uy+v*s.vy};
    }
    return {x,y};
  };
  grids.set(b,project);return project;
}
