import {GAME_TITLE} from '../game-title.ts';
import type {SessionOptions} from '../app/session.ts';

function textDialog(title:string,value:string,confirm='已完成'):Promise<string|null>{
  return new Promise(resolve=>{
    const veil=document.createElement('div'),panel=document.createElement('form'),label=document.createElement('label'),input=document.createElement('textarea'),buttons=document.createElement('div'),ok=document.createElement('button'),cancel=document.createElement('button');
    veil.style.cssText='position:fixed;inset:0;z-index:1000;background:#17120ed9;display:grid;place-items:center;padding:20px';
    panel.style.cssText='box-sizing:border-box;width:min(100%,380px);padding:22px;background:#34291f;color:#eed8b1;border:1px solid #b39158;border-radius:6px;font:16px sans-serif';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',title);
    label.textContent=title;input.id='copy-input';label.htmlFor=input.id;input.value=value;input.readOnly=true;input.maxLength=1024;input.rows=5;
    input.style.cssText='box-sizing:border-box;width:100%;margin:16px 0;padding:12px;background:#211a14;color:#eed8b1;border:1px solid #997746;font:16px monospace';
    ok.type='submit';ok.textContent=confirm;cancel.type='button';cancel.textContent='取消';
    buttons.style.cssText='display:flex;gap:12px';for(const b of [ok,cancel])b.style.cssText='flex:1;min-height:44px;background:#d8ba80;color:#32251a;border:0;border-radius:3px;font:16px sans-serif';
    const previous=document.activeElement as HTMLElement|null;
    const finish=(result:string|null)=>{document.removeEventListener('keydown',key);veil.remove();previous?.focus();resolve(result);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(null);}if(e.key==='Tab'){const items=[input,ok,cancel],i=items.indexOf(document.activeElement as typeof input);e.preventDefault();e.stopPropagation();items[(i+(e.shiftKey?-1:1)+items.length)%items.length]!.focus();}};
    panel.onsubmit=e=>{e.preventDefault();finish(input.value);};
    cancel.onclick=()=>finish(null);document.addEventListener('keydown',key);
    buttons.append(ok,cancel);panel.append(label,input,buttons);veil.append(panel);document.body.append(veil);input.focus();input.select();
  });
}
export const shareBattleResult:NonNullable<SessionOptions['shareResult']>=async text=>{
  // Never forward launch parameters, fragments or private local preview addresses.
  const url=location.protocol==='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)
    ?location.origin+location.pathname:undefined;
  const data={title:GAME_TITLE,text,...(url?{url}:{})};
  if(typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare(data))){
    try{await navigator.share(data);return 'completed';}
    catch(error){return (error as Error)?.name==='AbortError'?'cancelled':'unavailable';}
  }
  const value=await textDialog('复制战报，转发给好友',text+(url?'\n'+url:''),'已转发，立即抽卡');
  return value?'completed':'cancelled';
};
export async function copyText(text:string):Promise<'copied'|'manual'>{
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return 'copied';}}catch{/* Try the user-gesture fallback. */}
    const input=document.createElement('textarea');input.value=text;input.style.cssText='position:fixed;left:-9999px';document.body.append(input);input.select();
    let copied=false;try{copied=document.execCommand?.('copy')??false;}catch{/* Expose selectable text if the browser denies clipboard access. */}finally{input.remove();}
    if(copied)return 'copied';await textDialog('长按或选中文本复制',text);return 'manual';
}
