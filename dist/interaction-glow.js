import {offscreenSize} from '../render-budget.js';
import * as THREE from './vendor/three.module.js';

// Layer 1 contains only the five encounters' individual meshes. A separate
// silhouette pass keeps reused landscape geometry out of the highlight.
export function createInteractionGlow(renderer,scene){
  const mask=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true});
  const horizontal=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const blurred=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const white=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});
  const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const blur=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader,
    uniforms:{uMap:{value:null},uStep:{value:new THREE.Vector2()}},
    fragmentShader:`varying vec2 vUv;uniform sampler2D uMap;uniform vec2 uStep;
      void main(){float sum=0.,weight=0.;for(int i=-6;i<=6;i++){
        float x=float(i),w=exp(-x*x/13.);sum+=texture2D(uMap,vUv+uStep*x).r*w;weight+=w;
      }gl_FragColor=vec4(vec3(sum/weight),1.);}`});
  const overlay=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,vertexShader,
    uniforms:{uMask:{value:mask.texture},uBlur:{value:blurred.texture},uStrength:{value:1.35},uOpacity:{value:.62}},
    fragmentShader:`varying vec2 vUv;uniform sampler2D uMask,uBlur;uniform float uStrength,uOpacity;
      void main(){float shape=texture2D(uMask,vUv).r,soft=texture2D(uBlur,vUv).r;
        float alpha=(1.-shape)*min(uOpacity,soft*uStrength);if(alpha<.008)discard;
        gl_FragColor=vec4(1.,1.,.94,alpha);
        #include <colorspace_fragment>
      }`});
  const passScene=new THREE.Scene(),passCamera=new THREE.Camera();
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blur);quad.frustumCulled=false;passScene.add(quad);
  const size=new THREE.Vector2(),clearColor=new THREE.Color();let width=0,height=0;
  return {
    dispose(){for(const target of [mask,horizontal,blurred])target.dispose();for(const resource of [white,blur,overlay,quad.geometry])resource.dispose();},
    render(camera,layer=1){
      renderer.getDrawingBufferSize(size);const {width:w,height:h}=offscreenSize(size.x,size.y);
      if(w!==width||h!==height){width=w;height=h;for(const target of [mask,horizontal,blurred])target.setSize(w,h)}
      const layers=camera.layers.mask,background=scene.background,override=scene.overrideMaterial;
      const autoClear=renderer.autoClear,clearAlpha=renderer.getClearAlpha();renderer.getClearColor(clearColor);
      const autoUpdate=scene.matrixWorldAutoUpdate;
      camera.layers.set(layer);scene.background=null;scene.overrideMaterial=white;
      renderer.autoClear=true;renderer.setClearColor(0x000000,0);renderer.setRenderTarget(mask);
      // The main pass has already updated every world matrix for this frame.
      scene.matrixWorldAutoUpdate=false;
      try{renderer.render(scene,camera)}finally{scene.matrixWorldAutoUpdate=autoUpdate}
      camera.layers.mask=layers;scene.background=background;scene.overrideMaterial=override;
      const spread=layer===2?.75:1;overlay.uniforms.uStrength.value=layer===2?2:1.35;overlay.uniforms.uOpacity.value=layer===2?.72:.62;
      quad.material=blur;blur.uniforms.uMap.value=mask.texture;blur.uniforms.uStep.value.set(spread/w,0);
      renderer.setRenderTarget(horizontal);renderer.render(passScene,passCamera);
      blur.uniforms.uMap.value=horizontal.texture;blur.uniforms.uStep.value.set(0,spread/h);
      renderer.setRenderTarget(blurred);renderer.render(passScene,passCamera);
      renderer.setRenderTarget(null);renderer.setClearColor(clearColor,clearAlpha);renderer.autoClear=false;
      quad.material=overlay;renderer.render(passScene,passCamera);renderer.autoClear=autoClear;
    },
  };
}
