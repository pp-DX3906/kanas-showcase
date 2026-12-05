import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {createRandomHeadTilt} from './random-head-tilt.js';
import {stations,stationPosition} from './stations.mjs?v=copy-20261104';
import {createSquirrelStory} from './squirrel-story.js?v=copy-20261104';
import {observationUI} from './observation-ui.js?v=copy-20261104';
export async function addWildlife(scene,{nav,canvas,getCamera,onInspect,onClose,onFriend}){
 const assets=await Promise.all(stations.map(p=>new GLTFLoader().loadAsync('./assets/wildlife/'+p.id+(p.id==='pinecone'?'':'-animated')+'.glb')));
 const actors=stations.map((station,i)=>{
  const asset=assets[i],model=asset.scene,group=new THREE.Group();group.add(model);scene.add(group);const position=stationPosition(nav,station);
  const mixer=new THREE.AnimationMixer(model);for(const clip of asset.animations)mixer.clipAction(clip).setLoop(THREE.LoopRepeat,Infinity).play();mixer.setTime(0);
  if(station.id==='squirrel'){const cone=model.getObjectByName('Held_pinecone');if(cone)cone.visible=false;}
  if(station.matrix){group.matrixAutoUpdate=false;group.matrix.fromArray(station.matrix);}
  else{model.updateMatrixWorld(true);const localBox=new THREE.Box3();model.traverseVisible(o=>{if(o.isMesh)localBox.expandByObject(o,true);});const scale=station.height/(localBox.max.y-localBox.min.y);group.scale.setScalar(scale);group.position.set(position.x,position.y-localBox.min.y*scale+.035,position.z);group.rotation.y=.65;}
  group.updateMatrixWorld(true);
  const meshes=[];model.traverseVisible(o=>{if(o.isMesh){meshes.push(o);o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.toneMapped=false;m.depthTest=true;}}});
  const box=new THREE.Box3();for(const mesh of meshes)box.expandByObject(mesh,true);const corners=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new THREE.Vector3(x,y,z));
  const focus=box.getCenter(new THREE.Vector3());
  mixer.setTime(station.id==='squirrel'?0:Math.random()*Math.max(0,...asset.animations.map(c=>c.duration)));
  const forward=new THREE.Vector3(0,0,1).transformDirection(group.matrixWorld);forward.y=0;forward.normalize();
  return{station,position,model,group,clips:asset.animations,mixer,meshes,focus,corners,forward,height:box.getSize(new THREE.Vector3()).y,tilt:station.id==='grouse'?createRandomHeadTilt(model):null};
 });
 const tree=scene.getObjectByName('04_主树_落叶松王');if(!tree)throw Error('未找到泰加林之王观察点');tree.updateMatrixWorld(true);const base=tree.getWorldPosition(new THREE.Vector3()),treeMeshes=[];tree.traverse(o=>{if(o.isMesh)treeMeshes.push(o);});
 const treeCorners=[];for(const x of [-.85,.85])for(const y of [1.2,12])for(const z of [-.85,.85])treeCorners.push(base.clone().add(new THREE.Vector3(x,y,z)));
 const squirrel=actors.find(a=>a.station.id==='squirrel');actors.splice(actors.indexOf(squirrel),0,{station:{id:'larch',label:'泰加林之王',s:squirrel.station.s-1.8},position:{x:base.x,y:base.y,z:base.z},model:tree,group:tree,clips:[],meshes:treeMeshes,focus:base.clone().add(new THREE.Vector3(0,9,0)),corners:treeCorners,forward:squirrel.forward.clone(),height:14});
 canvas.dataset.wildlife=JSON.stringify(actors.map(a=>({...a.station,...a.position})));canvas.dataset.wildlifeCount=stations.length;canvas.dataset.observationCount=actors.length;canvas.dataset.groundHalos='0';canvas.dataset.squirrelCone='hidden';canvas.dataset.squirrelPose='native-blender';canvas.dataset.animalDepth='natural';canvas.dataset.placementSource='native-blender';
 const story=createSquirrelStory(actors,{getCamera,canvas,onFriend}),ui=observationUI(actors,{getCamera,canvas,onInspect,onClose,story}),hint=document.querySelector('#discovery');let elapsed=0;
 function update(dt){
  elapsed+=dt;story.update(dt);const closeup=document.querySelector('#closeup');let active=closeup.open&&closeup.dataset.live==='true'?actors.findIndex(a=>a.station.id===closeup.dataset.object):actors.findIndex(a=>nav.trail.project(nav.position).s<=a.station.s+1.25);if(active>=0&&story.collected(actors[active]))active++;
  for(let i=0;i<actors.length;i++){const a=actors[i];a.mixer?.update(dt);a.tilt?.(dt);
   for(const mesh of a.meshes){mesh.layers.disable(1);if(i===active&&!story.collected(a))mesh.layers.enable(1);mesh.renderOrder=0;}
  }
  update.focus=actors[active]?.focus??null;canvas.dataset.activeGlow=actors[active]?.station.id??'';canvas.dataset.litObjects=active<0?'0':'1';canvas.dataset.starCount='0';canvas.dataset.glowStyle='soft-silhouette';canvas.dataset.wildlifeTime=elapsed.toFixed(3);if(hint)hint.textContent=active<0?'已走过全部观察点':'下一个观察点 · '+actors[active].station.label;
 }
 update.screen=ui;return update;
}
