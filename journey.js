import {scenes,homeUrl,transitionAssets} from './scene-catalog.js?v=entry-fast-20261206';
import {beginTreeWipe} from './scene-transition.js?v=observation-exit-20261205';

const container=document.querySelector('#scenes'),poster=document.querySelector('#entry-poster'),loading=document.querySelector('#journey-loading');document.querySelector('#home').href=homeUrl;
const params=new URLSearchParams(location.search),initial=Object.hasOwn(scenes,params.get('scene'))?params.get('scene'):'lake';
let current=null,pending=null,transitioning=false,leadWipe=null,transitionAssetsWarmed=false;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function tell(frame,type){frame.element.contentWindow.postMessage({journey:true,type},location.origin);}
function makeFrame(id,spot){
 const element=document.createElement('iframe');element.className='scene-frame pending';element.title=scenes[id].title+'场景';element.inert=true;
 const url=new URL(scenes[id].url);url.searchParams.set('embedded','1');url.searchParams.set('v','entry-fast-20261206');if(spot)url.searchParams.set('spot',spot);
 const frame={id,element,mounted:deferred(),ready:deferred(),live:deferred(),disposed:deferred(),failed:deferred()};element._frame=frame;element.src=url;container.append(element);return frame;
}
function updateAddress(frame){const url=new URL('./journey.html',import.meta.url);url.searchParams.set('scene',frame.id);const spot=params.get('spot');if(frame===current&&spot&&frame.id===initial)url.searchParams.set('spot',spot);history.replaceState({scene:frame.id},'',url);document.title=scenes[frame.id].title+' · 喀纳斯漫游';document.body.dataset.scene=frame.id;}
async function waitForFrame(frame,promise,ms){
 let timer;
 try{
  await Promise.race([promise,frame.failed.promise.then(error=>{throw error;}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(frame.id+' 未能完成画面准备')),ms);})]);
 }finally{clearTimeout(timer);}
}
function prepare(frame){
 frame.preparing??=waitForFrame(frame,(async()=>{await frame.mounted.promise;if(!frame.element.contentWindow)return;tell(frame,'prepare');await frame.ready.promise;})(),30000);
 return frame.preparing;
}
async function activate(frame){
 frame.element.classList.remove('pending');tell(frame,'activate');await waitForFrame(frame,frame.live.promise,8000);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 frame.element.inert=false;poster.hidden=true;loading.hidden=true;updateAddress(frame);
}
async function release(frame){tell(frame,'dispose');let timeout;await Promise.race([frame.disposed.promise,new Promise(resolve=>{timeout=setTimeout(resolve,250);})]);clearTimeout(timeout);frame.element.remove();}
function prefetch(id){if(!id||transitioning||pending||id!==scenes[current?.id]?.next)return;const frame=pending=makeFrame(id);if(!scenes[id].entryAssets)prepare(frame).catch(error=>{if(pending!==frame)return;pending=null;release(frame);console.error(error);});
 const images=[scenes[id].poster];
 if(!transitionAssetsWarmed){transitionAssetsWarmed=true;images.push(...Object.values(transitionAssets));}
 for(const src of images){const image=new Image();image.src=src;image.decode().catch(()=>{});}
}
function beginLead(id){
 if(!leadWipe)leadWipe=beginTreeWipe(scenes[id].poster,scenes[current.id].exitDirection);
 return leadWipe;
}
function cancelLead(){
 const wipe=leadWipe;
 leadWipe=null;
 wipe?.then(animation=>animation.remove()).catch(console.error);
}
export async function transition(id){
 if(transitioning||id!==scenes[current?.id]?.next)return;transitioning=true;
 const old=current,next=pending??makeFrame(id);pending=null;
 old.element.inert=true;loading.hidden=true;
 try{
  tell(old,'pause');
  const [wipe]=await Promise.all([beginLead(id),prepare(next)]);
  await wipe.finish();
  await activate(next);
  current=next;wipe.remove();leadWipe=null;
  await release(old);
 }catch(error){
  cancelLead();await release(next);
  console.error(error);loading.textContent='下一段暂时未能打开 ';
  const retry=document.createElement('button');retry.type='button';retry.textContent='重试转场';retry.onclick=()=>transition(id);loading.append(retry);loading.hidden=false;
 }finally{transitioning=false;}
}
addEventListener('message',event=>{
 if(event.origin!==location.origin||!event.data?.journey)return;const frame=[current,pending,...[...container.children].map(element=>element._frame)].filter(Boolean).find(item=>item.element.contentWindow===event.source);
 if(!frame||frame.id!==event.data.id)return;
 switch(event.data.type){case 'mounted':frame.mounted.resolve();break;case 'ready':frame.ready.resolve();break;case 'live':frame.live.resolve();break;case 'disposed':document.body.dataset.disposedScenes=String(Number(document.body.dataset.disposedScenes??0)+1);frame.disposed.resolve();break;case 'prefetch':if(frame===current)prefetch(event.data.next);break;case 'transition-lead':if(frame===current&&!transitioning&&event.data.next===scenes[current.id].next){prefetch(event.data.next);beginLead(event.data.next).catch(console.error);}break;
 case 'transition-reset':if(frame===current&&!transitioning)cancelLead();break;
 case 'next':if(frame===current)transition(event.data.next);break;case 'error':frame.failed.resolve(Error(event.data.message||frame.id+' 载入失败'));break;}
});
poster.src=scenes[initial].poster;poster.decode().catch(()=>{});
current=makeFrame(initial,params.get('spot'));current.element._frame=current;
prepare(current).then(()=>activate(current)).catch(error=>{console.error(error);loading.textContent='场景暂时未能打开，请刷新重试';loading.hidden=false;});
addEventListener('pagehide',()=>{for(const frame of [current,pending])if(frame)tell(frame,'dispose');},{once:true});
