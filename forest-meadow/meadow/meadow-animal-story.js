import * as THREE from 'three';
import {animalDialogue,ending,createAnimalStoryState} from './meadow-story-state.mjs';
import {routeMetrics,routePoint} from './meadow-route.mjs';
export async function createAnimalStory({scene,camera,surface,clear,canvas}){
 const heightCache=new Map(),height=(x,z)=>{const key=`${x.toFixed(2)},${z.toFixed(2)}`;if(!heightCache.has(key))heightCache.set(key,surface(x,z));return heightCache.get(key);};
 const state=createAnimalStoryState(),sprites={},runs={};let active=null,ui=null,endLine=0,ended=false;
 const safe=(x,z)=>{const y=height(x,z);return Number.isFinite(y)&&y>.15&&clear(x,z,1.3)&&!(x>19&&x<27&&z> -38&&z< -25);};
 for(const kind of ['cow','sheep']){const [meta,texture]=await Promise.all([fetch(`./assets/story-${kind}.json`).then(r=>r.json()),new THREE.TextureLoader().loadAsync(`./assets/story-${kind}.png`)]);texture.colorSpace=THREE.SRGBColorSpace;texture.repeat.set(1/meta.cols,1/meta.rows);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,alphaTest:.1,depthWrite:false,toneMapped:false}));sprite.center.set(.5,0);sprite.scale.set(2.6*meta.width/meta.height,2.6,1);sprite.visible=false;scene.add(sprite);sprites[kind]={sprite,texture,meta,time:0};}
 function groundCurve(points){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal'),out=[];
  for(const p of curve.getPoints(Math.max(2,Math.ceil(curve.getLength()/.2)))){if(!safe(p.x,p.z))return null;const y=height(p.x,p.z)+.08;if(out.length&&Math.abs(y-out.at(-1)[1])>.55)return null;out.push([p.x,y,p.z]);}return out;
 }
 function prepare(kind,actor){const p=actor.group.position;
  for(const shift of [0,-1.5,1.5,-3,3]){
   const stop=kind==='cow'?[p.x+11+shift,p.z-1]:[p.x+2.5+shift,p.z-2];
   const start=kind==='cow'?[stop[0]+1,stop[1]-8]:[stop[0]+1.5,stop[1]-5];
   const end=kind==='cow'?[stop[0]+5,stop[1]-8]:[p.x+15+shift,p.z-9];
   const incoming=groundCurve([start,stop]),outgoing=groundCurve(kind==='cow'?[stop,end]:[stop,[p.x+7+shift,p.z-1],[p.x+11+shift,p.z-3],end]);
   if(incoming&&outgoing){runs[kind]={actor,incoming,outgoing,path:null,distance:0,pause:0};return runs[kind];}
  }throw Error('这块草地暂时没有安全的登场路线');
 }
 function wideView(run){camera.position.copy(run.actor.group.position).add(new THREE.Vector3(15,5,25));camera.position.y=Math.max(camera.position.y,(surface(camera.position.x,camera.position.z)??0)+1.5);camera.quaternion.copy(run.view.rotation);camera.fov=run.view.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();}
 function walk(kind,path){const run=runs[kind],s=sprites[kind];if(state.records[kind].phase==='arriving')wideView(run);run.path=path;run.metrics=routeMetrics(path);run.distance=0;run.speed=state.records[kind].phase==='arriving'?1.8:2.4;run.fadeTime=0;s.sprite.material.opacity=state.records[kind].phase==='arriving'?0:1;s.sprite.position.fromArray(path[0]);s.sprite.visible=true;}
 function call(kind,distant=false){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  try{const audio=new Audio(),voice=audio.createOscillator(),gain=audio.createGain(),vibrato=audio.createOscillator(),depth=audio.createGain(),filter=audio.createBiquadFilter(),time=audio.currentTime,base=kind==='cow'?105:310;
   voice.type='sawtooth';voice.frequency.setValueAtTime(base,time);voice.frequency.linearRampToValueAtTime(base*.78,time+.85);vibrato.frequency.value=kind==='cow'?5:11;depth.gain.value=kind==='cow'?9:32;vibrato.connect(depth).connect(voice.frequency);filter.type='lowpass';filter.frequency.value=kind==='cow'?650:1200;gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(distant?.018:.045,time+.12);gain.gain.linearRampToValueAtTime(.025*(distant?.4:1),time+.6);gain.gain.linearRampToValueAtTime(0,time+1);voice.connect(filter).connect(gain).connect(audio.destination);voice.start();vibrato.start();voice.stop(time+1);vibrato.stop(time+1);voice.onended=()=>audio.close();audio.resume();
  }catch{}
 }
 function render(){if(!active)return;const r=state.records[active],d=animalDialogue[active];if(state.complete&&!ended){ui.show('草甸的另一头',ending[endLine],endLine===1?'继续探索':'继续');return;}
  if(r.phase==='intro')ui.show(r.line===3?'远处的声音':d.title,d.intro[r.line],'继续');
  else if(r.phase==='arriving')ui.show('远处的身影',`一只岩画${active==='cow'?'牛':'羊'}正从远处走来……`,'正在走近',true);
  else if(r.phase==='rock')ui.show('岩画'+(active==='cow'?'牛':'羊'),d.rock[r.line],'继续');
  else if(r.phase==='pause'||r.phase==='leaving')ui.show('望向远方','它停下脚步，望向远方，随后沿着步道的方向继续前进。','目送它离开',true);
  else ui.show(d.title,'那位特别的朋友已经朝草甸的另一头走去了。','返回草甸');
 }
 function next(){if(!active)return;const kind=active,r=state.records[kind];if(state.complete&&!ended){if(endLine++===0)render();else{ended=true;ui.leave();}return;}
  if(r.phase==='done'){ui.leave();return;}const before=r.phase;state.advance(kind);if(r.phase==='intro'&&(r.line===2||r.line===3))call(kind,r.line===3);if(before==='intro'&&r.phase==='arriving')walk(kind,runs[kind].incoming);if(r.phase==='pause')runs[kind].pause=.65;render();
 }
 return {open(actor,controls){const kind=actor.story;ui=controls;if(!runs[kind])prepare(kind,actor);runs[kind].view=controls.view;active=kind;if(state.records[kind].phase!=='intro')wideView(runs[kind]);render();},next,
  close(){if(active){const s=sprites[active],r=state.records[active];if(r.phase==='arriving'||r.phase==='leaving')s.sprite.visible=false;}active=null;},
  update(dt){if(!active)return;const kind=active,r=state.records[kind],run=runs[kind],s=sprites[kind];
   if(r.phase==='pause'){run.pause-=dt;if(run.pause<=0){state.advance(kind,'depart');walk(kind,run.outgoing);render();}}
   if(r.phase==='arriving'||r.phase==='leaving'){s.sprite.visible=true;const before=s.sprite.position.clone();run.distance=Math.min(run.metrics.at(-1),run.distance+dt*run.speed);s.sprite.position.fromArray(routePoint(run.path,run.metrics,run.distance));s.time+=dt;run.fadeTime+=dt;const duration=s.meta.durations.reduce((a,b)=>a+b,0);let t=s.time%duration,frame=0;while(t>=s.meta.durations[frame]&&frame<s.meta.frames-1)t-=s.meta.durations[frame++];const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),facing=s.sprite.position.clone().sub(before).dot(right)>0;const col=frame%s.meta.cols,row=Math.floor(frame/s.meta.cols);s.texture.repeat.x=(facing?-1:1)/s.meta.cols;s.texture.offset.set((col+(facing?1:0))/s.meta.cols,1-(row+1)/s.meta.rows);
    s.sprite.material.opacity=r.phase==='arriving'?Math.min(1,run.fadeTime/.8):Math.min(1,(run.metrics.at(-1)-run.distance)/(run.speed*.9));

    if(run.distance>=run.metrics.at(-1)){if(r.phase==='arriving'){s.sprite.material.opacity=1;state.advance(kind,'arrived');render();}else{s.sprite.visible=false;state.advance(kind,'departed');render();}}
   }
   canvas.dataset.animalStory=JSON.stringify({active,...state.records,complete:state.complete});
  }
 };
}
