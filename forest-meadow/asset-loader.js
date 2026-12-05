import {decodeGrass} from './grass-data.mjs?v=entry-fast-20261206';
import {GLTFLoader} from './vendor/GLTFLoader.js';

async function download(url) {
 const response = await fetch(url);
 if(!response.ok) throw Error(`载入失败 ${url}`);
 return response.arrayBuffer();
}
async function unpack(buffer) {
 const bytes = new Uint8Array(buffer);
 // Some hosts decode Content-Encoding before fetch returns the body.
 if(bytes[0]!==31 || bytes[1]!==139) return buffer;
 return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function loadBytes(url) {
 if(typeof DecompressionStream==='undefined') return download(url);
 const response = await fetch(url+'.gz');
 if(!response.ok) return download(url);
 return unpack(await response.arrayBuffer());
}
export async function loadModel(url) {
 return new GLTFLoader().parseAsync(await loadBytes(url),new URL('.',url).href);
}
export async function loadGrass(url,packed=url+'.packed.gz') {
 if(typeof DecompressionStream==='undefined') return download(url);
 const response=await fetch(packed);
 if(!response.ok) return download(url);
 return decodeGrass(await unpack(await response.arrayBuffer()));
}
