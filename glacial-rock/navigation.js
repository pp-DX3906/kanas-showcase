// Recover the boardwalk network from the exported tour, joining repeated junctions.
const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
const lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);

export function buildNetwork(route){
  const nodes=[],lookup=new Map(),ids=[],edges=[],seen=new Set();
  for(const p of route){const key=p.map(v=>Math.round(v*1000)).join(',');if(!lookup.has(key)){lookup.set(key,nodes.length);nodes.push(p)}ids.push(lookup.get(key))}
  const adjacent=nodes.map(()=>[]);
  for(let i=1;i<ids.length;i++){
    const a=ids[i-1],b=ids[i],key=[Math.min(a,b),Math.max(a,b)].join(':');
    if(a===b||seen.has(key))continue;seen.add(key);
    const length=distance(nodes[a],nodes[b]);edges.push({a,b,length});adjacent[a].push({to:b,length});adjacent[b].push({to:a,length});
  }
  return {nodes,edges,adjacent};
}

export function nearestOnNetwork(network,p){
  let best=null;
  for(let i=0;i<network.edges.length;i++){
    const edge=network.edges[i],a=network.nodes[edge.a],b=network.nodes[edge.b];
    const t=Math.max(0,Math.min(1,a.reduce((sum,v,k)=>sum+(p[k]-v)*(b[k]-v),0)/(edge.length*edge.length)));
    const point=lerp(a,b,t),gap=distance(point,p);
    if(!best||gap<best.gap)best={edge:i,t,point,gap};
  }
  return best;
}

export function observationRoute(data){
  const path=data.paths.observation;
  const start=nearestOnNetwork(buildNetwork(path),data.route[data.initial_route_index]);
  // The reference halo sits beside the first gray rock on the upper observation trail.
  const points=path.slice(start.edge+1,158);
  points.push(lerp(path[157],path[158],.58));
  if(start.t<1-1e-6)points.unshift(start.point);
  return points;
}

export function pickWalkablePoint(network,point){
  const projected=nearestOnNetwork(network,point);
  return projected&&projected.gap<1.45?projected.point:null;
}

class MinHeap{
  items=[];
  push(value){let i=this.items.length;this.items.push(value);while(i){const parent=(i-1)>>1;if(this.items[parent][0]<=value[0])break;this.items[i]=this.items[parent];i=parent}this.items[i]=value}
  pop(){if(!this.items.length)return null;const top=this.items[0],last=this.items.pop();if(this.items.length){let i=0;while(i*2+1<this.items.length){let child=i*2+1;if(child+1<this.items.length&&this.items[child+1][0]<this.items[child][0])child++;if(this.items[child][0]>=last[0])break;this.items[i]=this.items[child];i=child}this.items[i]=last}return top}
}

export function planJourney(network,from,to){
  const source=nearestOnNetwork(network,from),target=nearestOnNetwork(network,to);
  if(!source||!target)return null;
  const startEdge=network.edges[source.edge],endEdge=network.edges[target.edge];
  const costs=new Float64Array(network.nodes.length).fill(Infinity),previous=new Int32Array(network.nodes.length).fill(-1),queue=new MinHeap();
  for(const [id,cost] of [[startEdge.a,source.t*startEdge.length],[startEdge.b,(1-source.t)*startEdge.length]]){costs[id]=cost;queue.push([cost,id])}
  while(queue.items.length){const [cost,id]=queue.pop();if(cost>costs[id]+1e-8)continue;
    for(const step of network.adjacent[id]){const next=cost+step.length;if(next+1e-8<costs[step.to]){costs[step.to]=next;previous[step.to]=id;queue.push([next,step.to])}}
  }
  const ends=[[endEdge.a,target.t*endEdge.length],[endEdge.b,(1-target.t)*endEdge.length]];
  ends.sort((a,b)=>(costs[a[0]]+a[1])-(costs[b[0]]+b[1]));
  if(!Number.isFinite(costs[ends[0][0]]))return null;
  let path;
  if(source.edge===target.edge&&distance(source.point,target.point)<=costs[ends[0][0]]+ends[0][1]+1e-7){path=[source.point,target.point]}
  else{const reverse=[];for(let id=ends[0][0];id!==-1;id=previous[id])reverse.push(network.nodes[id]);path=[source.point,...reverse.reverse(),target.point]}
  const points=path.filter((p,i)=>!i||distance(p,path[i-1])>1e-6);
  if(points.length===1)points.push([...points[0]]);
  return {points,target:target.point};
}
