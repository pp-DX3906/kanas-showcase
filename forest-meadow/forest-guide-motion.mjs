import {Navigator} from './navigation.mjs';
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
export class ForestGuideMotion{
 constructor(nav,route,random=Math.random){this.nav=nav;this.random=random;this.walker=new Navigator({...nav.meta,roamLimit:14},nav.heights);this.route=route;this.phase='hidden';this.position=route.entrance[0].slice();this.position[1]=this.walker.ground(this.position);this.tasks=[];this.timer=0;this.started=false;this.moving=false;this.introHold=0;this.waitS=route.waitProgress;}
 start(){if(this.started)return false;const entrance=this.route.entrance.map(p=>[p[0],this.walker.ground(p),p[2]]);entrance.push(this.nav.trail.at(this.waitS));this.position=entrance[0].slice();this.tasks=[];
  for(let i=1;i<entrance.length;i++){const path=this.walker.localPath(entrance[i-1],entrance[i]);if(!path)throw Error('森林山羊出场路线被障碍阻断');this.tasks.push(...path.slice(1));}
  this.started=true;this.phase='entering';this.entryFocus=entrance[0].map((v,i)=>(v+entrance.at(-1)[i])/2);return true;
 }
 plan(){const current=this.nav.trail.project(this.position).s,target=Math.min(this.nav.trail.length,Math.max(this.waitS,this.nav.s+5.5+this.random()*1.5));if(target-current<.2){this.timer=.6;return;}this.tasks=this.nav.trail.along(current,target).slice(1);this.phase='leading';}
 update(dt){this.moving=false;if(this.phase==='hidden'||dt<=0)return this.position;this.introHold=Math.max(0,this.introHold-dt);
  const ahead=this.nav.trail.project(this.position).s-this.nav.s;
  if(this.phase!=='entering'&&this.introHold<=0){if(ahead>8)return this.position;if(!this.tasks.length){this.phase='waiting';this.timer-=dt;if(this.timer<=0||ahead<4)this.plan();}else this.phase='leading';}
  let budget=(this.phase==='entering'?2.05:ahead<4?4.2:3.3)*dt;
  while(budget>0&&this.tasks.length){const target=this.tasks[0],d=distance(this.position,target);if(d<1e-7){this.position=target.slice();this.tasks.shift();continue;}const step=Math.min(d,budget),t=step/d;this.position=this.position.map((v,i)=>v+(target[i]-v)*t);budget-=step;this.moving=true;if(step>=d-1e-7)this.tasks.shift();}
  if(!this.tasks.length&&this.moving){if(this.phase==='entering')this.introHold=3;this.phase='waiting';this.timer=.4+this.random()*.6;}
  return this.position;
 }
}
