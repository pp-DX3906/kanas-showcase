const descriptions={
  ladybird:'瓢虫是一类体型小巧的甲虫，背部通常呈圆拱形，具有鲜明的色彩和斑点。许多瓢虫以蚜虫等小型昆虫为食，在维持生态平衡中发挥着重要作用。',
  longhorn:'天牛最明显的特征是长长的触角，有些种类的触角甚至超过身体长度。许多天牛的幼虫生活在树木内部，以木质组织为食，并留下弯曲的蛀食通道。',
  fungus:'栓孔菌是一类常见的木腐真菌，菌盖多呈扇形或半圆形，常层叠生长在枯木表面。它们能够分解木材中的有机物，促进枯木腐朽和森林养分循环。',
};

export function createWoodlandLife({ui,canvas,deadwood,onReturn}){
  const back=document.createElement('button');back.className='ecology-back';back.textContent='返回步道';back.hidden=true;back.onclick=onReturn;
  const description=document.createElement('p');description.className='ecology-description';description.hidden=true;description.setAttribute('role','status');description.setAttribute('aria-live','polite');
  ui.append(description,back);let active=false,targets=[];
  function clear(){description.hidden=true;canvas.dataset.ecologySubject=''}
  function show(subject,x,y){
    if(!subject){clear();return false}
    description.textContent=descriptions[subject.id];description.hidden=false;canvas.dataset.ecologySubject=subject.id;
    const rect=description.getBoundingClientRect(),left=x<innerWidth/2?x+24:x-rect.width-24;
    description.style.left=Math.max(18,Math.min(innerWidth-rect.width-18,left))+'px';
    description.style.top=Math.max(24,Math.min(innerHeight-rect.height-110,y-rect.height/2))+'px';
    return true;
  }
  canvas.addEventListener('pointerleave',event=>{if(active&&event.pointerType!=='touch')clear()});
  return {
    get active(){return active},
    enter(){
      active=true;clear();deadwood.setInspection(true);back.hidden=false;canvas.dataset.ecologyStage='inspect';
      for(const target of targets)target.button.remove();
      targets=deadwood.subjects.map(subject=>{
        const button=document.createElement('button');button.className='ecology-target';button.setAttribute('aria-label',`查看${subject.title}介绍`);
        button.onfocus=()=>{const rect=button.getBoundingClientRect();show(subject,rect.x+rect.width/2,rect.y+rect.height/2)};
        button.onblur=clear;ui.append(button);return {subject,button};
      });
      back.focus({preventScroll:true});
    },
    exit(){active=false;clear();canvas.style.cursor='grab';back.hidden=true;deadwood.setInspection(false);for(const target of targets)target.button.remove();targets=[];canvas.dataset.ecologyStage='inactive'},
    hover(event,camera){return show(deadwood.inspect(event,camera),event.clientX,event.clientY)},
    update(camera){
      if(!active)return;
      for(const {subject,button} of targets){
        const point=subject.point.clone().project(camera);button.hidden=Math.abs(point.x)>1||Math.abs(point.y)>1||point.z>1;
        button.style.left=(point.x*.5+.5)*innerWidth+'px';button.style.top=(-point.y*.5+.5)*innerHeight+'px';
      }
    },
  };
}
