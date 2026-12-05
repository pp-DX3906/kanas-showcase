import {offscreenSize} from '../../render-budget.js';
import * as THREE from 'three';
// Blur the selected animal's animated silhouette, leaving its original pixels untouched.
export function createContourGlow(renderer){
 const mask=new THREE.WebGLRenderTarget(1,1),horizontal=new THREE.WebGLRenderTarget(1,1),soft=new THREE.WebGLRenderTarget(1,1),size=new THREE.Vector2(),savedColor=new THREE.Color();
 const maskMaterial=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,toneMapped:false});
 const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const blur=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{uInput:{value:null},uDirection:{value:new THREE.Vector2()}},vertexShader,fragmentShader:`varying vec2 vUv;uniform sampler2D uInput;uniform vec2 uDirection;void main(){float a=texture2D(uInput,vUv).r*.227027;for(int i=1;i<=4;i++){float w=i==1?.1945946:i==2?.1216216:i==3?.054054:.016216;vec2 d=uDirection*float(i);a+=(texture2D(uInput,vUv+d).r+texture2D(uInput,vUv-d).r)*w;}gl_FragColor=vec4(a,a,a,1.);}`});
 const composite=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{uMask:{value:mask.texture},uSoft:{value:soft.texture}},vertexShader,fragmentShader:`varying vec2 vUv;uniform sampler2D uMask;uniform sampler2D uSoft;void main(){float glow=texture2D(uSoft,vUv).r;float alpha=(1.-exp(-glow*6.))*(1.-texture2D(uMask,vUv).r)*.95;gl_FragColor=vec4(1.,.96,.68,alpha);}`});
 const quadScene=new THREE.Scene(),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blur),quadCamera=new THREE.Camera();quad.frustumCulled=false;quadScene.add(quad);
 function resize(){renderer.getDrawingBufferSize(size);const {width,height}=offscreenSize(size.x,size.y);for(const target of [mask,horizontal,soft])if(target.width!==width||target.height!==height)target.setSize(width,height);}resize();
 function render(scene,camera,enabled){
  if(!enabled){renderer.render(scene,camera);return;}
  const layers=camera.layers.mask,override=scene.overrideMaterial,alpha=renderer.getClearAlpha(),autoClear=renderer.autoClear;renderer.getClearColor(savedColor);
  try{
   camera.layers.set(1);scene.overrideMaterial=maskMaterial;renderer.setClearColor(0x000000,0);renderer.setRenderTarget(mask);renderer.render(scene,camera);
  }finally{camera.layers.mask=layers;scene.overrideMaterial=override;renderer.setClearColor(savedColor,alpha);renderer.setRenderTarget(null);}
  quad.material=blur;blur.uniforms.uInput.value=mask.texture;blur.uniforms.uDirection.value.set(2.1/mask.width,0);renderer.setRenderTarget(horizontal);renderer.render(quadScene,quadCamera);
  blur.uniforms.uInput.value=horizontal.texture;blur.uniforms.uDirection.value.set(0,2.1/mask.height);renderer.setRenderTarget(soft);renderer.render(quadScene,quadCamera);
  renderer.setRenderTarget(null);renderer.render(scene,camera);quad.material=composite;renderer.autoClear=false;try{renderer.render(quadScene,quadCamera);}finally{renderer.autoClear=autoClear;}
 }
 return{resize,render,dispose(){for(const resource of [mask,horizontal,soft,maskMaterial,blur,composite,quad.geometry])resource.dispose();}};
}
