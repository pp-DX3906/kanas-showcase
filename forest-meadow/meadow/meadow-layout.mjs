export const meadowActors=[
 {id:'pika',x:-10.8855,z:14.982,height:.95,observe:'pika'},
 {id:'trollius',x:-60.8,z:17.8,height:1.4,observe:'trollius',island:true,highlight:true},
 {id:'trollius',x:-58.2,z:5.5,height:1.4,observe:'trollius',island:true},
 {id:'trollius',x:-55.8,z:-8,height:1.4,observe:'trollius',island:true},
 {id:'cow-a',zone:'front-west',x:-12,z:30,height:1.9,radius:4.5,scatter:3.4},
 {id:'cow-b',zone:'middle-east',x:26,z:5,height:1.3,radius:4,scatter:3},
 {id:'cow-a',zone:'far-east',x:42,z:-30,height:2.05,radius:4.5,scatter:3.4},
 {id:'cow-a',zone:'story-clearing',heading:Math.atan2(15,25),x:20,z:-20,height:1.9,radius:2,npc:true,story:'cow',observe:'real-cow',highlight:true},
 {id:'cow-b',zone:'front-east',x:32,z:40,height:1.65,radius:4.3,scatter:3.2},
 {id:'sheep',zone:'west',heading:Math.PI/4,x:-16,z:6,height:1.7,lift:.18,radius:2.8,npc:true,story:'sheep',observe:'real-sheep',highlight:true},
 {id:'sheep',zone:'front-middle',x:15,z:20,height:1.8,lift:.18,radius:2.8,scatter:2},
 {id:'sheep',zone:'middle-right',x:36,z:-5,height:1.7,lift:.18,radius:2.5,scatter:1.8},
 {id:'sheep',zone:'far-west',x:8,z:-45,height:1.7,lift:.18,radius:2.8,scatter:2},
 {id:'sheep',zone:'east',x:48,z:20,height:1.7,lift:.18,radius:2.8,scatter:2},
 {id:'sheep',x:21.5,z:-29,height:1.7,lift:.18,radius:.5,pen:true},
 {id:'sheep',x:24.5,z:-30,height:1.7,lift:.18,radius:.5,pen:true},
 {id:'sheep',x:23,z:-34,height:1.7,lift:.18,radius:.5,pen:true},
 ...[[-13.7,-5.9],[-4,13.4],[17,14.2],[18.6,-7.6],[6.1,2.4]].map(([x,z])=>({id:'conifer',x,z,height:1.7,...(x===6.1?{observe:'conifer',highlight:true}:{})}))
];
export function validWander(actor,x,z,heightAt,clear){if(Math.hypot(x-actor.x,z-actor.z)>actor.radius)return false;if(actor.pen&&(x<20.7||x>25.3||z< -36.3||z> -26.7))return false;if(!actor.pen&&x>19&&x<27&&z< -25&&z> -38)return false;return Number.isFinite(heightAt(x,z))&&heightAt(x,z)>.15&&clear(x,z);}

export function safeAnimalSegment(actor,from,to,heightAt,clear){const count=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.2));for(let i=0;i<=count;i++){const t=i/count;if(!validWander(actor,from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t,heightAt,clear))return false;}return true;}

export const hasHerdSpace=(x,z,positions)=>positions.every(([px,pz])=>Math.hypot(x-px,z-pz)>=8);
