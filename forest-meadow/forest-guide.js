import * as THREE from 'three';
import {ForestGuideMotion} from './forest-guide-motion.mjs?v=road-guide-20261104';
import {guideFocus} from './environment.js?v=forest-guide-20261104';
export async function createForestGuide(scene,nav,shadowMaterial,canvas){
 const [texture,route]=await Promise.all([new THREE.TextureLoader().loadAsync('./assets/sheep.png'),fetch('./forest-guide-route.json').then(r=>r.json())]);const animation={frames:10,duration:Array(10).fill(.08)};texture.colorSpace=THREE.SRGBColorSpace;texture.repeat.set(.1,1);texture.minFilter=texture.magFilter=THREE.LinearFilter;
 const material=new THREE.SpriteMaterial({map:texture,color:new THREE.Color().setScalar(.55),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false});
 const sprite=new THREE.Sprite(material);sprite.center.set(.5,0);sprite.scale.set(2.5,2.34375,1);sprite.visible=false;scene.add(sprite);const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.1),shadowMaterial.clone());shadow.rotation.x=-Math.PI/2;shadow.visible=false;scene.add(shadow);canvas.dataset.guideCharacter='original-goat';
 const motion=new ForestGuideMotion(nav,route);let clock=0,rightward=false,show=true;const cycle=animation.duration.reduce((a,b)=>a+b,0);
 return {
  start(){if(motion.start()){canvas.dataset.guideIntroduced='true';canvas.dataset.guidePhase='entering';return true;}return false;},
  setVisible(value){show=value;},
  get position(){return sprite.position;},get active(){return motion.started&&show;},get entering(){return motion.phase==='entering';},get presenting(){return motion.introHold>0;},get entryFocus(){return motion.phase==='entering'?motion.entryFocus:motion.position;},
  update(dt,rotation){const before=motion.position.slice(),p=motion.update(dt),delta=new THREE.Vector3(p[0]-before[0],0,p[2]-before[2]);if(motion.moving){clock+=dt;rightward=delta.dot(new THREE.Vector3(1,0,0).applyQuaternion(rotation))>0;}
   let frame=0;if(motion.moving){let t=clock%cycle;while(frame<animation.frames-1&&t>=animation.duration[frame])t-=animation.duration[frame++];}texture.repeat.x=(rightward?-1:1)/animation.frames;texture.offset.x=(frame+(rightward?1:0))/animation.frames;sprite.position.fromArray(p);sprite.position.y+=.04;shadow.position.copy(sprite.position);shadow.position.y+=.015;sprite.visible=shadow.visible=motion.started&&show;
   guideFocus.value.set(p[0],p[1],p[2],sprite.visible?1:0);canvas.dataset.guidePhase=motion.phase;canvas.dataset.guidePosition=p.join(',');canvas.dataset.guideMoving=String(motion.moving);canvas.dataset.guideTrailDistance=nav.trail.project(p).distance.toFixed(3);
  }
 };
}
