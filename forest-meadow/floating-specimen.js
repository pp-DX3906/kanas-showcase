import * as THREE from 'three';
export const floatHeight=time=>.075*Math.sin(time*.85);
export const fitSpecimen=(size,aspect)=>3/Math.max(size.y,size.x/aspect,.0001);
export function createFloatingSpecimen(){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;renderer.setClearColor(0x000000,0);const canvas=renderer.domElement;canvas.className='specimen-canvas';canvas.hidden=true;canvas.style.cssText='display:none;position:fixed;inset:0;z-index:4;pointer-events:none';canvas.setAttribute('aria-hidden','true');document.body.append(canvas);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-5,5,2.8,-2.8,.01,100);camera.position.set(0,.65,9);camera.lookAt(0,0,0);let actor=null,holder=null,model=null,mixer=null,size=null,time=0;
 function resize(){const aspect=innerWidth/innerHeight;renderer.setSize(innerWidth,innerHeight);camera.left=-2.8*aspect;camera.right=2.8*aspect;camera.updateProjectionMatrix();if(holder)holder.children[0].scale.setScalar(fitSpecimen(size,aspect));}
 function close(){canvas.hidden=true;canvas.style.display='none';renderer.clear();document.body.classList.remove('floating-view');if(!actor)return;actor.group.visible=true;mixer.stopAllAction();mixer.uncacheRoot(model);scene.remove(holder);actor=holder=model=mixer=size=null;canvas.hidden=true;document.body.classList.remove('floating-view');}
 function open(selected){
  if(!['pinecone','barberry'].includes(selected.station.id))return false;close();actor=selected;model=actor.model.clone(true);model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model,true);size=box.getSize(new THREE.Vector3());const center=box.getCenter(new THREE.Vector3());
  // Center the original model inside a separate display group; its scene placement stays untouched.
  const pivot=new THREE.Group();model.position.sub(center);pivot.add(model);holder=new THREE.Group();holder.rotation.y=.3;holder.add(pivot);scene.add(holder);mixer=new THREE.AnimationMixer(model);for(const clip of actor.clips)mixer.clipAction(clip).setLoop(THREE.LoopRepeat,Infinity).play();
  actor.group.visible=false;time=0;canvas.hidden=false;canvas.style.display='block';document.body.classList.add('floating-view');resize();return true;
 }
 function update(dt){if(!actor)return;time+=dt;mixer.update(dt);holder.position.y=floatHeight(time);renderer.render(scene,camera);canvas.dataset.object=actor.station.id;canvas.dataset.floatY=holder.position.y.toFixed(4);canvas.dataset.animationTime=time.toFixed(3);}
 resize();return{open,close,resize,update,get active(){return actor!==null;}};
}
