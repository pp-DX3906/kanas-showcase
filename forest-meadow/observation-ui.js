import * as THREE from 'three';
export function observationUI(actors,{getCamera,canvas,onInspect,onClose,story}){
 const layer=document.querySelector('#observations'),card=document.querySelector('#observation-card'),view=document.querySelector('#observe-view'),closeup=document.querySelector('#closeup');
 let current=null,lastActor=null,timer;
 function hide(){clearTimeout(timer);if(current)current.button.setAttribute('aria-expanded','false');current=null;card.hidden=true;canvas.dataset.hoveredObject='';}
 function show(actor){if(closeup.open||canvas.dataset.guidePhase==='entering')return;clearTimeout(timer);if(current&&current!==actor)current.button.setAttribute('aria-expanded','false');current=actor;actor.button.setAttribute('aria-expanded','true');card.hidden=false;canvas.dataset.hoveredObject=actor.station.id;placeCard();}
 function later(){clearTimeout(timer);timer=setTimeout(hide,180);}
 function inspect(actor){hide();lastActor=actor;const live=onInspect(actor);closeup.dataset.live=String(live);document.body.classList.toggle('in-closeup',live);document.querySelector('#closeup-title').textContent=live?actor.station.label:'走近看看';document.querySelector('#closeup-copy').textContent=live?'……':'这里的近景即将开放。';closeup.dataset.object=actor.station.id;canvas.dataset.inspectedObject=actor.station.id;closeup.showModal();story.inspect(actor);}
 function placeCard(){if(!current)return;const r=current.button.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;card.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left+r.width/2-w/2))+'px';card.style.top=Math.max(10,r.top>h+16?r.top-h-8:Math.min(innerHeight-h-10,r.bottom+8))+'px';}
 for(const actor of actors){
  const button=document.createElement('button');button.className='observation-hit';button.type='button';button.setAttribute('aria-label','观察'+actor.station.label);button.setAttribute('aria-controls','observation-card');button.setAttribute('aria-expanded','false');button.dataset.object=actor.station.id;
  button.addEventListener('pointerenter',()=>show(actor));button.addEventListener('pointerleave',later);button.addEventListener('focus',()=>show(actor));button.addEventListener('blur',e=>{if(!card.contains(e.relatedTarget))later();});button.addEventListener('click',()=>inspect(actor));layer.append(button);actor.button=button;
 }
 card.addEventListener('pointerenter',()=>clearTimeout(timer));card.addEventListener('pointerleave',later);card.addEventListener('focusin',()=>clearTimeout(timer));card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget))later();});
 view.onclick=()=>{if(current)inspect(current);};document.querySelector('#closeup-back').onclick=()=>closeup.close();document.querySelector('#closeup-dismiss').onclick=()=>closeup.close();closeup.addEventListener('close',()=>{onClose();story.close();document.body.classList.remove('in-closeup');canvas.dataset.inspectedObject='';lastActor?.button.focus({preventScroll:true});});
 canvas.addEventListener('pointerdown',hide);document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 const point=new THREE.Vector3();
 return()=>{
  if(closeup.open)return;
  const camera=getCamera();
  for(const actor of actors){
   let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;let inFront=false;
   for(const corner of actor.corners){point.copy(corner).project(camera);inFront||=point.z>-1&&point.z<1;const x=(point.x+1)*innerWidth/2,y=(1-point.y)*innerHeight/2;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
   const visible=inFront&&maxX>0&&minX<innerWidth&&maxY>0&&minY<innerHeight;
   actor.button.hidden=!visible||story.collected(actor);if(!visible){if(current===actor)hide();continue;}
   const w=Math.max(32,maxX-minX+12),h=Math.max(32,maxY-minY+12);actor.button.style.left=((minX+maxX-w)/2)+'px';actor.button.style.top=((minY+maxY-h)/2)+'px';actor.button.style.width=w+'px';actor.button.style.height=h+'px';
  }
  placeCard();
 };
}
