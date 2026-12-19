import {WEEKLY_KEY,WEEKLY_UPDATED,type WeeklyUpdate,type BoardMessage} from './wechat-leaderboard.ts';
import type {WeeklyScore} from './leaderboard.ts';

interface Friend {nickname?:string;avatarUrl?:string;KVDataList?:{key:string;value:string}[]}
type Row=WeeklyScore&{name:string;avatar?:string};
interface FriendPort {
  onMessage?(receive:(message?:WeeklyUpdate|BoardMessage)=>void):void;
  getSharedCanvas?():HTMLCanvasElement;
  getFriendCloudStorage?(args:{keyList:string[];success:(result:{data:Friend[]})=>void;fail:()=>void}):void;
  createImage?():HTMLImageElement;
}
declare const wx:FriendPort;
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function weeklyRows(data:Friend[],week:string):Row[]{
  const rows:Row[]=[];
  for(const friend of data){
    try{
      const s=JSON.parse(friend.KVDataList?.find(k=>k.key===WEEKLY_KEY)?.value??'null');
      if(!s||s.weekId!==week||s.modeId!=='arena-four'||s.rulesetId!=='tc-v1'||!count(s.wins)||!count(s.rankPoints))continue;
      const best=s.best;
      if(best!==undefined&&(!count(best.rank)||best.rank<1||best.rank>4||typeof best.won!=='boolean'||best.won&&best.rank!==1||
        !count(best.camps)||!count(best.troops)||!count(best.atMs)||best.atMs>240000))continue;
      rows.push({weekId:week,wins:s.wins,rankPoints:s.rankPoints,best,
        name:Array.from((friend.nickname||'微信好友').replace(/[\r\n\t]/g,'')).slice(0,10).join(''),avatar:friend.avatarUrl});
    }catch{/* Drop malformed friend records individually. */}
  }
  return rows.sort((a,b)=>b.wins-a.wins||(a.best?.rank??5)-(b.best?.rank??5)||Number(b.best?.won??false)-Number(a.best?.won??false)||
    (b.best?.camps??0)-(a.best?.camps??0)||(b.best?.troops??0)-(a.best?.troops??0)||
    (a.best?.won&&b.best?.won?a.best.atMs-b.best.atMs:0)||b.rankPoints-a.rankPoints);
}

// Only the shared pixels leave this domain. Discard late reads and avatars.
export function installWeeklyBoard(port:FriendPort){
  let generation=0,frame=0,page=0,week='',rows:Row[]=[];
  port.onMessage?.(m=>{
    if(!m||m.key!==WEEKLY_KEY||!m.weekId)return;
    try{
      const canvas=port.getSharedCanvas?.(),c=canvas?.getContext('2d');
      if(!canvas||!c)return;
      const clear=()=>{frame++;c.clearRect(0,0,canvas.width,canvas.height);};
      if(m.type===WEEKLY_UPDATED&&!week){clear();return;}
      if(m.type===WEEKLY_UPDATED&&m.weekId!==week)return;
      if(m.type==='weekly-board'&&m.step==='close'){generation++;week='';rows=[];clear();return;}
      if(m.type!==WEEKLY_UPDATED&&m.type!=='weekly-board')return;
      const render=(message='')=>{
        clear();const id=frame;
        c.save();c.scale(canvas.width/330,canvas.height/402);
        c.fillStyle='#26170E';c.fillRect(0,0,330,402);c.textBaseline='middle';
        c.fillStyle='#DEB976';c.font='bold 14px sans-serif';c.fillText('名次     好友与最佳战绩',10,22);c.fillText('独胜',282,22);
        const pages=Math.max(1,Math.ceil(rows.length/5));page=Math.max(0,Math.min(page,pages-1));
        if(message||!rows.length){c.textAlign='center';c.fillText(message||'本周暂无好友战绩',165,192);}
        else{
          rows.slice(page*5,page*5+5).forEach((r,i)=>{
            const y=44+i*64,rank=page*5+i+1;
            c.fillStyle=i%2?'#362316':'#412B1C';c.fillRect(4,y,322,61);
            c.fillStyle=rank<=3?'#FFD884':'#F1DFC3';c.textAlign='center';c.font='bold 16px sans-serif';
            c.fillText(String(rank),20,y+30,28);c.fillText(String(r.wins),296,y+30,51);
            c.textAlign='left';c.fillText(r.name,83,y+20,180);
            c.font='12px sans-serif';c.fillStyle='#D9C2A2';const b=r.best;
            c.fillText(b?`${b.won?'独胜':'第 '+b.rank+' 名'} · ${b.camps} 城 ${b.troops} 兵 · ${Math.floor(b.atMs/1000)} 秒`:'暂无最佳战绩',83,y+43,192);
            c.fillText('好友',43,y+31);
            if(r.avatar&&/^https:\/\//.test(r.avatar))try{
              const img=port.createImage?.();if(!img)return;
              img.onload=()=>{if(frame===id){c.save();c.setTransform(canvas.width/330,0,0,canvas.height/402,0,0);c.drawImage(img,37,y+12,37,37);c.restore();}};
              img.src=r.avatar;
            }catch{/* The nickname is still visible. */}
          });
          c.textAlign='center';c.fillStyle='#EDCA92';c.font='13px sans-serif';c.fillText(`第 ${page+1} / ${pages} 页`,165,383);
        }
        c.restore();
      };
      if(m.type==='weekly-board'&&m.step!=='open'&&week===m.weekId){
        if(rows.length){page+=m.step==='next'?1:-1;render();}return;
      }
      week=m.weekId;page=0;rows=[];render('正在读取好友战绩…');
      const id=++generation;
      const fail=()=>{if(generation===id){generation++;render('读取失败，请点刷新重试');}};
      if(!port.getFriendCloudStorage){fail();return;}
      const timer=typeof setTimeout==='function'?setTimeout(fail,10000):undefined;
      const stop=()=>{if(timer!==undefined)clearTimeout(timer);};
      try{port.getFriendCloudStorage({keyList:[WEEKLY_KEY],fail:()=>{stop();fail();},success:result=>{
        stop();if(generation!==id)return;
        if(!Array.isArray(result?.data)){fail();return;}
        rows=weeklyRows(result.data,week);render();
      }});}catch{stop();fail();}
    }catch{/* A partial host must not interrupt the game. */}
  });
}
if(typeof wx!=='undefined'&&wx)try{installWeeklyBoard(wx);}catch{/* Optional open data domain. */}
