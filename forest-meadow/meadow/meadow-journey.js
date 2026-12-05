import * as THREE from 'three';
import {routeMetrics,routePoint,projectRoute,explorePath} from './meadow-route.mjs';
export function loadJourneyAssets(){
 return Promise.all([
  fetch('./assets/meadow-route.json').then(response=>{
   if(!response.ok)throw Error('草甸步道载入失败');
   return response.json();
  }),
  new THREE.TextureLoader().loadAsync('./assets/rock-goat.png'),
 ]);
}
export function createJourney(scene,{root,assets:[data,tex],setFrame,surface,shadowMaterial,canvas,status,marker,onApproach,onExit}){
 const points=data.points,s=routeMetrics(points),boardEnd=s[data.boardEnd],end=s.at(-1),spacing=3.4,exit=points.at(-1);
 tex.colorSpace=THREE.SRGBColorSpace;tex.repeat.set(.1,1);tex.minFilter=tex.magFilter=THREE.LinearFilter;
 const goat=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:new THREE.Color().setScalar(.55),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false}));goat.center.set(.5,0);goat.scale.set(2.5,2.34375,1);scene.add(goat);
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.1),shadowMaterial.clone());shadow.rotation.x=-Math.PI/2;scene.add(shadow);
 const startAt=new URLSearchParams(location.search).get('spot')==='exit-approach'?end-11:0;
 let trail=[routePoint(points,s,startAt)],travel,distance=spacing,goal=spacing,progress=startAt+spacing,clock=0,hint=null,hintAt=-1,placedAt=-1;const right=new THREE.Vector3();
 for(let d=.2;d<spacing;d+=.2)trail.push(routePoint(points,s,startAt+d));trail.push(routePoint(points,s,startAt+spacing));travel=routeMetrics(trail);
 const moving=()=>Math.abs(goal-distance)>.001;
 const phase=()=>progress<boardEnd-1?'boardwalk':progress<end-12?'explore':Math.hypot(position()[0]-exit[0],position()[2]-exit[2])>.08?'finish':'ended';
 const position=()=>routePoint(trail,travel,distance);
 function setGoal(d){goal=Math.max(spacing,Math.min(travel.at(-1),d));hintAt=-1;status.textContent=goal<distance?'两只岩画羊正沿原路返回…':'大羊在前面领路，小羊跟着走…';}
 function append(path){if(distance<travel.at(-1)-.01){const point=position();trail=trail.filter((_,i)=>travel[i]<distance);trail.push(point);}for(const p of path)if(Math.hypot(p[0]-trail.at(-1)[0],p[2]-trail.at(-1)[2])>.01)trail.push(p);travel=routeMetrics(trail);setGoal(travel.at(-1));}
 function choose(p){if(moving())return;const history=projectRoute(trail,travel,p.x,p.z),pr=projectRoute(points,s,p.x,p.z);
  if(history.distance<2.5&&history.s<distance-.7){setGoal(history.s);return;}
  if(pr.s<progress-.7){status.textContent='点击已经走过的路线，或点“往回走”返回';return;}
  if(history.distance<.8&&history.s>distance+.7){setGoal(history.s);return;}
  if(pr.s>=boardEnd-1&&phase()!=='boardwalk'){
   if(pr.distance>7){status.textContent='请选择附近的草地';return;}const exits=pr.s>=end-.5&&Math.hypot(p.x-exit[0],p.z-exit[2])<=2;
   const path=explorePath(data,position(),exits?exit:[p.x,p.y,p.z],0,false);if(!path||(!path.length&&!exits)){status.textContent='这里不适合通行，换一块草地吧';return;}append(exits?[...path,exit]:path);
  }else{if(pr.distance>2.5){status.textContent='先沿粉色栈道走，到草地后再探索';return;}const to=Math.min(end,pr.s,progress+16),path=[];for(let d=progress+.25;d<to;d+=.25)path.push(routePoint(points,s,d));path.push(routePoint(points,s,to));append(path);}
 }
 function updateHint(){hint=null;if(phase()==='ended')return;for(const ahead of [10,7,4,2]){const q=routePoint(points,s,Math.min(end,progress+ahead));if(phase()==='boardwalk'||explorePath(data,position(),q,0,false)?.length){hint=q;break;}}}
 function tick(dt,rotation){const old=root.position.clone(),before=goat.position.clone(),walking=moving();distance+=Math.sign(goal-distance)*Math.min(Math.abs(goal-distance),3*dt);
  if(distance!==placedAt){
   placedAt=distance;
   const lead=position(),rear=routePoint(trail,travel,Math.max(0,distance-spacing));
   progress=projectRoute(points,s,lead[0],lead[2]).s;
   goat.position.fromArray(lead);goat.position.y=(surface(lead[0],lead[2])?.y??lead[1])+.08;if(progress<boardEnd)goat.position.y=Math.max(goat.position.y,lead[1]+.08);
   root.position.fromArray(rear);root.position.y=(surface(rear[0],rear[2])?.y??rear[1])+.08;if(projectRoute(points,s,rear[0],rear[2]).s<boardEnd)root.position.y=Math.max(root.position.y,rear[1]+.08);
  }
  right.set(1,0,0).applyQuaternion(rotation);clock+=dt;if(walking){const face=goat.position.clone().sub(before).dot(right)>0;tex.repeat.x=face?-.1:.1;tex.offset.x=(Math.floor(clock/.08)%10+(face?1:0))*.1;}else tex.offset.x=tex.repeat.x<0?.1:0;setFrame(root.position.distanceTo(old)>.001,root.position.clone().sub(old).dot(right)>0,clock);shadow.position.copy(goat.position);shadow.position.y+=.025;
  canvas.dataset.journeyPhase=phase();canvas.dataset.routeProgress=progress.toFixed(2);canvas.dataset.rockGoatPosition=goat.position.toArray().join(',');document.querySelector('#continue').disabled=moving()||phase()==='ended';document.querySelector('#back').disabled=moving()||distance<=spacing+.1;
  if(!moving()){if(hintAt!==progress){updateHint();hintAt=progress;}marker.visible=!!hint;if(hint){marker.position.fromArray(hint);marker.position.y=Math.max(hint[1],surface(hint[0],hint[2])?.y??hint[1])+.22;canvas.dataset.nextClickPosition=marker.position.toArray().join(',');}else canvas.dataset.nextClickPosition='';if(walking||status.textContent.includes('载入'))status.textContent=phase()==='ended'?'穿过树林，走向冰川羊背石…':'点击光圈继续探索 · 也可以往回走';}else marker.visible=false;
  if(progress>=end-30)onApproach();
  if(!moving()&&phase()==='ended')onExit();
 }
 tick(0,new THREE.Quaternion());return {tick,choose,back:()=>{if(!moving())setGoal(distance-10);},followHint:()=>{if(hint)choose(new THREE.Vector3().fromArray(hint));},start:root.position.clone()};
}
