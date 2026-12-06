import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { preparePlaque } from './prepare-plaque.mjs';

/** Same silhouette cleanup as the plaque; preserve the original opaque stone pixels. */
export function preparePanel(input,{width=400}={}){
  const result=preparePlaque(input,{width,opaqueCore:true});
  // This frame has square corner fittings. The widest inner rail/corner clearance
  // determines both axes, keeping the complete rivet plates out of stretched edges.
  const cap=Math.max(...Object.values(result.metadata.insets))+2;
  if(cap*2>=Math.min(result.metadata.width,result.metadata.height))throw new Error('No safe nine-slice centre');
  const insets={top:cap,right:cap,bottom:cap,left:cap};
  return {png:result.png,metadata:{...result.metadata,slices:insets,insets}};
}
async function main(){
  const [input='raw_assets/panel_raw.png',output='assets/art/panel-frame.png',width='400']=process.argv.slice(2);
  if(resolve(input)===resolve(output))throw new Error('Input must not be overwritten');
  const result=preparePanel(await readFile(input),{width:Number(width)});
  await mkdir(dirname(output),{recursive:true});await writeFile(output,result.png);
  await writeFile(output.replace(/\.png$/i,'')+'.json',JSON.stringify(result.metadata,null,2)+'\n');
  console.log(JSON.stringify({output,...result.metadata},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
