import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Fish parts share one material and rig. Draw them together without changing
// their vertex colors, bone weights, or independent swimming animations.
export function batchFishSkin(asset){
 const groups=[];
 asset.scene.traverse(node=>{
  if(!node.isSkinnedMesh||node.children.length||Array.isArray(node.material))return;
  if(asset.animations.some(clip=>clip.tracks.some(track=>track.name.startsWith(node.name+'.'))))return;
  const group=groups.find(parts=>{
   const first=parts[0];
   return first.parent===node.parent&&first.skeleton===node.skeleton&&first.material===node.material&&first.matrix.equals(node.matrix)&&first.bindMatrix.equals(node.bindMatrix);
  });
  if(group)group.push(node);else groups.push([node]);
 });
 for(const parts of groups){
  if(parts.length<2)continue;
  const geometries=parts.map(part=>{
   const geometry=part.geometry.clone();
   if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
   return geometry;
  });
  const geometry=mergeGeometries(geometries);
  for(const temporary of geometries)temporary.dispose();
  if(!geometry)continue;
  const first=parts[0],mesh=new THREE.SkinnedMesh(geometry,first.material);
  mesh.name=first.name+'_Batched';mesh.position.copy(first.position);mesh.quaternion.copy(first.quaternion);mesh.scale.copy(first.scale);
  mesh.bindMode=first.bindMode;mesh.bind(first.skeleton,first.bindMatrix);
  first.parent.add(mesh);
  for(const part of parts)part.removeFromParent();
 }
}
