import { refreshCityArt } from '../render/assets.ts';

// Only bundled by the local preview servers. Never poll in a distributed game.
export async function watchCityArt():Promise<void>{
  try{
    if(!document.hidden){
      const reply=await fetch('/city-art-versions',{cache:'no-store'});
      if(reply.ok&&await refreshCityArt(await reply.json()))window.dispatchEvent(new Event('city-art-change'));
    }
  }catch{
    // A dev server restart should leave the currently displayed board intact.
  }finally{window.setTimeout(watchCityArt,1200);}
}
