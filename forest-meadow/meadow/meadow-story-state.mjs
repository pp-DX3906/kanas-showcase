export const animalDialogue={
 sheep:{title:'山羊',intro:['咩——你好呀！','这片草甸的青草又嫩又香，我每天都在这里吃得饱饱的！','咩——！','远处传来另一声羊叫。','咦？那是谁？我好像没见过它……'],rock:['咩……这里，好像不是我要找的地方。']},
 cow:{title:'牛',intro:['哞——你好，旅行者！','我最喜欢在这里晒太阳、吃青草，慢悠悠地过上一整天。','哞——！','远处传来一声低沉的牛叫。','嗯？听起来像是位老朋友……'],rock:['哞……这片山还是老样子。','只是有些东西，已经记不清了。']}
};
export const ending=['奇怪的羊和牛都朝着同一个方向离开了。','在草甸的另一头，似乎有什么正等待着它们……'];
export function createAnimalStoryState(){
 const records={sheep:{phase:'intro',line:0},cow:{phase:'intro',line:0}};
 return {records,advance(kind,event='next'){const r=records[kind],d=animalDialogue[kind];
  if(r.phase==='intro'&&event==='next'){if(++r.line===d.intro.length){r.phase='arriving';r.line=0;}}
  else if(r.phase==='arriving'&&event==='arrived'){r.phase='rock';r.line=0;}
  else if(r.phase==='rock'&&event==='next'){if(++r.line===d.rock.length){r.phase='pause';r.line=0;}}
  else if(r.phase==='pause'&&event==='depart')r.phase='leaving';
  else if(r.phase==='leaving'&&event==='departed')r.phase='done';
  return r;
 },get complete(){return Object.values(records).every(r=>r.phase==='done');}};
}
