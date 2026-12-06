/** Lightweight writing surface; no bitmap, gradients or full-page frame. */
export function drawWarmCard(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return;
  c.save();c.shadowBlur=0;c.fillStyle='rgba(26, 20, 14, 0.78)';c.fillRect(x,y,w,h);
  c.strokeStyle='rgba(176, 144, 88, 0.45)';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);
  const arm=Math.min(6,w/4,h/4),gap=3;
  c.beginPath();
  for(let i=0;i<4;i++){
    const right=i%2===1,bottom=i>=2,cx=right?x+w-gap:x+gap,cy=bottom?y+h-gap:y+gap;
    c.moveTo(cx+(right?-arm:arm),cy);c.lineTo(cx,cy);c.lineTo(cx,cy+(bottom?-arm:arm));
  }
  c.stroke();c.restore();
}
