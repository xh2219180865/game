import { randomTopology } from './topology.ts';

export const DAILY_DURATION=180000;
export const DAILY_DIFFICULTY='normal';
export const DAILY_FIRST_WIN_MERIT=20;
export const DAILY_SPEED_PERCENT=25;
export const DAILY_COOLDOWN_REDUCTION=30;
export const DAILY_DECISIVE_REMAINING=50;

const rotation=['swift','strategy','decisive'] as const;
export type DailyAffix=typeof rotation[number];
export const DAILY_AFFIXES:Record<DailyAffix,{name:string;description:string}>={
  swift:{name:'风驰电掣',description:`全场基础移速 +${DAILY_SPEED_PERCENT}%`},
  strategy:{name:'神机妙算',description:`全场主动策略冷却 -${DAILY_COOLDOWN_REDUCTION}%`},
  decisive:{name:'寸土必争',description:`剩余 ${DAILY_DECISIVE_REMAINING}% 时间进入决战`},
};
export function isDailyAffix(value:unknown):value is DailyAffix{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(DAILY_AFFIXES,value);
}

const templates=['radial','pass','poisson'] as const;
/** The date is already Beijing's calendar day. UTC here only numbers those days. */
export function dailyChallenge(date:string){
  const midnight=Date.parse(`${date}T00:00:00Z`);
  if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==date)throw new RangeError('Invalid daily challenge date');
  const day=midnight/86400000;
  const affix=rotation[((day%rotation.length)+rotation.length)%rotation.length]!;
  // FNV-1a over the ASCII YYYY-MM-DD, independent of the player's random stream.
  let hash=2166136261;
  for(let i=0;i<date.length;i++)hash=Math.imul(hash^date.charCodeAt(i),16777619);
  const seed=hash>>>0;
  return {date,topology:randomTopology(templates[seed%templates.length]!,seed),affix};
}
