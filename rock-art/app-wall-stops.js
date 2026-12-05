import {sceneSession,disposeScene} from '../scene-session.js?v=full-route-20261205';
import * as THREE from './vendor/three.module.js';
import {cumulative,sampleRoute} from './route.js';
import {buildNetwork,nearestOnNetwork,planJourney} from './navigation.js';
import {addSheep} from './sheep.js?v=boardwalk-jump';
import {addWildlife} from './wildlife.js';

const session=sceneSession();
const canvas=document.querySelector('#scene'),loading=document.querySelector('#loading'),loadLabel=document.querySelector('#load-progress');
const hint=document.querySelector('#hint'),status=document.querySelector('#journey-status');
const closeupPrompt=document.querySelector('#closeup-prompt'),closeupMask=document.querySelector('#closeup-mask');
const scene=new THREE.Scene();scene.background=new THREE.Color('#7edbf3');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
const camera=new THREE.OrthographicCamera(-30,30,20,-20,.1,500);const root=new THREE.Group();root.rotation.x=-Math.PI/2;scene.add(root);
const toWorld=(p)=>new THREE.Vector3(p[0],p[2],-p[1]);
const cameraOffset=new THREE.Vector3(-43,48,60); // fixed oblique angle; manual panning translates the view without rotation
const boardwalkMeshes=new Set();
const materials=[],walkwayMeshes=[];let network,current,journey=null,journeyLengths,journeyLength=0,journeyDistance=0,velocity=0,ready=false,moving=false,sheep,updateWildlife;
const vertex=`
attribute float turf;
varying vec3 vWorld;varying vec3 vNormal;varying vec2 vUv;varying float vTurf;
void main(){vTurf=turf;vec4 p=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
mat3 im=mat3(instanceMatrix);n/=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]));n=im*n;p=instanceMatrix*p;
#endif
vec4 wp=modelMatrix*p;vWorld=wp.xyz;vNormal=normalize(mat3(modelMatrix)*n);vUv=uv;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const fragment=`
#include <common>
uniform vec3 uBody,uShadow,uLight,uBody2,uShadow2,uLight2,uRockBody,uRockShadow,uRockLight,uPatina;
uniform float uKind,uFlat,uGrain,uTime,uHasTexture,uPatinaCoverage;uniform sampler2D uMap,uShadowMap;
varying vec3 vWorld;varying vec3 vNormal;varying vec2 vUv;varying float vTurf;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(vec3(i,1)),hash(vec3(i+vec2(1,0),1)),f.x),mix(hash(vec3(i+vec2(0,1),1)),hash(vec3(i+vec2(1),1)),f.x),f.y);}
void main(){
vec3 body=uBody,shadow=uShadow,light=uLight;float kind=uKind;
if(kind==1.||kind==6.){vec2 p=vec2(vWorld.x,-vWorld.z);float n=noise(p*.085)*.77+noise(p*.24+9.)*.23;float a=smoothstep(.49,.63,n);body=mix(body,uBody2,a);shadow=mix(shadow,uShadow2,a);light=mix(light,uLight2,a);}
if(kind==2.){vec3 tex=texture2D(uMap,vUv).rgb;float leaf=smoothstep(-.006,.012,tex.g-tex.r);body=mix(body,uBody2,leaf);shadow=mix(shadow,uShadow2,leaf);light=mix(light,uLight2,leaf);float treeTint=noise(vWorld.xz*.025+3.);body*=.92+.17*treeTint;}
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
float sun=dot(n,normalize(vec3(-.48,.80,.36)))*.5+.5;
float grain=hash(floor(vWorld*max(45.,uGrain*.65)));float paper=hash(vec3(gl_FragCoord.xy,7.));
float shade=smoothstep(.3,.63,sun+(grain-.5)*.22);vec3 pigment=mix(shadow,body,shade);
float lit=smoothstep(.67,.89,sun+(grain-.5)*.45);pigment=mix(pigment,light,lit*.72);
pigment=mix(pigment,body,uFlat*.74);
if(kind==1.||kind==4.||kind==6.){vec2 uv=vec2((vWorld.x+45.)/210.,(-vWorld.z+120.)/240.);float sh=texture2D(uShadowMap,uv).r;pigment*=mix(.69,1.,sh);}
if(kind==6.){vec3 stone=mix(uRockShadow,uRockBody,shade);stone=mix(stone,uRockLight,lit*.72);stone=mix(stone,uRockBody,.12);float patinaMask=noise(vWorld.xz*.32+vWorld.y*.14);stone=mix(stone,uRockLight,smoothstep(.58,.73,patinaMask)*.16);pigment=mix(stone,pigment,smoothstep(.12,.85,vTurf));}
if(kind==9.){float patina=noise(vWorld.xy*.34+vWorld.z*.13);pigment=mix(pigment,uPatina,smoothstep(1.-uPatinaCoverage-.14,1.-uPatinaCoverage+.08,patina)*.65);}
if(kind==7.){pigment=mix(body,light,smoothstep(0.,140.,vWorld.y)*.16);}
if(kind==3.){float ripple=noise(vWorld.xz*.5+vec2(uTime*.025,0.));pigment=mix(body,light,step(.79,ripple)*.25);}
pigment*=.92+.16*paper;float fleck=step(.965,grain)*.10;pigment=mix(pigment,light,fleck);
// A restrained warm paper haze keeps the same illustrated depth at every stop.
float haze=smoothstep(58.,155.,distance(vWorld,cameraPosition));pigment=mix(pigment,vec3(.78,.63,.31),haze*.025);
float luminance=dot(pigment,vec3(.2126,.7152,.0722));pigment=mix(vec3(luminance),pigment,1.16);
float opacity=1.;
if(kind==8.){vec4 motif=texture2D(uMap,vUv);if(motif.a<.02)discard;opacity=motif.a;float weather=noise(vWorld.xy*1.7+vWorld.z*.6);pigment=uBody*(.88+.25*weather);}
gl_FragColor=vec4(max(pigment,vec3(0.)),opacity);
#include <colorspace_fragment>
}`;
const blankTexture=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);blankTexture.needsUpdate=true;
function v3(a){return new THREE.Vector3(...a.slice(0,3))}
function makeMaterial(m,map,shadowMap){return new THREE.ShaderMaterial({name:m.name,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide,transparent:m.kind===8,depthWrite:m.kind!==8,polygonOffset:m.kind===8,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{uPatina:{value:v3(m.patina||m.body)},uPatinaCoverage:{value:m.patinaCoverage||0},uRockBody:{value:v3(m.rockBody||m.body)},uRockShadow:{value:v3(m.rockShadow||m.shadow)},uRockLight:{value:v3(m.rockLight||m.light)},uBody:{value:v3(m.body)},uShadow:{value:v3(m.shadow)},uLight:{value:v3(m.light)},uBody2:{value:v3(m.body2||m.body)},uShadow2:{value:v3(m.shadow2||m.shadow)},uLight2:{value:v3(m.light2||m.light)},uKind:{value:m.kind},uFlat:{value:m.flat},uGrain:{value:m.grain},uTime:{value:0},uHasTexture:{value:map?1:0},uMap:{value:map||blankTexture},uShadowMap:{value:shadowMap}}})}
function paintShadows(data){const c=document.createElement('canvas');c.width=c.height=2048;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,2048,2048);const s=2048/210,sy=2048/240;for(const o of data.objects){if(!o.m.some(id=>data.materials[id]?.kind===2))continue;const m=o.matrix,x=m[12],y=m[13],height=Math.hypot(m[8],m[9],m[10]);if(height<2)continue;const px=(x+45)*s,py=(120-y)*sy;const len=Math.max(4,height*.58*s);ctx.save();ctx.translate(px-1.5*s,py+1*s);ctx.rotate(-.55);const g=ctx.createRadialGradient(0,0,0,0,0,len);g.addColorStop(0,'rgba(36,62,34,.28)');g.addColorStop(1,'rgba(36,62,34,0)');ctx.scale(1,.37);ctx.fillStyle=g;ctx.beginPath();ctx.arc(-len*.4,0,len,0,Math.PI*2);ctx.fill();ctx.restore()}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.NoColorSpace;tex.minFilter=THREE.LinearFilter;return tex}
async function geometryBuffer(){const bytes=await session.bytes('./assets/scene.bin.gz');session.release('./assets/scene.bin.gz');if(new Uint8Array(bytes)[0]===0x1f){const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(stream).arrayBuffer()}return bytes}
async function loadSceneData(filename){
  const response=await fetch('./assets/'+filename);
  if(!response.ok)throw Error(`无法载入场景文件 ${filename}`);
  return response.json();
}
function geometry(g,buffer){const geo=new THREE.BufferGeometry();for(const [key,size] of [['position',3],['normal',3],['uv',2],['turf',1]]){const view=g[key];geo.setAttribute(key,new THREE.BufferAttribute(new Float32Array(buffer,view.offset,view.length),size))}for(const [start,count,index] of g.groups)geo.addGroup(start,count,index);geo.computeBoundingSphere();return geo}
// Navigation rings follow the route and render above the scene geometry.
const marker=new THREE.Group();scene.add(marker);
const haloMaterial=new THREE.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{uColor:{value:new THREE.Color('#fff9bd')}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
uniform vec3 uColor;
varying vec2 vUv;
void main(){
  float radius=length(vUv-.5)*2.;
  float distanceFromRing=radius-.62;
  float stroke=distanceFromRing*28.;
  float glow=distanceFromRing*7.;
  float alpha=(exp(-stroke*stroke)*.92+exp(-glow*glow)*.25)*(1.-smoothstep(.9,1.,radius));
  if(alpha<.008)discard;
  gl_FragColor=vec4(uColor,alpha);
#include <colorspace_fragment>
}`
});
const halo=new THREE.Mesh(new THREE.PlaneGeometry(2.1,2.1),haloMaterial);halo.rotation.x=-Math.PI/2;halo.renderOrder=2;marker.add(halo);
const destination=new THREE.Group();scene.add(destination);const destinationHalo=halo.clone();destinationHalo.material=haloMaterial.clone();destinationHalo.material.uniforms.uColor.value=new THREE.Color('#ffe8f2');destinationHalo.scale.setScalar(.8);destinationHalo.renderOrder=1;destination.add(destinationHalo);destination.visible=false;
let look=new THREE.Vector3(),lastTime=performance.now(),snapCamera=true;
function resize(){renderer.setSize(innerWidth,innerHeight,false);const aspect=innerWidth/innerHeight;const height=aspect<.75?42:35;camera.left=-height*aspect/2;camera.right=height*aspect/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix()}
resize();addEventListener('resize',resize);
const targetAnchor=new THREE.Vector3(),panOffset=new THREE.Vector3(),viewTarget=new THREE.Vector3();
function updateCamera(p,dt){targetAnchor.copy(p);targetAnchor.y+=4.4;targetAnchor.x+=3;targetAnchor.z-=12;if(snapCamera){look.copy(targetAnchor);snapCamera=false}else look.lerp(targetAnchor,1-Math.exp(-dt*9));viewTarget.copy(look).add(panOffset);camera.position.copy(viewTarget).add(cameraOffset);camera.lookAt(viewTarget);camera.updateMatrixWorld();canvas.dataset.cameraAngle='fixed';canvas.dataset.panOffset=panOffset.toArray().map(v=>v.toFixed(3)).join(',');canvas.dataset.cameraPosition=camera.position.toArray().map(v=>v.toFixed(3)).join(',')}

const boardwalkAnchor=new THREE.Vector3(),screenAnchor=new THREE.Vector3();
const downRay=new THREE.Raycaster(),straightDown=new THREE.Vector3(0,-1,0);
let boardwalkPoints,terrainMesh;
const returnStateKey='turuke-trail-before-closeup';
let leaving=false,zoomAnimation,fadeAnimation;
function positionCloseupPrompt(){
  screenAnchor.copy(boardwalkAnchor).project(camera);
  const width=innerWidth,height=innerHeight;
  const x=(screenAnchor.x+1)*width/2,y=(1-screenAnchor.y)*height/2;
  const inView=x>=0&&x<=width&&y>=0&&y<=height;
  if(closeupPrompt.hidden===inView)closeupPrompt.hidden=!inView;
  if(!inView)return;
  const side=x<176?102:-102;
  closeupPrompt.style.left=Math.round(THREE.MathUtils.clamp(x+side,75,width-75))+'px';
  closeupPrompt.style.top=Math.round(THREE.MathUtils.clamp(y+32,27,height-27))+'px';
}

function saveTrailView(){
  try {
    sessionStorage.setItem(returnStateKey,JSON.stringify({
      position:current,
      pan:panOffset.toArray(),
      look:look.toArray(),
    }));
  } catch {
    // The destination still opens when storage is unavailable.
  }
}

function restoreTrailView(){
  const url=new URL(window.location.href);
  const fromCloseup=url.searchParams.get('spot')==='closeup-return';
  const wentBack=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
  if(!fromCloseup&&!wentBack)return;
  if(fromCloseup){
    url.searchParams.delete('spot');
    history.replaceState(history.state,'',url);
  }
  let saved;
  try {
    saved=JSON.parse(sessionStorage.getItem(returnStateKey));
    sessionStorage.removeItem(returnStateKey);
  } catch {
    return;
  }
  const isPoint=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
  if(!saved||![saved.position,saved.pan,saved.look].every(isPoint))return;
  const onTrail=nearestOnNetwork(network,saved.position);
  if(!onTrail||onTrail.gap>0.2)return;
  current=onTrail.point;
  panOffset.fromArray(saved.pan);
  look.fromArray(saved.look);
  snapCamera=false;
}

function boardwalkJump(clickedPoint){
  const nearEntrance=boardwalkPoints[11].clone().project(camera);
  let center=11;
  if(Math.abs(nearEntrance.x)>.73||Math.abs(nearEntrance.y)>.73){
    center=boardwalkPoints.reduce((nearest,point,index)=>{
      const gap=point.distanceToSquared(clickedPoint);
      return gap<nearest.gap?{index,gap}:nearest;
    },{index:11,gap:Infinity}).index;
    center=THREE.MathUtils.clamp(center,4,boardwalkPoints.length-5);
  }
  return [center-4,center+4].map(index=>{
    const landing=boardwalkPoints[index].clone();
    landing.y-=.075;
    const takeoff=landing.clone().add(new THREE.Vector3(-2.55,0,.55));
    downRay.set(new THREE.Vector3(takeoff.x,50,takeoff.z),straightDown);
    const ground=downRay.intersectObject(terrainMesh,false)[0];
    takeoff.y=ground?ground.point.y+.015:landing.y-.4;
    return {takeoff,landing};
  });
}

async function openCloseup(x,y,clickedPoint=boardwalkAnchor){
  if(leaving||!ready)return;
  leaving=true;
  saveTrailView();
  moving=false;
  velocity=0;
  destination.visible=false;
  document.documentElement.classList.add('opening-closeup');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration=reduced?140:760;
  try {
    if(!reduced){
      canvas.dataset.boardwalkSequence='jumping';
      await sheep.jumpToBoardwalk(boardwalkJump(clickedPoint));
      status.textContent='两只小羊跳上了栈道';
      canvas.style.transformOrigin=`${x}px ${y}px`;
      zoomAnimation=canvas.animate([{transform:'scale(1)'},{transform:'scale(1.85)'}],{
        duration,easing:'cubic-bezier(.25,.55,.23,1)',fill:'forwards',
      });
    }
    canvas.dataset.boardwalkSequence='transition';
    fadeAnimation=closeupMask.animate([{opacity:0},{opacity:0,offset:reduced?0.05:0.22},{opacity:1}],{
      duration,easing:'ease-in',fill:'forwards',
    });
    await fadeAnimation.finished;
    window.parent.location.assign(closeupPrompt.href);
  } catch {
    resetCloseup();
  }
}

function resetCloseup(){
  leaving=false;
  zoomAnimation?.cancel();
  fadeAnimation?.cancel();
  sheep?.resetJump();
  delete canvas.dataset.boardwalkSequence;
  canvas.style.removeProperty('transform-origin');
  document.documentElement.classList.remove('opening-closeup');
}
addEventListener('pageshow',event=>{
  if(event.persisted&&leaving)resetCloseup();
});

closeupPrompt.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  event.preventDefault();
  openCloseup((screenAnchor.x+1)*innerWidth/2,(1-screenAnchor.y)*innerHeight/2);
});

function frame(now){session.requestFrame(frame);const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(!ready||document.hidden)return;
if(moving){const remaining=journeyLength-journeyDistance;const desired=Math.min(4.5,Math.sqrt(Math.max(0,remaining)*14));velocity=THREE.MathUtils.damp(velocity,desired,10,dt);journeyDistance=Math.min(journeyLength,journeyDistance+Math.max(.12,velocity)*dt);current=sampleRoute(journey,journeyLengths,journeyDistance);
if(journeyLength-journeyDistance<.012){current=journey.at(-1);journeyDistance=journeyLength;moving=false;velocity=0;destination.visible=false;status.textContent='已到达';canvas.dataset.arrivals=String(Number(canvas.dataset.arrivals||0)+1)}}
const p=toWorld(current);marker.position.copy(p);updateCamera(p,dt);positionCloseupPrompt();sheep.update(p,dt,camera);updateWildlife(p,dt,camera);for(const m of materials)m.uniforms.uTime.value=now/1000;renderer.render(scene,camera);
session.rendered();
canvas.dataset.moving=String(moving);canvas.dataset.distance=journeyDistance.toFixed(2);canvas.dataset.remaining=(moving?Math.max(0,journeyLength-journeyDistance):0).toFixed(2);canvas.dataset.position=p.toArray().map(v=>v.toFixed(2)).join(',');canvas.dataset.cameraQuaternion=camera.quaternion.toArray().map(v=>v.toFixed(5)).join(',');
}
session.requestFrame(frame);
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
function pickWalkway(e){
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
  if(x<0||x>1||y<0||y>1)return null;
  pointer.set(x*2-1,1-y*2);
  raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(walkwayMeshes,false)[0];
  if(!hit)return null;
  if(boardwalkMeshes.has(hit.object))return {closeup:hit.point};
  const point=[hit.point.x,-hit.point.z,hit.point.y];
  const projected=nearestOnNetwork(network,point);
  return projected&&projected.gap<3?{point:projected.point}:null;
}
function walkTo(target){const plan=planJourney(network,current,target);if(!plan)return;journey=plan.points;journeyLengths=cumulative(journey);journeyLength=journeyLengths.at(-1);journeyDistance=0;moving=journeyLength>.02;destination.position.copy(toWorld(plan.target));destination.visible=moving;hint.classList.remove('visible');status.textContent=moving?'正在沿步道前往点击位置':'已到达';canvas.dataset.target=toWorld(plan.target).toArray().map(v=>v.toFixed(2)).join(',');canvas.dataset.journeyLength=journeyLength.toFixed(2);canvas.dataset.waypointCount=String(journey.length)}
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function groundPoint(e,view){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,view);return raycaster.ray.intersectPlane(groundPlane,new THREE.Vector3())}
let pointerStart=null;
function finishPointer(onWalkway=false){
  pointerStart=null;
  canvas.dataset.panning='false';
  canvas.style.cursor=onWalkway?'pointer':'grab';
}
canvas.addEventListener('pointerdown',e=>{if(!ready||leaving||e.button!==0||pointerStart)return;canvas.focus({preventScroll:true});e.preventDefault();
const walkway=pickWalkway(e),view=camera.clone();view.updateMatrixWorld();
pointerStart={x:e.clientX,y:e.clientY,id:e.pointerId,kind:walkway?'walk':'pan',dragging:false,view,ground:groundPoint(e,view),pan:panOffset.clone()};canvas.setPointerCapture(e.pointerId);canvas.style.cursor=walkway?'pointer':'grab'});
canvas.addEventListener('pointermove',e=>{if(!ready)return;
if(pointerStart&&e.pointerId===pointerStart.id){const gesture=pointerStart;
if(gesture.kind==='pan'&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>=5){const ground=groundPoint(e,gesture.view);if(ground&&gesture.ground){gesture.dragging=true;panOffset.copy(gesture.pan).add(gesture.ground).sub(ground);panOffset.y=0;canvas.dataset.panning='true';canvas.style.cursor='grabbing';hint.classList.remove('visible');e.preventDefault()}}
return}
if(e.pointerType!=='touch')canvas.style.cursor=pickWalkway(e)?'pointer':'grab'});
canvas.addEventListener('pointerup',e=>{
  if(!pointerStart||e.pointerId!==pointerStart.id)return;
  const gesture=pointerStart;
  const tap=Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<9;
  const target=pickWalkway(e);
  finishPointer(e.pointerType!=='touch'&&target!==null);
  if(gesture.kind!=='walk'||!tap||!target)return;
  if(target.closeup)openCloseup(e.clientX,e.clientY,target.closeup);
  else walkTo(target.point);
});
canvas.addEventListener('pointercancel',e=>{if(pointerStart?.id===e.pointerId)finishPointer()});
canvas.addEventListener('lostpointercapture',e=>{if(pointerStart?.id===e.pointerId)finishPointer()});
canvas.addEventListener('pointerleave',()=>{if(!pointerStart)canvas.style.cursor='grab'});
canvas.addEventListener('keydown',e=>{if(e.code==='Escape'){moving=false;velocity=0;destination.visible=false;status.textContent='已停下';canvas.dataset.remaining='0.00'}});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;loading.classList.remove('done');loadLabel.textContent='画面暂时中断，刷新页面即可恢复';session.error(Error(loadLabel.textContent))});
try{
const [data,buffer,clips,encounters]=await Promise.all([session.json('./assets/scene.json'),geometryBuffer(),loadSceneData('animal-walks.json'),loadSceneData('wildlife-wall-stops.json')]);loadLabel.textContent='正在铺开岩画与湖水';
const textures=new Map();for(const m of data.materials)if(m.texture&&!textures.has(m.texture)){const tex=await new THREE.TextureLoader().loadAsync('./assets/'+m.texture);tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=true;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());textures.set(m.texture,tex)}
const shadowMap=paintShadows(data);for(const m of data.materials)materials.push(makeMaterial(m,textures.get(m.texture),shadowMap));const geometries=data.geometries.map(g=>geometry(g,buffer));
const batches=new Map();for(const o of data.objects){const tile=Math.floor(o.matrix[12]/32)+','+Math.floor(o.matrix[13]/32);const key=o.g+'|'+o.m.join(',')+'|'+tile;if(!batches.has(key))batches.set(key,{g:o.g,m:o.m,items:[]});batches.get(key).items.push(o)}
for(const batch of batches.values()){const geo=geometries[batch.g];const maxSlot=Math.max(...geo.groups.map(g=>g.materialIndex));const mats=Array.from({length:maxSlot+1},(_,i)=>materials[batch.m[i]??batch.m[0]??0]);const mesh=new THREE.InstancedMesh(geo,mats,batch.items.length);mesh.name=batch.items[0].name;for(let i=0;i<batch.items.length;i++)mesh.setMatrixAt(i,new THREE.Matrix4().fromArray(batch.items[i].matrix));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();root.add(mesh);
const isBoardwalk=/^(岩壁前木栈道_板|栈道支撑)/.test(mesh.name);
if(mesh.name.startsWith('坡地_'))terrainMesh=mesh;
if(isBoardwalk)boardwalkMeshes.add(mesh);
if(isBoardwalk||/徒步小径|贴坡连接小径/.test(mesh.name))walkwayMeshes.push(mesh)}
network=buildNetwork(data.route);current=[...data.route[data.initial_route_index]];
boardwalkPoints=data.paths.boardwalk.map(toWorld);
boardwalkAnchor.copy(boardwalkPoints[Math.floor(boardwalkPoints.length/2)]);
restoreTrailView();
const sheepStart=data.route.reduce((nearest,point,index)=>{
  const gap=Math.hypot(point[0]-current[0],point[1]-current[1],point[2]-current[2]);
  return gap<nearest.gap?{index,gap}:nearest;
},{index:data.initial_route_index,gap:Infinity});
[sheep,updateWildlife]=await Promise.all([
  addSheep(scene,data.route,sheepStart.index,toWorld,clips),
  addWildlife(scene,encounters,clips,toWorld),
]);
canvas.dataset.routeLength=cumulative(data.route).at(-1).toFixed(2);canvas.dataset.pathCount='3';canvas.dataset.modelSource=data.source;canvas.dataset.ready='true';canvas.dataset.navigation='click-to-walk';canvas.dataset.palette='source-pastel-turuke';canvas.dataset.dragToPan='outside-walkway';canvas.dataset.panning='false';canvas.style.cursor='grab';ready=true;
loadLabel.textContent='准备好了';loading.classList.add('done');hint.classList.add('visible');setTimeout(()=>hint.classList.remove('visible'),6500);
}catch(error){console.error(error);loadLabel.className='fatal';loadLabel.textContent='场景暂时无法打开，请刷新页面重试。';canvas.dataset.error=String(error);session.error(error);}

session.onDispose(()=>disposeScene(scene,renderer,materials));
