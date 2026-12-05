import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const features=[
  {id:'rock',title:'羊背石',video:'rock-front.mp4',point:[57.4,19.53,3.42],near:[58,20.5,13],aim:[38,20.5,-4],fov:48,text:'眼前这片巨大的岩石被称为“羊背石”，是古冰川侵蚀形成的特殊地貌。\n\n它的迎冰面通常平缓光滑，背冰面则较为陡峭粗糙。远远望去，仿佛一只只伏卧的羊，因此得名“羊背石”。'},
  {id:'grooves',title:'冰蚀凹槽',video:'glacial-grooves.mp4',point:[6.84,10.37,16.40],near:[-4,10.7,27.5],aim:[.5,12.5,13],fov:45,text:'仔细观察岩壁，可以发现一些光滑的凹槽。这些是古冰川运动留下的痕迹。\n\n冰川在缓慢移动时，携带的岩石碎块不断摩擦、刮削地表，经过漫长的时间，便在坚硬的岩石上留下了这些特殊的印记。'},
  {id:'pallas',title:'兔狲',point:[26.2,20.224,-55.6],source:'兔狲_盘尾坐姿_蓬松微调.glb',text:'岩石间藏着一只兔狲！它是一种生活在寒冷、干燥地区的小型野生猫科动物，拥有浓密的毛发和短而圆的耳朵。\n\n兔狲经常利用岩石缝隙藏身，主要捕食鼠兔、鼠类等小型动物。其中，鼠兔虽然名字里带有“鼠”，实际上却属于兔形目。'},
];
const forestStory={
  id:'forest-chase',
  title:'发现小鹿',
  text:'看，一匹狼正在草甸上追逐着一只鹿！\n\n这样的捕猎场景早在数千年前就被古人刻画在岩石上，记录下了动物之间的生存故事。',
};
const world=p=>new THREE.Vector3(...p);
export async function createGlacialEncounters({scene,camera,canvas,onVisit,onResume}){
  const manifest=await fetch('./assets/details/models.json?v=seated').then(r=>{if(!r.ok)throw Error('模型清单未能载入');return r.json()});
  const loader=new GLTFLoader(),cache=new Map(),pending=new Map();
  async function load(id){
    if(cache.has(id))return cache.get(id);if(pending.has(id))return pending.get(id);
    const promise=(async()=>{
      const parts=await Promise.all(manifest[id].parts.map(async part=>{const r=await fetch('./assets/details/'+part);if(!r.ok)throw Error('近景模型未能载入');return r.arrayBuffer()}));
      const stream=new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
      const bytes=await new Response(stream).arrayBuffer();
      const gltf=await loader.parseAsync(bytes,new URL('./assets/details/',location.href).href);
      gltf.scene.updateMatrixWorld(true);cache.set(id,gltf);return gltf;
    })().finally(()=>pending.delete(id));pending.set(id,promise);return promise;
  }
  const ui=document.createElement('div');ui.className='encounter-ui';
  ui.innerHTML=`<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs><clipPath id="story-blob" clipPathUnits="objectBoundingBox"><path d="M.06,.035 C.17,-.008 .26,.025 .34,.018 S.49,-.008 .61,.024 S.84,-.01 .91,.04 C.988,.057 1.01,.18 .988,.34 S.955,.56 .975,.73 C.986,.89 .94,.958 .86,.974 C.75,1 .64,.962 .53,.983 S.34,.975 .24,.99 C.10,1 .045,.975 .022,.912 C-.005,.85 .02,.73 .023,.62 S.002,.43 .028,.29 C.026,.18 .026,.08 .06,.035Z"/></clipPath><clipPath id="label-blob" clipPathUnits="objectBoundingBox"><path d="M.075,.055 C.2,-.008 .35,.05 .5,.035 S.73,.0 .9,.045 C.982,.06 1.005,.22 .985,.43 S1.005,.73 .96,.89 C.925,1 .76,.962 .59,.975 S.31,.956 .15,.985 C.045,.998 .007,.88 .018,.69 S-.002,.36 .025,.22 C.035,.12 .04,.075 .075,.055Z"/></clipPath></defs></svg>
  <button class="encounter-close" hidden aria-label="关闭介绍，返回步道">关闭 ×</button>
  <section class="story-card" hidden role="dialog" aria-modal="true" aria-labelledby="story-title"><h1 id="story-title"></h1><p aria-live="polite"></p><div class="story-actions"></div></section>
  <div class="encounter-tip" role="status">点击按钮观察岩面，或点击兔狲</div>
`;
  const film=document.createElement('video');film.className='detail-film';film.muted=true;film.playsInline=true;film.preload='none';film.disablePictureInPicture=true;film.setAttribute('aria-hidden','true');
  document.body.append(film,ui);
  const card=ui.querySelector('.story-card'),tip=ui.querySelector('.encounter-tip'),closeButton=ui.querySelector('.encounter-close');
  const targets=[];
  const pallas=await load('pallas');
  const actor=new THREE.Group();
  actor.name='盘尾坐姿兔狲';
  actor.position.copy(world(features[2].point));
  actor.scale.setScalar(2.45);
  const pallasViewPosition=new THREE.Vector3(22.5,21.10,-62.4);
  // The seated model faces +Z. Turn it slightly toward the trail from the close-up angle.
  actor.rotation.y=Math.atan2(pallasViewPosition.x-actor.position.x,pallasViewPosition.z-actor.position.z)+.38;
  actor.add(pallas.scene);
  scene.add(actor);
  pallas.scene.traverse(node=>{if(node.isMesh){node.layers.enable(1);targets.push({node,feature:features[2]})}});
  const mixer=new THREE.AnimationMixer(pallas.scene);for(const clip of pallas.animations)mixer.clipAction(clip).play();
  scene.add(new THREE.HemisphereLight(0xfff6df,0x698564,2));const sun=new THREE.DirectionalLight(0xfff4db,2);sun.position.set(-30,70,50);scene.add(sun);
  canvas.dataset.pallasPosition=actor.position.toArray().join(',');canvas.dataset.pallasFacing=actor.rotation.y.toFixed(5);canvas.dataset.pallasRoadView=pallasViewPosition.toArray().join(',');canvas.dataset.pallasAnimation=pallas.animations[0]?.name||'';
  const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();raycaster.layers.set(1);
  const buttons=features.map(feature=>{const button=document.createElement('button');button.className='encounter-hotspot'+(feature.id==='pallas'?'':' rock-hotspot');button.setAttribute('aria-label',`查看${feature.title}`);button.innerHTML=feature.id==='pallas'?'<span>点击查看兔狲</span>':'<span>点击查看</span>';button.onclick=()=>open(feature);button.addEventListener('pointerleave',clearHover);button.addEventListener('focus',()=>{hovered=feature;hoverPoint.copy(world(feature.point));button.classList.add('is-hovered')});ui.append(button);return {feature,button}});
  let mode='explore',active=null,detailScene=null,detailCamera=null,hovered=null,hoverPoint=new THREE.Vector3(),baseFov=0,transition=null,detailBlend=0,page=0,mediaSerial=0,videoFrameId=null;
  const viewFrame=new THREE.Vector2(),travelCamera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.08,500),wideDistance=new THREE.Vector3(-43,48,60).length();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pallasCamera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.05,500);
  const rockCamera=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.08,500);
  function hitAt(event){const r=canvas.getBoundingClientRect();for(const [dx,dy] of [[0,0],[-5,0],[5,0],[0,-5],[0,5]]){ndc.set((event.clientX+dx-r.left)/r.width*2-1,1-(event.clientY+dy-r.top)/r.height*2);raycaster.setFromCamera(ndc,camera);const hit=raycaster.intersectObjects(targets.map(t=>t.node),false)[0];if(hit)return {feature:targets.find(t=>t.node===hit.object).feature,point:hit.point}}return null}
  function clearHover(){hovered=null;canvas.dataset.hoveredEncounter='';for(const {button} of buttons)button.classList.remove('is-hovered')}
  function setMode(next){mode=next;canvas.dataset.encounterMode=mode;ui.classList.toggle('is-detail',mode!=='explore'&&mode!=='story');ui.classList.toggle('is-story',mode==='story');tip.hidden=mode==='detail'||mode==='story';for(const {button} of buttons)button.hidden=mode!=='explore';clearHover()}
  function wideFov(){return THREE.MathUtils.radToDeg(2*Math.atan((camera.top-camera.bottom)/(2*camera.zoom*wideDistance)))}
  function compose(view,fov,frame){const w=innerWidth,h=innerHeight;view.aspect=w/h;view.fov=fov;view.setViewOffset(w,h,w*frame.x,h*frame.y,w,h);view.updateProjectionMatrix();view.updateMatrixWorld()}
  function resize(){if(detailCamera&&!transition)compose(detailCamera,baseFov*(innerWidth<650?1.45:1),viewFrame)}
  addEventListener('resize',resize);
  function hideFilm(){
    mediaSerial++;if(videoFrameId!==null&&film.cancelVideoFrameCallback)film.cancelVideoFrameCallback(videoFrameId);videoFrameId=null;
    film.classList.remove('is-visible');film.setAttribute('aria-hidden','true');film.pause();canvas.dataset.detailVideo='';canvas.dataset.videoState='hidden';
  }
  function prepareFilm(feature){
    hideFilm();if(!feature.video)return;const source=new URL('./assets/videos/'+feature.video,location.href).href;
    if(film.src!==source){film.src=source;film.preload='auto';film.load()}else if(film.readyState>0)film.currentTime=0;
    film.setAttribute('aria-label',feature.title+'细节视频');
  }
  async function showFilm(){
    if(!active?.video||page!==1)return;const feature=active,token=++mediaSerial;canvas.dataset.videoState='loading';
    try{
      if(film.readyState>0)film.currentTime=0;
      const firstFrame=film.requestVideoFrameCallback?new Promise(resolve=>{videoFrameId=film.requestVideoFrameCallback(()=>{videoFrameId=null;resolve()})}):null;
      // The second-page click starts playback; reveal only a decoded frame so
      // the three-dimensional scene remains visible while the movie buffers.
      await film.play();if(firstFrame)await firstFrame;
      if(token!==mediaSerial||active!==feature||mode!=='detail'||page!==1)return;
      film.classList.add('is-visible');film.setAttribute('aria-hidden','false');canvas.dataset.detailVideo=feature.id;canvas.dataset.videoState=film.ended?'ended':'playing';
    }catch(error){
      if(token!==mediaSerial||active!==feature||mode!=='detail')return;
      canvas.dataset.videoState='retry';const retry=document.createElement('button');retry.textContent='播放细节视频';retry.onclick=()=>{retry.remove();showFilm()};card.querySelector('.story-actions').prepend(retry);
    }
  }
  film.addEventListener('ended',()=>{if(film.classList.contains('is-visible'))canvas.dataset.videoState='ended'});
  function writeCard(){
    card.hidden=false;closeButton.hidden=false;card.querySelector('h1').textContent=active.title;
    const paragraphs=active.text.split(/\n\s*\n/),body=card.querySelector('p');body.textContent=paragraphs[page];body.scrollTop=0;
    canvas.dataset.storyPage=String(page+1);canvas.dataset.storyPageCount=String(paragraphs.length);
    const actions=card.querySelector('.story-actions');actions.replaceChildren();
    if(page<paragraphs.length-1){const next=document.createElement('button');next.textContent='继续';next.onclick=()=>{page++;writeCard();if(active.video&&page===1)showFilm()};actions.append(next)}
    const back=document.createElement('button');back.textContent='返回步道';back.onclick=close;actions.append(back);
    requestAnimationFrame(()=>actions.querySelector('button')?.focus({preventScroll:true}));
  }
  function beginTransition(goal,returning=false){
    const view=detailCamera||camera,fromPosition=view.position.clone(),fromQuaternion=view.quaternion.clone();
    const fromFov=view.isOrthographicCamera?wideFov():view.fov;
    const frame=returning||active.id!=='pallas'?new THREE.Vector2():new THREE.Vector2(innerWidth<650?0:-.10,innerWidth<650?.18:.03);
    transition={elapsed:0,duration:reducedMotion?.001:returning?1.15:1.65,returning,fromPosition,fromQuaternion,fromFov,
      toPosition:goal.position.clone(),toQuaternion:goal.quaternion.clone(),toFov:goal.fov,fromFrame:viewFrame.clone(),toFrame:frame,fromBlend:detailBlend};
    travelCamera.position.copy(fromPosition);travelCamera.quaternion.copy(fromQuaternion);detailCamera=travelCamera;detailScene=scene;
    compose(travelCamera,fromFov,viewFrame);setMode(returning?'returning':'entering');tip.hidden=true;canvas.dataset.cameraMode='transition';canvas.dataset.transitionProgress='0.000';
  }
  function updateTransition(dt){
    if(!transition)return;const t=transition; t.elapsed+=dt;const progress=Math.min(1,t.elapsed/t.duration),ease=progress*progress*(3-2*progress);
    // Interpolate the camera itself: a continuous dolly, zoom and rotation, with
    // the orthographic framing matched at the beginning and end of the walk.
    if(t.returning){t.toPosition.copy(camera.position);t.toQuaternion.copy(camera.quaternion);t.toFov=wideFov()}
    travelCamera.position.lerpVectors(t.fromPosition,t.toPosition,ease);travelCamera.quaternion.slerpQuaternions(t.fromQuaternion,t.toQuaternion,ease);
    detailBlend=THREE.MathUtils.lerp(t.fromBlend,t.returning?0:1,ease);viewFrame.lerpVectors(t.fromFrame,t.toFrame,ease);
    compose(travelCamera,THREE.MathUtils.lerp(t.fromFov,t.toFov,ease),viewFrame);canvas.dataset.transitionProgress=progress.toFixed(3);canvas.dataset.transitionPosition=travelCamera.position.toArray().map(v=>v.toFixed(4)).join(',');
    if(progress<1)return;transition=null;
    if(t.returning){detailCamera=null;detailScene=null;detailBlend=0;viewFrame.set(0,0);resumeWalk()}
    else {setMode('detail');canvas.dataset.cameraMode='scene-closeup';writeCard()}
  }
  function open(feature){
    if(mode!=='explore')return;active=feature;page=0;prepareFilm(feature);onVisit();card.hidden=true;closeButton.hidden=false;canvas.dataset.activeEncounter=feature.id;canvas.dataset.detailModel=feature.id==='pallas'?feature.source:'existing-landscape';
    let goal;
    if(feature.id==='pallas'){
      goal=pallasCamera;
      pallasCamera.position.copy(pallasViewPosition);
      pallasCamera.lookAt(actor.position.clone().add(new THREE.Vector3(0,.84,0)));
      baseFov=34;
    }else{goal=rockCamera;rockCamera.position.fromArray(feature.near);rockCamera.lookAt(new THREE.Vector3(...feature.aim));baseFov=feature.fov}
    goal.fov=baseFov*(innerWidth<650?1.45:1);beginTransition(goal);
  }
  function showForestStory(){
    if(mode!=='explore')return;
    active=forestStory;
    page=0;
    onVisit();
    canvas.dataset.activeEncounter=active.id;
    setMode('story');
    writeCard();
  }
  function resumeWalk(){
    active=null;
    setMode('explore');
    tip.textContent='点击按钮观察岩面，或点击兔狲';
    canvas.dataset.activeEncounter='';
    canvas.dataset.cameraMode='walk';
    onResume();
    canvas.focus({preventScroll:true});
  }
  function close(){
    if(mode==='explore'||mode==='returning')return;
    card.hidden=true;
    closeButton.hidden=true;
    if(mode==='story'){resumeWalk();return}
    hideFilm();
    const goal=new THREE.PerspectiveCamera(wideFov(),innerWidth/innerHeight,.08,500);
    goal.position.copy(camera.position);
    goal.quaternion.copy(camera.quaternion);
    beginTransition(goal,true);
  }
  closeButton.onclick=close;
  addEventListener('keydown',e=>{if(mode==='explore')return;if(e.key==='Escape'){e.preventDefault();close()}if(e.key==='Tab'){const buttons=[closeButton,...card.querySelectorAll('button')].filter(b=>b.getClientRects().length>0),first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
  canvas.addEventListener('pointerleave',event=>{if(!event.relatedTarget?.closest?.('.encounter-hotspot'))clearHover()});
  setMode('explore');canvas.dataset.glowEncounters='pallas';
  return {
    get rockCloseup(){return active?.id!=='pallas'?detailBlend:0},get busy(){return mode!=='explore'},get activeCamera(){return detailCamera||camera},get activeScene(){return detailScene||scene},get glowLayer(){return mode==='explore'?1:null},
    get showingWalkScene(){return mode==='explore'||mode==='story'},
    showForestStory,
    pick(event){if(mode!=='explore')return true;const hit=hitAt(event);if(!hit)return false;open(hit.feature);return true},
    hover(event){if(mode!=='explore')return false;const hit=hitAt(event);hovered=hit?.feature||null;if(hit)hoverPoint.copy(hit.point);canvas.dataset.hoveredEncounter=hovered?.id||'';for(const {feature,button} of buttons)button.classList.toggle('is-hovered',feature===hovered);return !!hit},
    clearHover,
    update(dt){updateTransition(dt);mixer.update(dt);actor.updateMatrixWorld(true);for(const {feature,button} of buttons){if(mode!=='explore'){button.hidden=true;continue}const p=(feature.id==='pallas'&&feature===hovered?hoverPoint:world(feature.point)).clone().project(camera);button.hidden=Math.abs(p.x)>.94||Math.abs(p.y)>.9||p.z>1||p.z< -1;if(!button.hidden){button.style.left=((p.x*.5+.5)*innerWidth+(feature.id==='pallas'?0:20))+'px';button.style.top=(-p.y*.5+.5)*innerHeight+'px'}}},
  };
}
