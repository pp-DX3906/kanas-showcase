export function cameraHeight(position,subject,heightAt){let y=position.y;for(const t of [0,.2,.4,.6,.75]){const ground=heightAt(position.x+(subject.x-position.x)*t,position.z+(subject.z-position.z)*t);if(Number.isFinite(ground))y=Math.max(y,(ground+(t===0?2.5:1.1)-t*(subject.y+.8))/(1-t));}return y;}
export const faceViewer=(position,camera)=>Math.atan2(camera.x-position.x,camera.z-position.z);

export const smoothCameraHeight=(current,target,dt)=>current+(target-current)*(1-Math.exp(-2.2*Math.min(dt,.1)));
