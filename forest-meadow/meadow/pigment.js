import * as THREE from 'three';
export const clock={value:0};
export const strength={value:.8};
const shared={};
let environment;
export function configureEnvironment(meta,windBytes,cloudBytes,grain){
 environment=meta;
 const w=meta.motion.wind,[nx,ny,nz,nt]=w.size;
 const windTex=new THREE.Data3DTexture(new Uint8Array(windBytes),nx,ny,nz*nt);windTex.format=THREE.RedFormat;windTex.type=THREE.UnsignedByteType;windTex.minFilter=windTex.magFilter=THREE.LinearFilter;windTex.unpackAlignment=1;windTex.needsUpdate=true;
 const n=meta.sky.volume.size,cloudTex=new THREE.Data3DTexture(new Uint8Array(cloudBytes),n,n,n);cloudTex.format=THREE.RedFormat;cloudTex.type=THREE.UnsignedByteType;cloudTex.minFilter=cloudTex.magFilter=THREE.LinearFilter;cloudTex.unpackAlignment=1;cloudTex.needsUpdate=true;
 shared.uWindField={value:windTex};shared.uFieldSize={value:new THREE.Vector4(nx,ny,nz,nt)};shared.uFieldMin={value:new THREE.Vector3(...w.min)};shared.uFieldMax={value:new THREE.Vector3(...w.max)};shared.uWindDirection={value:new THREE.Vector3(w.direction[0],w.direction[2],-w.direction[1])};shared.uTreeDirection={value:new THREE.Vector3(1,0,-.22)};shared.uDuration={value:(meta.motion.end-meta.motion.start)/meta.motion.fps};shared.uFrameStart={value:meta.motion.start/meta.motion.fps};shared.uLakeHeight={value:w.lakeHeight};shared.uStrength=strength;
 shared.cloudTex=cloudTex;shared.grain=grain;grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.colorSpace=THREE.NoColorSpace;grain.needsUpdate=true;
}
const fieldGLSL=`
 precision highp sampler3D;
 uniform sampler3D uWindField;
 uniform vec4 uFieldSize;
 uniform vec3 uFieldMin,uFieldMax,uWindDirection,uTreeDirection;
 uniform float uDuration,uFrameStart,uTime,uStrength,uLakeHeight;
 float windSample(vec3 root){
  vec3 p=vec3(root.x,-root.z,root.y);
  vec3 uv=clamp((p-uFieldMin)/(uFieldMax-uFieldMin),0.,1.);
  vec2 xy=(uv.xy*(uFieldSize.xy-1.)+.5)/uFieldSize.xy;
  float frame=clamp((uTime-uFrameStart)/uDuration,0.,1.)*(uFieldSize.w-1.);
  float z=uv.z*(uFieldSize.z-1.)+.5;
  float total=uFieldSize.z*uFieldSize.w;
  float a=texture(uWindField,vec3(xy,(floor(frame)*uFieldSize.z+z)/total)).r;
  float b=texture(uWindField,vec3(xy,(min(floor(frame)+1.,uFieldSize.w-1.)*uFieldSize.z+z)/total)).r;
  return mix(a,b,fract(frame));
 }
`;
const vertexShader=`
${fieldGLSL}
varying vec3 vWorld;
varying vec3 vNormal;
uniform vec3 uObjectRoot;
uniform float uTreeResponse;
#ifdef GRASS_BLADE
 attribute float aBladeU;
#endif
#ifdef FLOWER_SWAY
 attribute vec3 aWindRoot;
 attribute float aWindWeight;
#endif
void main(){
 vec4 local=vec4(position,1.);
 vec3 n=normal;
 #ifdef USE_INSTANCING
  local=instanceMatrix*local;
  n=mat3(instanceMatrix)*n;
 #endif
 vec4 world=modelMatrix*local;
 vWorld=world.xyz;
 vNormal=normalize(mat3(modelMatrix)*n);
 #ifdef GRASS_BLADE
  world.xyz+=uWindDirection*windSample(instanceMatrix[3].xyz)*aBladeU*aBladeU;
 #endif
 #ifdef TREE_SWAY
  world.xyz+=uTreeDirection*windSample(uObjectRoot)*position.y*position.y*uTreeResponse;
 #endif
 #ifdef FLOWER_SWAY
  world.xyz+=uWindDirection*windSample(aWindRoot)*aWindWeight;
 #endif
 #ifdef WATER_WAVES
  vec2 p=vec2(vWorld.x,-vWorld.z);
  float travel=uTime*1.2;
  float wave=sin(p.x*.20+p.y*.045-travel)+.4*sin(p.x*.08+p.y*.22-travel*.7);
  world.y+=wave*uLakeHeight*uStrength*1.25;
 #endif
 gl_Position=projectionMatrix*viewMatrix*world;
}`;
const fragmentShader=`
varying vec3 vWorld;
varying vec3 vNormal;
uniform vec3 uShadow,uBody,uLight,uDirection;
uniform float uGrain,uDither,uDryScale,uDryAmount,uPainted,uThreshold,uFlecks,uFlat,uWater,uTime,uTreeGrain,uStrength;
float hash3(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float pigmentNoise(vec3 p){return (noise3(p)+.5*noise3(p*2.01)+.25*noise3(p*4.03))/1.75;}
void main(){
 vec3 normal=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
 vec3 original=vec3(vWorld.x,-vWorld.z,vWorld.y);
 float fine=pigmentNoise(original*uGrain);
 float dry=pigmentNoise(original*uDryScale);
 float light=dot(normal,uDirection)+(fine-.5)*uDither+(dry-.5)*uDryAmount+uPainted;
 vec3 col=mix(uShadow,uBody,step(.22,light));
 col=mix(col,uLight,step(uThreshold,light));
 col=mix(col,uLight,step(.62,fine)*uFlecks);
 col=mix(col,uBody,uFlat);
 if(uWater>.5){float wave=pow(.5+.5*sin(original.x*1.4+original.y*.8+noise3(original*.4)*4.-uTime*.45),9.);col=mix(col,vec3(.13,.63,.58),wave*.12*uStrength/.8);}
 // Fine, world-anchored pigment grain; it stays attached to surfaces during panning.
 if(uFlat<.5)col*=.97+hash3(original*160.)*.06;
 if(uTreeGrain>.5)col*=mix(.72,1.16,pigmentNoise(original*150.));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`;
export function pigmentMaterial(name,entry,grass=false,motion=''){
 const p=entry?.params??{},flat=entry?.type==='flat';const color=entry?.color??[.5,.5,.3,1];
 const vector=c=>new THREE.Vector3(...c.slice(0,3));
 const direction=p['Light direction']??[-.45,-.5,.75];
 return new THREE.ShaderMaterial({name,side:THREE.DoubleSide,toneMapped:false,defines:grass?{GRASS_BLADE:1}:motion==='tree'?{TREE_SWAY:1}:motion==='flower'?{FLOWER_SWAY:1}:motion==='water'?{WATER_WAVES:1}:{},uniforms:{...shared,uTime:clock,uObjectRoot:{value:new THREE.Vector3()},uTreeResponse:{value:.35},uTreeGrain:{value:entry?.treeGrain?1:0},uShadow:{value:vector(p['Shadow pigment']??color)},uBody:{value:vector(p['Body pigment']??color)},uLight:{value:vector(p['Light pigment']??color)},uDirection:{value:new THREE.Vector3(direction[0],direction[2],-direction[1])},uGrain:{value:p['Grain scale']??8},uDither:{value:p['Dither amount']??1.3},uDryScale:{value:p['Dry-brush scale']??.42},uDryAmount:{value:p['Dry-brush amount']??.25},uPainted:{value:p['Painted light']??.05},uThreshold:{value:p['Light threshold']??.78},uFlecks:{value:p['Pigment flecks density']??.12},uFlat:{value:flat?1:0},uWater:{value:name.includes('LAKE')?1:0}},vertexShader,fragmentShader});
}
export function addOriginalGrass(scene,raw,prototype,pigments){
 const values=new Float32Array(raw),stride=17,buckets=new Map();
 for(let i=0;i<values.length;i+=stride){const key=`${Math.floor(values[i+12]/10)},${Math.floor(values[i+14]/10)},${values[i+16]>.5?1:0}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(i);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(prototype.vertices.flat(),3));geometry.setAttribute('aBladeU',new THREE.Float32BufferAttribute(prototype.u,1));geometry.setIndex(prototype.triangles.flat());geometry.computeVertexNormals();
 const materials=[pigmentMaterial('Original green blades',pigments['GRASS • Yellow Green'],true),pigmentMaterial('Original yellow blades',pigments['GRASS • Warm Yellow'],true)];
 const matrix=new THREE.Matrix4();const chunks=[];
 for(const [key,indices]of buckets){const color=Number(key.split(',')[2]);const mesh=new THREE.InstancedMesh(geometry,materials[color],indices.length);for(let j=0;j<indices.length;j++){matrix.fromArray(values,indices[j]);mesh.setMatrixAt(j,matrix);}mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.boundingSphere.radius+=.3;mesh.name='原始草叶 '+key;scene.add(mesh);chunks.push(mesh);}
 return{count:values.length/stride,chunks};
}

export const cloudTime={value:4};
export function makeSky(meta){
 const sky=meta.sky,p=sky.params;
 const v=c=>new THREE.Vector3(...c.slice(0,3));
 const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,uniforms:{uCloud:{value:shared.cloudTex},uTime:cloudTime,uScale:{value:v(sky.scale)},uRotation:{value:sky.rotation[2]},uLocation:{value:v(sky.location)},uSpeed:{value:v(sky.speed)},uMin:{value:v(sky.volume.min)},uMax:{value:v(sky.volume.max)},uSize:{value:sky.volume.size},uHorizon:{value:v(p['Sky horizon'])},uZenith:{value:v(p['Sky zenith'])},uCloudLight:{value:v(p['Cloud light'])},uCoverage:{value:p['Cloud coverage']}},vertexShader:`varying vec3 vRay;void main(){vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 precision highp sampler3D;
 varying vec3 vRay;
 uniform sampler3D uCloud;
 uniform vec3 uScale,uLocation,uSpeed,uMin,uMax,uHorizon,uZenith,uCloudLight;
 uniform float uTime,uRotation,uSize,uCoverage;
 float cloudAt(vec3 p){
  vec3 uv=clamp((p-uMin)/(uMax-uMin),0.,1.);
  uv=(uv*(uSize-1.)+.5)/uSize;
  return texture(uCloud,uv).r;
 }
 // Use the spare two-unit border as an overlap. Opposite tile boundaries now
 // have the same value and derivative, so drifting never snaps or freezes.
 float periodicCloud(vec3 p){
  vec2 period=(uMax.xy-uMin.xy)-vec2(2.);
  vec2 q=mod(p.xy-uMin.xy,period)+uMin.xy;
  vec2 blend=vec2(1.)-smoothstep(vec2(0.),vec2(2.),q-uMin.xy);
  float a=cloudAt(vec3(q,p.z));
  float b=cloudAt(vec3(q+vec2(period.x,0.),p.z));
  float c=cloudAt(vec3(q+vec2(0.,period.y),p.z));
  float d=cloudAt(vec3(q+period,p.z));
  return mix(mix(a,b,blend.x),mix(c,d,blend.x),blend.y);
 }
 void main(){
  vec3 ray=normalize(vRay);vec3 dir=vec3(ray.x,-ray.z,ray.y);
  vec3 p=dir*uScale;float c=cos(uRotation),s=sin(uRotation);p.xy=mat2(c,s,-s,c)*p.xy;p+=uLocation+uSpeed*uTime;
  float density=periodicCloud(p),threshold=.85-uCoverage*.65;
  float edge=max(.0005,fwidth(density));float mask=smoothstep(threshold-edge,threshold+edge,density)*smoothstep(0.,.001,abs(dir.z));
  vec3 sky=mix(uHorizon,uZenith,abs(dir.z));gl_FragColor=vec4(mix(sky,uCloudLight,mask),1.);
  #include <colorspace_fragment>
 }`});const mesh=new THREE.Mesh(new THREE.SphereGeometry(1500,40,24),m);mesh.renderOrder=-1000;mesh.frustumCulled=false;mesh.name='原文件动态云层';return mesh;
}
export const screenSize={value:new THREE.Vector2(1,1)};
export function mountainMaterial(name,entry){
 const data=new Float32Array(entry.ramp.flat()),ramp=new THREE.DataTexture(data,256,1,THREE.RGBAFormat,THREE.FloatType);
 // RGBA is the portable WebGL2 floating-point texture format.
 const rgba=new Float32Array(256*4);entry.ramp.forEach((p,i)=>rgba.set([...p,1],i*4));ramp.image.data=rgba;ramp.format=THREE.RGBAFormat;ramp.magFilter=ramp.minFilter=THREE.NearestFilter;ramp.needsUpdate=true;
 return new THREE.ShaderMaterial({name,side:THREE.DoubleSide,toneMapped:false,uniforms:{uRamp:{value:ramp},uGrainTex:{value:shared.grain},uResolution:screenSize,uGrainRGB:{value:new THREE.Vector3(...entry.grainRGB)},uAmp:{value:new THREE.Vector2(...entry.amplitude)},uHeight:{value:new THREE.Vector3(...entry.heightRGB)}},vertexShader:`varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`varying vec3 vWorld;uniform sampler2D uRamp,uGrainTex;uniform vec2 uResolution,uAmp;uniform vec3 uGrainRGB,uHeight;
 void main(){vec2 uv=gl_FragCoord.xy/uResolution;float q=clamp(uv.x,0.,1.)*255.,i=floor(q);vec3 a=texture2D(uRamp,vec2((i+.5)/256.,.5)).rgb,b=texture2D(uRamp,vec2((min(i+1.,255.)+.5)/256.,.5)).rgb;vec3 col=mix(a,b,fract(q));vec3 grain=texture2D(uGrainTex,uv*vec2(1920./225.,1080./200.)).rgb-vec3(128./255.);float amp=mix(uAmp.x,uAmp.y,clamp((uv.x-.1)/.7,0.,1.));col+=grain*uGrainRGB*amp;col+=uHeight*(clamp(vWorld.y/110.,0.,1.)-.5);gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`});
}
