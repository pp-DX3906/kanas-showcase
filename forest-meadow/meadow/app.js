import {sceneSession,disposeScene} from '../../scene-session.js?v=full-route-20261205';
import {streamModels,loadSceneGrass} from '../../scene-stream.js?v=entry-fast-20261206';
import {createRenderBudget,rendererOptions} from '../../render-budget.js';
const session=sceneSession(),renderBudget=createRenderBudget();
import {loadBytes} from '../asset-loader.js';
import {createAnimalStory} from './meadow-animal-story.js?v=three-quarter-20261111';
import {islandFlowerIndices} from './island-flowers.mjs';
import {createContourGlow} from './contour-glow.js?v=stream-final-20261204';
import {createMeadowObservations} from './meadow-observations.js?v=three-quarter-20261111';
import {cameraHeight,smoothCameraHeight} from './camera-safety.mjs';
import {isLivestock} from './livestock.mjs';
import {lambFrame} from './lamb-animation.mjs';
import {createJourney,loadJourneyAssets} from './meadow-journey.js?v=entry-fast-20261206';
let journey=null,inCloseup=false,updateObservations=()=>{};
import {addWildlife} from './wildlife.js?v=three-quarter-20261111';
let updateWildlife=()=>{},animalStory=null;
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {pigmentMaterial,addOriginalGrass,clock,strength,configureEnvironment,makeSky,mountainMaterial,screenSize,cloudTime} from './pigment.js';
const status=document.querySelector('#state'),loading=document.querySelector('#loading'),progress=document.querySelector('#progress');
const scene=new THREE.Scene();scene.background=new THREE.Color('#ffe45d');
const camera=new THREE.PerspectiveCamera(36.87,innerWidth/innerHeight,.15,2000);
const renderer=new THREE.WebGLRenderer(rendererOptions);const initialSize=renderBudget.resize(innerWidth,innerHeight,devicePixelRatio);renderer.setDrawingBufferSize(innerWidth,innerHeight,initialSize.pixelRatio);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;document.body.prepend(renderer.domElement);
const contourGlow=createContourGlow(renderer);
const canvas=renderer.domElement;canvas.style.cssText='width:100%;height:100%;cursor:grab';
const ray=new THREE.Raycaster(),down=new THREE.Raycaster(),pointer=new THREE.Vector2();
let grounds=[],obstacles=[],target=null,walkTime=0,face=1,ready=false,grassInfo=null,drag=null,skyMesh=null,sceneMeta=null,loadedAt=performance.now(),mixer=null,autoFollow=true;const manualAnchor=new THREE.Vector3(),followOffset=new THREE.Vector3();const motionMeshes=[],motionOwners=new Set();
const start=new THREE.Vector3(-6,0,2),root=new THREE.Group();scene.add(root);
const homePosition=new THREE.Vector3(36,20,46),homeTarget=new THREE.Vector3(-27.225,13.979,6.108),panOffset=new THREE.Vector3();let lockedRotation;
function homeView(){panOffset.set(0,0,0);camera.position.copy(homePosition);camera.lookAt(homeTarget);lockedRotation=camera.quaternion.clone();recordView();}
function syncFollow(){document.querySelector('#locate').textContent=autoFollow?'暂停跟随':'跟随小羊';document.querySelector('#locate').setAttribute('aria-pressed',String(autoFollow));canvas.dataset.following=String(autoFollow);}
function recordView(){canvas.dataset.sheepPosition=root.position.toArray().join(',');canvas.dataset.cameraRotation=camera.quaternion.toArray().join(',');canvas.dataset.cameraPosition=camera.position.toArray().join(',');}
function applyPan(){const previousY=camera.position.y;camera.position.copy(homePosition).add(panOffset);if(ready){const required=cameraHeight(camera.position,root.position,(x,z)=>floorAt(x,z)?.y??NaN);camera.position.y=Math.max(smoothCameraHeight(previousY,required,frameDt),(floorAt(camera.position.x,camera.position.z)?.y??-100)+1.2);}camera.quaternion.copy(lockedRotation);camera.updateMatrixWorld();recordView();}
const tex=await new THREE.TextureLoader().loadAsync('../assets/lamb-walk-corrected.png');tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearFilter;tex.repeat.set(.25,.5);
const playerMaterial=new THREE.SpriteMaterial({map:tex,color:new THREE.Color(0xa05c81).multiplyScalar(.55),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false});playerMaterial.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=diffuse;');};const sheep=new THREE.Sprite(playerMaterial);sheep.center.set(.51,.21);sheep.scale.set(1.7,2.267,1);root.add(sheep);
const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(64,64,5,64,64,62);gradient.addColorStop(0,'rgba(40,45,25,.25)');gradient.addColorStop(1,'rgba(40,45,25,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.25,.7),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,toneMapped:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=128;const glowCtx=glowCanvas.getContext('2d'),ringGlow=glowCtx.createRadialGradient(64,64,0,64,64,64);for(const [at,color]of [[0,'rgba(255,245,180,0)'],[.44,'rgba(255,235,130,0)'],[.58,'rgba(255,232,130,.25)'],[.67,'rgba(255,255,230,1)'],[.72,'rgba(255,255,240,1)'],[.8,'rgba(255,230,120,.35)'],[1,'rgba(255,224,110,0)']])ringGlow.addColorStop(at,color);glowCtx.fillStyle=ringGlow;glowCtx.fillRect(0,0,128,128);
const marker=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(glowCanvas),color:0xfff5c0,side:THREE.DoubleSide,transparent:true,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false}));marker.rotation.x=-Math.PI/2;marker.renderOrder=5;marker.visible=false;scene.add(marker);
function floorAt(x,z){down.set(new THREE.Vector3(x,90,z),new THREE.Vector3(0,-1,0));return down.intersectObjects(grounds,false)[0]?.point??null;}
function setLambFrame(moving){const frame=lambFrame(walkTime,moving,face<0);tex.repeat.x=frame.repeatX;tex.offset.set(frame.x,frame.y);}function idleFrame(){setLambFrame(false);}
function place(){const p=floorAt(start.x,start.z);root.position.copy(p??start);root.position.y+=.08;target=null;marker.visible=false;walkTime=0;face=1;idleFrame();status.textContent='点光圈，和小羊一起探索草甸';}
async function json(path){const r=await fetch(path);if(!r.ok)throw Error(`载入失败 ${path}`);return r.json();}
try{
 const [manifest,pigments,meta,prototype,windBuffer,cloudBuffer,grain,journeyAssets]=await Promise.all([session.manifest(),json('./assets/pigments.json'),json('./assets/scene.json'),json('./assets/grass-prototype.json'),loadBytes(new URL('./assets/wind-field.bin',import.meta.url).href),loadBytes(new URL('../assets/cloud-field.bin',import.meta.url).href),new THREE.TextureLoader().loadAsync('../assets/mountain-grain.png'),loadJourneyAssets()]);
 sceneMeta=meta;configureEnvironment(meta,windBuffer,cloudBuffer,grain);scene.background=null;skyMesh=makeSky(meta);scene.add(skyMesh);renderer.getDrawingBufferSize(screenSize.value);
 camera.fov=meta.fov;camera.updateProjectionMatrix();homePosition.set(6,9,44);homeTarget.copy(homePosition).add(new THREE.Vector3(-.30,.035,-.953).multiplyScalar(75));
 // Use the original low camera direction. All later dragging changes only X/Z position.
 const palette=new Map();function acceptModel(gltf){
 gltf.scene.traverse(o=>{if(o.isMesh&&o.name.toLowerCase().includes('additional')&&o.name.toLowerCase().includes('flower')){const g=o.geometry.clone();if(g.index)g.setIndex(islandFlowerIndices(g.attributes.position.array,g.index.array));o.geometry=g;}});
 const livestock=[];gltf.scene.traverse(o=>{if(isLivestock(o.name))livestock.push(o);});for(const o of livestock)o.removeFromParent();canvas.dataset.removedLivestockParts=livestock.length;canvas.dataset.livestockCount='0';canvas.dataset.rockSheepCount='2';canvas.dataset.playerCharacter='little-lamb';progress.textContent='正在铺开原始草叶…';

 gltf.scene.traverse(o=>{if(!o.isMesh)return;let owner=o;while(owner.parent&&!owner.userData.web_motion)owner=owner.parent;const motion=owner.userData.web_motion??'';
 if(motion==='flower'){const roots=o.geometry.getAttribute('_wind_root'),weights=o.geometry.getAttribute('_wind_weight');if(!roots||!weights)throw Error('缺少风动数据 '+o.name);o.geometry.setAttribute('aWindRoot',roots);o.geometry.setAttribute('aWindWeight',weights);o.geometry.computeBoundingSphere();o.geometry.boundingSphere.radius+=2;}
 if(motion){motionMeshes.push(o);motionOwners.add(owner);}
 const paint=m=>{const key=m.name+':'+motion+(motion==='tree'?':'+o.uuid:'');if(!palette.has(key))palette.set(key,pigments[m.name]?.type==='mountain'?mountainMaterial(m.name,pigments[m.name]):pigmentMaterial(m.name,pigments[m.name],false,motion));const mat=palette.get(key);if(motion==='tree'){mat.uniforms.uObjectRoot.value.fromArray(owner.userData.web_root);mat.uniforms.uTreeResponse.value=owner.userData.web_response;}return mat;};o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);});
 if(gltf.animations.length){mixer=new THREE.AnimationMixer(gltf.scene);for(const clip of gltf.animations)mixer.clipAction(clip).play();}
 scene.add(gltf.scene);gltf.scene.updateMatrixWorld(true);
 gltf.scene.traverse(o=>{if(!o.isMesh)return;const n=o.name.toLowerCase().replaceAll('_',' ');if(n.includes('continuous shoreline')||n.includes('bank transition')||n.includes('long irregular lake meadow'))grounds.push(o);if(n.includes('pine')||n.includes('stone')){const box=new THREE.Box3().setFromObject(o);obstacles.push({box,center:box.getCenter(new THREE.Vector3()),radius:n.includes('pine')?.65:.5});}});
 }
 const [grassBuffer]=await Promise.all([loadSceneGrass(),streamModels(manifest.entry,GLTFLoader,acceptModel)]);
 if(!grounds.length)throw Error('没有找到可行走地形');
 grassInfo=addOriginalGrass(scene,grassBuffer,prototype,pigments);canvas.dataset.grassCount=grassInfo.count;canvas.dataset.grassReady='true';
 place();journey=createJourney(scene,{root,assets:journeyAssets,setFrame:(moving,rightward,time)=>{walkTime=time;face=rightward?-1:1;setLambFrame(moving);},surface:floorAt,shadowMaterial:shadow.material,canvas,status,marker,onApproach:session.prefetchNext,onExit:session.next});start.copy(journey.start);homePosition.set(start.x+15,start.y+4.5,start.z+22);homeTarget.copy(homePosition).add(new THREE.Vector3(-.30,.035,-.953).multiplyScalar(75));homeView();syncFollow();loadedAt=performance.now();ready=true;loading.classList.add('hidden');
 session.defer(async()=>{await streamModels(manifest.deferred,GLTFLoader,acceptModel);if(session.disposed)return;updateWildlife=await addWildlife(scene,{camera,surface:(x,z)=>floorAt(x,z)?.y??NaN,clear:(x,z,margin=1)=>!obstacles.some(o=>Math.hypot(o.center.x-x,o.center.z-z)<o.radius+margin),canvas});animalStory=await createAnimalStory({scene,camera,surface:(x,z)=>floorAt(x,z)?.y??NaN,clear:(x,z,margin)=>!obstacles.some(o=>Math.hypot(o.center.x-x,o.center.z-z)<o.radius+margin),canvas});updateObservations=createMeadowObservations({camera,story:animalStory,actors:updateWildlife.observations,onViewChange:open=>{inCloseup=open;if(open)marker.visible=false;else{autoFollow=true;syncFollow();}}});canvas.dataset.detailsReady='true';}).catch(error=>{if(!session.disposed)console.error(error);});

 window.demo={scene,camera,root,grounds,grassCount:grassInfo.count,get target(){return target},get ready(){return ready},get pan(){return panOffset.toArray()},get lockedRotation(){return lockedRotation.toArray()}};
}catch(e){progress.textContent='场景载入失败，请刷新重试。';console.error(e);session.error(e);}
function commandWalk(e){autoFollow=true;syncFollow();
 pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(pointer,camera);if(marker.visible&&ray.intersectObject(marker,false).length){journey.followHint();return;}const hit=ray.intersectObjects(grounds,false)[0];
 if(!hit){status.textContent='请点击前方栈道或草地 · 拖动可浏览';return;}
 journey.choose(hit.point);
}
canvas.addEventListener('pointerdown',e=>{if(!ready||e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};});
canvas.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
 if(!drag.moved){autoFollow=false;manualAnchor.copy(panOffset);syncFollow();}drag.moved=true;canvas.style.cursor='grabbing';
 const dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;drag.lastX=e.clientX;drag.lastY=e.clientY;
 const right=new THREE.Vector3(1,0,0).applyQuaternion(lockedRotation);right.y=0;right.normalize();
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(lockedRotation);forward.y=0;forward.normalize();
 const perPixel=2*55*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/innerHeight;
 panOffset.addScaledVector(right,-dx*perPixel).addScaledVector(forward,dy*perPixel*2.5);
 // Keep the explorable area near the authored meadow rather than drifting beyond its edges.
 panOffset.x=THREE.MathUtils.clamp(panOffset.x,manualAnchor.x-40,manualAnchor.x+40);panOffset.z=THREE.MathUtils.clamp(panOffset.z,manualAnchor.z-45,manualAnchor.z+45);
 applyPan();status.textContent='已暂停跟随 · 拖动浏览场景';
});
function finishDrag(e){if(!drag||e.pointerId!==drag.id)return;const moved=drag.moved;drag=null;canvas.style.cursor='grab';if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(!moved&&e.type==='pointerup')commandWalk(e);}
canvas.addEventListener('pointerup',finishDrag);canvas.addEventListener('pointercancel',finishDrag);canvas.addEventListener('lostpointercapture',()=>{drag=null;canvas.style.cursor='grab';});canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.querySelector('#continue').onclick=()=>{autoFollow=true;syncFollow();journey?.followHint();};
document.querySelector('#back').onclick=()=>{autoFollow=true;syncFollow();journey?.back();};
document.querySelector('#reset').onclick=()=>{if(ready){autoFollow=true;homeView();manualAnchor.copy(panOffset);syncFollow();status.textContent='已复位视图 · 可点跟随小羊';}};
document.querySelector('#locate').onclick=()=>{if(!ready)return;autoFollow=!autoFollow;if(!autoFollow)manualAnchor.copy(panOffset);syncFollow();status.textContent=autoFollow?'镜头跟随小羊 · 角度保持不变':'已暂停跟随 · 可拖动浏览';};
let frameDt=1/60,last=performance.now();
function animate(now){session.requestFrame(animate);if(document.hidden)return;if(renderBudget.sample(now,{active:session.active,ready}))resizeRender();const wallDt=(now-last)/1000,dt=Math.min(wallDt,.05);last=now;frameDt=dt;if(ready){updateWildlife(dt);animalStory?.update(Math.min(wallDt,.25));const elapsed=(now-loadedAt)/1000;const duration=(sceneMeta.motion.end-sceneMeta.motion.start+1)/sceneMeta.motion.fps;clock.value=(4+elapsed)%duration;cloudTime.value=(4+elapsed)%5000;const keys=sceneMeta.motion.wind.strength;const frame=THREE.MathUtils.clamp((clock.value-sceneMeta.motion.start/sceneMeta.motion.fps)/((sceneMeta.motion.end-sceneMeta.motion.start)/sceneMeta.motion.fps),0,1)*(keys.length-1);const a=Math.floor(frame),b=Math.min(a+1,keys.length-1);strength.value=THREE.MathUtils.lerp(keys[a],keys[b],frame-a);skyMesh.position.copy(camera.position);if(mixer)mixer.update(dt);canvas.dataset.animationTime=clock.value.toFixed(3);canvas.dataset.cloudTime=cloudTime.value.toFixed(3);canvas.dataset.motionKinds='grass,tree,flower,water,cloud,water-pigment';canvas.dataset.dynamicObjects=motionOwners.size;}if(ready){if(!inCloseup)journey.tick(dt,lockedRotation);if(!inCloseup&&autoFollow&&!drag){followOffset.copy(root.position).sub(start);followOffset.y=root.position.y-start.y;if(panOffset.distanceToSquared(followOffset)>1e-8){panOffset.lerp(followOffset,1-Math.exp(-5*dt));applyPan();}}else{canvas.dataset.sheepPosition=root.position.toArray().join(',');}updateObservations();skyMesh.position.copy(camera.position);shadow.position.copy(root.position);shadow.position.y+=.025;marker.material.opacity=.85+Math.sin(now*.004)*.15;marker.scale.setScalar(1+Math.sin(now*.0025)*.08);}contourGlow.render(scene,camera,!inCloseup);if(ready)session.rendered();}session.requestFrame(animate);
addEventListener('visibilitychange',()=>{last=performance.now();renderBudget.reset();});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();resizeRender();});

function resizeRender(){const size=renderBudget.resize(innerWidth,innerHeight,devicePixelRatio);if(size.changed)renderer.setDrawingBufferSize(size.width,size.height,size.pixelRatio);renderer.getDrawingBufferSize(screenSize.value);contourGlow.resize();}
session.onDispose(()=>{contourGlow.dispose();disposeScene(scene,renderer);grounds.length=obstacles.length=motionMeshes.length=0;motionOwners.clear();delete window.demo;});
