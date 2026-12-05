export const NORTH_LIMIT=90;
// Centerline of the straight pink boardwalk inside the reference circle.
export const FOREST_ENTRANCE_NORTH=64.75;

export function shouldExitLake({active,moving,busy,walkerPosition,sheepPosition,entrance}){
  return active&&!moving&&!busy&&!!walkerPosition&&!!sheepPosition&&!!entrance
    && Math.hypot(walkerPosition[0]-entrance[0],walkerPosition[1]-entrance[1])<.08
    && Math.hypot(sheepPosition[0]-entrance[0],sheepPosition[1]-entrance[1])<.08;
}

export function shortenTour(route,limit=NORTH_LIMIT){
  const result=[];
  for(let i=0;i<route.length;i++){
    const point=route[i];
    if(point[1]<=limit){result.push([...point]);continue}
    const previous=route[i-1];
    if(previous&&previous[1]<limit){const t=(limit-previous[1])/(point[1]-previous[1]);result.push(previous.map((v,k)=>v+(point[k]-v)*t))}
    break;
  }
  return result;
}

export function limitMap(data){
  data.route=shortenTour(data.route);
  data.piers=data.piers.filter(p=>p.position[1]<NORTH_LIMIT);
  data.route_bounds.end=[...data.route.at(-1)];
  data.initial_route_index=Math.min(data.initial_route_index,data.route.length-1);
  return data;
}
