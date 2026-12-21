import type {BattleEvent} from '../core/types.ts';

export const SOUND_ROOT='subpackages/audio';
export const CLIPS=[
  'ui_click','dispatch_normal','dispatch_rush','capture_flag','upgrade_city','tactic_mobilize',
  'tactic_fire','fire_chain','tactic_arrows','tactic_shield','tactic_ambush','tactic_recall',
  'combo_trigger','tower_bow','result_win','result_lose','camp','battle',
] as const;
export type Clip=typeof CLIPS[number];
export const clipPath=(id:Clip)=>'assets/audio/'+(id==='camp'||id==='battle'?'bgm_':'sfx_')+id+'.mp3';

const orders:Record<string,Clip>={
  mobilize:'tactic_mobilize',feint:'tactic_fire',barrage:'tactic_arrows',rampart:'tactic_shield',
  ambush:'tactic_ambush',recall:'tactic_recall',supply:'dispatch_normal',march:'dispatch_rush',
  defection:'tactic_ambush',surrender:'tactic_mobilize',breach:'tactic_fire',
};
const finishers:Record<NonNullable<BattleEvent['combo']>,Clip>={
  raid:'dispatch_rush',firestorm:'tactic_arrows',fortress:'tactic_shield',muster:'tactic_mobilize',
  cutoff:'tactic_ambush',return:'tactic_recall',relief:'dispatch_rush',
  mutiny:'tactic_ambush',sweeping:'dispatch_rush',ruin:'tactic_arrows',
  bulwark:'tactic_shield',flank:'dispatch_rush',pierce:'tactic_arrows',
};
export function eventClip(e:BattleEvent):Clip{
  if(e.combo)return finishers[e.combo];
  if(e.rampartBlocked)return 'tactic_shield';
  switch(e.type){
    case 'card':return orders[e.reason??'']??'dispatch_normal';
    case 'capture':return e.faction==='P'?'capture_flag':'dispatch_normal';
    case 'dispatch':return e.reason==='march'?'dispatch_rush':'dispatch_normal';
    case 'result':return e.faction==='P'?'result_win':'result_lose';
    case 'fire-spread':return 'fire_chain';
    case 'upgrade':return 'upgrade_city';
    case 'volley':case 'tower-shot':return 'tower_bow';
    case 'army-loss':return 'tactic_ambush';
    case 'garrison-loss':return 'tactic_fire';
    default:return 'dispatch_normal';
  }
}

