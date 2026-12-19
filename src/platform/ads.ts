/** Disabled by default on both platforms. A future native adapter must resolve only after a full view. */
export const REWARD_CONFIG={enabled:false} as const;
export type AdPlacement='merit-double'|'map-reroll'|'choice-reroll'|'boon-all'|'rank-double'|'trial-strategy'|'chest-draw';
export type AdOutcome='completed'|'cancelled'|'unavailable';
export interface AdService {readonly mode:'mock'|'native';watch(placement:AdPlacement,requestId:string):Promise<AdOutcome>}
/** No SDK, network, timer or ad unit. UI clearly identifies this as a demonstration. */
export class MockAdService implements AdService {
  readonly mode='mock' as const;
  private outcome:AdOutcome;
  constructor(outcome:AdOutcome='completed'){this.outcome=outcome;}
  async watch(_placement:AdPlacement,_requestId:string):Promise<AdOutcome>{return this.outcome;}
}
