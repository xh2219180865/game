import { statSync } from 'node:fs';
import { ART_SOURCES, CITY_SLOTS } from '../src/render/assets.ts';

function versions(){
  const result={};
  for(const [id,path] of Object.entries(CITY_SLOTS)){
    const file=statSync(path,{throwIfNoEntry:false});
    if(file?.isFile())result[id]=String(file.mtimeMs)+'-'+file.size;
  }
  return result;
}

// Packaged games only receive assets which exist at build time.
const stamps=versions();
const present=Object.fromEntries(Object.keys(stamps).map(id=>[id,CITY_SLOTS[id]]));
export const artPaths=[...Object.values(ART_SOURCES),...Object.values(present)];
export const artDefine={__CITY_ART__:JSON.stringify(present)};

// Preview servers allow newly added slots without ever exposing arbitrary filesystem paths.
export const previewPaths=[...Object.values(ART_SOURCES),...Object.values(CITY_SLOTS)];
export function serveCityVersions(res){
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(versions()));
}
export function previewEntry(entry){
  const urls=Object.fromEntries(Object.entries(present).map(([id,path])=>[id,path+'?v='+stamps[id]]));
  return {
    define:{__CITY_ART__:JSON.stringify(urls)},
    stdin:{contents:`import './${entry}';import {watchCityArt} from './src/platform/city-art-preview.ts';watchCityArt();`,resolveDir:process.cwd()},
  };
}
