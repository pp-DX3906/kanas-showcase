import {scenes} from './scene-catalog.js?v=full-route-20261205';

let currentSession;
export function sceneSession(){if(!currentSession)throw Error('Scene session has not been mounted');return currentSession;}
export function createSceneSession(id){
 const controller=new AbortController(),cache=new Map(),disposers=[];
 let active=false,disposed=false,ready=false,live=false,raf=0,callback=null,resolveActive,prefetchSent=false,nextSent=false,hasActivated=false;
 const resumes=[];
 const activated=new Promise(resolve=>{resolveActive=resolve;});
 const send=(type,extra={})=>{if(parent!==window)parent.postMessage({journey:true,type,id,...extra},location.origin);};
 const session={
  id,signal:controller.signal,get active(){return active;},get disposed(){return disposed;},
  async bytes(url){url=new URL(url,location.href).href;if(!cache.has(url))cache.set(url,fetch(url,{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('载入失败 '+url);return r.arrayBuffer();}));return cache.get(url);},
  release(url){cache.delete(new URL(url,location.href).href);},
  async json(url){return JSON.parse(new TextDecoder().decode(await session.bytes(url)));},
  async manifest(){return session.json(scenes[id].manifest);},
  requestFrame(fn){callback=fn;if(disposed||raf||(!active&&ready))return;raf=requestAnimationFrame(now=>{raf=0;if(!disposed)fn(now);});},
  rendered(){if(!ready){ready=true;document.documentElement.dataset.sceneReady='true';send('ready');if(!active){cancelAnimationFrame(raf);raf=0;}}if(active&&!live){live=true;send('live');}},
  activate(){if(disposed)return;active=true;hasActivated=true;resolveActive();for(const resolve of resumes.splice(0))resolve();send('activated');if(callback)session.requestFrame(callback);},
  pause(){active=false;cancelAnimationFrame(raf);raf=0;},
  async checkpoint(){if(hasActivated&&!active&&!disposed)await new Promise(resolve=>resumes.push(resolve));return !disposed;},
  async defer(task){await activated;if(disposed)return;await new Promise(resolve=>setTimeout(resolve,80));if(!disposed)return task();},
  onDispose(fn){disposers.push(fn);},
  dispose(){if(disposed)return;disposed=true;session.pause();controller.abort();cache.clear();resolveActive();for(const resolve of resumes.splice(0))resolve();for(const fn of disposers)try{fn();}catch(error){console.warn(error);}disposers.length=0;send('disposed');},
  prefetchNext(){if(scenes[id].next&&!prefetchSent){prefetchSent=true;send('prefetch',{next:scenes[id].next});}},
  leadNext(){if(scenes[id].next)send('transition-lead',{next:scenes[id].next});},
  resetLead(){send('transition-reset');},
  next(){if(scenes[id].next&&!nextSent){nextSent=true;send('next',{next:scenes[id].next});}},
  error(error){send('error',{message:String(error)});}
 };
 currentSession=session;
 return session;
}

// Explicitly release GPU objects before the host removes this scene's document.
export function disposeScene(scene,renderer,extras=[]){
 const resources=new Set(extras);
 const addMaterial=material=>{if(!material)return;resources.add(material);for(const value of Object.values(material)){if(value?.isTexture)resources.add(value);}for(const uniform of Object.values(material.uniforms??{})){if(uniform.value?.isTexture)resources.add(uniform.value);}};
 scene.traverse(object=>{if(object.geometry)resources.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])addMaterial(material);if(object.skeleton)resources.add(object.skeleton);});
 for(const resource of resources)resource?.dispose?.();scene.clear();renderer.renderLists.dispose();renderer.dispose();renderer.forceContextLoss();
}
