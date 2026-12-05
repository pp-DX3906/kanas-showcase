export function lambFrame(clock,moving,rightward){const frame=moving?Math.floor(clock/.085)%8:0;return {x:(frame%4+(rightward?1:0))/4,y:frame<4?.5:0,repeatX:rightward?-.25:.25};}
