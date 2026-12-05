import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {batchFishSkin} from './fish-batching.js';

// Coordinates use the supplied Blender map: X inland, Y north, Z up.
// Facing inland from the lake: south/right → north/left.
export const wildlifeSites=[
  {id:'taimen',name:'哲罗鲑',count:72,pier:0,center:[-14.5,-45.7],window:[12.5,9.5]},
  {id:'grayling',name:'北极茴鱼',count:18,pier:1,center:[-18,0],window:[12.5,15]},
  {id:'loon',name:'黑喉潜鸟',count:2,pier:null,center:[-18,40],window:[6,8]},
];

// Small encounters follow the shallow western edge of the shore between piers.
export const shorelineSites=[
  {id:'shore-south',species:'taimen',name:'哲罗鲑',count:1,center:[-.5,-101],window:[4,3.5]},
  {id:'shore-reeds',species:'grayling',name:'北极茴鱼',count:2,center:[-4,-79],window:[4.5,4.5]},
  {id:'shore-stones',species:'taimen',name:'哲罗鲑',count:2,center:[-7,-61],window:[5,4]},
  {id:'shore-cove',species:'grayling',name:'北极茴鱼',count:1,center:[-10,-23],window:[4,4]},
  {id:'shore-meadow',species:'taimen',name:'哲罗鲑',count:1,center:[-15,21],window:[4,3.5]},
  {id:'shore-bend',species:'grayling',name:'北极茴鱼',count:2,center:[-24,42],window:[4.5,4.5]},
  {id:'shore-north',species:'taimen',name:'哲罗鲑',count:1,center:[-40,62],window:[4,3.5]},
];
export const wildlifeWindows=[...wildlifeSites.filter(site=>site.id!=='loon'),...shorelineSites].map(site=>[site.center[0],-site.center[1],...site.window]);

function randomGenerator(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}

// Clone the complete rig, remapping every skin to its own cloned bones.
export function cloneRig(source){
  const copy=source.clone(true),lookup=new Map();
  function pair(a,b){lookup.set(a,b);for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i])}pair(source,copy);
  source.traverse(node=>{if(!node.isSkinnedMesh)return;const mesh=lookup.get(node);mesh.skeleton=node.skeleton.clone();mesh.skeleton.bones=node.skeleton.bones.map(b=>lookup.get(b));mesh.bindMatrix.copy(node.bindMatrix);mesh.bind(mesh.skeleton,mesh.bindMatrix)});
  return copy;
}

export function schoolLayout(){
  const random=randomGenerator(98341),taimen=[];
  const individual=(yaw,kind='taimen')=>({
    yaw,scale:kind==='taimen'?1.06+random()*.48:1.02+random()*.3,
    phase:random()*Math.PI*2,animationPhase:random(),tempo:.72+random()*.55,
    depth:kind==='taimen'?-.62-random()*.62:-.96-random()*.38,
    drift:.15+random()*.22,speed:.16+random()*.13,
  });
  // Overlapping shoals make a dense, uneven centre with loose trailing edges.
  // Rejection spacing is smaller across the body than along it, with no rows.
  const shoals=[[-2.8,-1.6,3.9,2.7,-.42],[2.4,.1,4.4,3.3,.18],[-.7,2.4,4.9,2.5,-.08]];
  for(let trial=0;taimen.length<72&&trial<20000;trial++){
    const group=trial%shoals.length,[cx,cz,rx,rz,heading]=shoals[group];
    const angle=random()*Math.PI*2,r=Math.sqrt(random());
    const x=cx+Math.cos(angle)*rx*r,z=cz+Math.sin(angle)*rz*r;
    if(taimen.some(p=>((p.x-x)/1.26)**2+((p.z-z)/.63)**2<1))continue;
    taimen.push({x,z,...individual(heading+(random()-.5)*.64),group,
      flowPhase:group*1.7,flowYaw:heading});
  }
  if(taimen.length!==72)throw new Error('哲罗鲑鱼群布局未能完成');
  // Each grayling group has its own heading and a broad gap to its neighbours.
  const pods=[[-3.9,-7.6,3,-1.05],[2.4,-5.6,2,-1.62],[-.7,-2.1,3,-.8],
    [-5.2,1.2,2,-1.95],[2.4,3.1,3,-1.3],[-2.4,6.8,2,-.7],[2,9.2,3,-1.65]];
  const grayling=[];
  for(let group=0;group<pods.length;group++){
    const [cx,cz,count,heading]=pods[group],flowPhase=random()*Math.PI*2;
    for(let member=0;member<count;member++){
      // Staggered companions rather than a line or a repeated triangle.
      const along=(member-(count-1)/2)*1.65+(random()-.5)*.35;
      const across=(member%2?.65:-.4)+(random()-.5)*.45;
      grayling.push({x:cx+Math.cos(heading)*along+Math.sin(heading)*across,
        z:cz-Math.sin(heading)*along+Math.cos(heading)*across,
        ...individual(heading+(random()-.5)*.28,'grayling'),group,flowPhase,flowYaw:heading});
    }
  }
  const loon=[{x:.3,z:-1.8,yaw:-Math.PI/2-.12,scale:.98,phase:.4,depth:-.18},{x:-.5,z:1.8,yaw:-Math.PI/2+.04,scale:.92,phase:7.4,depth:-.18}];
  const layouts={taimen,grayling,loon};
  shorelineSites.forEach((site,group)=>{
    const heading=-.5+random()*1.5,flowPhase=random()*Math.PI*2;
    layouts[site.id]=Array.from({length:site.count},(_,i)=>({
      x:(i-(site.count-1)/2)*1.7,z:(i%2)*.75-.25,
      ...individual(heading+(random()-.5)*.3,site.species),group,flowPhase,flowYaw:heading,
    }));
  });
  return layouts;
}

// Fish hold in the current, easing forward and sideways at individual rhythms.
// Pod drift is shared; tail beats, small turns and depth changes are independent.
export function fishPose(config,species,elapsed){
  const t=elapsed*config.speed+config.phase;
  const flow=elapsed*(species==='grayling'?.14:.11)+config.flowPhase;
  const forward=Math.sin(t)*config.drift+Math.sin(t*.63+.8)*.12;
  const sideways=Math.sin(t*.71+1.2)*.12;
  const drift=species==='grayling'?.62:.38;
  return {
    x:config.x+Math.cos(config.flowYaw)*Math.sin(flow)*drift+Math.cos(config.yaw)*forward+Math.sin(config.yaw)*sideways,
    z:config.z-Math.sin(config.flowYaw)*Math.sin(flow)*drift-Math.sin(config.yaw)*forward+Math.cos(config.yaw)*sideways,
    depth:config.depth+Math.sin(t*.83)*.045,
    yaw:config.yaw+Math.sin(flow)*.1+Math.sin(t*.9)*.14,
    pitch:Math.sin(t*.8)*.025,
  };
}

function paintAnimal(asset){
  const seen=new Set();asset.scene.traverse(node=>{if(!node.isMesh)return;for(const mat of (Array.isArray(node.material)?node.material:[node.material])){if(seen.has(mat))continue;seen.add(mat);mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\nfloat grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);diffuseColor.rgb*=.96+.08*grain;`)};mat.customProgramCacheKey=()=> 'wildlife-paper-v1'}});
}

export async function addWildlife(scene,canvas){
  const loader=new GLTFLoader(),layouts=schoolLayout(),actors=[],ripples=[],sites=new Map();
  let catchAssetPromise=null,catchSequence=null,loonModelsChanged=()=>{},surfaceState='dive-loop',loonGeneration=0;
  canvas.dataset.loonBehavior=surfaceState;canvas.dataset.loonFishVisible='false';
  function prepareLoonCatch(){
    if(!catchAssetPromise)catchAssetPromise=loader.loadAsync('./assets/wildlife/loon-catch.glb').then(asset=>{
      if(!asset.animations.length)throw Error('潜鸟上浮动作未能载入');paintAnimal(asset);return asset;
    }).catch(error=>{catchAssetPromise=null;throw error});
    return catchAssetPromise;
  }
  function replaceLoonModels(asset,loop){
    for(const actor of actors.filter(a=>a.species==='loon')){
      const previous=actor.model,model=cloneRig(asset.scene);model.scale.setScalar(actor.config.scale);
      const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(asset.animations[0]);
      action.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);action.clampWhenFinished=!loop;action.reset().play();
      if(loop)mixer.setTime(actor.config.phase);else mixer.update(0);
      actor.mixer.stopAllAction();actor.mixer.uncacheRoot(previous);actor.placement.remove(previous);actor.placement.add(model);
      actor.model=model;actor.mixer=mixer;if(loop)delete actor.surfaceAction;else actor.surfaceAction=action;
      const ripple=ripples.find(r=>r.actor===actor);if(ripple)ripple.motion=model.getObjectByName('Loon_Dive_Motion');
    }
    canvas.dataset.loonFishVisible=String(!loop);loonModelsChanged();
  }
  function resetLoonEncounter(){
    // An earlier answer's in-flight load must not replace a newly opened loop.
    loonGeneration++;catchSequence=null;surfaceState='dive-loop';
    replaceLoonModels(assets.get('loon'),true);canvas.dataset.loonBehavior=surfaceState;
    canvas.dataset.loonEncounter=String(loonGeneration);delete canvas.dataset.loonAnswer;
    for(const key of ['loonCatchTimes','loonCatchDuration','loonSurfaceHeights'])delete canvas.dataset[key];
  }
  function resurfaceWithFish(){
    if(surfaceState!=='dive-loop')return Promise.resolve();
    if(catchSequence)return catchSequence;
    const generation=loonGeneration;
    const pending=prepareLoonCatch().then(asset=>{
      if(generation!==loonGeneration)return;
      replaceLoonModels(asset,false);
      surfaceState='resurfacing';canvas.dataset.loonBehavior=surfaceState;canvas.dataset.loonCatchDuration=String(asset.animations[0].duration);
    }).finally(()=>{if(catchSequence===pending)catchSequence=null});
    catchSequence=pending;return pending;
  }
  const loaded=await Promise.all(wildlifeSites.map(site=>loader.loadAsync(`./assets/wildlife/${site.id}.glb`)));
  const assets=new Map(wildlifeSites.map((site,i)=>[site.id,loaded[i]]));
  for(const species of ['taimen','grayling'])batchFishSkin(assets.get(species));
  for(const site of [...wildlifeSites,...shorelineSites]){
    const species=site.species||site.id,asset=assets.get(species);
    if(!asset.animations.length)throw new Error(`${site.name}动画未能载入`);
    const habitat=new THREE.Group();habitat.name=site.name+' · '+site.count;habitat.position.set(site.center[0],0,-site.center[1]);scene.add(habitat);sites.set(site.id,habitat);
    // Keep the models' original vertex-painted cel colors and unlit materials.
    paintAnimal(asset);
    for(let i=0;i<layouts[site.id].length;i++){
      const config=layouts[site.id][i],model=cloneRig(asset.scene),placement=new THREE.Group();placement.name=`${site.name}_${String(i+1).padStart(2,'0')}`;placement.add(model);placement.position.set(config.x,config.depth,config.z);placement.rotation.y=config.yaw;model.scale.setScalar(config.scale);habitat.add(placement);
      const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(asset.animations[0]);if(species==='loon')action.setLoop(THREE.LoopRepeat,Infinity);action.play();mixer.setTime(config.animationPhase===undefined?config.phase:config.animationPhase*asset.animations[0].duration);mixer.timeScale=species==='loon'?1:(config.tempo??(.88+(i%7)*.035));
      actors.push({site,species,config,placement,model,mixer,index:i});
      if(site.id==='loon'){
        const mat=new THREE.MeshBasicMaterial({color:'#bae6c7',transparent:true,opacity:.36,depthWrite:false,side:THREE.DoubleSide});
        const ring=new THREE.Mesh(new THREE.RingGeometry(.75,.79,48),mat);ring.rotation.x=-Math.PI/2;ring.scale.set(1.2,.6,1);ring.position.set(config.x,-.088,config.z);ring.renderOrder=5;habitat.add(ring);ripples.push({ring,actor:actors.at(-1),motion:model.getObjectByName('Loon_Dive_Motion'),point:new THREE.Vector3(),index:i});
      }
    }
  }
  canvas.dataset.wildlife=JSON.stringify(wildlifeSites.map(({id,name,count,pier,center})=>({id,name,count,pier,center})));
  canvas.dataset.shorelineWildlife=JSON.stringify(shorelineSites.map(({id,species,count,center})=>({id,species,count,center})));
  canvas.dataset.wildlifeReady='true';
  let elapsed=0,lastDiagnostic=-1;
  return {
    prepareLoonCatch,resurfaceWithFish,resetLoonEncounter,
    onLoonModelsChanged(callback){loonModelsChanged=callback},
    update(dt){elapsed+=dt;
      for(const a of actors){a.mixer.update(dt);
        if(a.species!=='loon'){
          const pose=fishPose(a.config,a.species,elapsed);
          a.placement.position.set(pose.x,pose.depth,pose.z);
          a.placement.rotation.y=pose.yaw;a.model.rotation.z=pose.pitch;
        }else{
          a.placement.position.x=a.config.x+Math.sin(elapsed*.11)*.18;
          a.placement.position.z=a.config.z+Math.sin(elapsed*.14)*.24;
          a.placement.rotation.y=a.config.yaw+Math.sin(elapsed*.23)*.045;
        }
      }
      for(const {ring,actor,motion,point,index} of ripples){if(motion){motion.getWorldPosition(point);ring.parent.worldToLocal(point);ring.position.set(point.x,-.088,point.z);ring.material.opacity=.36*THREE.MathUtils.clamp((motion.position.y+.45)/.65,0,1)}else{ring.position.x=actor.placement.position.x;ring.position.z=actor.placement.position.z}const wave=1+Math.sin(elapsed*1.7+index)*.09;ring.scale.set(1.2*wave,.6*wave,1)}
      if(surfaceState!=='dive-loop'){
        const loons=actors.filter(a=>a.species==='loon');
        if(loons.every(a=>a.surfaceAction?.paused)){surfaceState='surface-hold';canvas.dataset.loonBehavior=surfaceState}
        canvas.dataset.loonCatchTimes=loons.map(a=>a.surfaceAction.time.toFixed(3)).join(',');
        canvas.dataset.loonSurfaceHeights=loons.map(a=>a.model.getObjectByName('Loon_Dive_Motion').position.y.toFixed(5)).join(',');
      }
      if(Math.floor(elapsed)!==lastDiagnostic){lastDiagnostic=Math.floor(elapsed);canvas.dataset.wildlifeTime=elapsed.toFixed(2);canvas.dataset.animationTimes=actors.filter(a=>a.index===0).map(a=>a.mixer.time.toFixed(2)).join(',')}
    },sites,assets,actors
  };
}
