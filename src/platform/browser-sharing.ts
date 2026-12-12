import {shareText,type SharingPort,type ShareOutcome} from './sharing.ts';

function textDialog(title:string,value='',readOnly=false,validate?:(text:string)=>boolean):Promise<string|null>{
  return new Promise(resolve=>{
    const veil=document.createElement('div'),panel=document.createElement('form'),label=document.createElement('label'),input=document.createElement('textarea'),buttons=document.createElement('div'),ok=document.createElement('button'),cancel=document.createElement('button');
    veil.style.cssText='position:fixed;inset:0;z-index:1000;background:#17120ed9;display:grid;place-items:center;padding:20px';
    panel.style.cssText='box-sizing:border-box;width:min(100%,380px);padding:22px;background:#34291f;color:#eed8b1;border:1px solid #b39158;border-radius:6px;font:16px sans-serif';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',title);
    label.textContent=title;input.id='campaign-input';label.htmlFor=input.id;input.value=value;input.readOnly=readOnly;input.maxLength=1024;input.rows=5;input.placeholder='粘贴完整战役令';
    input.style.cssText='box-sizing:border-box;width:100%;margin:16px 0;padding:12px;background:#211a14;color:#eed8b1;border:1px solid #997746;font:16px monospace';
    ok.type='submit';ok.textContent=readOnly?'已完成':'载入战役令';cancel.type='button';cancel.textContent='取消';
    buttons.style.cssText='display:flex;gap:12px';for(const b of [ok,cancel])b.style.cssText='flex:1;min-height:44px;background:#d8ba80;color:#32251a;border:0;border-radius:3px;font:16px sans-serif';
    const previous=document.activeElement as HTMLElement|null;
    const finish=(result:string|null)=>{document.removeEventListener('keydown',key);veil.remove();previous?.focus();resolve(result);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(null);}if(e.key==='Tab'){const items=[input,ok,cancel],i=items.indexOf(document.activeElement as typeof input);e.preventDefault();e.stopPropagation();items[(i+(e.shiftKey?-1:1)+items.length)%items.length]!.focus();}};
    const error=document.createElement('div');error.setAttribute('role','alert');error.style.cssText='color:#ffc9a1;font-size:14px';
    panel.onsubmit=e=>{
      e.preventDefault();
      if(validate&&!validate(input.value)){
        error.textContent='未识别战役令，请检查是否完整后重试。';
        input.setAttribute('aria-invalid','true');input.focus();return;
      }
      finish(input.value);
    };
    input.oninput=()=>{error.textContent='';input.setAttribute('aria-invalid','false');};
    cancel.onclick=()=>finish(null);document.addEventListener('keydown',key);
    buttons.append(ok,cancel);panel.append(label,error,input,buttons);veil.append(panel);document.body.append(veil);input.focus();if(readOnly)input.select();
  });
}
export function browserSharing():SharingPort{
  const copy=async(text:string):Promise<ShareOutcome>=>{
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return 'copied';}}catch{/* Try the user-gesture fallback. */}
    const input=document.createElement('textarea');input.value=text;input.style.cssText='position:fixed;left:-9999px';document.body.append(input);input.select();
    let copied=false;try{copied=document.execCommand?.('copy')??false;}catch{/* Expose selectable text if the browser denies clipboard access. */}finally{input.remove();}
    if(copied)return 'copied';await textDialog('长按或选中文本复制',text,true);return 'manual';
  };
  return {copy,share:p=>copy(shareText(p)),requestCode:validate=>textDialog('输入战役令','',false,validate)};
}
