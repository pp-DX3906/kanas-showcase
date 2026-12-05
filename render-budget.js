// Keep the drawing buffer affordable without changing CSS pixels or camera framing.
export const rendererOptions=Object.freeze({antialias:false,alpha:false,powerPreference:'high-performance'});

const scales=[1,.85,.7];
const dimension=value=>Math.max(1,Math.floor(Number.isFinite(value)?value:1));

export function offscreenSize(drawingWidth,drawingHeight,{scale=.5,maxPixels=300000}={}){
  if(!Number.isFinite(scale)||scale<=0||!Number.isFinite(maxPixels)||maxPixels<1)throw new RangeError('Invalid offscreen budget');
  const width=dimension(drawingWidth),height=dimension(drawingHeight);
  const ratio=Math.min(1,scale,Math.sqrt(maxPixels/(width*height)),maxPixels/Math.max(width,height));
  return {width:Math.max(1,Math.floor(width*ratio)),height:Math.max(1,Math.floor(height*ratio))};
}

// All time and viewport inputs come from the caller, so the policy is testable without a browser.
export function createRenderBudget({maxPixels=1800000,maxPixelRatio=1.25}={}){
  if(!Number.isFinite(maxPixels)||maxPixels<1||!Number.isFinite(maxPixelRatio)||maxPixelRatio<=0)throw new RangeError('Invalid render budget');
  let level=0,last=null,warmUntil=0,windowTime=0,slowTime=0,healthyTime=0,lastChange=-Infinity,previousSize=null;
  function reset(){last=null;warmUntil=windowTime=slowTime=healthyTime=0;}
  function restart(now){reset();last=now;warmUntil=now+1500;}
  return {
    get quality(){return scales[level];},
    reset,
    resize(width,height,dpr=1){
      width=dimension(width);height=dimension(height);dpr=Number.isFinite(dpr)&&dpr>0?dpr:1;
      const pixelRatio=Math.min(dpr,maxPixelRatio,Math.sqrt(maxPixels/(width*height)),maxPixels/Math.max(width,height))*scales[level];
      const drawingWidth=Math.max(1,Math.floor(width*pixelRatio)),drawingHeight=Math.max(1,Math.floor(height*pixelRatio));
      const changed=!previousSize||previousSize.width!==width||previousSize.height!==height||previousSize.pixelRatio!==pixelRatio;
      if(previousSize&&(previousSize.width!==width||previousSize.height!==height||previousSize.dpr!==dpr))reset();
      previousSize={width,height,dpr,pixelRatio};
      return {width,height,pixelRatio,drawingWidth,drawingHeight,changed};
    },
    // Call exactly once per animation frame, including inactive/not-ready frames when they run.
    sample(now,{active=true,ready=true}={}){
      if(!Number.isFinite(now)||!active||!ready){reset();return false;}
      if(last===null){restart(now);return false;}
      const elapsed=now-last;last=now;
      // Tab switches, loading pauses and a single long stall are not steady rendering load.
      if(elapsed<=0||elapsed>500){restart(now);return false;}
      if(now<warmUntil)return false;
      windowTime+=elapsed;
      // A stable 30 Hz schedule alone should not keep reducing image quality.
      if(elapsed>34)slowTime+=elapsed;
      healthyTime=elapsed<22?healthyTime+elapsed:0;
      if(windowTime<2000)return false;
      const lower=slowTime/windowTime>=.65&&level<scales.length-1&&now-lastChange>=5000;
      const higher=healthyTime>=16000&&level>0&&now-lastChange>=16000;
      windowTime=slowTime=0;
      if(!lower&&!higher)return false;
      level+=lower?1:-1;lastChange=now;restart(now);
      return true;
    }
  };
}
