export function cumulative(points){const a=new Float64Array(points.length);for(let i=1;i<points.length;i++)a[i]=a[i-1]+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k]));return a}
export function clampDistance(value,total){return Math.max(0,Math.min(total,value))}
export function sampleRoute(points,lengths,d){d=clampDistance(d,lengths.at(-1));let low=0,high=lengths.length-1;while(low<high-1){const mid=(low+high)>>1;if(lengths[mid]<=d)low=mid;else high=mid}const span=lengths[high]-lengths[low];const t=span>0?(d-lengths[low])/span:0;return points[low].map((v,k)=>v+(points[high][k]-v)*t)}
