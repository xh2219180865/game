import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];

/** Largest central non-white component excludes detached corner marks and dust. */
export function preparePlaque(input,{height=44,coreAlpha=.32,opaqueCore=false,width}={}){
  if(!Number.isInteger(height)||height<16||height>256)throw new RangeError('Height must be an integer from 16 to 256');
  if(!Number.isFinite(coreAlpha)||coreAlpha<.28||coreAlpha>.35)throw new RangeError('Core alpha must be between 0.28 and 0.35');
  const source=PNG.sync.read(input),{width:w,height:h,data}=source,n=w*h;
  if(w<32||h<16||n>16000000)throw new Error('Unsupported source dimensions');
  const labels=new Int32Array(n),queue=new Int32Array(n),components=[];
  const dark=i=>data[i*4+3]>0&&Math.min(data[i*4],data[i*4+1],data[i*4+2])<240;
  let label=0;
  for(let i=0;i<n;i++){
    if(labels[i]||!dark(i))continue;
    label++;let head=0,tail=1,minX=w,minY=h,maxX=0,maxY=0;queue[0]=i;labels[i]=label;
    while(head<tail){
      const p=queue[head++],x=p%w,y=Math.floor(p/w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      const add=q=>{if(!labels[q]&&dark(q)){labels[q]=label;queue[tail++]=q;}};
      if(x)add(p-1);if(x<w-1)add(p+1);if(y)add(p-w);if(y<h-1)add(p+w);
    }
    components.push({label,area:tail,x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1});
  }
  const main=components.filter(c=>c.area>n*.03&&c.x<w*.6&&c.x+c.width>w*.4&&c.y<h*.6&&c.y+c.height>h*.4).sort((a,b)=>b.area-a.area)[0];
  if(!main)throw new Error('No large central plaque component found');
  if(width!==undefined){
    if(!Number.isInteger(width)||width<64||width>512)throw new RangeError('Width must be an integer from 64 to 512');
    height=Math.round(main.height*width/main.width);
    if(height<16||height>512)throw new RangeError('Scaled height outside supported range');
  }
  const cx=Math.floor(main.x+main.width/2),cy=Math.floor(main.y+main.height/2);
  const gold=(x,y)=>{const i=(y*w+x)*4;return data[i]>50&&data[i]-data[i+2]>12&&data[i]>data[i+1];};
  const goldRow=y=>{let count=0,total=0;for(let x=Math.floor(cx-main.width*.2);x<=cx+main.width*.2;x++){count+=Number(gold(x,y));total++;}return count/total>.4;};
  let top=cy,bottom=cy;
  while(top>main.y&&!goldRow(top))top--;
  while(bottom<main.y+main.height-1&&!goldRow(bottom))bottom++;
  top++;bottom--;
  if(bottom-top<main.height*.3||bottom-top>main.height*.85)throw new Error('Could not locate enclosing inner gold rails');
  const rows=[];
  for(let y=top;y<=bottom;y++){
    const boundary=(direction)=>{for(let x=cx;x>main.x&&x<main.x+main.width-1;x+=direction){let count=0;for(let dy=-1;dy<=1;dy++)count+=Number(gold(x,y+dy));if(count>=2)return x-direction;}return null;};
    const left=boundary(-1),right=boundary(1);rows.push(left===null||right===null?null:{left:left+1,right:right-1});
  }
  const valid=rows.map((r,i)=>r?i:-1).filter(i=>i>=0);
  if(valid.length<rows.length*.85)throw new Error('Inner side rails are too fragmented to identify safely');
  for(let i=0;i<rows.length;i++)if(!rows[i]){
    const before=valid.findLast(v=>v<i)??valid[0],after=valid.find(v=>v>i)??valid.at(-1),t=before===after?0:(i-before)/(after-before);
    rows[i]={left:Math.round(rows[before].left*(1-t)+rows[after].left*t),right:Math.round(rows[before].right*(1-t)+rows[after].right*t)};
  }
  // Reject isolated texture specks; preserve the diagonal inner corners.
  const smooth=rows.map((r,i)=>({left:median(rows.slice(Math.max(0,i-2),i+3).map(v=>v.left)),right:median(rows.slice(Math.max(0,i-2),i+3).map(v=>v.right))}));
  if(smooth.some(r=>r.right-r.left<main.width*.5))throw new Error('Stone texture mistaken for inner frame; inspect the source');
  const outW=width??Math.round(main.width*height/main.height),sx=main.width/outW,sy=main.height/height;
  if(outW<3)throw new Error('Plaque must be wider than its end caps');
  // Distance inside the silhouette gives a subpixel (~0.8 output px) edge feather.
  const distance=new Uint16Array(n);distance.fill(65535);let head=0,tail=0;
  for(let y=main.y;y<main.y+main.height;y++)for(let x=main.x;x<main.x+main.width;x++){
    const p=y*w+x;if(labels[p]!==main.label)continue;
    if(x===0||x===w-1||y===0||y===h-1||labels[p-1]!==main.label||labels[p+1]!==main.label||labels[p-w]!==main.label||labels[p+w]!==main.label){distance[p]=0;queue[tail++]=p;}
  }
  while(head<tail){const p=queue[head++],d=distance[p]+1;if(d>Math.max(sx,sy))continue;for(const q of [p-1,p+1,p-w,p+w])if(q>=0&&q<n&&labels[q]===main.label&&distance[q]>d){distance[q]=d;queue[tail++]=q;}}
  const pixels=new Float32Array(main.width*main.height*4);
  for(let y=0;y<main.height;y++)for(let x=0;x<main.width;x++){
    const ax=main.x+x,ay=main.y+y,p=ay*w+ax,i=p*4,j=(y*main.width+x)*4;if(labels[p]!==main.label)continue;
    let r=data[i],g=data[i+1],b=data[i+2],alpha=data[i+3]/255;
    if(distance[p]<=1){const coverage=clamp((255-Math.min(r,g,b))/80);if(coverage>0){r=clamp((r-255*(1-coverage))/coverage,0,255);g=clamp((g-255*(1-coverage))/coverage,0,255);b=clamp((b-255*(1-coverage))/coverage,0,255);}alpha*=coverage;}
    alpha*=clamp((distance[p]+.5)/(.8*Math.max(sx,sy)));
    const row=smooth[ay-top];
    if(!opaqueCore&&row&&ax>=row.left&&ax<=row.right){const gray=.2126*r+.7152*g+.0722*b;r=g=b=gray;alpha*=coreAlpha;}
    pixels[j]=r*alpha;pixels[j+1]=g*alpha;pixels[j+2]=b*alpha;pixels[j+3]=alpha;
  }
  // Area resampling in premultiplied alpha avoids white/black fringes on small exports.
  const output=new PNG({width:outW,height});
  for(let y=0;y<height;y++)for(let x=0;x<outW;x++){
    const x0=x*sx,x1=(x+1)*sx,y0=y*sy,y1=(y+1)*sy,sum=[0,0,0,0];
    for(let iy=Math.floor(y0);iy<Math.ceil(y1)&&iy<main.height;iy++)for(let ix=Math.floor(x0);ix<Math.ceil(x1)&&ix<main.width;ix++){
      const weight=(Math.min(x1,ix+1)-Math.max(x0,ix))*(Math.min(y1,iy+1)-Math.max(y0,iy)),i=(iy*main.width+ix)*4;
      for(let c=0;c<4;c++)sum[c]+=pixels[i+c]*weight;
    }
    const i=(y*outW+x)*4;output.data[i+3]=Math.round(255*sum[3]/(sx*sy));
    if(output.data[i+3])for(let c=0;c<3;c++)output.data[i+c]=Math.round(sum[c]/sum[3]);
  }
  const left=Math.ceil((Math.max(...smooth.map(r=>r.left))-main.x)/sx),right=Math.ceil((main.x+main.width-1-Math.min(...smooth.map(r=>r.right)))/sx);
  const insets={left:left+1,right:right+1,top:Math.ceil((top-main.y)/sy)+1,bottom:Math.ceil((main.y+main.height-1-bottom)/sy)+1};
  if(left+right>=outW||insets.top+insets.bottom>=height)throw new Error('No safe stretching/content region');
  // The default zlib strategy compresses both UI frames better than pngjs's RLE.
  const png=PNG.sync.write(output,{colorType:6,filterType:-1,deflateLevel:9,deflateStrategy:0});
  return {png,metadata:{source:{width:w,height:h},crop:{x:main.x,y:main.y,width:main.width,height:main.height},width:outW,height,bytes:png.length,coreAlpha:opaqueCore?1:coreAlpha,slices:{left:left+1,right:right+1,center:outW-left-right-2},insets,excludedComponents:components.length-1}};
}

async function main(){
  const [input='raw_assets/plaque_raw.png',output='assets/art/plaque-frame.png',height='44']=process.argv.slice(2);
  if(resolve(input)===resolve(output))throw new Error('Input must not be overwritten');
  const result=preparePlaque(await readFile(input),{height:Number(height)});
  await mkdir(dirname(output),{recursive:true});await writeFile(output,result.png);
  const metadataPath=output.replace(/\.png$/i,'')+'.json';await writeFile(metadataPath,JSON.stringify(result.metadata,null,2)+'\n');
  console.log(JSON.stringify({output,metadataPath,...result.metadata},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
