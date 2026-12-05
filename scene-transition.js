import {transitionAssets} from './scene-catalog.js?v=full-route-20261205';
export const transitionDuration=6600;
export function wipeFrames() {
 const crossing=[{transform:'translateX(calc(100vw + 90vmax))',offset:0},{transform:'translateX(-140vmax)',offset:1}];
 return {
  window:crossing,
  content:[{transform:'translateX(calc(-100vw - 90vmax))',offset:0},{transform:'translateX(140vmax)',offset:1}],
  leaves:[{transform:'translateX(calc(100vw + 120vmax))',offset:0},{transform:'translateX(-210vmax)',offset:1}],
  tree:crossing
 };
}

export async function beginTreeWipe(poster,direction='left-to-right'){
 const cover=document.createElement('div');cover.className='forest-exit';cover.dataset.phase='approaching';cover.dataset.direction=direction;
 const viewport=document.createElement('div'),content=document.createElement('div'),foliage=document.createElement('div'),leaves=document.createElement('div');
 viewport.className='forest-exit-window';content.className='forest-exit-content';foliage.className='forest-exit-foliage';leaves.className='forest-exit-leaves';
 const images=[];const still=new Image();still.className='forest-exit-still';still.src=poster;still.alt='';content.append(still);images.push(still);viewport.append(content);cover.append(viewport,foliage,leaves);
 for(const name of ['back-left','back-mid','back-right','main','front-left','front-right','trailing']){const image=new Image();image.alt='';image.className='forest-exit-tree '+name;image.src=transitionAssets.tree;foliage.append(image);images.push(image);}
 for(const name of ['near-top','near-bottom','near-side','near-crown']){const image=new Image();image.alt='';image.className=name;image.src=transitionAssets.leaves;leaves.append(image);images.push(image);}
 const stillReady=still.decode();stillReady.catch(()=>{});
 await Promise.all(images.slice(1).map(image=>image.decode()));document.body.append(cover);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const frames=wipeFrames();
 const seam=90*Math.max(innerWidth,innerHeight)/(100*innerWidth+230*Math.max(innerWidth,innerHeight));
 const seamFrames={
  window:{transform:'translateX(100vw)'},
  content:{transform:'translateX(-100vw)'},
  tree:{transform:'translateX(100vw)'},
  leaves:{transform:`translateX(calc(100vw + ${120-330*seam}vmax))`}
 };
 const layers={window:viewport,content,tree:foliage,leaves};
 let running=[],cancelled=false;
 function play(lead){
  const previous=running;
  running=Object.entries(layers).map(([name,element])=>{
   const [start,end]=frames[name];
   const keys=lead?[start,seamFrames[name]]:[seamFrames[name],end];
   return element.animate(keys,{duration:transitionDuration*(lead?seam:1-seam),easing:'linear',fill:'both'});
  });
  for(const animation of previous)animation.cancel();
  return Promise.all(running.map(animation=>animation.finished.catch(error=>{
   if(!cancelled&&error.name!=='AbortError')throw error;
  })));
 }
 const entered=play(true);
 function remove(){cancelled=true;for(const animation of running)animation.cancel();cover.remove();}
 return {
  remove,
  async finish(){
   await entered;await stillReady;
   if(cancelled)return;
   cover.dataset.phase='sweeping';
   document.body.dataset.treeWipes=String(Number(document.body.dataset.treeWipes??0)+1);
   await play(false);
  }
 };
}

export async function treeWipe(poster){
 const wipe=await beginTreeWipe(poster);
 await wipe.finish();
 return wipe.remove;
}
