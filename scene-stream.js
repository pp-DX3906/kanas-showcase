import {sceneSession} from './scene-session.js?v=full-route-20261205';
import {scenes} from './scene-catalog.js?v=entry-fast-20261206';
import {decodeGrass} from './forest-meadow/grass-data.mjs?v=entry-fast-20261206';

export function grassUrl(id){const asset=scenes[id].grass;return typeof DecompressionStream!=='undefined'?asset.packed:asset.url;}
export function chunkUrl(chunk,scene) {
 return new URL((typeof DecompressionStream!=='undefined'?chunk.gzip:null)??chunk.url??chunk.bin,scene.manifest).href;
}
export async function loadSceneGrass(){
 const session=sceneSession(),asset=scenes[session.id].grass,url=grassUrl(session.id);
 const buffer=await streamBytes({url,gzip:url});
 const complete=typeof DecompressionStream!=='undefined'?decodeGrass(buffer):buffer;
 if(complete.byteLength!==asset.count*68)throw Error('草叶覆盖不完整');
 return complete;
}

export async function streamBytes(chunk){
 const session=sceneSession(),url=chunkUrl(chunk,scenes[session.id]);
 let buffer=await session.bytes(url);session.release(url);
 const bytes=new Uint8Array(buffer);if(bytes[0]===31&&bytes[1]===139)buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return buffer;
}
export async function streamModels(chunks,Loader,accept){
 for(const chunk of chunks){if(!await sceneSession().checkpoint())return;const bytes=await streamBytes(chunk);if(!await sceneSession().checkpoint())return;const model=await new Loader().parseAsync(bytes,scenes[sceneSession().id].manifest);if(sceneSession().disposed)return;accept(model);await yieldFrame();}
}
export function yieldFrame(){return new Promise(resolve=>setTimeout(resolve,16));}
