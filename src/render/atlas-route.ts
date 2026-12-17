import {drawArt,type ArtId} from './assets.ts';
import {drawWarmCard} from './warm-card.ts';

export interface AtlasStage {
  id:string;title:string;status:'未解锁'|'已解锁'|'已征服';art:ArtId;
  chapter:string;tags:string;tip:string;goal:string;record:string;reward:string;
  steps:string[];action:string;run:()=>void;
}

/** The same bounds drive painting and hit testing. Keep a complete text list if a texture fails. */
export function drawAtlasRoute(c:CanvasRenderingContext2D,stages:AtlasStage[],selected:string,x:number,y:number,w:number,rowHeight=76){
  const rows=stages.length===4&&w>=344?1:Math.ceil(stages.length/3),single=rows===1;
  const compact=stages.length===5||stages.length===6;
  const rowH=single?150:compact?rowHeight:108,height=rows*rowH+12;
  drawWarmCard(c,x,y,w,height);
  let painted=drawArt(c,'terrain-plains',x+4,y+4,w-8,height-8,'cover');
  if(painted&&single){
    c.save();c.globalAlpha*=.75;
    drawArt(c,'landform-plains-0',x+7,y+6,w*.31,52);
    drawArt(c,'landform-plains-1',x+w*.69-7,y+6,w*.31,52);
    c.restore();
  }
  const targets=[];
  let i=0;
  for(let row=0;painted&&row<rows;row++){
    const columns=Math.ceil((stages.length-i)/(rows-row)),cell=(w-12)/columns;
    for(let j=0;painted&&j<columns;j++,i++){
      const stage=stages[i]!,cx=x+6+cell*(row%2?columns-j-.5:j+.5);
      const top=y+6+rowH*row+(single?(j>0&&j<columns-1?0:34):0);
      const h=single?116:rowH-2,captionW=Math.min(cell-4,98),captionY=top+h-46;
      c.save();
      c.shadowBlur=6;c.shadowColor='#2D180FBC';c.shadowOffsetY=3;
      if(stage.status==='未解锁'&&selected!==stage.id)c.globalAlpha*=rowHeight>76?.42:.7;
      painted=h<64||drawArt(c,stage.art,cx-cell/2,top,cell,h-46,'bottom');
      c.restore();
      targets.push({stage,x:cx-cell/2+2,y:top,w:cell-4,h});
      drawWarmCard(c,cx-captionW/2,captionY,captionW,46,selected===stage.id);
    }
  }
  if(painted)return {targets,height,painted};
  const columns=compact&&rowHeight<76?3:stages.length===4||compact?2:1,step=compact?48:columns===2?66:54,listHeight=Math.ceil(stages.length/columns)*step;
  c.fillStyle='#281C15';c.fillRect(x,y,w,listHeight);
  const list=stages.map((stage,index)=>{
    const target={stage,x:x+index%columns*w/columns,y:y+Math.floor(index/columns)*step,w:w/columns,h:step-4};
    drawWarmCard(c,target.x,target.y,target.w,target.h,stage.id===selected);
    return target;
  });
  return {targets:list,height:listHeight,painted};
}
