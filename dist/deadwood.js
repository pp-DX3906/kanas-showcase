import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

// Keep the stump in the attachment's lake-scene coordinates. Individual
// organisms can be repositioned without changing the tree or encounter camera.
export function createDeadwoodEcology(scene,original,canvas){
  let model=null,pending=null,subjects=[];
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  canvas.dataset.deadwoodModel='original';
  function prepare(){
    if(model)return Promise.resolve(model);
    if(pending)return pending;
    canvas.dataset.deadwoodLoading='true';
    pending=(async()=>{
      // Split the lossless gzip payload to keep each hosted static asset small.
      const parts=await Promise.all([1,2].map(async i=>{
        const response=await fetch(`./assets/wildlife/deadwood-ecology.glb.gz.part${i}`);
        if(!response.ok)throw Error('苔藓树桩未能载入');
        return response.arrayBuffer();
      }));
      const stream=new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
      const bytes=await new Response(stream).arrayBuffer();
      const gltf=await new GLTFLoader().parseAsync(bytes,new URL('./assets/wildlife/',location.href).href);
      model=gltf.scene;model.name='湖岸树桩：苔藓、菌类与昆虫';model.updateMatrixWorld(true);
      const beetle=model.getObjectByName('天牛_黑色白斑_长触角'),wood=[];
      model.traverse(node=>{if(node.isMesh&&/主木桩|主标志|裸根/.test(node.name))wood.push(node)});
      if(beetle){
        // Place the complete insect on the upward-facing root surface, rather
        // than leaving its body embedded in the side of the curved root.
        raycaster.set(new THREE.Vector3(8,8,8.4),new THREE.Vector3(0,-1,0));
        const hit=raycaster.intersectObjects(wood,false)[0];
        if(hit){
          const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
          if(normal.y<0)normal.negate();
          beetle.position.copy(hit.point).addScaledVector(normal,.055);
          beetle.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
          beetle.updateMatrix();model.updateMatrixWorld(true);
          canvas.dataset.longhornPosition=beetle.getWorldPosition(new THREE.Vector3()).toArray().map(v=>v.toFixed(4)).join(',');
        }
      }
      // Keep the fungi on the upper trunk, well away from the insect's right
      // root. Only the three caps that were on the roots need relocating.
      const raisedCaps=[
        ['新增栓孔菌_层叠扇形_4',[7.50,1.58,10.10]],
        ['新增栓孔菌_层叠扇形_5',[7.56,1.765,10.07]],
        ['新增栓孔菌_层叠扇形_6',[7.52,2.045,10.11]],
      ];
      for(const [name,position] of raisedCaps){
        const cap=model.getObjectByName(name);if(!cap)continue;
        const center=new THREE.Box3().setFromObject(cap).getCenter(new THREE.Vector3());
        const target=cap.parent.worldToLocal(new THREE.Vector3(...position));
        cap.position.add(target.sub(cap.parent.worldToLocal(center)));cap.updateMatrix();
      }
      model.updateMatrixWorld(true);
      subjects=[{id:'ladybird',title:'瓢虫',match:'瓢虫'},{id:'longhorn',title:'天牛',match:'天牛'},{id:'fungus',title:'栓孔菌',match:'栓孔菌'}].map(subject=>{
        const nodes=[];model.traverse(node=>{if(node.isMesh&&node.name.includes(subject.match))nodes.push(node)});
        const point=nodes.length?new THREE.Box3().setFromObject(nodes[0]).getCenter(new THREE.Vector3()):new THREE.Vector3();
        return {...subject,nodes,point};
      });
      model.visible=false;
      scene.add(model);return model;
    })().catch(error=>{pending=null;throw error}).finally(()=>{canvas.dataset.deadwoodLoading='false'});
    return pending;
  }
  return {
    prepare,
    get subjects(){return subjects},
    setInspection(enabled){for(const subject of subjects)for(const node of subject.nodes)enabled?node.layers.enable(2):node.layers.disable(2)},
    inspect(event,camera){
      if(!model?.visible)return null;
      const rect=canvas.getBoundingClientRect(),nodes=subjects.flatMap(s=>s.nodes);raycaster.layers.set(2);
      for(const [dx,dy] of [[0,0],[-6,0],[6,0],[0,-6],[0,6]]){
        pointer.set((event.clientX+dx-rect.left)/rect.width*2-1,-(event.clientY+dy-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);
        const hit=raycaster.intersectObjects(nodes,false)[0];
        if(hit)return subjects.find(subject=>subject.nodes.includes(hit.object));
      }
      return null;
    },
    show(){if(!model)return;original.visible=false;model.visible=true;canvas.dataset.deadwoodModel='ecology'},
    reset(){original.visible=true;if(model)model.visible=false;canvas.dataset.deadwoodModel='original'},
  };
}
