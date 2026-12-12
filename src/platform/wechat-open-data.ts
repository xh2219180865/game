import {WEEKLY_KEY,WEEKLY_UPDATED,type WeeklyUpdate} from './wechat-leaderboard.ts';

declare const wx:{
  onMessage?(receive:(message?:Partial<WeeklyUpdate>)=>void):void;
  getSharedCanvas?():HTMLCanvasElement;
};

// Invalidate stale rows only. Future friend reads and drawing belong in this domain.
if(typeof wx!=='undefined'&&wx)try{
  wx.onMessage?.(message=>{
    if(message?.type!==WEEKLY_UPDATED||message.key!==WEEKLY_KEY||!message.weekId)return;
    try{
      const canvas=wx.getSharedCanvas?.();
      canvas?.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
    }catch{/* Some hosts do not provide a shared canvas. */}
  });
}catch{/* Registration is optional on older runtimes. */}
