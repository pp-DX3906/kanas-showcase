const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
export class Trail{
 constructor(points){this.points=points;this.lengths=[0];for(let i=1;i<points.length;i++)this.lengths.push(this.lengths[i-1]+distance(points[i-1],points[i]));this.length=this.lengths.at(-1);}
 at(s){s=clamp(s,0,this.length);let i=1;while(i<this.points.length-1&&this.lengths[i]<s)i++;return lerp(this.points[i-1],this.points[i],(s-this.lengths[i-1])/(this.lengths[i]-this.lengths[i-1]||1));}
 project(p){let best={distance:Infinity};for(let i=1;i<this.points.length;i++){const a=this.points[i-1],b=this.points[i],dx=b[0]-a[0],dz=b[2]-a[2];const t=clamp(((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1),0,1),q=lerp(a,b,t),d=distance(p,q);if(d<best.distance)best={distance:d,point:q,s:this.lengths[i-1]+t*(this.lengths[i]-this.lengths[i-1]),segment:i};}return best;}
 along(a,b){const middle=this.points.filter((_,i)=>this.lengths[i]>Math.min(a,b)+1e-6&&this.lengths[i]<Math.max(a,b)-1e-6);if(b<a)middle.reverse();return[this.at(a),...middle.map(p=>p.slice()),this.at(b)];}
}
export class Navigator{
 constructor(meta,heights,startS=0){this.meta=meta;this.trail=new Trail(meta.trail);this.heights=heights;this.s=clamp(startS,0,this.trail.length);this.position=this.trail.at(this.s);this.tasks=[];this.trace=[];this.entryS=this.s;this.phase='idle';this.lastDelta=[0,0,0];this.roamCount=0;this.direction=1;}
 ground(p){const t=this.meta.terrain,x=(p[0]-t.min[0])/t.step,z=(p[2]-t.min[1])/t.step,i=Math.floor(x),j=Math.floor(z);if(i<0||j<0||i>=t.nx-1||j>=t.nz-1)return NaN;const a=this.heights[j*t.nx+i],b=this.heights[j*t.nx+i+1],c=this.heights[(j+1)*t.nx+i],d=this.heights[(j+1)*t.nx+i+1];if(![a,b,c,d].every(Number.isFinite))return NaN;const u=x-i,v=z-j;return(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;}
 height(p){const q=this.trail.project(p);return q.distance<=this.meta.halfWidth?q.point[1]:this.ground(p);}
 valid(p){if(this.trail.project(p).distance>this.meta.roamLimit||!Number.isFinite(this.ground(p)))return false;return!this.meta.obstacles.some(o=>Math.hypot(p[0]-o.x,p[2]-o.z)<o.radius+.28);}
 clear(a,b){const n=Math.max(1,Math.ceil(distance(a,b)/.15));let last=this.height(a);for(let i=1;i<=n;i++){const p=lerp(a,b,i/n),h=this.height(p);if(!this.valid(p)||!Number.isFinite(h)||Math.abs(h-last)>.85)return false;last=h;}return true;}
 localPath(a,b){if(!this.valid(b))return null;b=[b[0],this.height(b),b[2]];if(this.clear(a,b))return[a.slice(),b];const step=.3,x0=Math.floor((Math.min(a[0],b[0])-3)/step)*step,z0=Math.floor((Math.min(a[2],b[2])-3)/step)*step,nx=Math.ceil((Math.abs(a[0]-b[0])+6)/step)+1,nz=Math.ceil((Math.abs(a[2]-b[2])+6)/step)+1;
 const point=k=>[x0+(k%nx)*step,0,z0+Math.floor(k/nx)*step],key=p=>clamp(Math.round((p[2]-z0)/step),0,nz-1)*nx+clamp(Math.round((p[0]-x0)/step),0,nx-1);const start=key(a),goal=key(b),open=new Set([start]),cost=new Map([[start,0]]),previous=new Map(),closed=new Set();let found=false;
 for(let iteration=0;open.size&&iteration<nx*nz;iteration++){let current=-1,score=Infinity;for(const k of open){const f=cost.get(k)+distance(point(k),b);if(f<score){score=f;current=k;}}if(current===goal){found=true;break;}open.delete(current);closed.add(current);const cx=current%nx,cz=Math.floor(current/nx),p=point(current);for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const x=cx+dx,z=cz+dz;if(x<0||z<0||x>=nx||z>=nz)continue;const k=z*nx+x,q=point(k);if(closed.has(k)||!this.clear(p,q))continue;const next=cost.get(current)+step*Math.hypot(dx,dz);if(next<(cost.get(k)??Infinity)){cost.set(k,next);previous.set(k,current);open.add(k);}}}
 if(!found)return null;const path=[];for(let k=goal;;k=previous.get(k)){const p=point(k);p[1]=this.height(p);path.push(p);if(k===start)break;if(!previous.has(k))return null;}path.reverse();path[0]=a.slice();path[path.length-1]=b;if(path.some((p,i)=>i&&!this.clear(path[i-1],p)))return null;
 // Keep bends that are needed to get around obstacles; remove only safe, visible shortcuts.
 const smooth=[path[0]];let i=0;while(i<path.length-1){let j=path.length-1;while(j>i+1&&!this.clear(path[i],path[j]))j--;smooth.push(path[j]);i=j;}return smooth;}
 safeReturn(){const task=this.tasks[0];if(task?.kind==='return')return{kind:'return',points:[this.position.slice(),...task.points.slice(task.index??0).map(p=>p.slice())],entryS:task.entryS};if(this.trace.length)return{kind:'return',points:[this.position.slice(),...this.trace.slice().reverse().map(p=>p.slice())],entryS:this.entryS};return null;}
 roadTask(a,b){return{kind:'trail',points:this.trail.along(a,b),endS:b};}
 road(s){s=clamp(s,0,this.trail.length);const back=this.safeReturn(),from=back?back.entryS:this.s;this.tasks=[...(back?[back]:[]),this.roadTask(from,s)];this.trace=[];return true;}
 excursion(p){const q=this.trail.project(p);if(q.distance<=this.meta.halfWidth+.1||q.distance>this.meta.roamLimit)return false;const off=this.localPath(q.point,p);if(!off)return false;const back=this.safeReturn(),from=back?back.entryS:this.s;this.tasks=[...(back?[back]:[]),this.roadTask(from,q.s),{kind:'outbound',points:off,entryS:q.s},{kind:'pause',remaining:1.8},{kind:'return',points:off.slice().reverse().map(p=>p.slice()),entryS:q.s}];this.trace=[];return true;}
 advanceRoad(){if(this.s>this.trail.length-2)this.direction=-1;else if(this.s<2)this.direction=1;return this.road(clamp(this.s+12*this.direction,0,this.trail.length));}
 roam(){for(let k=0;k<12;k++){const s=clamp(this.s+(k>>1)*1.8,1,this.trail.length-1),a=this.trail.at(s-.1),b=this.trail.at(s+.1),p=this.trail.at(s),len=distance(a,b),side=(k+this.roamCount)%2?1:-1;const target=[p[0]-(b[2]-a[2])/len*2.8*side,0,p[2]+(b[0]-a[0])/len*2.8*side];if(this.excursion(target)){this.roamCount++;return true;}}return false;}
 update(dt){this.lastDelta=[0,0,0];const before=this.position.slice();let budget=3.2*dt;
 for(let guard=0;guard<100&&this.tasks.length;guard++){const task=this.tasks[0];this.phase=task.kind;
  if(task.kind==='pause'){task.remaining-=dt;if(task.remaining<=0){this.tasks.shift();continue;}break;}
  if(!task.started){task.started=true;task.index=0;if(task.kind==='outbound'){this.entryS=task.entryS;this.trace=[this.position.slice()];}}
  if(task.index>=task.points.length){if(task.kind==='trail')this.s=task.endS;if(task.kind==='return'){this.s=task.entryS;this.trace=[];}this.tasks.shift();continue;}
  const target=task.points[task.index],d=distance(this.position,target);if(d<1e-5){this.position=target.slice();task.index++;continue;}if(budget<=0)break;const move=Math.min(budget,d);this.position=lerp(this.position,target,move/d);budget-=move;
  if(task.kind==='trail')this.s=this.trail.project(this.position).s;
  if(task.kind==='outbound'&&(!this.trace.length||distance(this.trace.at(-1),this.position)>.12))this.trace.push(this.position.slice());
  if(move>=d-1e-6)task.index++;else break;
 }
 if(!this.tasks.length)this.phase='idle';this.lastDelta=this.position.map((x,i)=>x-before[i]);return this.position;
 }
}
