export const inMarkedIsland=(x,z)=>x> -66&&x< -49&&z> -23&&z<23;
export function islandFlowerIndices(positions,indices){const kept=[];for(let i=0;i<indices.length;i+=3){const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;if(!inMarkedIsland((positions[a]+positions[b]+positions[c])/3,(positions[a+2]+positions[b+2]+positions[c+2])/3))kept.push(indices[i],indices[i+1],indices[i+2]);}return kept;}
