type PanelKind='panel'|'tile';

function validRect(x:number,y:number,w:number,h:number):boolean{
  return [x,y,w,h,x+w,y+h].every(Number.isFinite)&&w>0&&h>0;
}

function begin(ctx:CanvasRenderingContext2D,x:number,y:number):void{
  ctx.save();ctx.translate(x,y);ctx.setLineDash([]);
  ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  ctx.lineJoin='miter';ctx.lineCap='butt';
}

function line(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,color:string|CanvasGradient,width:number):void{
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}

/** Quiet timber framing and woven silk; the caller owns content and hit regions. */
export function drawCourtyardPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,kind:PanelKind='panel',muted=false,dark=false):void{
  if(!validRect(x,y,w,h)||!['panel','tile'].includes(kind))return;
  begin(ctx,x,y);
  const unit=Math.min(1,w/40,h/40),frame=(kind==='panel'?5:2)*unit;
  const wood=muted?'#696B65':'#3C2B22',edge=muted?'#92928A':'#A58358',bronze=muted?'#A7A79C':'#BA9562';
  ctx.fillStyle=wood;ctx.fillRect(0,0,w,h);
  const silk=ctx.createLinearGradient(0,frame,0,h-frame);
  if(dark){
    silk.addColorStop(0,muted?'#3A3530':'#4B382A');
    silk.addColorStop(.35,muted?'#2E2B27':'#382A22');
    silk.addColorStop(1,'#261F1A');
  }else{
    silk.addColorStop(0,muted?'#DADAD1':'#D9C4A0');silk.addColorStop(.3,muted?'#E5E5DC':'#E9D8B9');silk.addColorStop(1,muted?'#D6D6CD':'#D1B890');
  }
  ctx.fillStyle=silk;ctx.fillRect(frame,frame,w-frame*2,h-frame*2);
  // Sparse fixed threads remain subtle and never scale drawing work with area.
  for(let i=1;i<=9;i++){
    const yy=frame+(h-frame*2)*i/10;
    line(ctx,frame+unit,yy,w-frame-unit,yy,muted?'#777A7209':'#79674C0B',.5*unit);
  }
  for(let i=1;i<=5;i++){
    const xx=frame+(w-frame*2)*i/6;
    line(ctx,xx,frame+unit,xx,h-frame-unit,muted?'#FFFFFF15':'#FFFAE918',.5*unit);
  }
  if(kind==='panel'){
    for(const yy of [2*unit,h-2*unit]){
      line(ctx,7*unit,yy,w-7*unit,yy,edge,.6*unit);
      line(ctx,w*.17,yy+.9*unit,w*.39,yy+.9*unit,'#272C273D',.45*unit);
      line(ctx,w*.57,yy-.7*unit,w*.81,yy-.7*unit,'#D7BD8E24',.45*unit);
    }
    // Folded bronze corner straps sit wholly inside the frame.
    const strap=10*unit,thickness=1.5*unit;
    ctx.fillStyle=bronze;
    for(const xx of [unit,w-unit-strap])for(const yy of [unit,h-unit-strap]){
      const right=xx>unit,bottom=yy>unit;
      ctx.fillRect(xx,bottom?yy+strap-thickness:yy,strap,thickness);
      ctx.fillRect(right?xx+strap-thickness:xx,yy,thickness,strap);
      ctx.fillStyle=wood;ctx.fillRect(right?xx+strap-2.5*unit:xx+1.5*unit,bottom?yy+strap-2.5*unit:yy+1.5*unit,unit,unit);ctx.fillStyle=bronze;
    }
    line(ctx,frame,frame,w-frame,frame,muted?'#A5A69C':'#B1A17E',unit);
    line(ctx,frame,h-frame,w-frame,h-frame,'#625B493B',unit);
  }else{
    line(ctx,frame,frame,w-frame,frame,edge,.7*unit);
    line(ctx,frame,h-frame,w-frame,h-frame,muted?'#777970':'#817053',.7*unit);
  }
  ctx.restore();
}

/** Small dark wooden plaque intended for caller-drawn ivory headings. */
export function drawCourtyardHeading(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,lacquer=false):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);
  const unit=Math.min(1,w/40,h/20);
  ctx.fillStyle='#281E19';ctx.fillRect(0,0,w,h);
  const wood=ctx.createLinearGradient(0,0,0,h);
  wood.addColorStop(0,lacquer?'#953C2C':'#604330');wood.addColorStop(.4,lacquer?'#743024':'#423026');wood.addColorStop(1,lacquer?'#51221C':'#2F221B');
  ctx.fillStyle=wood;ctx.fillRect(unit,unit,w-2*unit,h-2*unit);
  line(ctx,4*unit,2*unit,w-4*unit,2*unit,'#B59C70',unit);
  line(ctx,4*unit,h-2*unit,w-4*unit,h-2*unit,'#837454',unit);
  for(const yy of [h*.22,h*.78])line(ctx,w*.12,yy,w*.88,yy,'#D6C09212',.6*unit);
  ctx.fillStyle='#B69D72';
  for(const xx of [3*unit,w-5*unit])ctx.fillRect(xx,h/2-unit,2*unit,2*unit);
  ctx.restore();
}

/** Ink seal printed directly onto the desk cloth. */
export function drawSettingSeal(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,enabled:boolean):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);
  const inset=Math.min(2,w*.1,h*.1),ink=enabled?'#8C3426':'#5B4937';
  ctx.fillStyle=enabled?ink:'#E6C89277';
  ctx.fillRect(0,0,w,h);
  const border=enabled?'#E5B68A':ink;
  line(ctx,inset,inset,w-inset,inset,border,Math.min(1,inset*2));
  line(ctx,inset,h-inset,w-inset,h-inset,border,Math.min(1,inset*2));
  line(ctx,inset,inset,inset,h-inset,border,Math.min(1,inset*2));
  line(ctx,w-inset,inset,w-inset,h-inset,border,Math.min(1,inset*2));
  ctx.restore();
}

/** Worn shoulders keep a command plaque distinct from a generic rounded rectangle. */
export function commandOutline(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  const end=Math.min(14,w*.12,h*.28),r=Math.min(6,h*.13);
  ctx.beginPath();ctx.moveTo(x+end,y+1);
  ctx.bezierCurveTo(x+w*.32,y-1,x+w*.68,y+2,x+w-end,y+1);
  ctx.quadraticCurveTo(x+w-r,y+1,x+w-r,y+r);
  ctx.quadraticCurveTo(x+w-r,y+h*.31,x+w-1,y+h*.5);
  ctx.quadraticCurveTo(x+w-r,y+h*.69,x+w-r,y+h-r);
  ctx.quadraticCurveTo(x+w-r,y+h-1,x+w-end,y+h-1);
  ctx.bezierCurveTo(x+w*.65,y+h+1,x+w*.35,y+h-2,x+end,y+h-1);
  ctx.quadraticCurveTo(x+r,y+h-1,x+r,y+h-r);
  ctx.quadraticCurveTo(x+r,y+h*.69,x+1,y+h*.5);
  ctx.quadraticCurveTo(x+r,y+h*.31,x+r,y+r);
  ctx.quadraticCurveTo(x+r,y+1,x+end,y+1);ctx.closePath();
}

/** Fixed brush strokes, with fading ends instead of a boxed outline. */
export function drawInkWash(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,selected=false,dark=true):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);ctx.lineJoin='round';ctx.lineCap='round';
  const wash=ctx.createLinearGradient(0,0,w,0),ink=selected?'112,57,35':dark?'42,32,23':'135,102,61';
  wash.addColorStop(0,`rgba(${ink},0)`);wash.addColorStop(.08,`rgba(${ink},${selected?.85:.5})`);wash.addColorStop(.85,`rgba(${ink},${selected?.72:.32})`);wash.addColorStop(1,`rgba(${ink},0)`);
  ctx.beginPath();ctx.moveTo(0,h*.14);ctx.bezierCurveTo(w*.28,h*.03,w*.72,h*.12,w,h*.07);ctx.lineTo(w-3,h*.86);ctx.bezierCurveTo(w*.7,h*.96,w*.3,h*.88,2,h*.94);ctx.closePath();ctx.fillStyle=wash;ctx.fill();
  const edge=ctx.createLinearGradient(0,0,w,0);edge.addColorStop(0,'#B6956000');edge.addColorStop(.22,selected?'#D8AD6C':'#B6956038');edge.addColorStop(.78,selected?'#D8AD6C':'#B6956038');edge.addColorStop(1,'#B6956000');
  line(ctx,0,h-3,w,h-4,edge,selected?1.2:.6);
  ctx.restore();
}

/** Low relief lacquer or timber, with bronze ends and an uninterrupted label field. */
export function drawCommandButton(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,primary=false,pressed=false,dark=true):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);ctx.lineJoin='round';ctx.lineCap='round';
  commandOutline(ctx,1,3,w-2,h-4);ctx.fillStyle='#0D09066B';ctx.fill();
  commandOutline(ctx,1,1,w-2,h-4);
  const face=ctx.createLinearGradient(0,0,0,h);
  face.addColorStop(0,primary?(pressed?'#833D2B':'#A65236'):dark?'#59412C':'#D9C29A');
  face.addColorStop(.48,primary?(pressed?'#713122':'#8C3828'):dark?'#3A2A20':'#CCB087');
  face.addColorStop(1,primary?'#61271E':dark?'#281F19':'#B89A70');
  ctx.fillStyle=face;ctx.fill();ctx.strokeStyle=primary?'#BD9058':dark?'#8C6B435E':'#8F704A99';ctx.lineWidth=.8;ctx.stroke();
  const grain=ctx.createLinearGradient(0,0,w,0);grain.addColorStop(0,'#EED1A000');grain.addColorStop(.22,'#EED1A05C');grain.addColorStop(.78,'#EED1A02E');grain.addColorStop(1,'#EED1A000');
  line(ctx,14,5,w-14,5,grain,.7);
  for(let i=0;i<3;i++)line(ctx,w*.12,h*(.25+i*.24),w*.88,h*(.25+i*.24)-1,'#EAC6970A',.6);
  for(const flip of [false,true]){
    const ex=flip?w-9:9,sign=flip?-1:1;
    ctx.beginPath();ctx.moveTo(ex+sign*4,8);ctx.quadraticCurveTo(ex,8,ex,h*.3);ctx.quadraticCurveTo(ex+sign*3,h*.5,ex,h*.7);ctx.quadraticCurveTo(ex,h-8,ex+sign*4,h-8);
    ctx.strokeStyle=primary?'#D4AF7380':'#B1956850';ctx.lineWidth=1;ctx.stroke();
  }
  ctx.restore();
}

/** A small unrolled silk folio. All decoration stays clear of its text area. */
export function drawSilkPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);ctx.lineJoin='round';ctx.lineCap='round';
  const sheet=(offset:number)=>{
    ctx.beginPath();ctx.moveTo(12,7+offset);ctx.quadraticCurveTo(w*.5,3+offset,w-12,7+offset);
    ctx.bezierCurveTo(w-3,h*.3+offset,w-13,h*.66+offset,w-8,h-8+offset);
    ctx.quadraticCurveTo(w*.5,h-3+offset,8,h-8+offset);
    ctx.bezierCurveTo(13,h*.65+offset,3,h*.33+offset,12,7+offset);ctx.closePath();
  };
  sheet(4);ctx.fillStyle='#08050366';ctx.fill();sheet(0);
  const silk=ctx.createLinearGradient(0,0,w,h);silk.addColorStop(0,'#C9AA76');silk.addColorStop(.17,'#E9D8B5');silk.addColorStop(.5,'#E2CCA4');silk.addColorStop(.86,'#D8BD91');silk.addColorStop(1,'#BC9865');ctx.fillStyle=silk;ctx.fill();
  ctx.save();ctx.clip();
  const fold=ctx.createLinearGradient(0,0,w,0);fold.addColorStop(0,'#57371955');fold.addColorStop(.08,'#57371900');fold.addColorStop(.92,'#57371900');fold.addColorStop(1,'#57371955');ctx.fillStyle=fold;ctx.fillRect(0,0,w,h);
  for(let i=1;i<19;i++)line(ctx,12,h*i/19,w-12,h*i/19,'#60431D0A',.5);
  for(let i=1;i<11;i++)line(ctx,w*i/11,8,w*i/11,h-8,'#FFF1CA14',.5);
  ctx.restore();
  for(const yy of [7,h-8]){
    ctx.beginPath();ctx.moveTo(8,yy);ctx.quadraticCurveTo(w/2,yy-2,w-8,yy);ctx.strokeStyle='#513322';ctx.lineWidth=7;ctx.stroke();
    ctx.beginPath();ctx.moveTo(8,yy-1);ctx.quadraticCurveTo(w/2,yy-3,w-8,yy-1);ctx.strokeStyle='#A27B49';ctx.lineWidth=1.5;ctx.stroke();
    for(const xx of [6,w-6]){ctx.beginPath();ctx.ellipse(xx,yy,3,5,0,0,Math.PI*2);ctx.fillStyle='#6E4D2F';ctx.fill();ctx.strokeStyle='#C2A16C';ctx.lineWidth=.7;ctx.stroke();}
  }
  ctx.restore();
}

// Fixed, low-contrast fibres: redrawing a confirmation never makes its cloth shimmer.
const clothFibres=(()=>{
  let seed=0x45c2a71;
  const next=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  return Array.from({length:900},()=>({x:next(),y:next(),length:.35+next()*.8}));
})();

/** The approved matte cloth treatment, used only by the home action and confirmations. */
export function drawCampaignCloth(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,kind:'command'|'dialog',pressed=false):void{
  if(!validRect(x,y,w,h))return;
  begin(ctx,x,y);ctx.lineJoin='round';ctx.lineCap='round';
  const r=Math.min(4,w/8,h/8),jitter=Math.min(.7,r/3);
  const outline=(inset:number)=>{
    const left=inset,right=w-inset,top=inset,bottom=h-inset;
    ctx.beginPath();ctx.moveTo(left+r,top);
    for(let i=1;i<25;i++)ctx.lineTo(left+r+(w-inset*2-r*2)*i/24,top+Math.sin(i*5.1)*jitter);
    ctx.quadraticCurveTo(right,top,right,top+r);
    for(let i=1;i<13;i++)ctx.lineTo(right+Math.sin(i*3.7)*jitter,top+r+(h-inset*2-r*2)*i/12);
    ctx.quadraticCurveTo(right,bottom,right-r,bottom);
    for(let i=1;i<25;i++)ctx.lineTo(right-r-(w-inset*2-r*2)*i/24,bottom+Math.sin(i*4.3)*jitter);
    ctx.quadraticCurveTo(left,bottom,left,bottom-r);
    for(let i=1;i<13;i++)ctx.lineTo(left+Math.sin(i*3.1)*jitter,bottom-r-(h-inset*2-r*2)*i/12);
    ctx.quadraticCurveTo(left,top,left+r,top);ctx.closePath();
  };
  const red=kind==='command';
  outline(2);
  const base=ctx.createLinearGradient(0,0,w,h);
  base.addColorStop(0,red?(pressed?'#58281E':'#71301F'):'#34281F');
  base.addColorStop(.45,red?(pressed?'#652C20':'#7A3524'):'#3B2D21');
  base.addColorStop(1,red?(pressed?'#50251C':'#602B20'):'#30251D');
  ctx.fillStyle=base;ctx.shadowColor='#0D090860';ctx.shadowBlur=4;ctx.shadowOffsetY=2;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.clip();
  // Batched, short oblique fibres avoid a visible square grid at phone size.
  for(const dark of [false,true]){
    ctx.beginPath();
    for(const [i,f]of clothFibres.entries())if((i%2===0)===dark){const xx=3+f.x*(w-6),yy=3+f.y*(h-6);ctx.moveTo(xx,yy);ctx.lineTo(xx+f.length,yy-f.length*.6);}
    ctx.strokeStyle=dark?'#170D0828':'#D7AC761C';ctx.lineWidth=.65;ctx.stroke();
  }
  const edge=ctx.createLinearGradient(0,0,w,0);
  edge.addColorStop(0,'#130B0833');edge.addColorStop(.13,'#130B0800');edge.addColorStop(.86,'#130B0800');edge.addColorStop(1,'#130B0833');
  ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
  ctx.restore();
}
