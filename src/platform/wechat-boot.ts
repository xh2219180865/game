import { GAME_TITLE } from '../game-title.ts';
/** Keep the entry parseable before loading the exact-integer game core. */
declare const require:(path:string)=>unknown;
declare const wx:{createCanvas():HTMLCanvasElement;getSystemInfoSync():{windowWidth:number;windowHeight:number;pixelRatio:number}};

// game-core owns cold launch query and onShow handling after profile recovery.
if(typeof wx!=='undefined'&&wx){
if(typeof BigInt==='function'&&typeof require==='function'){
  require('./game-core.js');
}else if(typeof wx.createCanvas==='function'&&typeof wx.getSystemInfoSync==='function'){
  const canvas=wx.createCanvas(),ctx=canvas.getContext('2d'),info=wx.getSystemInfoSync(),ratio=Math.min(info.pixelRatio||1,3);
  canvas.width=Math.round(info.windowWidth*ratio);canvas.height=Math.round(info.windowHeight*ratio);
  if(ctx){
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#213F3D';ctx.fillRect(0,0,info.windowWidth,info.windowHeight);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#FFF1CE';ctx.font='600 25px sans-serif';ctx.fillText(GAME_TITLE,info.windowWidth/2,info.windowHeight*.36);
    ctx.font='16px sans-serif';ctx.fillText('当前运行环境暂不支持',info.windowWidth/2,info.windowHeight*.47);
    ctx.font='14px sans-serif';ctx.fillText('请更新微信后重试',info.windowWidth/2,info.windowHeight*.53);
    ctx.fillText('本地记录保持不变',info.windowWidth/2,info.windowHeight*.59);
    ctx.fillStyle='#D8C3A0CC';ctx.font='11px sans-serif';
    ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',info.windowWidth/2,info.windowHeight-38,info.windowWidth-20);
    ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',info.windowWidth/2,info.windowHeight-22,info.windowWidth-20);
  }
}

}
