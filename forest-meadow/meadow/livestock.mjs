export const isLivestock=name=>/^(cow|sheep|goat)(?:\s|_|\d)/i.test(name);
export function safeMeadowSegment(a,b,surface,clear){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.35));for(let i=0;i<=n;i++){const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;if(!Number.isFinite(surface(x,z))||!clear(x,z))return false;}return true;}
