import * as THREE from 'three';
import {GLTFLoader} from '../forest-meadow/meadow/vendor/GLTFLoader.js';
import {pigmentMaterial,addOriginalGrass,clock,strength,configureEnvironment,makeSky,mountainMaterial,screenSize,cloudTime} from '../forest-meadow/meadow/pigment.js';
import {cameraOffset} from './motion.mjs';
import {loadBytes,loadGrass} from '../forest-meadow/asset-loader.js?v=entry-fast-20261206';
import {scenes} from '../scene-catalog.js?v=entry-fast-20261206';
import {createRenderBudget,rendererOptions} from '../render-budget.js';

const sourceAssets=new URL('./assets/',import.meta.url);
const meadowAssets=new URL('../forest-meadow/meadow/assets/',import.meta.url);
const budget=createRenderBudget();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39.999,innerWidth/innerHeight,.1,2000);
const renderer=new THREE.WebGLRenderer(rendererOptions);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.NoToneMapping;
const canvas=renderer.domElement;
canvas.hidden=true;
canvas.setAttribute('aria-hidden','true');
document.querySelector('main').append(canvas);
let ready=false,elapsed=0,last=performance.now(),sky,meta;
const mixers=[];
const convert=([x,y,z])=>new THREE.Vector3(x,z,-y),convertQ=([w,x,y,z])=>new THREE.Quaternion(x,z,-y,w);
const base=convert([20.043472290039062,-24.60677719116211,5.447197914123535]);
const cameraQ=new THREE.Quaternion(.6547905802726746,.1763691008090973,.19114699959754944,.7096520066261292).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2));
const right=new THREE.Vector3(1,0,0).applyQuaternion(cameraQ);camera.position.copy(base);camera.quaternion.copy(cameraQ);
function resize(){
 camera.aspect=innerWidth/innerHeight;
 camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*27.8*camera.aspect)));
 camera.updateProjectionMatrix();
 const size=budget.resize(innerWidth,innerHeight,devicePixelRatio);
 if(size.changed)renderer.setDrawingBufferSize(size.width,size.height,size.pixelRatio);
 renderer.getDrawingBufferSize(screenSize.value);
 if(ready)renderer.render(scene,camera);
}
addEventListener('resize',resize);
resize();

async function get(url){
 const response=await fetch(url);
 if(!response.ok)throw Error('Unable to load '+url);
 return response.json();
}
const meadowFile=name=>new URL(name,meadowAssets);
const sourceFile=name=>new URL(name,sourceAssets);
try{
 const loader=new GLTFLoader();
 const [land,pigments,info,prototype,grass,wind,cloud,grain,placements,...animals]=await Promise.all([
  loadBytes(sourceFile('meadow.glb').href).then(bytes=>loader.parseAsync(bytes,sourceAssets.href)),
  get(meadowFile('pigments.json')),
  get(meadowFile('scene.json')),
  get(meadowFile('grass-prototype.json')),
  loadGrass(scenes.meadow.grass.url,scenes.meadow.grass.packed),
  loadBytes(meadowFile('wind-field.bin').href),
  loadBytes(new URL('../forest-meadow/assets/cloud-field.bin',import.meta.url).href),
  new THREE.TextureLoader().loadAsync(meadowFile('mountain-grain.png').href),
  get(sourceFile('placements.json')),
  ...['cow-a','cow-b','goat'].map(id=>loader.loadAsync(sourceFile(id+'.glb').href))
 ]);
 meta=info;configureEnvironment(meta,wind,cloud,grain);sky=makeSky(meta);scene.add(sky);const palette=new Map();
 land.scene.traverse(o=>{if(!o.isMesh)return;let owner=o;while(owner.parent&&!owner.userData.web_motion)owner=owner.parent;const motion=owner.userData.web_motion??'';
 if(motion==='flower'){o.geometry.setAttribute('aWindRoot',o.geometry.getAttribute('_wind_root'));o.geometry.setAttribute('aWindWeight',o.geometry.getAttribute('_wind_weight'));o.geometry.computeBoundingSphere();o.geometry.boundingSphere.radius+=2;}
 const paint=m=>{const key=m.name+':'+motion+(motion==='tree'?':'+o.uuid:'');if(!palette.has(key))palette.set(key,pigments[m.name]?.type==='mountain'?mountainMaterial(m.name,pigments[m.name]):pigmentMaterial(m.name,pigments[m.name],false,motion));const mat=palette.get(key);if(motion==='tree'){mat.uniforms.uObjectRoot.value.fromArray(owner.userData.web_root);mat.uniforms.uTreeResponse.value=owner.userData.web_response;}return mat;};o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);});
 scene.add(land.scene);const grassInfo=addOriginalGrass(scene,grass,prototype,pigments);
 animals.forEach((asset,i)=>{
  const mesh=asset.scene.getObjectByName('Character');if(!mesh)throw Error('Animal model missing');mesh.removeFromParent();mesh.position.set(0,0,0);mesh.quaternion.identity();mesh.scale.set(1,1,1);
  const group=new THREE.Group();group.name=['Cow A','Cow B','Sheep'][i];group.userData.animal=true;group.add(mesh);scene.add(group);
  const p=placements[i===0?'Character':i===1?'Character.001':'MotionRoot'];group.position.copy(convert(p.loc));group.quaternion.copy(convertQ(p.quat));group.scale.set(p.size[0],p.size[2],p.size[1]);
  if(i===2)mesh.position.copy(convert([.8173587918281555,-.26189228892326355,.17878510057926178]));
  mesh.traverse(o=>{if(o.isMesh){o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material])m.toneMapped=false;}});
  const mixer=new THREE.AnimationMixer(group);for(const clip of asset.animations){const tracks=clip.tracks.filter(t=>t.name.endsWith('.morphTargetInfluences'));if(tracks.length)mixer.clipAction(new THREE.AnimationClip(clip.name,clip.duration,tracks)).play();}mixer.setTime(4);mixers.push(mixer);
 });
 const count=scene.children.filter(o=>o.userData.animal).length;if(count!==3)throw Error('Animal count mismatch');
 canvas.dataset.animalCount=String(count);canvas.dataset.animals='cow-a,cow-b,goat';canvas.dataset.grassCount=String(grassInfo.count);canvas.dataset.ready='true';canvas.dataset.renderer='realtime-webgl';ready=true;last=performance.now();update();canvas.hidden=false;requestAnimationFrame(()=>{canvas.dataset.visible='true';requestAnimationFrame(animate);});
}catch(error){
 renderer.dispose();
 console.error('实时草甸加载失败',error);
}
function update(){
 camera.position.copy(base).addScaledVector(right,cameraOffset(elapsed));sky.position.copy(camera.position);
 const duration=(meta.motion.end-meta.motion.start)/meta.motion.fps,phase=(4+elapsed*.12)%duration;clock.value=phase;cloudTime.value=4+elapsed*.08;
 const keys=meta.motion.wind.strength,f=THREE.MathUtils.clamp((phase-meta.motion.start/meta.motion.fps)/duration,0,1)*(keys.length-1),a=Math.floor(f);strength.value=THREE.MathUtils.lerp(keys[a],keys[Math.min(a+1,keys.length-1)],f-a);
 for(const m of mixers)m.setTime(4+elapsed*.12);
 canvas.dataset.elapsed=elapsed.toFixed(3);canvas.dataset.cameraOffset=cameraOffset(elapsed).toFixed(6);renderer.render(scene,camera);
}
function animate(now){
 requestAnimationFrame(animate);
 const dt=Math.min((now-last)/1000,.1);
 last=now;
 const active=!reduced.matches&&!document.hidden;
 if(budget.sample(now,{active}))resize();
 if(!active)return;
 elapsed+=dt;
 update();
}
