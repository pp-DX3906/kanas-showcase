import * as THREE from 'three';
export const time={value:0},windTime={value:0},guideFocus={value:new THREE.Vector4(0,0,0,0)};let shared;
export function setupWind(meta,bytes){const [nx,ny,nz,nt]=meta.wind.size;const tex=new THREE.Data3DTexture(new Uint8Array(bytes),nx,ny,nz*nt);tex.format=THREE.RedFormat;tex.type=THREE.UnsignedByteType;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;shared={uGuideFocus:guideFocus,uTime:time,uWindTime:windTime,uWind:{value:tex},uSize:{value:new THREE.Vector4(nx,ny,nz,nt)},uMin:{value:new THREE.Vector3(...meta.wind.min)},uMax:{value:new THREE.Vector3(...meta.wind.max)}};}
const noise=`float hash3(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}float fbm(vec3 p){return(noise3(p)+.5*noise3(p*2.)+.25*noise3(p*4.))/1.75;}`;
const vertex=`precision highp sampler3D;uniform sampler3D uWind;uniform vec4 uSize;uniform vec3 uMin,uMax;uniform float uWindTime,uTime;uniform vec4 uGuideFocus;uniform vec3 uSwayDir,uSwayUp;uniform float uZMin,uHeight,uFraction,uPower,uFlutter;varying vec3 vNormal,vWorld,vLocal;
#ifdef GRASS
attribute float aBladeU;
#endif
${noise}
float gust(vec3 p){p=vec3(p.x,-p.z,p.y);vec3 q=clamp((p-uMin)/(uMax-uMin),0.,1.);vec2 xy=(q.xy*(uSize.xy-1.)+.5)/uSize.xy;float f=clamp(uWindTime/8.,0.,1.)*(uSize.w-1.),z=q.z*(uSize.z-1.)+.5,total=uSize.z*uSize.w;float a=texture(uWind,vec3(xy,(floor(f)*uSize.z+z)/total)).r,b=texture(uWind,vec3(xy,(min(floor(f)+1.,uSize.w-1.)*uSize.z+z)/total)).r;return mix(a,b,fract(f));}
void main(){vec3 p=position,n=normal;vLocal=vec3(p.x,-p.z,p.y);vec4 local=vec4(p,1.);
#ifdef USE_INSTANCING
local=instanceMatrix*local;n=mat3(instanceMatrix)*n;
#endif
vec4 world=modelMatrix*local;vWorld=world.xyz;vNormal=normalize(mat3(modelMatrix)*n);
#ifdef SWAY
float w=pow(clamp((p.y-uZMin)/max(uHeight,.001),0.,1.),uPower);float amp=uFraction*uHeight*w*gust(world.xyz);vec3 org=vec3(world.x,-world.z,world.y);float flutter=(fbm((org-vec3(uTime*1.6,0,0))*1.92)-.5)*2.*uFlutter;local.xyz+=uSwayDir*amp+uSwayUp*amp*flutter;world=modelMatrix*local;
#endif
#ifdef GRASS
world.xyz+=vec3(1.,0.,-.22)*gust(instanceMatrix[3].xyz)*aBladeU*aBladeU;
float guideNear=(1.-smoothstep(.7,1.7,length(instanceMatrix[3].xz-uGuideFocus.xz)))*uGuideFocus.w;
world.y=mix(world.y,instanceMatrix[3].y+(world.y-instanceMatrix[3].y)*.28,guideNear);
#endif
gl_Position=projectionMatrix*viewMatrix*world;}`;
const fragment=`varying vec3 vNormal,vWorld,vLocal;uniform vec3 uShadow,uBody,uLight;uniform float uGrain,uDither,uBias,uThreshold,uFlat,uConstant,uPaper,uWater,uTime,uOpacity;${noise}
void main(){vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.);float fine=fbm(vLocal*uGrain),dry=fbm(vLocal*6.3);float light=clamp((dot(n,vec3(-.48,.8,.36))+.1)/.95,0.,1.)+uBias;light=mix(light,.55,uFlat);light+=(fine-.5)*uDither+(dry-.5)*.42;vec3 col=mix(uShadow,uBody,step(.28,light));col=mix(col,uLight,step(uThreshold,light));col=mix(col,uShadow,step(.645,fine)*uPaper*.6);col*=mix(.88,1.12,fine);col=mix(col,uBody,uConstant);
if(uWater>.5&&n.y>.7){vec3 p=vec3(vWorld.x,-vWorld.z,vWorld.y);float phase=uTime*.5;float band=.5+.5*sin(p.x*1.8+fbm(p*.09)*1.6-phase);float line=smoothstep(.86,.97,band);float ripplePatch=smoothstep(.5,.6,fbm(p*.07+vec3(uTime*.04)));col=mix(col,vec3(.30,.74,.72),line*ripplePatch);}
gl_FragColor=vec4(col,uOpacity);
#include <colorspace_fragment>
}`;
export function material(name,entry,sway=null,grass=false){const p=entry?.params??{},c=entry?.color??[.5,.5,.3],v=x=>new THREE.Vector3(...x.slice(0,3));return new THREE.ShaderMaterial({name,side:THREE.DoubleSide,toneMapped:false,defines:grass?{GRASS:1}:sway?{SWAY:1}:{},uniforms:{...shared,uOpacity:{value:1},uShadow:{value:v(p['Shadow pigment']??c)},uBody:{value:v(p['Body pigment']??c)},uLight:{value:v(p['Light pigment']??c)},uGrain:{value:p['Grain scale']??20},uDither:{value:p['Dither amount']??1.3},uBias:{value:p['Painted light']??0},uThreshold:{value:p['Light threshold']??.7},uFlat:{value:p['Flat color']??0},uConstant:{value:entry?.type==='flat'?1:0},uPaper:{value:p['Paper flecks']??.14},uWater:{value:name.startsWith('M05')?1:0},uSwayDir:{value:v(sway?.direction??[1,0,0])},uSwayUp:{value:v(sway?.up??[0,1,0])},uZMin:{value:sway?.min??0},uHeight:{value:sway?.height??1},uFraction:{value:sway?.fraction??0},uPower:{value:sway?.power??1},uFlutter:{value:sway?.flutter??0}},vertexShader:vertex,fragmentShader:fragment});}
export function grass(scene,buffer,proto,pigments){const a=new Float32Array(buffer),buckets=new Map();for(let i=0;i<a.length;i+=17){const k=`${Math.floor(a[i+12]/8)},${Math.floor(a[i+14]/8)},${a[i+16]}`;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(proto.vertices.flat(),3));geo.setAttribute('aBladeU',new THREE.Float32BufferAttribute(proto.u,1));geo.setIndex(proto.triangles.flat());geo.computeVertexNormals();const mats=proto.materials.map(n=>material(n,pigments[n],null,true)),m=new THREE.Matrix4();for(const [k,indices]of buckets){const index=Number(k.split(',')[2]),mesh=new THREE.InstancedMesh(geo,mats[index],indices.length);indices.forEach((offset,j)=>{m.fromArray(a,offset);mesh.setMatrixAt(j,m);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.boundingSphere.radius+=1;scene.add(mesh);}return a.length/17;}
