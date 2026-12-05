import {observationCopy,squirrelLines} from './observation-copy.mjs?v=copy-20261104';
import * as THREE from 'three';
import {newStory,advanceStory,handContains} from './squirrel-story-state.mjs?v=copy-20261104';
export function createSquirrelStory(actors,{getCamera,canvas,onFriend}){
 const pine=actors.find(a=>a.station.id==='pinecone'),squirrel=actors.find(a=>a.station.id==='squirrel'),held=squirrel.model.getObjectByName('Held_pinecone');
 const dialog=document.querySelector('#closeup'),copy=document.querySelector('#closeup-copy'),actions=document.createElement('div');actions.className='story-actions';document.querySelector('.closeup-options').prepend(actions);
 let state=newStory(),introduced=false,lineIndex=0,showInfo=false;
 const bag=document.createElement('button');bag.className='pinecone-bag';bag.type='button';bag.setAttribute('aria-label','随身松果');bag.title='随身松果 · 可以拖给松鼠';bag.innerHTML='<img alt="捡到的松果" draggable="false">';document.body.append(bag);
 const target=document.createElement('button');target.className='squirrel-hand';target.type='button';target.setAttribute('aria-label','把松果交给松鼠');target.innerHTML='<span>拖到手中</span>';target.hidden=true;dialog.append(target);
 const notice=document.createElement('p');notice.className='story-notice';notice.setAttribute('role','status');document.body.append(notice);
 // Render the inventory icon from the same model, preserving the original pinecone shape.
 const iconRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true});iconRenderer.setSize(112,112);iconRenderer.outputColorSpace=THREE.SRGBColorSpace;iconRenderer.setClearColor(0,0);const iconScene=new THREE.Scene(),icon=pine.model.clone(true);icon.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(icon),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());icon.position.sub(center);const pivot=new THREE.Group();pivot.add(icon);pivot.scale.setScalar(1.4/Math.max(size.x,size.y,size.z));iconScene.add(pivot);const iconCamera=new THREE.OrthographicCamera(-1,1,1,-1,.01,20);iconCamera.position.set(1,.4,4);iconCamera.lookAt(0,0,0);iconRenderer.render(iconScene,iconCamera);bag.querySelector('img').src=iconRenderer.domElement.toDataURL();iconRenderer.dispose();
 let selected=null,drag=null,hand={x:0,y:0,radius:55},noticeTimer,skipClick=false,coneSelected=false;
 function sync(){pine.group.visible=state.cone==='ground';pine.button&&(pine.button.hidden=state.cone!=='ground');bag.hidden=state.cone!=='bag';document.body.classList.toggle('has-pinecone',state.cone==='bag');squirrel.mixer.timeScale=state.cone==='given'?1:0;if(held)held.visible=state.cone==='given';canvas.dataset.coneInventory=state.cone;canvas.dataset.squirrelStory=state.step;canvas.dataset.squirrelCone=state.cone==='given'?'held':'hidden';canvas.dataset.squirrelAnimation=state.cone==='given'?'sniffing':'still';}
 function say(text){clearTimeout(noticeTimer);notice.textContent=text;notice.hidden=false;noticeTimer=setTimeout(()=>notice.hidden=true,3500);}
 function act(event){const next=advanceStory(state,event);if(next===state)return;state=next;lineIndex=0;if(event==='give'){squirrel.mixer.setTime(0);clearTimeout(noticeTimer);notice.hidden=true;}sync();render();}
 function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.className='primary';b.onclick=fn;actions.append(b);return b;}
 function sequence(lines,done){copy.textContent=lines[lineIndex];if(lineIndex<lines.length-1)button('继续',()=>{lineIndex++;render();});else done();}
 function render(){actions.replaceChildren();target.hidden=true;if(!selected)return;
  const id=selected.station.id,entry=observationCopy[id];
  if(entry){copy.textContent=showInfo?entry.info:entry.lines[lineIndex];if(!showInfo)button(lineIndex<entry.lines.length-1?'继续':'了解更多',()=>{if(lineIndex<entry.lines.length-1)lineIndex++;else showInfo=true;render();});return;}
  if(id==='pinecone'){
   copy.textContent=state.cone==='ground'?'草丛里躺着一枚松果。把它带上，也许会遇到喜欢它的朋友。':'松果已经收进你的随身物品里了。';
   if(state.cone==='ground')button('捡起松果',()=>{act('pickup');dialog.close();say('捡到松果了，已放在左下方。');});return;
  }
  if(id!=='squirrel')return;
  if(state.step==='intro')sequence(squirrelLines.intro,()=>{button('我来帮你！',()=>act('accept'));button('稍后再说',()=>dialog.close());});
  if(state.step==='accepted')sequence(squirrelLines.accepted,()=>button(state.cone==='bag'?'拿出松果':'去找松果',()=>{const hasCone=state.cone==='bag';act('next');if(!hasCone)dialog.close();}));
  if(state.step==='search')sequence(squirrelLines.search,()=>button('我再去找找',()=>dialog.close()));
  if(state.step==='found')sequence(squirrelLines.found,()=>button('拖动松果，交给松鼠',()=>act('agree')));
  if(state.step==='drag'){copy.textContent='「是我的松果！你找到啦！」';const help=document.createElement('p');help.textContent='拖动左下角的松果到松鼠手中，或点选松果后点击手部。';actions.append(help);target.hidden=false;}
  if(state.step==='sniff')sequence(squirrelLines.sniff,()=>{const next=button(state.sniffSeconds>=3.5?'继续':'松鼠正在嗅闻……',()=>act('next'));next.disabled=state.sniffSeconds<3.5;});
  if(state.step==='friend')sequence(squirrelLines.friend,()=>button('去见新朋友',()=>{act('next');dialog.close();}));
  if(state.step==='waiting'){copy.textContent='「你看，它来了！」';button('去见新朋友',()=>dialog.close());}
 }
 function resetDrag(){if(drag&&bag.hasPointerCapture(drag.id))bag.releasePointerCapture(drag.id);drag=null;bag.style.transform='';bag.classList.remove('dragging');target.classList.remove('ready');}
 function give(){if(selected?.station.id!=='squirrel'||!dialog.open||state.step!=='drag')return;resetDrag();act('give');}
 bag.addEventListener('pointerdown',e=>{if(state.step!=='drag'||selected?.station.id!=='squirrel'||!dialog.open)return;e.preventDefault();skipClick=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY};bag.setPointerCapture(e.pointerId);bag.classList.add('dragging');});
 bag.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)skipClick=true;bag.style.transform=`translate(${e.clientX-drag.x}px,${e.clientY-drag.y}px)`;target.classList.toggle('ready',handContains(e.clientX,e.clientY,hand));});
 bag.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const hit=handContains(e.clientX,e.clientY,hand);resetDrag();if(hit)give();else say('把松果拖到松鼠手边，再松开。');});
 bag.addEventListener('pointercancel',resetDrag);bag.addEventListener('click',()=>{if(skipClick){skipClick=false;return;}if(state.cone!=='bag')return;if(state.step==='drag'&&selected?.station.id==='squirrel'){coneSelected=true;bag.setAttribute('aria-pressed','true');target.focus();say('已选中松果，点击松鼠手边即可交给它。');}else say('这枚松果可以送给林间的松鼠。');});target.onclick=()=>{if(coneSelected)give();else say('先点选左下角的松果，或把它拖到这里。');};
 sync();notice.hidden=true;
 return {
  inspect(actor){selected=actor;lineIndex=0;showInfo=false;dialog.append(bag,notice);render();},
  close(){resetDrag();coneSelected=false;bag.setAttribute('aria-pressed','false');selected=null;target.hidden=true;actions.replaceChildren();document.body.append(bag,notice);sync();if(state.step==='waiting'&&!introduced){introduced=true;onFriend();}},
  collected(actor){return actor===pine&&state.cone!=='ground';},
  update(dt){sync();if(dialog.open&&selected===squirrel&&state.step==='sniff'&&state.sniffSeconds<3.5){state.sniffSeconds=Math.min(3.5,state.sniffSeconds+dt);if(state.sniffSeconds===3.5){render();}}
   if(target.hidden)return;const p=new THREE.Box3().setFromObject(held??squirrel.model,true).getCenter(new THREE.Vector3()).project(getCamera());hand={x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2,radius:55};target.style.left=hand.x+'px';target.style.top=hand.y+'px';
  }
 };
}
