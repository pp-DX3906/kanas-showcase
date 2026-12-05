import * as THREE from './vendor/three.module.js';
import {nearestOnNetwork,planJourney} from './navigation.js';
import {cumulative,sampleRoute} from './route.js';
import {aheadOfWalker,stepOnNetwork} from './companion.js';
import {createDeadwoodEcology} from './deadwood.js';
import {createWoodlandLife} from './woodland-life.js';
import {FOREST_ENTRANCE_NORTH} from './world-limits.js?v=sheep-gate-20261205';

const world=p=>new THREE.Vector3(p[0],p[2],-p[1]);
const sheepBoardwalkApproach=[
  [20.85,26.76,2.55], [16.5,26.75,2.55], [13.65,27.2,2.54], [11.8,27.2,2.53], [8.25,24.95,2.47], [6.3,24.3,2.08],
];
const features=[
  {id:'taimen',chapter:0,title:'哲罗鲑',point:[-14.5,-45.7,-.6],near:[-1,3.0,36.4],aim:[-14.5,-.72,45.7],fov:46},
  {id:'deadwood',chapter:1,title:'湖岸枯木',point:[6.5,-10,1.5],near:[12.3,5.3,12.5],aim:[6.85,1.2,10],fov:43},
  {id:'grayling',chapter:2,title:'北极茴鱼',point:[-18,0,-.6],near:[-10,3.0,.4],aim:[-17.2,-1.1,2.5],fov:48},
  {id:'cabin',chapter:3,title:'林间柴房',point:[23.45,24,3.9],near:[16.8,4.5,-22.5],aim:[23.45,3.95,-24],fov:43},
  {id:'loon',chapter:5,title:'黑喉潜鸟',point:[-18,40,0],near:[-10.193625,2.798125,-45.97375],aim:[-18,-.2,-40],fov:38},
];

export async function createEncounters({scene,camera,canvas,wildlife,data,geometries,network,originalDeadwood,onVisit,onResume}){
  const response=await fetch('./assets/lakeshore-copy.json?v=lakeshore-update-20261205');if(!response.ok)throw Error('湖岸文案未能载入');
  const chapters=await response.json();
  const deadwood=createDeadwoodEcology(scene,originalDeadwood,canvas);let encounterSerial=0,deadwoodPrewarmed=false;
  const ui=document.createElement('div');ui.className='encounter-ui';
  ui.innerHTML=`<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs><clipPath id="story-blob" clipPathUnits="objectBoundingBox"><path d="M.06,.035 C.17,-.008 .26,.025 .34,.018 S.49,-.008 .61,.024 S.84,-.01 .91,.04 C.988,.057 1.01,.18 .988,.34 S.955,.56 .975,.73 C.986,.89 .94,.958 .86,.974 C.75,1 .64,.962 .53,.983 S.34,.975 .24,.99 C.10,1 .045,.975 .022,.912 C-.005,.85 .02,.73 .023,.62 S.002,.43 .028,.29 C.026,.18 .026,.08 .06,.035Z"/></clipPath><clipPath id="label-blob" clipPathUnits="objectBoundingBox"><path d="M.075,.055 C.2,-.008 .35,.05 .5,.035 S.73,.0 .9,.045 C.982,.06 1.005,.22 .985,.43 S1.005,.73 .96,.89 C.925,1 .76,.962 .59,.975 S.31,.956 .15,.985 C.045,.998 .007,.88 .018,.69 S-.002,.36 .025,.22 C.035,.12 .04,.075 .075,.055Z"/></clipPath><filter id="sheep-chroma" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" result="green" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1 1.2 -1 0 0"/><feComponentTransfer in="green" result="key"><feFuncA type="linear" slope="4" intercept="-.5"/></feComponentTransfer><feComposite in="SourceGraphic" in2="key" operator="out"/></filter></defs></svg>
    <button class="encounter-close" hidden aria-label="关闭介绍，返回步道">关闭 ×</button>
    <section class="story-card" hidden role="dialog" aria-modal="true" aria-labelledby="story-title"><h1 id="story-title"></h1><p aria-live="polite"></p><div class="story-actions"></div></section>

    <div class="encounter-tip">点击动物或物件，听听湖岸的故事</div>
    <div class="sheep-actor" hidden aria-label="从柴房后走出的岩画小羊"><div class="sheep-shadow"></div><div class="sprite-crop"><img class="sheep-frame" src="./assets/sheep-walk.gif" alt="岩画小羊走路动画"><canvas class="sheep-frame sheep-idle" hidden aria-hidden="true"></canvas></div></div>`;
  document.body.append(ui);
  const card=ui.querySelector('.story-card'),closeButton=ui.querySelector('.encounter-close'),tip=ui.querySelector('.encounter-tip'),sheep=ui.querySelector('.sheep-actor');
  const life=createWoodlandLife({ui,canvas,deadwood,onReturn:close});
  const walkingImage=sheep.querySelector('img'),idleFrame=sheep.querySelector('.sheep-idle');
  let idleReady=false,sheepWalking=false,guideJoined=false,exitGuide=false,lastWalker=null,joinPoints=null,joinLengths=null,joinDistance=0,endAnnounced=false;
  function walking(value){
    sheepWalking=value;walkingImage.hidden=!value&&idleReady;idleFrame.hidden=value||!idleReady;canvas.dataset.sheepWalking=String(value);
  }
  function freezeFrame(){if(!walkingImage.naturalWidth)return;idleFrame.width=walkingImage.naturalWidth;idleFrame.height=walkingImage.naturalHeight;idleFrame.getContext('2d').drawImage(walkingImage,0,0);idleReady=true;walking(sheepWalking)}
  walkingImage.addEventListener('load',freezeFrame);if(walkingImage.complete)freezeFrame();
  const nearCamera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.06,900);
  const originalBackground=scene.background,sky=new THREE.Color('#add9e5');
  let mode='explore',active=null,page=0,cameraState=null;
  let nearActive=false,nearTransition=null,nearElapsed=0,nearReturning=false,nearFrame={x:-.155,y:.035},nearFrameBlend=0;
  const currentNearAim=new THREE.Vector3(),nearPosition=new THREE.Vector3(),nearAim=new THREE.Vector3(),startPosition=new THREE.Vector3(),startAim=new THREE.Vector3();
  const viewDistance=new THREE.Vector3(-43,48,60).length();
  function farAim(){return camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(viewDistance))}
  function farFov(){return THREE.MathUtils.radToDeg(2*Math.atan((camera.top-camera.bottom)/(2*camera.zoom*viewDistance)))}
  function composeNear(){const w=innerWidth,h=innerHeight;nearCamera.aspect=w/h;nearCamera.setViewOffset(w,h,w<650?0:w*nearFrame.x,w<650?h*.19:h*nearFrame.y,w,h);nearCamera.updateProjectionMatrix()}
  function beginNear(feature){
    nearFrame=['taimen','grayling','loon'].includes(feature.id)?{x:.03,y:.10}:feature.id==='deadwood'?{x:-.08,y:.035}:{x:-.155,y:.035};const view=nearActive?nearCamera:camera;startPosition.copy(view.position);startAim.copy(nearActive?currentNearAim:farAim());
    nearPosition.fromArray(feature.near);nearAim.fromArray(feature.aim);nearTransition={position:startPosition.clone(),aim:startAim.clone(),fov:nearActive?nearCamera.fov:farFov(),endFov:feature.fov||43,frameStart:nearActive?nearFrameBlend:0};nearElapsed=0;nearReturning=false;nearActive=true;composeNear();scene.background=sky;
  }
  function returnToWide(){
    if(!nearActive)return;nearTransition={position:nearCamera.position.clone(),aim:currentNearAim.clone(),fov:nearCamera.fov,frameStart:nearFrameBlend};nearElapsed=0;nearReturning=true;
  }
  function updateNear(dt){
    if(!nearActive||!nearTransition)return;nearElapsed+=dt;const t=Math.min(1,nearElapsed/(nearTransition.duration||1.15)),ease=t*t*(3-2*t);
    const endPosition=nearReturning?camera.position:nearPosition,endAim=nearReturning?farAim():nearAim;
    nearCamera.position.lerpVectors(nearTransition.position,endPosition,ease);currentNearAim.lerpVectors(nearTransition.aim,endAim,ease);nearCamera.lookAt(currentNearAim);
    nearCamera.fov=THREE.MathUtils.lerp(nearTransition.fov,nearReturning?farFov():nearTransition.endFov*(innerWidth<650?1.5:1),ease);
    nearFrameBlend=THREE.MathUtils.lerp(nearTransition.frameStart,nearReturning?0:1,ease);const shift=nearFrameBlend,w=innerWidth,h=innerHeight;nearCamera.aspect=w/h;nearCamera.setViewOffset(w,h,(w<650?0:w*nearFrame.x)*shift,(w<650?h*.19:h*nearFrame.y)*shift,w,h);nearCamera.updateProjectionMatrix();nearCamera.updateMatrixWorld();
    if(nearReturning&&t===1){nearActive=false;nearReturning=false;nearTransition=null;scene.background=originalBackground;if(mode==='returning-to-walk'){setMode('explore');onResume()}}
  }
  const hotspots=[],raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const sheepAppearance=world([21.38,26.25,2.55]);
  const sheepPoint=sheepAppearance.clone(),projected=new THREE.Vector3();
  const houseIndices=data.objects.flatMap((o,i)=>(i>=3306&&i<=3334)||o.name.startsWith('CROP_V02_')?[i]:[]);
  const woodIndices=data.objects.flatMap((o,i)=>(i>=3264&&i<=3271)||i===3305||i===3850?[i]:[]);
  const staticIndices={deadwood:woodIndices,cabin:houseIndices};
  const clickable=[];let hoveredFeature=null,pickGroups=[];const hoverPoint=new THREE.Vector3();
  const interactionTargets=new THREE.Group();interactionTargets.rotation.x=-Math.PI/2;scene.add(interactionTargets);
  const silhouetteMaterial=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});raycaster.layers.set(1);
  for(const feature of features){
    if(wildlife.sites.has(feature.id))wildlife.sites.get(feature.id).traverse(node=>{if(node.isMesh&&node.geometry.type!=='RingGeometry'){node.layers.enable(1);clickable.push({node,feature})}});
    else for(const i of staticIndices[feature.id]){const object=data.objects[i],node=new THREE.Mesh(geometries[object.g],silhouetteMaterial);node.matrixAutoUpdate=false;node.matrix.fromArray(object.matrix);node.layers.set(1);interactionTargets.add(node);clickable.push({node,feature})}
    const button=document.createElement('button');button.className='encounter-hotspot';button.setAttribute('aria-label',`查看${feature.title}`);button.innerHTML='<span>点击查看</span>';button.hidden=true;button.onclick=()=>open(feature);ui.append(button);button.addEventListener('pointerleave',clearHover);hotspots.push({feature,button});
  }
  function refreshPickBounds(){
    scene.updateMatrixWorld(true);
    pickGroups=features.map(feature=>{
      const nodes=clickable.filter(entry=>entry.feature===feature).map(entry=>entry.node),bounds=new THREE.Box3();
      for(const node of nodes)bounds.union(new THREE.Box3().setFromObject(node));
      return {feature,nodes,bounds:bounds.expandByScalar(4)};
    });
  }
  refreshPickBounds();
  wildlife.onLoonModelsChanged(()=>{
    const feature=features.find(f=>f.id==='loon');
    for(let i=clickable.length-1;i>=0;i--)if(clickable[i].feature===feature)clickable.splice(i,1);
    wildlife.sites.get('loon').traverse(node=>{if(node.isMesh&&node.geometry.type!=='RingGeometry'){node.layers.enable(1);clickable.push({node,feature})}});
    refreshPickBounds();
  });
  function clearHover(){hoveredFeature=null;canvas.dataset.hoveredEncounter='';for(const {button} of hotspots)button.classList.remove('is-hovered')}
  function featureAt(event){
    const rect=canvas.getBoundingClientRect();
    for(const [dx,dy] of [[0,0],[-7,0],[7,0],[0,-7],[0,7]]){
      ndc.set((event.clientX+dx-rect.left)/rect.width*2-1,-(event.clientY+dy-rect.top)/rect.height*2+1);raycaster.setFromCamera(ndc,camera);
      const candidates=pickGroups.filter(group=>raycaster.ray.intersectsBox(group.bounds));
      const hit=raycaster.intersectObjects(candidates.flatMap(group=>group.nodes),false)[0];
      if(hit)return {feature:candidates.find(group=>group.nodes.includes(hit.object)).feature,point:hit.point};
    }
    return null;
  }
  canvas.addEventListener('pointerleave',event=>{if(!event.relatedTarget?.closest?.('.encounter-hotspot'))clearHover()});
  addEventListener('resize',composeNear);composeNear();

  function button(text,callback,secondary=false){const el=document.createElement('button');el.textContent=text;if(secondary)el.className='secondary';el.onclick=callback;card.querySelector('.story-actions').append(el);return el}
  function writeCard(chapter,text,actions,count=0,index=0){
    card.hidden=false;closeButton.hidden=false;
    const title=card.querySelector('h1');
    title.textContent=chapter.title??'小羊对话';title.hidden=!chapter.title;
    const body=card.querySelector('p'),speaker=text.match(/^(小羊|玩家|黑喉潜鸟)[：:]\s*/);
    body.textContent=speaker&&chapter.title?.includes(speaker[1])?text.slice(speaker[0].length):text;
    card.querySelector('.story-actions').replaceChildren();for(const action of actions)button(...action);
    canvas.dataset.storyPage=String(index);canvas.dataset.storyChapter=chapter.number;requestAnimationFrame(()=>card.querySelector('button')?.focus({preventScroll:true}));
  }
  function setMode(next){clearHover();mode=next;canvas.dataset.encounterMode=mode;ui.classList.toggle('is-detail',mode==='detail');ui.classList.toggle('is-story',mode!=='explore'&&mode!=='detail');document.body.classList.toggle('is-detail',mode==='detail');tip.hidden=mode==='detail'||mode==='sheep'||mode==='ecology';for(const {button} of hotspots)button.hidden=mode!=='explore'}
  async function open(feature){
    if(mode!=='explore')return;
    const serial=++encounterSerial;active=feature;page=0;onVisit(feature.point);if(feature.id==='loon'){wildlife.resetLoonEncounter();wildlife.prepareLoonCatch().catch(()=>{})}
    if(feature.id==='deadwood'){
      setMode('preparing');closeButton.hidden=false;tip.textContent='正在走近树桩……';canvas.dataset.deadwoodFocus='fixed';
      try{await deadwood.prepare()}catch(error){
        if(serial!==encounterSerial||mode!=='preparing')return;
        setMode('explore');closeButton.hidden=true;tip.textContent='树桩暂未载入，请再次点击查看。';onResume();console.error(error);return;
      }
      if(serial!==encounterSerial||mode!=='preparing')return;
      deadwood.show();
    }
    beginNear(feature);setMode('detail');cameraState=null;tip.textContent='点击动物或物件，听听湖岸的故事';renderPage();requestAnimationFrame(()=>card.querySelector('button')?.focus({preventScroll:true}));
  }
  function renderPage(){
    const chapter=chapters[active.chapter];
    if(active.id==='loon'){
      const lines=chapter.paragraphs;
      if(page<2)writeCard(chapter,lines[page],[['继续',()=>{page++;renderPage()}],['返回步道',close,true]],3,page);
      else writeCard(chapter,lines[2],[['A. 寻找食物',()=>answer(true)],['B. 在水下休息',()=>answer(false)]],3,2);
      return;
    }
    const pages=active.id==='cabin'?[...chapter.paragraphs.slice(0,3),chapter.paragraphs[4]]:chapter.paragraphs;
    const last=page===pages.length-1;
    const primary=active.id==='deadwood'&&last?['继续',startEcology]:active.id==='cabin'&&last?['绕到屋后看看',startSheep]:[last?'返回步道':'继续',()=>{if(last)close();else{page++;renderPage()}}];
    writeCard(chapter,pages[page],[primary,...(last&&active.id!=='cabin'?[]:[['返回步道',close,true]])],pages.length,page);
  }
  function startEcology(){setMode('ecology');card.hidden=true;closeButton.hidden=true;life.enter()}
  function answer(correct){
    const chapter=chapters[5],serial=encounterSerial;wildlife.resurfaceWithFish().catch(error=>{console.error(error);if(serial===encounterSerial&&active?.id==='loon'&&mode==='detail'){writeCard(chapter,'潜鸟还在水下，稍等一下再看看。',[['再看一次',()=>answer(correct)],['返回步道',close,true]])}});
    writeCard(chapter,chapter.paragraphs[correct?7:9],[['返回步道',close]],3,2);canvas.dataset.loonAnswer=correct?'food':'rest';
  }
  function close(){
    encounterSerial++;life.exit();deadwood.reset();
    if(mode==='sheep'){leadAway();return}
    walking(false);card.hidden=true;closeButton.hidden=true;cameraState=null;tip.textContent='点击动物或物件，听听湖岸的故事';if(nearActive){setMode('returning-to-walk');returnToWide()}else{setMode('explore');onResume()}canvas.focus({preventScroll:true});
  }
  closeButton.onclick=close;
  addEventListener('keydown',event=>{
    if(event.code==='Escape'&&mode!=='explore'){event.preventDefault();close()}
    if(event.key==='Tab'&&mode!=='explore'&&!card.hidden){const buttons=[closeButton,...card.querySelectorAll('button')];const first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&document.activeElement===first){last.focus();event.preventDefault()}else if(!event.shiftKey&&document.activeElement===last){first.focus();event.preventDefault()}}
  });
  function startSheep(){
    card.hidden=true;setMode('returning');cameraState={target:world([17,25,3.2]),zoom:1};returnToWide();tip.textContent='一阵窸窣声，从柴房后方传来……';sheep.hidden=true;canvas.dataset.sheepStage='wide-return';
  }
  function showSheepDialogue(){
    sheepPoint.copy(sheepAppearance);sheep.hidden=false;setMode('sheep');page=0;
    walking(false);renderSheep();canvas.dataset.sheepStage='dialogue';
  }
  function renderSheep(){
    const chapter=chapters[4],lines=chapter.paragraphs,last=page===lines.length-1;
    writeCard(chapter,lines[page],[[last?'一起往前走':'继续',()=>{if(last)leadAway();else{page++;renderSheep()}}],['返回步道',close,true]],lines.length,page);
  }
  function leadAway(){
    if(!lastWalker)return;
    const entry=nearestOnNetwork(network,[5.4,24.2,2.0475]).point,target=aheadOfWalker(network,{position:lastWalker.position,moving:false});
    const plan=planJourney(network,entry,target);
    joinPoints=[[sheepPoint.x,-sheepPoint.z,sheepPoint.y],...sheepBoardwalkApproach,...plan.points];joinLengths=cumulative(joinPoints);joinDistance=0;
    card.hidden=true;closeButton.hidden=true;setMode('lead');walking(true);tip.textContent='小羊走上步道，准备和你一起往前走。';canvas.dataset.sheepStage='joining';
  }
  function moveSheep(point){
    const next=world(point),before=sheepPoint.clone().project(camera),after=next.clone().project(camera);
    if(Math.abs(after.x-before.x)>.0001)sheep.querySelector('.sprite-crop').style.transform=after.x>before.x?'scaleX(-1)':'scaleX(1)';
    sheepPoint.copy(next);
  }

  function updateSheep(){
    if(sheep.hidden)return;
    if(nearActive||mode==='detail'){sheep.style.opacity='0';return}
    projected.copy(sheepPoint).project(camera);const rect=canvas.getBoundingClientRect(),top=sheepPoint.clone().add(new THREE.Vector3(0,1.6,0)).project(camera),height=Math.abs(top.y-projected.y)*rect.height/2,width=height*120/115;
    sheep.style.width=width+'px';sheep.style.height=height+'px';sheep.style.left=(projected.x*.5+.5)*rect.width+'px';sheep.style.top=(-projected.y*.5+.5)*rect.height+'px';
    const visible=projected.z>-1&&projected.z<1&&Math.abs(projected.x)<1.3&&Math.abs(projected.y)<1.3;
    sheep.style.opacity=visible?'1':'0';canvas.dataset.sheepPosition=sheepPoint.toArray().map(v=>v.toFixed(2)).join(',');
  }
  setMode('explore');canvas.dataset.glowEncounters=features.map(f=>f.id).join(',');
  return {
    get busy(){return mode!=='explore'},
    get sheepPosition(){return sheep.hidden?null:[sheepPoint.x,-sheepPoint.z,sheepPoint.y]},get glowLayer(){return life.active?2:mode==='explore'?1:null},get cameraState(){return cameraState},get activeCamera(){return nearActive?nearCamera:camera},
    pick(event){
      if(life.active){life.hover(event,nearCamera);return true}if(mode!=='explore')return true;const hit=featureAt(event);if(!hit)return false;open(hit.feature);return true;
    },
    hover(event){if(life.active){const hit=life.hover(event,nearCamera);canvas.style.cursor=hit?'pointer':'default';return hit}if(mode!=='explore'||event.pointerType==='touch')return false;const hit=featureAt(event);hoveredFeature=hit?.feature||null;if(hit)hoverPoint.copy(hit.point);canvas.dataset.hoveredEncounter=hoveredFeature?.id||'';for(const {feature,button} of hotspots)button.classList.toggle('is-hovered',feature===hoveredFeature);return !!hit},
    clearHover,
    update(dt,player,walker){
      lastWalker=walker;updateNear(dt);life.update(nearCamera);canvas.dataset.cameraMode=nearActive?'scene-closeup':'walk';if(nearActive){canvas.dataset.closeupPosition=nearCamera.position.toArray().map(v=>v.toFixed(5)).join(',');canvas.dataset.closeupQuaternion=nearCamera.quaternion.toArray().map(v=>v.toFixed(6)).join(',');canvas.dataset.closeupFov=nearCamera.fov.toFixed(4)}
      const forestExit=mode==='explore'&&walker?.forestExit;
      const approachingForest=forestExit&&Math.abs(walker.position[1]-forestExit[1])<=9;
      if(approachingForest&&!guideJoined&&!exitGuide){
        exitGuide=true;sheep.hidden=false;
        moveSheep(walker.moving?walker.position:walker.forestApproach);
      }
      if(mode==='returning'){
        if(!nearActive)showSheepDialogue();
      }else if(mode==='lead'){
        joinDistance=Math.min(joinLengths.at(-1),joinDistance+4.2*dt);moveSheep(sampleRoute(joinPoints,joinLengths,joinDistance));
        cameraState={target:new THREE.Vector3().lerpVectors(sheepPoint,player,.45).add(new THREE.Vector3(0,3.5,0)),zoom:1};
        if(joinDistance>=joinLengths.at(-1)){guideJoined=true;walking(false);setMode('explore');cameraState=null;tip.textContent='点击粉色步道，小羊会在前面陪你走。';canvas.dataset.sheepStage='following';onResume()}
      }else if((guideJoined||exitGuide)&&walker){
        if(mode==='explore'&&(walker.moving||approachingForest)){
          const from=[sheepPoint.x,-sheepPoint.z,sheepPoint.y],target=approachingForest?forestExit:aheadOfWalker(network,walker),next=stepOnNetwork(network,from,target,(approachingForest?3.6:Math.max(6.5,walker.speed*1.45))*dt);
          walking(Math.hypot(...next.map((v,i)=>v-from[i]))>.0001);moveSheep(next);
        }else{
          walking(false);
          if(nearActive&&Math.hypot(sheepPoint.x-player.x,sheepPoint.z-player.z)>9)moveSheep(aheadOfWalker(network,{position:walker.position,moving:false}));
        }
        canvas.dataset.sheepGap=sheepPoint.distanceTo(player).toFixed(3);
        canvas.dataset.sheepOnBoards=String(nearestOnNetwork(network,[sheepPoint.x,-sheepPoint.z,sheepPoint.y]).gap<.03);
      }

      if(mode==='explore'&&walker){if(walker.position[1]>=FOREST_ENTRANCE_NORTH-.2){tip.textContent='穿过前方树林，继续走进森林。';endAnnounced=true}else if(endAnnounced){tip.textContent=guideJoined?'点击粉色步道，小羊会在前面陪你走。':'点击动物或物件，听听湖岸的故事';endAnnounced=false}}
      updateSheep();
      for(const {feature,button} of hotspots){if(mode!=='explore'){button.hidden=true;continue}projected.copy(feature===hoveredFeature?hoverPoint:world(feature.point)).project(camera);button.hidden=Math.abs(projected.x)>.92||Math.abs(projected.y)>.87||projected.z>1;if(feature.id==='deadwood'&&!button.hidden&&!deadwoodPrewarmed){deadwoodPrewarmed=true;deadwood.prepare().catch(()=>{})}if(!button.hidden){button.style.left=(projected.x*.5+.5)*innerWidth+'px';button.style.top=(-projected.y*.5+.5)*innerHeight+'px'}}
    },
  };
}
