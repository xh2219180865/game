import {CLIPS,clipPath,SOUND_ROOT} from '../src/platform/sound-bank.ts';
import { FONT_FILES } from '../src/render/typography.ts';
import { copyFile, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const WECHAT_PACKAGE_LIMIT=4*1024*1024;
export const WECHAT_TOTAL_LIMIT=30*1024*1024;

/** Preserve the same relative URLs in previews and both packaged games; optionally split WeChat subpackage art. */
export async function syncArt(destination, sources, subpackage){
  const soundRoot=subpackage?join(destination,SOUND_ROOT):destination;
  await mkdir(join(soundRoot,'assets/audio'),{recursive:true});
  for(const id of CLIPS){
    const path=clipPath(id);await copyFile(path,join(soundRoot,path));
  }
  if(subpackage)await writeFile(join(soundRoot,'game.js'),'module.exports={};\n');
  const subSet=new Set(subpackage?.paths??[]);
  const mainExpected=new Set(sources.filter(p=>!subSet.has(p)));
  for(const folder of ['assets/art','assets/props']){
    const directory=join(destination,folder);
    await mkdir(directory,{recursive:true});
    for(const entry of await readdir(directory,{withFileTypes:true})){
      if(entry.isFile()&&/\.(jpg|png)$/.test(entry.name)&&!mainExpected.has(folder+'/'+entry.name))await rm(join(directory,entry.name));
    }
  }
  for(const source of mainExpected)await copyFile(source,join(destination,source));
  await mkdir(join(destination,'assets/fonts'),{recursive:true});
  for(const source of FONT_FILES)await copyFile(source,join(destination,source));
  if(subpackage){
    const subRoot=join(destination,subpackage.root);
    const subExpected=new Set(sources.filter(p=>subSet.has(p)));
    for(const folder of ['assets/art','assets/props']){
      const directory=join(subRoot,folder);
      await mkdir(directory,{recursive:true});
      for(const entry of await readdir(directory,{withFileTypes:true})){
        if(entry.isFile()&&/\.(jpg|png)$/.test(entry.name)&&!subExpected.has(folder+'/'+entry.name))await rm(join(directory,entry.name));
      }
    }
    for(const source of subExpected)await copyFile(source,join(subRoot,source));
    await writeFile(join(subRoot,'game.js'),'module.exports={};\n');
  }
}

/** Count all emitted bytes: enforce <=4 MiB main package, <=4 MiB per subpackage, <=30 MiB total. */
export async function checkWechatPackageSize(directory,limit=WECHAT_PACKAGE_LIMIT,totalLimit=WECHAT_TOTAL_LIMIT){
  const files=[];
  async function walk(relative){
    for(const entry of await readdir(join(directory,relative),{withFileTypes:true})){
      const path=join(relative,entry.name);
      if(entry.isSymbolicLink())throw new Error(`WeChat package must not contain a symbolic link: ${path}`);
      if(entry.isDirectory())await walk(path);
      else if(entry.isFile())files.push({path,bytes:(await stat(join(directory,path))).size});
    }
  }
  await walk('');
  const mainFiles=files.filter(f=>!f.path.startsWith('subpackages/'));
  const bytes=mainFiles.reduce((sum,file)=>sum+file.bytes,0);
  const totalBytes=files.reduce((sum,file)=>sum+file.bytes,0);
  if(bytes>limit)throw new Error(`WeChat package ${bytes} bytes exceeds ${limit} bytes. Largest files: ${mainFiles.sort((a,b)=>b.bytes-a.bytes).slice(0,5).map(file=>`${file.path} (${file.bytes})`).join(', ')}`);
  if(totalBytes>totalLimit)throw new Error(`WeChat total package ${totalBytes} bytes exceeds ${totalLimit} bytes.`);
  const packs=new Map();
  for(const file of files){
    const parts=file.path.split('/');
    if(parts[0]==='subpackages')packs.set(parts[1],(packs.get(parts[1])??0)+file.bytes);
  }
  for(const [name,size] of packs)if(size>WECHAT_PACKAGE_LIMIT)throw new Error('Oversize subpackage '+name+': '+size);
  return {bytes,totalBytes,files};
}
