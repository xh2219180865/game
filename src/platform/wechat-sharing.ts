import {shareText,type SharingPort,type ShareOutcome,type SharePayload} from './sharing.ts';

export interface WechatSharingApi {
  onShareAppMessage?(callback:()=>{title:string;query:string}):void;
  showShareMenu?(options:{menus:string[]}):void;
  shareAppMessage?(options:{title:string;query:string}):void;
  setClipboardData?(options:{data:string;success:()=>void;fail:(error:unknown)=>void}):void;
  showModal?(options:{title:string;content:string;editable:true;placeholderText:string;confirmText:string;success:(result:{confirm:boolean;content?:string})=>void;fail:(error:unknown)=>void}):void;
}
export function wechatSharing(wx:WechatSharingApi,current?:()=>SharePayload):SharingPort{
  const card=(payload:SharePayload)=>({title:payload.title,query:payload.code?`campaign=${encodeURIComponent(payload.code)}`:''});
  if(current&&typeof wx.onShareAppMessage==='function')try{
    wx.onShareAppMessage(()=>card(current()));
    if(typeof wx.showShareMenu==='function')wx.showShareMenu({menus:['shareAppMessage']});
  }catch{/* Old runtimes can still use the explicit share action. */}
  const copy=(text:string):Promise<ShareOutcome>=>new Promise((resolve,reject)=>{
    if(typeof wx.setClipboardData!=='function'){reject(new Error('当前微信版本不支持复制'));return;}
    wx.setClipboardData({data:text,success:()=>resolve('copied'),fail:reject});
  });
  return {copy,async share(payload){
    try{
      // WeChat only confirms opening the share chooser, not delivery to a friend.
      if(typeof wx.shareAppMessage==='function'){wx.shareAppMessage(card(payload));return 'opened';}
    }catch{/* Older clients may expose a stub that throws. */}
    return copy(shareText(payload));
  },async requestCode(validate){
    if(typeof wx.showModal!=='function')throw new Error('当前微信版本不支持输入战役令');
    let previous:string|undefined;
    for(;;){
      const text=await new Promise<string|null>((resolve,reject)=>{
        wx.showModal!({title:previous===undefined?'输入战役令':'战役令无效，请修改后重试',
          content:previous??'',editable:true,placeholderText:'粘贴完整战役令',confirmText:'载入',
          success:r=>{
            if(!r.confirm)resolve(null);
            else if(typeof r.content==='string')resolve(r.content);
            else reject(new Error('当前微信版本不支持输入战役令'));
          },fail:reject});
      });
      if(text===null||!validate||validate(text))return text;
      previous=text;
    }
  }};
}
