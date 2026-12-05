const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
// Integrate heading and positive forward travel together; a turn is an arc, never sideways translation.
export function forwardArc(x,z,heading,turn,distance){if(Math.abs(turn)<1e-8)return {x:x+Math.sin(heading)*distance,z:z+Math.cos(heading)*distance,heading:heading+turn};const radius=distance/turn;return {x:x+radius*(Math.cos(heading)-Math.cos(heading+turn)),z:z+radius*(Math.sin(heading+turn)-Math.sin(heading)),heading:heading+turn};}
export function planForwardRoute(start,heading,destination,{stride,turnRadius,valid}){
 for(const bias of [0,1,-1]){let p={x:start[0],z:start[1],heading,distance:0,phase:0,amplitude:.35},path=[p],forced=bias,good=true;
  for(let i=0;i<480;i++){const dx=destination[0]-p.x,dz=destination[1]-p.z,len=Math.hypot(dx,dz);if(len<.13)break;let error=angleDelta(p.heading,Math.atan2(dx,dz));if(forced&&Math.abs(error)<.45)forced=0;if(forced&&Math.abs(error)>1.1&&Math.sign(error)!==forced)error=forced*(Math.PI*2-Math.abs(error));const turning=Math.abs(error)>.16,turn=Math.max(-.10,Math.min(.10,error)),distance=turning?Math.abs(turn)*turnRadius:Math.min(.045,len),next=forwardArc(p.x,p.z,p.heading,turn,distance),amplitude=p.amplitude+Math.max(-.06,Math.min(.06,(turning?.35:1)-p.amplitude));
   if(!valid(next.x,next.z)){good=false;break;}p={...next,distance:p.distance+Math.hypot(next.x-p.x,next.z-p.z),phase:p.phase+distance/(stride*amplitude),amplitude};path.push(p);
  }
  if(!good||Math.hypot(p.x-destination[0],p.z-destination[1])>.2)continue;const phase=Math.floor((p.phase+1e-8)*2)/2;if(phase<.5)continue;let end=path.findIndex(p=>p.phase>=phase);const a=path[end-1],b=path[end],t=(phase-a.phase)/(b.phase-a.phase);path=path.slice(0,end);path.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading:a.heading+angleDelta(a.heading,b.heading)*t,distance:a.distance+(b.distance-a.distance)*t,phase,amplitude:a.amplitude+(b.amplitude-a.amplitude)*t});return path;
 }return null;
}
export function sampleForwardRoute(path,distance){let i=1;while(i<path.length-1&&path[i].distance<distance)i++;const a=path[i-1],b=path[i],t=Math.max(0,Math.min(1,(distance-a.distance)/(b.distance-a.distance)));return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading:a.heading+angleDelta(a.heading,b.heading)*t,phase:a.phase+(b.phase-a.phase)*t,amplitude:a.amplitude+(b.amplitude-a.amplitude)*t};}
