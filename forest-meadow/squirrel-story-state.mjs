export const newStory=()=>({cone:'ground',step:'intro',sniffSeconds:0});
export function advanceStory(state,event){
 if(event==='pickup'&&state.cone==='ground')return {...state,cone:'bag',step:state.step==='search'?'found':state.step};
 if(event==='accept'&&state.step==='intro')return {...state,step:'accepted'};
 if(event==='next'&&state.step==='accepted')return {...state,step:state.cone==='bag'?'found':'search'};
 if(event==='agree'&&state.step==='found'&&state.cone==='bag')return {...state,step:'drag'};
 if(event==='give'&&state.step==='drag'&&state.cone==='bag')return {cone:'given',step:'sniff',sniffSeconds:0};
 if(event==='next'&&state.step==='sniff'&&state.sniffSeconds>=3.5)return {...state,step:'friend'};
 if(event==='next'&&state.step==='friend')return {...state,step:'waiting'};
 return state;
}
export const handContains=(x,y,hand)=>Math.hypot(x-hand.x,y-hand.y)<=hand.radius;
