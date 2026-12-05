export interface SharePayload {title:string;code?:string}
export type ShareOutcome='copied'|'opened'|'manual';
export interface SharingPort {
  share(payload:SharePayload):Promise<ShareOutcome>;
  copy(text:string):Promise<ShareOutcome>;
  requestCode():Promise<string|null>;
}
export function shareText(p:SharePayload):string{return p.title+(p.code?`\n战役令：${p.code}`:'');}
/** Launch parameters are untrusted; parsing and admission stay in the session. */
export function launchCampaign(query:unknown):string|null{
  if(!query||typeof query!=='object'||Array.isArray(query))return null;
  const code=(query as Record<string,unknown>).campaign;return typeof code==='string'?code:null;
}
