import {sceneSession} from '../scene-session.js?v=full-route-20261205';
export {transitionDuration,wipeFrames} from '../scene-transition.js';
// The bend beside the squirrel tree matches the supplied stopping view.
export const cameraStop = 65;
// Keep the ending inside the supplied composition, including on wider screens.
export function forestEndFrame(progress, aspect) {
 const t=Math.max(0,Math.min(1,(progress-cameraStop+8)/8)),blend=t*t*(3-2*t);
 const extent=22-4*blend,framedAspect=aspect+(Math.min(aspect,2358/1360)-aspect)*blend;
 return {width:extent*framedAspect,height:extent*framedAspect/aspect,right:3.3*blend,up:-.35*blend};
}
export function nearVisibleEnd(progress, end, point, approaching=false) {
 return progress >= end - (approaching?7:1.5) || (progress >= cameraStop + 8 && (point.x <= (approaching?-.58:-.88) || point.y >= (approaching?.58:.86)));
}

export function createForestExit(){return {prepare(){sceneSession().prefetchNext();},lead(){sceneSession().leadNext();},start(){sceneSession().next();}};}
