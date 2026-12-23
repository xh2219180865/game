import {freshProfile,STARTER_CARD} from '../core/progress.ts';
import {preset} from '../core/conquest.ts';
import {computerOrders} from '../core/ai-config.ts';
import {generateTopology,TEMPLATE_MAPS} from '../core/topology.ts';
import type {TopologyTemplate} from '../core/types.ts';
import { validateProfile } from './validation.ts';
import type { Profile } from '../core/progress.ts';

export interface StoragePort { read(key:string):Promise<string|null>; write(key:string,value:string):Promise<void>; remove(key:string):Promise<void> }
export interface Envelope<T=Profile> {schemaVersion:4;rulesetId:'tc-v1';contentVersion:'0.1.0';revision:number;writtenAt:number;data:T;checksum:string}
export type LoadResult={kind:'empty'}|{kind:'ready';envelope:Envelope}|{kind:'recovery';reason:string;backup:Envelope|null;readFailed:boolean};
/** Transient diagnostics only. Never persist platform errors or display their raw text. */
export class RecoveryError extends Error {
  readonly kind:'clock'|'read'|'write'|'integrity'|'reset';
  constructor(kind:RecoveryError['kind'],message:string,options?:ErrorOptions){
    super(message,options);this.kind=kind;
  }
}
export const SLOT_KEYS=['territory-conquest:v2:slot:0','territory-conquest:v2:slot:1'] as const;
export function checksum(value:string):string {
  let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return (hash>>>0).toString(16).padStart(8,'0');
}
export function envelopeFor(data:Profile,revision:number,now:number):Envelope {
  validateProfile(data);const body={schemaVersion:4 as const,rulesetId:'tc-v1' as const,contentVersion:'0.1.0' as const,revision,writtenAt:now,data};
  return {...body,checksum:checksum(JSON.stringify(body))};
}
function hasOwn(data:object,key:string):boolean{
  return Object.prototype.hasOwnProperty.call(data,key);
}
// The previous v4 catalogue predates rank points. Only its complete key set
// qualifies, after the original envelope and checksum have been verified.
const eightCards=['mobilize','march','supply','feint','barrage','rampart','ambush','recall'];
function isEightCardTable(value:unknown):boolean{
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===eightCards.length&&eightCards.every(id=>hasOwn(value,id));
}
function expandEightCardProfile(p:Profile):boolean{
  if(!isEightCardTable(p?.strategies)||hasOwn(p,'rankPoints'))return false;
  const factions=p.activeMatch?.battle?.factions??[];
  if(!Array.isArray(p.strategyLoadout)||p.strategyLoadout.some(id=>!eightCards.includes(id))||
    !Array.isArray(factions)||factions.some(f=>!isEightCardTable(f?.orders?.readyAt)))return false;
  for(const id of ['defection','surrender','breach'] as const){
    p.strategies[id]={charges:0,expiresAtMs:0};
    for(const f of factions)f.orders!.readyAt[id]=0;
  }
  return true;
}
function readSlot(raw:string):Envelope {
  let value:Omit<Envelope,'schemaVersion'|'data'>&{schemaVersion:number;data:unknown};
  try{value=JSON.parse(raw) as Envelope;}catch(cause){throw new Error('本地记录格式损坏，请重新读取或恢复可用副本。',{cause});}
  if(!value||![2,3,4].includes(value.schemaVersion)||value.rulesetId!=='tc-v1'||value.contentVersion!=='0.1.0')throw new Error('存档版本不兼容，请保留原记录');
  const {checksum:stored,...body}=value;
  if(stored!==checksum(JSON.stringify(body)))throw new Error('存档校验失败');
  if(!Number.isSafeInteger(value.revision)||value.revision<1||!Number.isSafeInteger(value.writtenAt)||value.writtenAt<0)throw new Error('存档版本号异常');
  if(value.schemaVersion===2){
    // Only import confirmed wins and settings. Timed scores cannot be compared with conquest times.
    const old=value.data as {generation:string;settings:Record<string,boolean>;conquest?:{best?:Record<string,{won:boolean}>}};
    if(!old||typeof old.generation!=='string'||!old.settings||typeof old.settings!=='object')throw Error('旧存档格式异常');
    const profile=freshProfile(value.writtenAt,old.generation);
    profile.strategies[STARTER_CARD.id].charges=0;
    for(const key of Object.keys(profile.settings) as (keyof Profile['settings'])[]){
      const setting=old.settings[key];
      if(typeof setting==='boolean')profile.settings[key]=setting;
    }
    profile.careerWins=Object.keys(TEMPLATE_MAPS).filter(key=>old.conquest?.best?.[key]?.won===true).length;
    profile.wonBefore=profile.careerWins>0;
    return envelopeFor(profile,value.revision,value.writtenAt);
  }
  if(value.schemaVersion===3){
    const old=value.data as Profile&{conquest:{cleared:TopologyTemplate[]}};
    if(!Array.isArray(old?.conquest?.cleared)||old.conquest.cleared.some(k=>!hasOwn(TEMPLATE_MAPS,k)))throw Error('旧进度异常');
    const {conquest,...profile}=old;
    profile.careerWins=new Set(conquest.cleared).size;
    profile.coins=0;
    profile.recentResults=[];
    profile.wonBefore=profile.careerWins>0;
    profile.dryWins=0;
    const b=profile.activeMatch?.battle;
    if(b){
      // Preserve the exact map, troops, player cooldowns and already paid deck.
      delete (b as {ai?:unknown}).ai;
      for(const f of b.factions)if(f.id!=='P'&&f.orders){
        f.orders.equipped=computerOrders(profile.strategyLoadout.length);
        for(const key of Object.keys(f.orders.readyAt) as (keyof typeof f.orders.readyAt)[])
          if(!f.orders.equipped.includes(key))f.orders.readyAt[key]=0;
      }
    }
    if(profile.latestResult){
      const {mapId,unlocked,...receipt}=profile.latestResult as Profile['latestResult']&{mapId:string;unlocked?:unknown};
      const template=(Object.keys(TEMPLATE_MAPS) as TopologyTemplate[]).find(k=>TEMPLATE_MAPS[k]===mapId);
      if(!template)throw Error('旧战报异常');
      const map=generateTopology(preset(template));
      profile.latestResult={...receipt,firstWin:receipt.firstWin&&template==='radial',
        cities:map.camps.length,sides:new Set(map.camps.filter(c=>c.owner).map(c=>c.owner)).size};
    }
    return envelopeFor(profile,value.revision,value.writtenAt);
  }
  // Early v4 counted only wins without a pass offer. A first win always offers one.
  const profile=value.data as Profile;
  const expanded=expandEightCardProfile(profile);
  if(profile&&typeof profile==='object'&&(!hasOwn(profile,'careerWins')||!hasOwn(profile,'recentResults')||!hasOwn(profile,'coins'))){
    if(!hasOwn(profile,'coins'))profile.coins=0;
    if(!hasOwn(profile,'careerWins'))profile.careerWins=profile.wonBefore?1+profile.dryWins:0;
    if(!hasOwn(profile,'recentResults'))profile.recentResults=[];
    return envelopeFor(profile,value.revision,value.writtenAt);
  }
  if(expanded)return envelopeFor(profile,value.revision,value.writtenAt);
  validateProfile(profile);return value as Envelope;
}
export function decodeEnvelope(raw:string):Envelope {return readSlot(raw);}
export class SaveStore {
  private revision=0;
  private blocked=false;
  private lastRaw:[string|null,string|null]|null=null;
  private queue:Promise<unknown>=Promise.resolve();
  constructor(privatePort:StoragePort){this.port=privatePort;}
  private port:StoragePort;
  async load():Promise<LoadResult>{
    const results=await Promise.allSettled(SLOT_KEYS.map(k=>this.port.read(k)));
    const valid:Envelope[]=[],errors:string[]=[];
    for(const r of results){
      if(r.status==='rejected'){errors.push('无法读取本地记录');continue;}
      if(r.value===null)continue;
      try{valid.push(readSlot(r.value));}catch(e){errors.push(e instanceof Error?e.message:'记录损坏');}
    }
    valid.sort((a,z)=>z.revision-a.revision);const latest=valid[0]??null;
    if(valid.length===2&&valid[0]!.data.generation!==valid[1]!.data.generation)errors.push('本地会话代次不一致');
    if(valid.length===2&&valid[0]!.revision===valid[1]!.revision&&valid[0]!.checksum!==valid[1]!.checksum)errors.push('存在冲突版本');
    const envelope=latest;
    this.blocked=errors.length>0;
    if(this.blocked){
      this.lastRaw=null;
      return {kind:'recovery',reason:[...new Set(errors)].join('；'),backup:envelope,readFailed:results.some(r=>r.status==='rejected')};
    }
    this.revision=latest?.revision??0;
    this.lastRaw=[
      results[0]?.status==='fulfilled'?results[0].value:null,
      results[1]?.status==='fulfilled'?results[1].value:null,
    ];
    return envelope?{kind:'ready',envelope,}:{kind:'empty'};
  }
  save(data:Profile,now:number,cloned=false):Promise<Envelope>{
    const captured=cloned?data:JSON.parse(JSON.stringify(data)) as Profile;
    const task=this.queue.then(async()=>{
      if(this.blocked)throw new Error('存档尚待恢复');
      const expected=this.revision;
      let unchanged=false;
      if(this.lastRaw!==null){
        const peek=await Promise.allSettled(SLOT_KEYS.map(k=>this.port.read(k)));
        unchanged=peek[0]?.status==='fulfilled'&&peek[1]?.status==='fulfilled'
          &&peek[0].value===this.lastRaw[0]&&peek[1].value===this.lastRaw[1];
      }
      if(!unchanged){
        const disk=await this.load();
        if(disk.kind==='recovery'||this.revision!==expected){
          this.blocked=true;
          this.lastRaw=null;
          throw new RecoveryError(disk.kind==='recovery'&&!disk.readFailed?'integrity':'read','本地记录已变化，请重新载入');
        }
      }
      const candidate=envelopeFor(captured,expected+1,now),raw=JSON.stringify(candidate),slot=candidate.revision%2,key=SLOT_KEYS[slot]!;
      let writeError:unknown;
      try{await this.port.write(key,raw);}catch(e){writeError=e;}
      try{
        let actual:string|null;
        try{actual=await this.port.read(key);}catch(cause){throw new RecoveryError('read','本次保存结果暂无法确认，请重新读取后继续。',{cause});}
        if(actual===raw){
          this.revision=candidate.revision;
          if(this.lastRaw)this.lastRaw[slot]=raw;
          return candidate;
        }
        if(writeError&&actual!==raw)throw new RecoveryError('write','保存未成功，原有记录仍保留');
        throw new RecoveryError('write','保存校验失败，请恢复记录');
      }catch(e){this.blocked=true;this.lastRaw=null;throw e;}
    });
    this.queue=task.catch(()=>{});return task;
  }
  async recoverBackup(backup:Envelope,now:number):Promise<Envelope>{
    await this.queue;
    validateProfile(backup.data);
    const candidate=envelopeFor(backup.data,backup.revision+1,now),raw=JSON.stringify(candidate),key=SLOT_KEYS[candidate.revision%2]!;
    try{
      await this.port.write(key,raw);
      if(await this.port.read(key)!==raw)throw new Error('恢复保存尚未确认');
    }catch(cause){throw new RecoveryError('read','副本恢复结果暂无法确认，请重新读取后再操作。',{cause});}
    this.revision=candidate.revision;this.blocked=false;this.lastRaw=null;return candidate;
  }
  async reset(data:Profile,now:number):Promise<Envelope>{
    await this.queue;this.blocked=true;this.lastRaw=null;
    for(const key of SLOT_KEYS)await this.port.remove(key);
    this.revision=0;this.blocked=false;this.lastRaw=[null,null];return this.save(data,now);
  }
}
