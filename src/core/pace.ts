import { fraction } from './fraction.ts';

export const DECISIVE_START_MS=75_000;
const DECISIVE_NOTICE_MS=10_000;
export const DECISIVE_PRODUCTION_RATE=fraction(5,4);
export const DECISIVE_PRODUCTION=1.25;
export const AIM_SPEED_PERCENT=35;
export const DECISIVE_SPEED=1.65;
export const DECISIVE_SIEGE={basePercent:20,stepMs:15_000,stepPercent:10,maxPercent:50} as const;
export function decisiveCountdownSeconds(gameMs:number):number{
  const remaining=DECISIVE_START_MS-gameMs;
  return remaining>0&&remaining<=DECISIVE_NOTICE_MS?Math.ceil(remaining/1000):0;
}
export function isDecisive(b:{gameMs?:number;ruleRevision?:string},atMs=b.gameMs??0):boolean{
  return atMs>=DECISIVE_START_MS;
}
export function decisiveSiegePercent(b:{gameMs?:number;ruleRevision?:string},atMs=b.gameMs??0):number{
  if(!isDecisive(b,atMs))return 0;
  const steps=Math.floor((atMs-DECISIVE_START_MS)/DECISIVE_SIEGE.stepMs);
  return Math.min(DECISIVE_SIEGE.maxPercent,DECISIVE_SIEGE.basePercent+steps*DECISIVE_SIEGE.stepPercent);
}
