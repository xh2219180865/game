export interface SharePayload {title:string;code?:string}
export type ShareOutcome='copied'|'opened'|'manual';
export interface SharingPort {
  share(payload:SharePayload):Promise<ShareOutcome>;
  copy(text:string):Promise<ShareOutcome>;
  requestCode(validate?:(text:string)=>boolean):Promise<string|null>;
}
export function shareText(p:SharePayload):string{return p.title+(p.code?`\n战役令：${p.code}`:'');}
export function challengePlace(rank:number,won:boolean):string{
  return won?'第 1 名（独胜）':rank===1?'并列第一':`第 ${rank} 名`;
}
/** Launch parameters are untrusted; parsing and admission stay in the session. */
export function launchCampaign(query:unknown):string|null{
  if(!query||typeof query!=='object'||Array.isArray(query))return null;
  if(!Object.prototype.hasOwnProperty.call(query,'campaign'))return null;
  const raw=(query as Record<string,unknown>).campaign;
  if(typeof raw!=='string'||!raw||raw.length>3072)return null;
  try{
    const code=decodeURIComponent(raw);
    return code.length<=1024?code:null;
  }catch{return null;}
}
