import {createSceneSession} from './scene-session.js?v=full-route-20261205';
import {scenes} from './scene-catalog.js?v=full-route-20261205';
import {grassUrl} from './scene-stream.js?v=full-route-20261205';

export function mountScene(id,start){
 if(parent===window){const target=new URL('./journey.html',import.meta.url);target.searchParams.set('scene',id);const spot=new URLSearchParams(location.search).get('spot');if(spot)target.searchParams.set('spot',spot);location.replace(target);return;}
 // The host keeps the previous scene/poster visible until the canvas is ready.
 const loading=document.querySelector('#loading');if(loading)loading.style.display='none';
 const session=createSceneSession(id);let started=false;
 const send=type=>parent.postMessage({journey:true,type,id},location.origin);
 async function prepare(){if(started)return;started=true;try{await start();}catch(error){console.error(error);session.error(error);}}
 addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||!event.data?.journey)return;switch(event.data.type){case 'prepare':prepare();break;case 'activate':session.activate();break;case 'pause':session.pause();break;case 'dispose':session.dispose();break;}});
 addEventListener('pagehide',()=>session.dispose(),{once:true});
 send('mounted');
 // Fetch only entry chunks. No renderer, model parsing or distant content yet.
 (async()=>{
  if(scenes[id].entryAssets){await Promise.all(scenes[id].entryAssets.map(url=>session.bytes(url)));return;}
  const manifest=await session.manifest();for(const chunk of manifest.entry){if(session.disposed)return;await session.bytes(new URL((typeof DecompressionStream!=='undefined'?chunk.gzip:null)??chunk.url??chunk.bin,scenes[id].manifest));}if(scenes[id].grass)await session.bytes(grassUrl(id));send('prefetched');})().catch(error=>{if(!session.disposed)session.error(error);});
}
