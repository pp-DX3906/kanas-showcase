import * as THREE from 'three';
import {planForwardRoute,sampleForwardRoute} from './forward-gait.mjs';
export function createLivestockAnimation(actor,asset){
 const meta=asset.parser.json.extras.locomotion,mixer=actor.mixer,walk=mixer.clipAction(THREE.AnimationClip.findByName(asset.animations,'Walk')),graze=mixer.clipAction(THREE.AnimationClip.findByName(asset.animations,'Graze'));for(const action of [walk,graze]){action.play();action.paused=true;}const stride=meta.stride*actor.scale;
 let state='idle',idleTime=Math.random()*8,raiseTime=0,raiseFrom=0,path=null,cursor=0,speed=0;
 function pose(phase=0,amplitude=0,grazeWeight=1){walk.time=((phase%1)+1)%1;walk.setEffectiveWeight(amplitude);graze.time=idleTime%8;graze.setEffectiveWeight(grazeWeight);mixer.update(0);}
 pose();return {
  start(destination,valid){const route=planForwardRoute([actor.group.position.x,actor.group.position.z],actor.group.rotation.y,destination,{stride,turnRadius:actor.pen?.08:actor.isCow?.30:.20,valid});if(!route)return false;path=route;cursor=0;speed=0;state='raise';raiseTime=0;raiseFrom=idleTime;actor.goal=new THREE.Vector3(destination[0],0,destination[1]);return true;},
  update(dt,valid,surface){
   if(state==='idle'){idleTime+=dt*actor.playback;pose();return {moving:false,state};}
   if(state==='raise'){raiseTime+=dt;idleTime=raiseFrom;const t=Math.min(1,raiseTime/1.2),ease=t*t*(3-2*t);pose(0,1-ease?0:1,1-ease);if(t===1)state='walk';return {moving:false,state};}
   const remaining=path.at(-1).distance-cursor;speed=Math.min(actor.speed,speed+.22*dt,Math.sqrt(Math.max(0,remaining)*.44));const nextCursor=Math.min(path.at(-1).distance,cursor+Math.max(.00001,speed)*dt),next=sampleForwardRoute(path,nextCursor);
   if(!valid(next.x,next.z))return {moving:false,state:'waiting'};
   const moved=Math.hypot(next.x-actor.group.position.x,next.z-actor.group.position.z);actor.group.position.x=next.x;actor.group.position.z=next.z;actor.group.rotation.y=next.heading;actor.group.position.y=surface(next.x,next.z)-actor.bottom*actor.scale+.035+(actor.lift??0);cursor=nextCursor;pose(next.phase,next.amplitude,0);
   if(path.at(-1).distance-cursor<.00001){state='idle';idleTime=0;actor.goal=null;pose();return {moving:moved>0,state:'arrived'};}return {moving:moved>0,state:'walk'};
  },get state(){return state;}
 };
}
