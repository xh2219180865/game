import { fraction } from './fraction.ts';

export const DECISIVE_START_MS=120_000;
export const DECISIVE_PRODUCTION_RATE=fraction(5,4);
export const DECISIVE_PRODUCTION=1.25;
export const AIM_SPEED_PERCENT=35;
export const DECISIVE_SPEED=1.35;
export function isDecisive(b:{gameMs?:number;ruleRevision?:string},atMs=b.gameMs??0):boolean{
  return atMs>=DECISIVE_START_MS;
}
