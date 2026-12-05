import {shareText,type SharingPort,type ShareOutcome} from './sharing.ts';

export interface WechatSharingApi {
  shareAppMessage?(options:{title:string;query:string}):void;
  setClipboardData?(options:{data:string;success:()=>void;fail:(error:unknown)=>void}):void;
  showModal?(options:{title:string;editable:true;placeholderText:string;confirmText:string;success:(result:{confirm:boolean;content?:string})=>void;fail:(error:unknown)=>void}):void;
}
export function wechatSharing(wx:WechatSharingApi):SharingPort{
  const copy=(text:string):Promise<ShareOutcome>=>new Promise((resolve,reject)=>{
    if(!wx.setClipboardData){reject(new Error('当前微信版本不支持复制'));return;}
    wx.setClipboardData({data:text,success:()=>resolve('copied'),fail:reject});
  });
  return {copy,async share(payload){
    if(!wx.shareAppMessage)return copy(shareText(payload));
    // WeChat only confirms opening the share chooser, not delivery to a friend.
    wx.shareAppMessage({title:payload.title,query:payload.code?`campaign=${encodeURIComponent(payload.code)}`:''});return 'opened';
  },requestCode:()=>new Promise((resolve,reject)=>{
    if(!wx.showModal){reject(new Error('当前微信版本不支持输入战役令'));return;}
    wx.showModal({title:'输入战役令',editable:true,placeholderText:'粘贴完整战役令',confirmText:'载入',success:r=>resolve(r.confirm?r.content??'':null),fail:reject});
  })};
}
