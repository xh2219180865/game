import assert from 'node:assert/strict';

// Record screen coordinates, including nested Canvas transforms. Measurements
// stay in local coordinates, just as measureText does in a real browser.
export function canvasRecorder(){
  type Matrix=[number,number,number,number,number,number];
  type Box=[number,number,number,number];
  const texts:{text:string;x:number;y:number;size:number;visible:boolean;left:number;right:number}[]=[],images:string[]=[];
  const state:Record<string,any>={font:'16px sans-serif',globalAlpha:1,lineWidth:1};
  let matrix:Matrix=[1,0,0,1,0,0],clip:Box=[-Infinity,-Infinity,Infinity,Infinity],path:Box|null=null;
  const stack:{state:typeof state;matrix:Matrix;clip:Box}[]=[];
  const point=(x:number,y:number)=>({x:matrix[0]*x+matrix[2]*y+matrix[4],y:matrix[1]*x+matrix[3]*y+matrix[5]});
  const box=(x:number,y:number,w:number,h:number):Box=>{const p=[point(x,y),point(x+w,y),point(x,y+h),point(x+w,y+h)];return [Math.min(...p.map(p=>p.x)),Math.min(...p.map(p=>p.y)),Math.max(...p.map(p=>p.x)),Math.max(...p.map(p=>p.y))];};
  const multiply=(m:Matrix)=>{const [a,b,c,d,e,f]=matrix;matrix=[a*m[0]+c*m[1],b*m[0]+d*m[1],a*m[2]+c*m[3],b*m[2]+d*m[3],a*m[4]+c*m[5]+e,b*m[4]+d*m[5]+f];};
  const size=()=>Number(String(state.font).match(/([\d.]+)px/)?.[1]??16);
  const measure=(s:string)=>[...String(s)].reduce((sum,c)=>sum+(/[^\x00-\x7F]/.test(c)?1:.55),0)*size();
  const ctx=new Proxy(state,{get(t,key){
    if(key in t)return t[String(key)];
    if(key==='save')return ()=>stack.push({state:{...state},matrix:[...matrix],clip:[...clip]});
    if(key==='restore')return ()=>{const saved=stack.pop();assert.ok(saved,'balanced canvas save/restore');for(const k of Object.keys(state))delete state[k];Object.assign(state,saved.state);matrix=saved.matrix;clip=saved.clip;};
    if(key==='translate')return (x:number,y:number)=>multiply([1,0,0,1,x,y]);
    if(key==='scale')return (x:number,y:number)=>multiply([x,0,0,y,0,0]);
    if(key==='rotate')return (a:number)=>multiply([Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]);
    if(key==='beginPath')return ()=>{path=null;};
    if(key==='rect')return (x:number,y:number,w:number,h:number)=>{path=box(x,y,w,h);};
    if(key==='clip')return ()=>{if(path)clip=[Math.max(clip[0],path[0]),Math.max(clip[1],path[1]),Math.min(clip[2],path[2]),Math.min(clip[3],path[3])];};
    if(key==='fillText')return (text:string,x:number,y:number)=>{
      const width=measure(text),left=x-(state.textAlign==='center'?width/2:state.textAlign==='right'?width:0),b=box(left,y-size()/2,width,size()),p=point(x,y);
      texts.push({text:String(text),...p,size:size()*Math.hypot(matrix[2],matrix[3]),visible:b[0]>=clip[0]&&b[2]<=clip[2]&&b[1]>=clip[1]&&b[3]<=clip[3],left:b[0],right:b[2]});
    };
    if(key==='fillRect')return (x:number,y:number,w:number,h:number)=>{
      if(state.globalAlpha!==1||!/^#[0-9a-f]{6}$/i.test(String(state.fillStyle)))return;
      const b=box(x,y,w,h);for(const t of texts)if(t.left>=Math.max(b[0],clip[0])&&t.right<=Math.min(b[2],clip[2])&&t.y-t.size/2>=Math.max(b[1],clip[1])&&t.y+t.size/2<=Math.min(b[3],clip[3]))t.visible=false;
    };
    if(key==='measureText')return (text:string)=>({width:measure(text)});
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    if(key==='drawImage')return (image:{src:string},...coords:number[])=>{images.push(image.src);assert.ok(coords.every(Number.isFinite));};
    return (...args:unknown[])=>{for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));};
  },set(t,k,v){t[String(k)]=v;return true;}}) as unknown as CanvasRenderingContext2D;
  return {ctx,texts,images,depth:()=>stack.length};
}
