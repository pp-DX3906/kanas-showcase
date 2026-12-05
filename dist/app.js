import {sceneSession,disposeScene} from '../scene-session.js?v=full-route-20261205';
import {streamBytes,yieldFrame} from '../scene-stream.js?v=entry-fast-20261206';
import {createRenderBudget,rendererOptions} from '../render-budget.js';
const session=sceneSession(),renderBudget=createRenderBudget();
import * as THREE from './vendor/three.module.js';
import {cumulative,sampleRoute} from './route.js';
import {buildNetwork,nearestOnNetwork,planJourney} from './navigation.js';
import {addWildlife,wildlifeSites,wildlifeWindows} from './wildlife.js?v=perf-20261204';
import {createEncounters} from './encounters.js?v=map-icon-20261205';
import {createInteractionGlow} from './interaction-glow.js?v=stream-final-20261204';
import {NORTH_LIMIT,FOREST_ENTRANCE_NORTH,limitMap,shortenTour,shouldExitLake} from './world-limits.js?v=forest-handoff-20261205';
const canvas=document.querySelector('#scene'),loading=document.querySelector('#loading'),loadLabel=document.querySelector('#load-progress');
const hint=document.querySelector('#hint'),status=document.querySelector('#journey-status');
const scene=new THREE.Scene();scene.background=new THREE.Color('#edcf71');
const renderer=new THREE.WebGLRenderer({canvas,...rendererOptions});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
const camera=new THREE.OrthographicCamera(-30,30,20,-20,.1,500);const root=new THREE.Group();root.rotation.x=-Math.PI/2;scene.add(root);
const interactionGlow=createInteractionGlow(renderer,scene);
const toWorld=(p)=>new THREE.Vector3(p[0],p[2],-p[1]);
const cameraOffset=new THREE.Vector3(-43,48,60); // fixed oblique angle; manual panning translates the view without rotation
const materials=[],walkwayMeshes=[];let wildlife=null,encounters=null;let network,current,journey=null,journeyLengths,journeyLength=0,journeyDistance=0,velocity=0,ready=false,moving=false;let forestEntrance=null, forestApproach=null, exitWalk=false, exitHold=0;
const vertex=`
varying vec3 vWorld;varying vec3 vNormal;varying vec2 vUv;
void main(){vec4 p=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
mat3 im=mat3(instanceMatrix);n/=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]));n=im*n;p=instanceMatrix*p;
#endif
vec4 wp=modelMatrix*p;vWorld=wp.xyz;vNormal=normalize(mat3(modelMatrix)*n);vUv=uv;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const fragment=`
#include <common>
uniform vec3 uBody,uShadow,uLight,uBody2,uShadow2,uLight2;
uniform vec3 uMapPaper;uniform float uBackdrop;
uniform float uKind,uFlat,uGrain,uTime,uHasTexture,uWaterReveal;uniform vec4 uAnimalWindows[${wildlifeWindows.length}];uniform sampler2D uMap,uShadowMap;
varying vec3 vWorld;varying vec3 vNormal;varying vec2 vUv;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(vec3(i,1)),hash(vec3(i+vec2(1,0),1)),f.x),mix(hash(vec3(i+vec2(0,1),1)),hash(vec3(i+vec2(1),1)),f.x),f.y);}
void main(){
if(uBackdrop<.5&&-vWorld.z>${NORTH_LIMIT.toFixed(1)})discard;
vec3 body=uBody,shadow=uShadow,light=uLight;float kind=uKind;
if(kind==1.){vec2 p=vec2(vWorld.x,-vWorld.z);float n=noise(p*.085)*.77+noise(p*.24+9.)*.23;float a=smoothstep(.49,.63,n);body=mix(body,uBody2,a);shadow=mix(shadow,uShadow2,a);light=mix(light,uLight2,a);}
if(kind==2.){vec3 tex=texture2D(uMap,vUv).rgb;float leaf=smoothstep(-.006,.012,tex.g-tex.r);body=mix(body,uBody2,leaf);shadow=mix(shadow,uShadow2,leaf);light=mix(light,uLight2,leaf);float treeTint=noise(vWorld.xz*.025+3.);body*=.92+.17*treeTint;}
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
float sun=dot(n,normalize(vec3(-.48,.80,.36)))*.5+.5;
float grain=hash(floor(vWorld*max(45.,uGrain*.65)));float paper=hash(vec3(gl_FragCoord.xy,7.));
float shade=smoothstep(.3,.63,sun+(grain-.5)*.22);vec3 pigment=mix(shadow,body,shade);
float lit=smoothstep(.67,.89,sun+(grain-.5)*.45);pigment=mix(pigment,light,lit*.72);
pigment=mix(pigment,body,uFlat*.74);
if(kind==1.||kind==4.){vec2 uv=vec2((vWorld.x+125.)/300.,(-vWorld.z+130.)/270.);float sh=texture2D(uShadowMap,uv).r;pigment*=mix(.69,1.,sh);}
if(kind==3.){float ripple=noise(vWorld.xz*.5+vec2(uTime*.025,0.));pigment=mix(body,light,step(.79,ripple)*.25);}
pigment*=.92+.16*paper;float fleck=step(.965,grain)*.10;pigment=mix(pigment,light,fleck);
// A restrained warm paper haze keeps the same illustrated depth at every stop.
float haze=smoothstep(58.,155.,distance(vWorld,cameraPosition));pigment=mix(pigment,vec3(.78,.63,.31),haze*.025);
float luminance=dot(pigment,vec3(.2126,.7152,.0722));pigment=mix(vec3(luminance),pigment,1.16);
float alpha=1.;
if(uWaterReveal>.5){float reveal=0.;for(int i=0;i<${wildlifeWindows.length};i++){vec4 window=uAnimalWindows[i];float r=length((vWorld.xz-window.xy)/window.zw);reveal=max(reveal,1.-smoothstep(.6,1.,r));}alpha=mix(1.,.28,reveal);}
if(uBackdrop<.5&&uKind!=5.)pigment=mix(pigment,uMapPaper,smoothstep(${(NORTH_LIMIT-3).toFixed(1)},${NORTH_LIMIT.toFixed(1)},-vWorld.z));
gl_FragColor=vec4(max(pigment,vec3(0.)),alpha);
#include <colorspace_fragment>
}`;
const blankTexture=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);blankTexture.needsUpdate=true;
function v3(a){return new THREE.Vector3(...a.slice(0,3))}
// Harmonize the lake, golden meadow, foliage and rosy path with the adjacent scene.
function palette(source){const m={...source};const colors=(body,shadow,light,body2,shadow2,light2)=>{for(const [key,value] of Object.entries({body,shadow,light,body2,shadow2,light2}))if(value)m[key]=new THREE.Color(value).toArray()};
if(m.name.includes('林地'))colors('#efc63a','#ad9630','#ffda4a','#a3b74d','#62813b','#c3ce5b');
else if(m.name.includes('石滩底'))colors('#e8bf3b','#a18d38','#f9d34e','#a6b652','#6e893e','#c2cb65');
else if(m.kind===2)colors('#775335','#38432c','#a27a43','#55833f','#195940','#aeb23b');
else if(m.name.includes('湖水'))colors('#16a7af','#087a92','#46c1b6');
else if(m.name.includes('木板')&&!m.name.startsWith('V02_NATIVE')){const n=Number(m.name.match(/_(\d+)$/)?.[1]||0);colors(['#dba1af','#e5afba','#cc95a5','#dfa5b1'][n%4],'#92616c','#f2c2ca')}
else if(m.name.includes('内侧步道'))colors('#e0a9b6','#a57882','#f1c2c8');
else if(m.name.includes('草叶'))colors('#b1b840','#4e7937','#f2ce3b');
return m}
function makeMaterial(m,map,shadowMap){m=palette(m);return new THREE.ShaderMaterial({name:m.name,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide,uniforms:{uBackdrop:{value:/湖水|山脊/.test(m.name)?1:0},uMapPaper:{value:new THREE.Color('#edcf71')},uBody:{value:v3(m.body)},uShadow:{value:v3(m.shadow)},uLight:{value:v3(m.light)},uBody2:{value:v3(m.body2||m.body)},uShadow2:{value:v3(m.shadow2||m.shadow)},uLight2:{value:v3(m.light2||m.light)},uKind:{value:m.kind},uFlat:{value:m.flat},uGrain:{value:m.grain},uTime:{value:0},uWaterReveal:{value:0},uAnimalWindows:{value:wildlifeWindows.map(window=>new THREE.Vector4(...window))},uHasTexture:{value:map?1:0},uMap:{value:map||blankTexture},uShadowMap:{value:shadowMap}}})}
function paintShadows(data){const c=document.createElement('canvas');c.width=c.height=2048;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,2048,2048);const s=2048/300,sy=2048/270;for(const o of data.objects){if(!o.m.some(id=>data.materials[id]?.kind===2))continue;const m=o.matrix,x=m[12],y=m[13],height=Math.hypot(m[8],m[9],m[10]);if(height<2)continue;const px=(x+125)*s,py=(140-y)*sy;const len=Math.max(4,height*.58*s);ctx.save();ctx.translate(px-1.5*s,py+1*s);ctx.rotate(-.55);const g=ctx.createRadialGradient(0,0,0,0,0,len);g.addColorStop(0,'rgba(36,62,34,.28)');g.addColorStop(1,'rgba(36,62,34,0)');ctx.scale(1,.37);ctx.fillStyle=g;ctx.beginPath();ctx.arc(-len*.4,0,len,0,Math.PI*2);ctx.fill();ctx.restore()}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.NoColorSpace;tex.minFilter=THREE.LinearFilter;return tex}
function geometry(g,buffer){const geo=new THREE.BufferGeometry();for(const [key,size] of [['position',3],['normal',3],['uv',2]]){const view=g[key];geo.setAttribute(key,new THREE.BufferAttribute(new Float32Array(buffer,view.offset,view.length),size))}for(const [start,count,index] of g.groups)geo.addGroup(start,count,index);geo.computeBoundingSphere();return geo}
// Ground-level position halo, carried along the boardwalk route.
const marker=new THREE.Group();scene.add(marker);
const haloMaterial=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{uColor:{value:new THREE.Color('#fff9bd')}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 uColor;varying vec2 vUv;void main(){float r=length(vUv-.5)*2.;float a=(1.-smoothstep(.018,.032,abs(r-.62)))*.85;if(a<.008)discard;gl_FragColor=vec4(uColor,a);
#include <colorspace_fragment>
}`
});
const halo=new THREE.Mesh(new THREE.PlaneGeometry(2.1,2.1),haloMaterial);halo.rotation.x=-Math.PI/2;halo.position.y=.025;marker.add(halo);
const destination=new THREE.Group();scene.add(destination);const destinationHalo=halo.clone();destinationHalo.material=haloMaterial.clone();destinationHalo.material.uniforms.uColor.value=new THREE.Color('#ffe8f2');destinationHalo.scale.setScalar(.8);destination.add(destinationHalo);destination.visible=false;
let look=new THREE.Vector3(),lastTime=performance.now(),snapCamera=true;
function resize(){const size=renderBudget.resize(innerWidth,innerHeight,devicePixelRatio);if(size.changed)renderer.setDrawingBufferSize(size.width,size.height,size.pixelRatio);const aspect=innerWidth/innerHeight;const height=aspect<.75?42:35;camera.left=-height*aspect/2;camera.right=height*aspect/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix()}
resize();addEventListener('resize',resize);
const targetAnchor=new THREE.Vector3(),panOffset=new THREE.Vector3(),viewTarget=new THREE.Vector3();
const smoothView=new THREE.Vector3();let initialView=true;
function updateCamera(p,dt){targetAnchor.copy(p);targetAnchor.y+=4.4;if(snapCamera){look.copy(targetAnchor);snapCamera=false}else look.lerp(targetAnchor,1-Math.exp(-dt*9));viewTarget.copy(look).add(panOffset);const encounterCamera=encounters?.cameraState;if(encounterCamera)viewTarget.copy(encounterCamera.target);viewTarget.z=Math.max(-NORTH_LIMIT+8,viewTarget.z);if(initialView){smoothView.copy(viewTarget);initialView=false}else smoothView.lerp(viewTarget,1-Math.exp(-dt*5));camera.zoom=THREE.MathUtils.damp(camera.zoom,encounterCamera?.zoom??1,5,dt);camera.updateProjectionMatrix();camera.position.copy(smoothView).add(cameraOffset);camera.lookAt(smoothView);camera.updateMatrixWorld();canvas.dataset.cameraAngle='fixed';canvas.dataset.panOffset=panOffset.toArray().map(v=>v.toFixed(3)).join(',');canvas.dataset.cameraPosition=camera.position.toArray().map(v=>v.toFixed(3)).join(',')}
function frame(now){session.requestFrame(frame);const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(!ready||document.hidden)return;if(renderBudget.sample(now,{active:session.active,ready}))resize();
if(moving){const remaining=journeyLength-journeyDistance;const desired=Math.min(4.5,Math.sqrt(Math.max(0,remaining)*14));velocity=THREE.MathUtils.damp(velocity,desired,10,dt);journeyDistance=Math.min(journeyLength,journeyDistance+Math.max(.12,velocity)*dt);current=sampleRoute(journey,journeyLengths,journeyDistance);
if(journeyLength-journeyDistance<.012){current=journey.at(-1);journeyDistance=journeyLength;moving=false;velocity=0;destination.visible=false;status.textContent='已到达';canvas.dataset.arrivals=String(Number(canvas.dataset.arrivals||0)+1)}}
const p=toWorld(current);marker.position.copy(p);marker.visible=!encounters?.busy;updateCamera(p,dt);if(wildlife)wildlife.update(dt);if(encounters)encounters.update(dt,p,{moving,position:current,journey,lengths:journeyLengths,distance:journeyDistance,speed:velocity,forestExit:exitWalk?forestEntrance:null,forestApproach});for(const m of materials)m.uniforms.uTime.value=now/1000;renderer.render(scene,encounters?.activeCamera||camera);if(encounters?.glowLayer!=null)interactionGlow.render(encounters.activeCamera,encounters.glowLayer);
if(current[1]>FOREST_ENTRANCE_NORTH-35)session.prefetchNext();
session.rendered();
const sheepPosition=encounters?.sheepPosition;
if(exitWalk&&shouldExitLake({active:session.active,moving,busy:!!encounters?.busy,walkerPosition:current,sheepPosition,entrance:forestEntrance})){
  exitHold+=dt;
  if(exitHold>=.45)session.next();
}else exitHold=0;
canvas.dataset.moving=String(moving);canvas.dataset.distance=journeyDistance.toFixed(2);canvas.dataset.remaining=(moving?Math.max(0,journeyLength-journeyDistance):0).toFixed(2);canvas.dataset.position=p.toArray().map(v=>v.toFixed(2)).join(',');canvas.dataset.cameraQuaternion=camera.quaternion.toArray().map(v=>v.toFixed(5)).join(',');
}
session.requestFrame(frame);
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
function pickWalkway(e){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(walkwayMeshes,false)[0];if(!hit)return null;const point=[hit.point.x,-hit.point.z,hit.point.y];if(point[1]>NORTH_LIMIT+.01)return null;const projected=nearestOnNetwork(network,point);return projected&&projected.gap<3?projected.point:null}
function walkTo(target){
  const headsToForest=target[1]>=FOREST_ENTRANCE_NORTH-.35;
  const plan=planJourney(network,current,headsToForest?forestEntrance:target);
  if(!plan)return;
  exitWalk=headsToForest;
  exitHold=0;
  journey=plan.points;journeyLengths=cumulative(journey);journeyLength=journeyLengths.at(-1);
  journeyDistance=0;moving=journeyLength>.02;
  destination.position.copy(toWorld(plan.target));destination.visible=moving;
  hint.classList.remove('visible');status.textContent=moving?'正在沿栈道前往点击位置':'已到达';
  canvas.dataset.target=toWorld(plan.target).toArray().map(v=>v.toFixed(2)).join(',');
  canvas.dataset.journeyLength=journeyLength.toFixed(2);canvas.dataset.waypointCount=String(journey.length);
}
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function groundPoint(e,view){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,view);return raycaster.ray.intersectPlane(groundPlane,new THREE.Vector3())}
let pointerStart=null;
function finishPointer(){pointerStart=null;canvas.dataset.panning='false';canvas.style.cursor='grab'}
canvas.addEventListener('pointerdown',e=>{if(!ready||e.button!==0||pointerStart)return;e.preventDefault();if(encounters?.pick(e))return;
const walkway=pickWalkway(e),view=camera.clone();view.updateMatrixWorld();
pointerStart={x:e.clientX,y:e.clientY,id:e.pointerId,kind:walkway?'walk':'pan',dragging:false,view,ground:groundPoint(e,view),pan:panOffset.clone()};canvas.setPointerCapture(e.pointerId);canvas.style.cursor=walkway?'pointer':'grab'});
canvas.addEventListener('pointermove',e=>{if(!ready)return;if(encounters?.busy){encounters.hover(e);return}
if(pointerStart&&e.pointerId===pointerStart.id){const gesture=pointerStart;encounters?.clearHover();
if(gesture.kind==='pan'&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>=5){const ground=groundPoint(e,gesture.view);if(ground&&gesture.ground){gesture.dragging=true;panOffset.copy(gesture.pan).add(gesture.ground).sub(ground);panOffset.y=0;panOffset.x=THREE.MathUtils.clamp(panOffset.x,-45,45);panOffset.z=THREE.MathUtils.clamp(panOffset.z,current[1]-NORTH_LIMIT+8,135+current[1]);canvas.dataset.panning='true';canvas.style.cursor='grabbing';hint.classList.remove('visible');e.preventDefault()}}
return}
if(e.pointerType!=='touch')canvas.style.cursor=encounters?.hover(e)||pickWalkway(e)?'pointer':'grab'});
canvas.addEventListener('pointerup',e=>{if(!pointerStart||e.pointerId!==pointerStart.id)return;const gesture=pointerStart;const tap=Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<9;finishPointer();if(gesture.kind==='walk'&&tap){const target=pickWalkway(e);if(target)walkTo(target)}});
canvas.addEventListener('pointercancel',finishPointer);
canvas.addEventListener('lostpointercapture',e=>{if(pointerStart?.id===e.pointerId)finishPointer()});
canvas.addEventListener('pointerleave',()=>{if(!pointerStart)canvas.style.cursor='grab'});
addEventListener('keydown',e=>{if(e.code==='Escape'){exitWalk=false;moving=false;velocity=0;destination.visible=false;status.textContent='已停下';canvas.dataset.remaining='0.00'}});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;loading.classList.remove('done');loadLabel.textContent='画面暂时中断，刷新页面即可恢复'});
try{
const manifest=await session.manifest(),data=await session.json(new URL(manifest.metadataUrl,new URL('./assets/streaming/manifest.json',import.meta.url)));limitMap(data);forestEntrance=shortenTour(data.route,FOREST_ENTRANCE_NORTH).at(-1);forestApproach=shortenTour(data.route,FOREST_ENTRANCE_NORTH-8).at(-1);canvas.dataset.forestEntrance=forestEntrance.join(',');const buffer=new ArrayBuffer(manifest.bufferBytes);loadLabel.textContent='正在铺开森林与湖水';
const textureNames=[...new Set(data.materials.map(material=>material.texture).filter(Boolean))];
const loader=new THREE.TextureLoader();
const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
const textures=new Map(await Promise.all(textureNames.map(async name=>{
 const texture=await loader.loadAsync('./assets/'+name);
 texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=true;texture.anisotropy=anisotropy;
 return [name,texture];
})));
const shadowMap=paintShadows(data);for(const m of data.materials)materials.push(makeMaterial(m,textures.get(m.texture),shadowMap));const geometries=new Array(data.geometries.length);
async function fillChunk(chunk){const bytes=await streamBytes(chunk);if(!await session.checkpoint())return;for(const segment of chunk.segments)new Uint8Array(buffer,segment.offset,segment.length).set(new Uint8Array(bytes,segment.chunkOffset,segment.length));for(const id of chunk.geometryIds)geometries[id]=geometry(data.geometries[id],buffer);await yieldFrame();}
const originalDeadwood=new THREE.Group();originalDeadwood.name="湖岸原始枯木";root.add(originalDeadwood);
async function addObjects(indices,deferred=false){const batches=new Map();for(const objectIndex of indices){const o=data.objects[objectIndex];if((objectIndex>=3264&&objectIndex<=3271)||objectIndex===3305||objectIndex===3850){const mesh=new THREE.Mesh(geometries[o.g],o.m.map(id=>materials[id]));mesh.name=o.name;mesh.matrixAutoUpdate=false;mesh.matrix.fromArray(o.matrix);originalDeadwood.add(mesh);continue;}if(o.matrix[13]>NORTH_LIMIT-2&&o.m.some(id=>data.materials[id]?.kind===2))continue;const tile=Math.floor(o.matrix[12]/32)+','+Math.floor(o.matrix[13]/32);const key=o.g+'|'+o.m.join(',')+'|'+tile;if(!batches.has(key))batches.set(key,{g:o.g,m:o.m,items:[]});batches.get(key).items.push(o)}
const matrix=new THREE.Matrix4();let batchStarted=performance.now();
for(const batch of batches.values()){const geo=geometries[batch.g];const maxSlot=Math.max(...geo.groups.map(g=>g.materialIndex));const mats=Array.from({length:maxSlot+1},(_,i)=>materials[batch.m[i]??batch.m[0]??0]);const mesh=new THREE.InstancedMesh(geo,mats,batch.items.length);mesh.name=batch.items[0].name;for(let i=0;i<batch.items.length;i++)mesh.setMatrixAt(i,matrix.fromArray(batch.items[i].matrix));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();root.add(mesh);if(/沿岸栈道|南侧T形小码头|红框处短栈桥|北侧细木码头/.test(mesh.name))walkwayMeshes.push(mesh);
 if(deferred&&performance.now()-batchStarted>8){
  await yieldFrame();
  if(!await session.checkpoint())return;
  batchStarted=performance.now();
 }
}
}
for(const chunk of manifest.entry)await fillChunk(chunk);
await addObjects(manifest.entryObjectIndices);
// An opaque lake bed retains the existing water color; localized translucent
// water above it reveals the fish and naturally masks the loons during dives.
const lakeIndex=data.materials.findIndex(m=>m.name.includes('湖水'));
const lakeObject=data.objects.find(o=>o.m.includes(lakeIndex));
if(lakeObject){const bedMaterial=materials[lakeIndex].clone();materials.push(bedMaterial);const bed=new THREE.Mesh(geometries[lakeObject.g],bedMaterial);bed.name='青碧湖床';bed.matrixAutoUpdate=false;bed.matrix.fromArray(lakeObject.matrix);bed.matrix.elements[14]-=3.8;root.add(bed);const water=materials[lakeIndex];water.uniforms.uWaterReveal.value=1;water.transparent=true;water.depthWrite=false;}

network=buildNetwork(data.route);current=[...data.route[data.initial_route_index]];const spot=wildlifeSites.find(s=>s.id===new URLSearchParams(location.search).get('spot'));if(spot)current=spot.pier!==null&&data.piers[spot.pier]?[...data.piers[spot.pier].position]:[...nearestOnNetwork(network,[...spot.center,2.0475]).point];const extraSpot=new URLSearchParams(location.search).get('spot');if(extraSpot==='cabin')current=[...nearestOnNetwork(network,[23.45,24,3.9]).point];if(extraSpot==='deadwood')current=[...nearestOnNetwork(network,[6.5,-10,1.5]).point];if(extraSpot==='end'||extraSpot==='forest-approach')current=[...forestApproach];
canvas.dataset.routeLength=cumulative(data.route).at(-1).toFixed(2);canvas.dataset.pierCount=String(data.piers.length);canvas.dataset.northLimit=String(NORTH_LIMIT);canvas.dataset.modelSource=data.source;canvas.dataset.ready='true';canvas.dataset.navigation='click-to-walk';canvas.dataset.palette='vivid-meadow';canvas.dataset.dragToPan='outside-walkway';canvas.dataset.panning='false';canvas.style.cursor='grab';ready=true;
loadLabel.textContent='准备好了';loading.classList.add('done');hint.classList.remove('visible');
session.defer(async()=>{await addObjects(manifest.deferredSharedObjectIndices,true);for(const chunk of manifest.deferred){await fillChunk(chunk);if(session.disposed)return;await addObjects(chunk.objectIndices,true);}if(session.disposed)return;wildlife=await addWildlife(scene,canvas);encounters=await createEncounters({scene,camera,canvas,wildlife,data,geometries,network,originalDeadwood,onVisit(point){exitWalk=false;moving=false;velocity=0;destination.visible=false;current=[...nearestOnNetwork(network,point).point];panOffset.set(0,0,0);hint.classList.remove('visible')},onResume(){destination.visible=false}});canvas.dataset.detailsReady='true';}).catch(error=>{if(!session.disposed)console.error(error);});

}catch(error){console.error(error);loadLabel.className='fatal';loadLabel.textContent='场景暂时无法打开，请刷新页面重试。';canvas.dataset.error=String(error);session.error(error);}

session.onDispose(()=>{interactionGlow.dispose();disposeScene(scene,renderer,materials);walkwayMeshes.length=materials.length=0;});
addEventListener('visibilitychange',()=>renderBudget.reset());
