import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {faceViewer} from './camera-safety.mjs';
import {meadowActors,validWander,hasHerdSpace} from './meadow-layout.mjs?v=three-quarter-20261111';
import {createLivestockAnimation} from './livestock-animation.js';
import {chooseCow,randomDestination} from './herd-motion.mjs';
export async function addWildlife(scene,{camera,surface,clear=()=>true,canvas}){
 const actors=[],observations=[];
 const clearFor=(actor,x,z)=>clear(x,z,actor.id.startsWith('cow')?Math.max(1.8,actor.height*1.25):1.2)&&meadowActors.filter(p=>p.id==='conifer'&&p!==actor).every(p=>Math.hypot(p.x-x,p.z-z)>(actor.id.startsWith('cow')?2.8:1.6))&&(!actor.radius||actor.pen||hasHerdSpace(x,z,actors.filter(a=>a.radius&&!a.pen&&a!==actor).map(a=>[a.group.position.x,a.group.position.z])));
 const ids=[...new Set(meadowActors.map(a=>a.id))],assets=new Map(await Promise.all(ids.map(async id=>{const file=id==='sheep'?'goat-gait':id.startsWith('cow')?id+'-gait':id+'-animated';return [id,await new GLTFLoader().loadAsync('./assets/wildlife/'+file+'.glb?v=forward-20261110')];})));let cowIndex=0;
 for(const spec of meadowActors){
  const isCow=spec.id.startsWith('cow'),asset=assets.get(spec.id),model=asset.scene.clone(true),group=new THREE.Group();group.add(model);scene.add(group);const mixer=new THREE.AnimationMixer(model);for(const clip of asset.animations)mixer.clipAction(clip).play();mixer.setTime(0);group.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model,true),scale=spec.height/Math.max(.001,box.max.y-box.min.y),bottom=box.min.y;group.scale.setScalar(scale);
  const valid=(x,z)=>spec.radius?validWander(spec,x,z,surface,(px,pz)=>clearFor(spec,px,pz)):Number.isFinite(surface(x,z))&&clearFor(spec,x,z);let x=spec.x,z=spec.z;
  if(spec.scatter){for(let attempt=0;attempt<20;attempt++){const angle=Math.random()*Math.PI*2,r=Math.random()*spec.scatter,px=spec.x+Math.cos(angle)*r,pz=spec.z+Math.sin(angle)*r;if(valid(px,pz)){x=px;z=pz;break;}}}
  if(!valid(x,z)){let found=false;for(let r=.3;r<=2.4&&!found;r+=.3)for(let a=0;a<Math.PI*2&&!found;a+=Math.PI/6){const px=spec.x+Math.cos(a)*r,pz=spec.z+Math.sin(a)*r;if(valid(px,pz)){x=px;z=pz;found=true;}}if(!found)throw Error('无法放置草甸素材 '+spec.id);}
  group.position.set(x,surface(x,z)-bottom*scale+.035+(spec.lift??0),z);group.rotation.y=spec.heading??(spec.id==='pika'?faceViewer(group.position,camera.position):spec.radius?Math.random()*Math.PI*2:.6);
  const motion=model.getObjectByName('MotionRoot'),origin=motion?.position.clone(),rotation=motion?.quaternion.clone();model.traverse(o=>{if(o.isMesh){if(spec.id==='pika'||spec.highlight)o.layers.enable(1);o.frustumCulled=false;for(const mat of Array.isArray(o.material)?o.material:[o.material])mat.toneMapped=false;}});
  const actor={...spec,isCow,group,model,mixer,motion,origin,rotation,bottom,scale,goal:null,pause:isCow?2+cowIndex++*3.5+Math.random()*4:1+Math.random()*5,speed:isCow?.15+Math.random()*.09:.17+Math.random()*.12,playback:.65+Math.random()*.45};actors.push(actor);if(spec.observe)observations.push(actor);if(spec.radius)actor.animation=createLivestockAnimation(actor,asset);else mixer.setTime(Math.random()*Math.max(0,...asset.animations.map(c=>c.duration)));
 }
 const cows=actors.filter(a=>a.isCow&&!a.npc);let cooldown=2,lastCow=null;
 const validFor=(a,x,z)=>validWander(a,x,z,surface,(px,pz)=>clearFor(a,px,pz));
 function startWalk(a){for(let attempt=0;attempt<6;attempt++){const point=randomDestination(a,[a.group.position.x,a.group.position.z],surface,(x,z)=>clearFor(a,x,z));if(point&&a.animation.start(point,(x,z)=>validFor(a,x,z)))return true;}return false;}
 canvas.dataset.wildlife=JSON.stringify(actors.map(({id,zone,group,height,pen})=>({id,zone,x:group.position.x,z:group.position.z,height,pen:!!pen})));canvas.dataset.wildlifeCount=actors.length;canvas.dataset.livestockCount=actors.filter(a=>a.isCow||a.id==='sheep').length;canvas.dataset.livestockGaits='forward-distance-walk,planted-graze,stepping-arc-turn';
 let time=0,reportAt=0;const update=dt=>{time+=dt;cooldown-=dt;for(const a of actors)a.pause-=dt;
  if(cooldown<=0){const next=chooseCow(cows,lastCow);if(next){next.speed=.15+Math.random()*.09;if(startWalk(next))lastCow=next;else next.pause=2+Math.random()*4;}}
  for(const a of actors){
   if(a.animation){if(!a.npc&&!a.isCow&&!a.goal&&a.pause<=0){startWalk(a);a.pause=3+Math.random()*8;}const result=a.animation.update(dt,(x,z)=>validFor(a,x,z),surface);a.moving=result.moving;a.motionState=result.state;if(result.state==='arrived'){a.pause=4+Math.random()*10;if(a.isCow)cooldown=2+Math.random()*4;}}
   else {a.mixer.update(dt*a.playback);if(a.motion){a.motion.position.copy(a.origin);a.motion.quaternion.copy(a.rotation);}if(a.id==='pika')a.group.rotation.y=faceViewer(a.group.position,camera.position);}
  }
  if(time>=reportAt){canvas.dataset.cowPositions=JSON.stringify(cows.map(a=>({id:a.id,zone:a.zone,x:a.group.position.x,z:a.group.position.z,moving:a.moving,state:a.motionState})));canvas.dataset.activeCowCount=String(cows.filter(a=>a.goal).length);canvas.dataset.livestockMotion=JSON.stringify(actors.filter(a=>a.animation).map(a=>({id:a.id,zone:a.zone,pen:!!a.pen,x:a.group.position.x,z:a.group.position.z,heading:a.group.rotation.y,state:a.motionState,moving:a.moving})));reportAt=time+1;}canvas.dataset.wildlifeTime=time.toFixed(3);
 };update.observations=observations;return update;
}
