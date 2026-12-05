import * as THREE from 'three';
const shared={};
export function setupSky(bytes,grain,meta){const n=meta.sky.volume.size;const tex=new THREE.Data3DTexture(new Uint8Array(bytes),n,n,n);tex.format=THREE.RedFormat;tex.type=THREE.UnsignedByteType;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;shared.cloudTex=tex;grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.colorSpace=THREE.NoColorSpace;grain.needsUpdate=true;shared.grain=grain;}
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
 return new THREE.ShaderMaterial({name,side:THREE.DoubleSide,toneMapped:false,uniforms:{uRamp:{value:ramp},uGrainTex:{value:shared.grain},uResolution:screenSize,uGrainRGB:{value:new THREE.Vector3(...entry.grainRGB)},uAmp:{value:new THREE.Vector2(...entry.amplitude)},uHeight:{value:new THREE.Vector3(...entry.heightRGB)},uGrainMap:{value:new THREE.Vector2(...(entry.grainMap??[8.5333,5.4]))}},vertexShader:`varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`varying vec3 vWorld;uniform sampler2D uRamp,uGrainTex;uniform vec2 uResolution,uAmp,uGrainMap;uniform vec3 uGrainRGB,uHeight;
 void main(){vec2 uv=gl_FragCoord.xy/uResolution;float q=clamp(uv.x,0.,1.)*255.,i=floor(q);vec3 a=texture2D(uRamp,vec2((i+.5)/256.,.5)).rgb,b=texture2D(uRamp,vec2((min(i+1.,255.)+.5)/256.,.5)).rgb;vec3 col=mix(a,b,fract(q));vec3 grain=texture2D(uGrainTex,uv*uGrainMap).rgb-vec3(128./255.);float amp=mix(uAmp.x,uAmp.y,clamp((uv.x-.1)/.7,0.,1.));col+=grain*uGrainRGB*amp;col+=uHeight*(clamp(vWorld.y/110.,0.,1.)-.5);gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`});
}
