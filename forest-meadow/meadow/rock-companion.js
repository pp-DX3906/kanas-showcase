import * as THREE from 'three';
import {safeMeadowSegment} from './livestock.mjs';
export async function createRockCompanion(scene,{surface,clear,shadowMaterial,canvas}){
 const texture=await new THREE.TextureLoader().loadAsync('./assets/rock-goat.png');texture.colorSpace=THREE.SRGBColorSpace;texture.repeat.set(.1,1);texture.minFilter=texture.magFilter=THREE.LinearFilter;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color:new THREE.Color().setScalar(.55),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false}));sprite.center.set(.5,0);sprite.scale.set(2.5,2.34375,1);scene.add(sprite);
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.1),shadowMaterial.clone());shadow.rotation.x=-Math.PI/2;scene.add(shadow);let initialized=false,clock=0,rightward=false,timer=2+Math.random()*2,paused=false,goal=null,planTime=0;const heading=new THREE.Vector3(-.3,0,-.953).normalize();
 return (dt,player,target,rotation)=>{
  if(target){const d=target.clone().sub(player);d.y=0;if(d.lengthSq()>.02)heading.copy(d.normalize());}
  planTime-=dt;if(planTime<=0){const candidates=[];candidate:for(const angle of [.85,-.85,0,1.3,-1.3,Math.PI])for(const radius of [3.8,3.2,4.4]){const direction=heading.clone().applyAxisAngle(new THREE.Vector3(0,1,0),angle),p=player.clone().addScaledVector(direction,radius);p.y=surface(p.x,p.z);if(Number.isFinite(p.y)&&clear(p.x,p.z)&&safeMeadowSegment(initialized?sprite.position:player,p,surface,clear)) {candidates.push(p);break candidate;}}
  goal=candidates[0]??null;planTime=.35;if(!initialized&&candidates.length){sprite.position.copy(candidates[0]);sprite.position.y+=.08;initialized=true;}}
  sprite.visible=shadow.visible=initialized;if(!initialized)return;
  timer-=dt;if(timer<=0){paused=!paused;timer=paused?.3+Math.random()*.6:2+Math.random()*3;}
  const gap=Math.hypot(sprite.position.x-player.x,sprite.position.z-player.z);let moving=false;
  if(goal&&(!paused||gap>6)){const delta=goal.clone().sub(sprite.position);delta.y=0;const distance=delta.length();if(distance>.15){delta.normalize().multiplyScalar(Math.min(distance,(gap>6?5:3.7)*dt));sprite.position.add(delta);sprite.position.y=surface(sprite.position.x,sprite.position.z)+.08;clock+=dt;rightward=delta.dot(new THREE.Vector3(1,0,0).applyQuaternion(rotation))>0;moving=true;}}
  const frame=moving?Math.floor(clock/.08)%10:0;texture.repeat.x=rightward?-.1:.1;texture.offset.x=(frame+(rightward?1:0))*.1;shadow.position.copy(sprite.position);shadow.position.y+=.025;canvas.dataset.rockGoatPosition=sprite.position.toArray().join(',');canvas.dataset.rockGoatMoving=String(moving);
 };
}
