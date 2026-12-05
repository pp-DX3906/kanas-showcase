import {safeAnimalSegment} from './meadow-layout.mjs';
// One cow walks at a time; every new bout picks a different ready cow when possible.
export function chooseCow(cows,previous,random=Math.random){if(cows.some(c=>c.goal))return null;let ready=cows.filter(c=>c.pause<=0);if(ready.length>1)ready=ready.filter(c=>c!==previous);return ready.length?ready[Math.min(ready.length-1,Math.floor(random()*ready.length))]:null;}
export function randomDestination(actor,from,surface,clear,random=Math.random){for(let attempt=0;attempt<20;attempt++){const angle=random()*Math.PI*2,radius=actor.radius*(.35+random()*.65),point=[actor.x+Math.cos(angle)*radius,actor.z+Math.sin(angle)*radius];if(Math.hypot(point[0]-from[0],point[1]-from[1])>.4&&safeAnimalSegment(actor,from,point,surface,clear))return point;}return null;}
export function turnToward(current,target,dt){const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));return current+Math.max(-1.5*dt,Math.min(1.5*dt,delta));}
