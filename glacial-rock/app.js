import {sceneSession,disposeScene} from '../scene-session.js?v=full-route-20261205';
import * as THREE from './vendor/three.module.js';
import {cumulative,sampleRoute} from './route.js';
import {buildNetwork,observationRoute,pickWalkablePoint,planJourney} from './navigation.js?v=observation-exit-20261205';
import {createGlacialEncounters} from './glacial-encounters.js?v=map-icon-20261205';
import {createForestChase} from './forest-chase.js?v=glacial-16';
import {createSheepFollowers} from './sheep-followers.js?v=full-route-20261205';
import {createInteractionGlow} from './interaction-glow.js';

const session=sceneSession();
const canvas=document.querySelector('#scene'),loading=document.querySelector('#loading'),loadLabel=document.querySelector('#load-progress');
const sheep=createSheepFollowers(canvas);
const hint=document.querySelector('#hint'),status=document.querySelector('#journey-status');
const scene=new THREE.Scene();scene.background=new THREE.Color('#7edbf3');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
const camera=new THREE.OrthographicCamera(-30,30,20,-20,.1,500);
camera.zoom=1.12;
const root=new THREE.Group();root.rotation.x=-Math.PI/2;scene.add(root);
const toWorld=(p)=>new THREE.Vector3(p[0],p[2],-p[1]);
const cameraOffset=new THREE.Vector3(-43,48,60); // fixed oblique angle; manual panning translates the view without rotation
let encounters=null, forestChase=null;const glow=createInteractionGlow(renderer,scene);
const materials=[],walkwayMeshes=[];let network,current,journey=null,journeyLengths,journeyLength=0,journeyDistance=0,velocity=0,ready=false,moving=false,exit=null;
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
uniform vec3 uBody,uShadow,uLight,uBody2,uShadow2,uLight2,uRockBody,uRockShadow,uRockLight;
uniform float uKind,uFlat,uGrain,uTime,uHasTexture,uInspection;uniform sampler2D uMap,uShadowMap;
varying vec3 vWorld;varying vec3 vNormal;varying vec2 vUv;varying float vTurf;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(vec3(i,1)),hash(vec3(i+vec2(1,0),1)),f.x),mix(hash(vec3(i+vec2(0,1),1)),hash(vec3(i+vec2(1),1)),f.x),f.y);}
void main(){
vec3 body=uBody,shadow=uShadow,light=uLight;float kind=uKind;
if(kind==1.||kind==6.){vec2 p=vec2(vWorld.x,-vWorld.z);float n=noise(p*.085)*.77+noise(p*.24+9.)*.23;float a=smoothstep(.49,.63,n);body=mix(body,uBody2,a);shadow=mix(shadow,uShadow2,a);light=mix(light,uLight2,a);}
if(kind==2.){vec3 tex=texture2D(uMap,vUv).rgb;float leaf=smoothstep(-.006,.012,tex.g-tex.r);body=mix(body,uBody2,leaf);shadow=mix(shadow,uShadow2,leaf);light=mix(light,uLight2,leaf);float treeTint=noise(vWorld.xz*.025+3.);body*=.92+.17*treeTint;}
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
vec3 sunDirection=kind==6.?mix(vec3(-.48,.80,.36),vec3(.50,.80,-.30),uInspection):vec3(-.48,.80,.36);
float sun=dot(n,normalize(sunDirection))*.5+.5;
float grain=hash(floor(vWorld*max(45.,uGrain*.65)));float paper=hash(vec3(gl_FragCoord.xy,7.));
float shade=smoothstep(.3,.63,sun+(grain-.5)*.22);vec3 pigment=mix(shadow,body,shade);
float lit=smoothstep(.67,.89,sun+(grain-.5)*.45);pigment=mix(pigment,light,lit*.72);
pigment=mix(pigment,body,uFlat*.74);
if(kind==1.||kind==4.||kind==6.){vec2 uv=vec2((vWorld.x+45.)/210.,(-vWorld.z+120.)/240.);float sh=texture2D(uShadowMap,uv).r;pigment*=mix(.69,1.,sh);}
if(kind==6.){vec3 stone=mix(uRockShadow,uRockBody,shade);stone=mix(stone,uRockLight,lit*.72);stone=mix(stone,uRockBody,.12);float patinaMask=noise(vWorld.xz*.32+vWorld.y*.14);stone=mix(stone,uRockLight,smoothstep(.58,.73,patinaMask)*.16);pigment=mix(stone,pigment,smoothstep(.12,.85,vTurf));}
if(kind==7.){pigment=mix(body,light,smoothstep(0.,140.,vWorld.y)*.16);}
if(kind==3.){float ripple=noise(vWorld.xz*.5+vec2(uTime*.025,0.));pigment=mix(body,light,step(.79,ripple)*.25);}
pigment*=.92+.16*paper;float fleck=step(.965,grain)*.10;pigment=mix(pigment,light,fleck);
// A restrained warm paper haze keeps the same illustrated depth at every stop.
float haze=smoothstep(58.,155.,distance(vWorld,cameraPosition));pigment=mix(pigment,vec3(.78,.63,.31),haze*.025);
float luminance=dot(pigment,vec3(.2126,.7152,.0722));pigment=mix(vec3(luminance),pigment,1.16);
gl_FragColor=vec4(max(pigment,vec3(0.)),1.);
#include <colorspace_fragment>
}`;
const blankTexture=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);blankTexture.needsUpdate=true;
function v3(a){return new THREE.Vector3(...a.slice(0,3))}
function makeMaterial(m,map,shadowMap){return new THREE.ShaderMaterial({name:m.name,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide,uniforms:{uInspection:{value:0},uRockBody:{value:v3(m.rockBody||m.body)},uRockShadow:{value:v3(m.rockShadow||m.shadow)},uRockLight:{value:v3(m.rockLight||m.light)},uBody:{value:v3(m.body)},uShadow:{value:v3(m.shadow)},uLight:{value:v3(m.light)},uBody2:{value:v3(m.body2||m.body)},uShadow2:{value:v3(m.shadow2||m.shadow)},uLight2:{value:v3(m.light2||m.light)},uKind:{value:m.kind},uFlat:{value:m.flat},uGrain:{value:m.grain},uTime:{value:0},uHasTexture:{value:map?1:0},uMap:{value:map||blankTexture},uShadowMap:{value:shadowMap}}})}
function paintShadows(data){const c=document.createElement('canvas');c.width=c.height=2048;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,2048,2048);const s=2048/210,sy=2048/240;for(const o of data.objects){if(!o.m.some(id=>data.materials[id]?.kind===2))continue;const m=o.matrix,x=m[12],y=m[13],height=Math.hypot(m[8],m[9],m[10]);if(height<2)continue;const px=(x+45)*s,py=(120-y)*sy;const len=Math.max(4,height*.58*s);ctx.save();ctx.translate(px-1.5*s,py+1*s);ctx.rotate(-.55);const g=ctx.createRadialGradient(0,0,0,0,0,len);g.addColorStop(0,'rgba(36,62,34,.28)');g.addColorStop(1,'rgba(36,62,34,0)');ctx.scale(1,.37);ctx.fillStyle=g;ctx.beginPath();ctx.arc(-len*.4,0,len,0,Math.PI*2);ctx.fill();ctx.restore()}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.NoColorSpace;tex.minFilter=THREE.LinearFilter;return tex}
async function geometryBuffer(){const bytes=await session.bytes('./assets/scene.bin.gz');session.release('./assets/scene.bin.gz');if(new Uint8Array(bytes)[0]===0x1f){const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(stream).arrayBuffer()}return bytes}
function geometry(g,buffer){const geo=new THREE.BufferGeometry();for(const [key,size] of [['position',3],['normal',3],['uv',2],['turf',1]]){const view=g[key];geo.setAttribute(key,new THREE.BufferAttribute(new Float32Array(buffer,view.offset,view.length),size))}for(const [start,count,index] of g.groups)geo.addGroup(start,count,index);geo.computeBoundingSphere();return geo}
// Ground-level position halo, carried along the boardwalk route.
const marker=new THREE.Group();scene.add(marker);
const haloMaterial=new THREE.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{uColor:{value:new THREE.Color('#fff9bd')}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 uColor;varying vec2 vUv;void main(){float r=length(vUv-.5)*2.;float ring=exp(-pow((r-.62)*28.,2.));float glow=exp(-pow((r-.62)*7.,2.))*.25;float a=(ring*.92+glow)*(1.-smoothstep(.9,1.,r));if(a<.008)discard;gl_FragColor=vec4(uColor,a);
#include <colorspace_fragment>
}`
});
const halo=new THREE.Mesh(new THREE.PlaneGeometry(2.1,2.1),haloMaterial);halo.rotation.x=-Math.PI/2;halo.position.y=.06;halo.renderOrder=20;marker.add(halo);
const exitHalo=halo.clone();exitHalo.visible=false;scene.add(exitHalo);
const destination=new THREE.Group();scene.add(destination);const destinationHalo=halo.clone();destinationHalo.material=haloMaterial.clone();destinationHalo.material.uniforms.uColor.value=new THREE.Color('#ffe8f2');destinationHalo.scale.setScalar(.8);destination.add(destinationHalo);destination.visible=false;
let look=new THREE.Vector3(),lastTime=performance.now(),snapCamera=true;
function resize(){renderer.setSize(innerWidth,innerHeight,false);const aspect=innerWidth/innerHeight;const height=aspect<.75?62:52;camera.left=-height*aspect/2;camera.right=height*aspect/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix()}
resize();addEventListener('resize',resize);
const targetAnchor=new THREE.Vector3(),panOffset=new THREE.Vector3(),viewTarget=new THREE.Vector3();
function updateCamera(p,dt){targetAnchor.copy(p);targetAnchor.y+=4.4;targetAnchor.z-=12;if(snapCamera){look.copy(targetAnchor);snapCamera=false}else look.lerp(targetAnchor,1-Math.exp(-dt*9));viewTarget.copy(look).add(panOffset);camera.position.copy(viewTarget).add(cameraOffset);camera.lookAt(viewTarget);camera.updateMatrixWorld();canvas.dataset.cameraAngle='fixed';canvas.dataset.panOffset=panOffset.toArray().map(v=>v.toFixed(3)).join(',');canvas.dataset.cameraPosition=camera.position.toArray().map(v=>v.toFixed(3)).join(',')}
function frame(now){session.requestFrame(frame);const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(!ready||document.hidden)return;
if(moving){const remaining=journeyLength-journeyDistance;const desired=Math.min(4.5,Math.sqrt(Math.max(0,remaining)*14));velocity=THREE.MathUtils.damp(velocity,desired,10,dt);journeyDistance=Math.min(journeyLength,journeyDistance+Math.max(.12,velocity)*dt);current=sampleRoute(journey,journeyLengths,journeyDistance);
if(journeyLength-journeyDistance<.012){current=journey.at(-1);if(Math.hypot(current[0]-exit[0],current[1]-exit[1])<.08)current=exit;journeyDistance=journeyLength;moving=false;velocity=0;destination.visible=false;status.textContent='已到达';canvas.dataset.arrivals=String(Number(canvas.dataset.arrivals||0)+1)}}
const exitGap=Math.hypot(current[0]-exit[0],current[1]-exit[1]);
const followingExit=!moving&&!encounters?.busy&&exitGap<.08;
exitHalo.visible=!encounters?.busy&&exitGap<22&&!followingExit;
const p=toWorld(current);marker.position.copy(p);marker.visible=encounters?.showingWalkScene??true;updateCamera(p,dt);for(const m of materials){m.uniforms.uTime.value=now/1000;m.uniforms.uInspection.value=encounters?.rockCloseup||0;}encounters?.update(dt);forestChase?.update(dt,encounters.showingWalkScene);renderer.render(encounters?.activeScene||scene,encounters?.activeCamera||camera);if(encounters?.glowLayer!==null&&encounters)glow.render(camera,encounters.glowLayer);
const sheepArrived=sheep.update(p,camera,dt,encounters?.showingWalkScene??true,followingExit);
if(session.active&&exitGap<55)session.prefetchNext();
if(session.active&&followingExit&&sheepArrived)session.next();
session.rendered();
canvas.dataset.moving=String(moving);canvas.dataset.distance=journeyDistance.toFixed(2);canvas.dataset.remaining=(moving?Math.max(0,journeyLength-journeyDistance):0).toFixed(2);canvas.dataset.position=p.toArray().map(v=>v.toFixed(2)).join(',');canvas.dataset.cameraQuaternion=camera.quaternion.toArray().map(v=>v.toFixed(5)).join(',');
}
session.requestFrame(frame);
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
function pickPath(e){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(walkwayMeshes,false)[0];if(!hit)return null;const point=[hit.point.x,-hit.point.z,hit.point.y];return pickWalkablePoint(network,point)}
function walkTo(target){const routeTarget=Math.hypot(target[0]-exit[0],target[1]-exit[1])<=.9?exit:target;const plan=planJourney(network,current,routeTarget);if(!plan)return;journey=plan.points;journeyLengths=cumulative(journey);journeyLength=journeyLengths.at(-1);journeyDistance=0;moving=journeyLength>.02;destination.position.copy(toWorld(plan.target));destination.visible=moving;hint.classList.remove('visible');status.textContent=moving?'正在沿步道前往点击位置':'已到达';canvas.dataset.target=toWorld(plan.target).toArray().map(v=>v.toFixed(2)).join(',');canvas.dataset.journeyLength=journeyLength.toFixed(2);canvas.dataset.waypointCount=String(journey.length)}
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function groundPoint(e,view){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,view);return raycaster.ray.intersectPlane(groundPlane,new THREE.Vector3())}
let pointerStart=null;
function finishPointer(){pointerStart=null;canvas.dataset.panning='false';canvas.style.cursor='grab'}
canvas.addEventListener('pointerdown',e=>{if(!ready||encounters?.busy||(!moving&&current===exit)||e.button!==0||pointerStart)return;canvas.focus({preventScroll:true});e.preventDefault();
const walkway=pickPath(e),view=camera.clone();view.updateMatrixWorld();
pointerStart={x:e.clientX,y:e.clientY,id:e.pointerId,kind:walkway?'walk':'pan',dragging:false,view,ground:groundPoint(e,view),pan:panOffset.clone()};canvas.setPointerCapture(e.pointerId);canvas.style.cursor=walkway?'pointer':'grab'});
canvas.addEventListener('pointermove',e=>{if(!ready||encounters?.busy)return;
if(pointerStart&&e.pointerId===pointerStart.id){const gesture=pointerStart;
if(gesture.kind==='pan'&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>=5){const ground=groundPoint(e,gesture.view);if(ground&&gesture.ground){gesture.dragging=true;panOffset.copy(gesture.pan).add(gesture.ground).sub(ground);panOffset.y=0;canvas.dataset.panning='true';canvas.style.cursor='grabbing';hint.classList.remove('visible');e.preventDefault()}}
return}
if(e.pointerType!=='touch')canvas.style.cursor=encounters?.hover(e)||pickPath(e)?'pointer':'grab'});
canvas.addEventListener('pointerup',e=>{if(!pointerStart||e.pointerId!==pointerStart.id)return;const gesture=pointerStart;const tap=Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<9;finishPointer();if(tap&&encounters?.pick(e))return;if(gesture.kind==='walk'&&tap){const target=pickPath(e);if(target)walkTo(target)}});
canvas.addEventListener('pointercancel',finishPointer);
canvas.addEventListener('lostpointercapture',e=>{if(pointerStart?.id===e.pointerId)finishPointer()});
canvas.addEventListener('pointerleave',()=>{if(!pointerStart)canvas.style.cursor='grab'});
canvas.addEventListener('keydown',e=>{if(e.code==='Escape'){moving=false;velocity=0;destination.visible=false;status.textContent='已停下';canvas.dataset.remaining='0.00'}});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;loading.classList.remove('done');loadLabel.textContent='画面暂时中断，刷新页面即可恢复';session.error(Error(loadLabel.textContent))});
try{
const [data,buffer]=await Promise.all([session.json('./assets/scene.json?v=tree-colors-2'),geometryBuffer()]);loadLabel.textContent='正在铺开岩坡与湖水';
const textures=new Map();for(const m of data.materials)if(m.texture&&!textures.has(m.texture)){const tex=await new THREE.TextureLoader().loadAsync('./assets/'+m.texture);tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=true;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());textures.set(m.texture,tex)}
const shadowMap=paintShadows(data);for(const m of data.materials)materials.push(makeMaterial(m,textures.get(m.texture),shadowMap));const geometries=data.geometries.map(g=>geometry(g,buffer));
const batches=new Map();for(const o of data.objects){const tile=Math.floor(o.matrix[12]/32)+','+Math.floor(o.matrix[13]/32);const key=o.g+'|'+o.m.join(',')+'|'+tile;if(!batches.has(key))batches.set(key,{g:o.g,m:o.m,items:[]});batches.get(key).items.push(o)}
for(const batch of batches.values()){const geo=geometries[batch.g];const maxSlot=Math.max(...geo.groups.map(g=>g.materialIndex));const mats=Array.from({length:maxSlot+1},(_,i)=>materials[batch.m[i]??batch.m[0]??0]);const mesh=new THREE.InstancedMesh(geo,mats,batch.items.length);mesh.name=batch.items[0].name;for(let i=0;i<batch.items.length;i++)mesh.setMatrixAt(i,new THREE.Matrix4().fromArray(batch.items[i].matrix));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();root.add(mesh);if(/沿岸主步道|羊背石观察支路/.test(mesh.name))walkwayMeshes.push(mesh)}
const route=observationRoute(data);
network=buildNetwork(route);exit=route.at(-1);
exitHalo.position.copy(toWorld(exit));exitHalo.position.y+=.06;
const nearExit=new URLSearchParams(location.search).get('spot')==='exit-approach';
current=[...(nearExit?route.at(-3):route[0])];
session.defer(async()=>{encounters=await createGlacialEncounters({scene,camera,canvas,onVisit(){moving=false;velocity=0;destination.visible=false;hint.classList.remove('visible')},onResume(){}});
forestChase=createForestChase({
  scene,camera,data,toWorld,
  canStart:()=>!encounters.busy,
  onDiscover:encounters.showForestStory,
});}).catch(error=>{if(!session.disposed)console.error(error);});
const start=data.initial_route_index;
const history=nearExit?route.slice(-20,-2):data.route.slice(Math.max(0,start-80),start+1);
sheep.seed(history.map(point=>toWorld(point).toArray()));
canvas.dataset.routeLength=cumulative(route).at(-1).toFixed(2);canvas.dataset.pathCount='1';canvas.dataset.routeExit=toWorld(exit).toArray().join(',');canvas.dataset.modelSource=data.source;canvas.dataset.ready='true';canvas.dataset.navigation='click-to-walk';canvas.dataset.palette='source-pastel-glacial';canvas.dataset.dragToPan='outside-walkway';canvas.dataset.panning='false';canvas.style.cursor='grab';ready=true;
loadLabel.textContent='准备好了';loading.classList.add('done');loading.setAttribute('aria-hidden','true');
}catch(error){console.error(error);loadLabel.className='fatal';loadLabel.textContent='场景暂时无法打开，请刷新页面重试。';canvas.dataset.error=String(error);session.error(error);}

session.onDispose(()=>disposeScene(scene,renderer,materials));
