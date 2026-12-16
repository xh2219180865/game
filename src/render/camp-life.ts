import type { Camp, Point } from '../core/types.ts';
import { asNumber } from '../core/fraction.ts';
import { CAMP_CONFIG } from '../core/config.ts';
import { cardSymbol, marchingSoldier } from './art.ts';

/** Persistent effects follow actual deadlines, so pause/restore/ownership changes stay truthful. */
export function drawCampActivity(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,scale:number,reduced:boolean,crowded:boolean,acceptingRecruits=true):void{
  if(![p.x,p.y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const burning=camp.feintUntil>clock,mustering=camp.mobilizeUntil>clock&&asNumber(camp.bonusBudget)>0;
  if(!burning&&!mustering)return;
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);
  if(burning){
    // Fire stays on stores, never on the whole city: this card suppresses production, not health.
    const corner=11+camp.tier*4;
    const pulse=reduced||crowded?0:Math.sin(clock/180);
    cardSymbol(c,corner,1,10+pulse*.5,'feint');
  }else if(mustering&&camp.owner){
    // Keep the order cue distinct from the city's permanent ability.
    const beat=reduced||crowded||!acceptingRecruits?0:Math.sin(clock/110);
    cardSymbol(c,-19,4-beat,9,'mobilize');
    if(!crowded&&acceptingRecruits)for(let i=0;i<3;i++){
      const t=reduced?(i+1)/4:((clock/1800+i/3)%1+1)%1;
      c.save();c.globalAlpha*=reduced?.8:Math.min(1,t*5,(1-t)*5);
      marchingSoldier(c,-35+t*29,27-i*4,CAMP_CONFIG[camp.type].troop,camp.owner,1.02,reduced?0:Math.sin(clock/90+i),0,1,reduced?0:Math.floor(clock/90+i)%6);c.restore();
    }
  }
  c.restore();
}
