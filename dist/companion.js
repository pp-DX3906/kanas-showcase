import {nearestOnNetwork,planJourney} from './navigation.js';
import {cumulative,sampleRoute} from './route.js';

const length=v=>Math.hypot(...v);
const subtract=(a,b)=>a.map((v,k)=>v-b[k]);
const dot=(a,b)=>a.reduce((sum,v,k)=>sum+v*b[k],0);
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);

// Advance along connected boards, keeping the incoming heading at junctions.
export function advanceOnNetwork(network,origin,direction=[0,1,0],distance=3.2){
  const nearest=nearestOnNetwork(network,origin);
  if(!nearest)return [...origin];
  const first=network.edges[nearest.edge],edgeDirection=subtract(network.nodes[first.b],network.nodes[first.a]);
  let to=dot(edgeDirection,direction)>=0?first.b:first.a,from=to===first.b?first.a:first.b;
  let point=nearest.point,remaining=distance,heading=[...direction];
  for(let turn=0;turn<network.nodes.length+2;turn++){
    const end=network.nodes[to],vector=subtract(end,point),span=length(vector);
    if(remaining<=span+1e-7)return span>0?mix(point,end,Math.min(1,remaining/span)):[...end];
    remaining-=span;if(span>1e-6)heading=vector.map(v=>v/span);
    point=end;
    const choices=network.adjacent[to].filter(step=>step.to!==from);
    if(!choices.length)return [...point];
    choices.sort((a,b)=>dot(subtract(network.nodes[b.to],point),heading)/b.length-dot(subtract(network.nodes[a.to],point),heading)/a.length);
    from=to;to=choices[0].to;
  }
  return [...point];
}

export function aheadOfWalker(network,walker,gap=3.2){
  const {journey,lengths,distance=0,position,moving}=walker;
  if(moving&&journey?.length>1&&lengths){
    const wanted=distance+gap,total=lengths.at(-1);
    if(wanted<=total)return sampleRoute(journey,lengths,wanted);
    let i=journey.length-2;
    while(i>0&&length(subtract(journey.at(-1),journey[i]))<1e-6)i--;
    return advanceOnNetwork(network,journey.at(-1),subtract(journey.at(-1),journey[i]),wanted-total);
  }
  return advanceOnNetwork(network,position,[0,1,0],gap);
}

export function stepOnNetwork(network,from,target,step){
  if(length(subtract(target,from))<=step)return [...target];
  const plan=planJourney(network,from,target);
  if(!plan)return [...from];
  return sampleRoute(plan.points,cumulative(plan.points),step);
}
