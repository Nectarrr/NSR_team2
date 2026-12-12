const physical = [
  ["ship","Ship",160,160],["coordination_centre","MRCC",500,160],
  ["icebreaker","Nuclear icebreaker",160,510],["heli","EMERCOM aviation",500,510],
  ["hospital","Hospital",840,510]
];
const oaRoutes = [
  ["M286 160 H373",330,87,"Medical alert","alert"],
  ["M627 160 H737",680,87,"Case data","info"],
  ["M160 214 V454",205,330,"Patient","physical"],
  ["M287 510 H373",332,428,"Stabilized patient","physical"],
  ["M626 510 H713",670,418,"Patient, medical","physical"],
];
const W=1000, H=680;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);
const interpolate=(a,b,t)=>a+(b-a)*t;
const mix=(from,to,t)=>from.map((v,i)=>interpolate(v,to[i],t));
let init;
let requested;

export function showSpatialChapter(slot){
  requested=slot;
  if(!slot && !init) return;
  init ??= createSpatialScene();
  init.then(scene=>{
    if(requested===slot) scene.show(slot);
  }).catch(error=>{
    if(slot && requested===slot) slot.querySelector(".spatial-status").textContent="The local V7 model could not be loaded.";
    console.error(error);
  });
}

async function createSpatialScene(){
  const {renderNPR,worldReady,coastCam,sceneFixed,parked}=await import("../conops/world.js");
  await worldReady;
  const baseEntries=Object.entries({...sceneFixed,...parked}).filter(([id])=>id!=="satellite");
  const physicalIds=new Set(physical.map(([id])=>id));
  const opening=[.11,.63,5.75,-7,-4,1];
  const abstract=[0,.89,5,0,-13,0];
  const canvas=document.createElement("canvas");
  canvas.width=W;canvas.height=H;
  canvas.setAttribute("aria-label","Live Northern Sea Route V7 engineering scene");
  const ctx=canvas.getContext("2d",{alpha:false});
  const stage=document.createElement("div");
  stage.className="spatial-stage";
  stage.append(canvas);
  const overlay=document.createElementNS("http://www.w3.org/2000/svg","svg");
  overlay.setAttribute("viewBox","0 0 1000 680");
  overlay.setAttribute("class","spatial-overlay");
  stage.append(overlay);
  const svg=(tag,attrs,parent=overlay)=>{
    const node=document.createElementNS(overlay.namespaceURI,tag);
    for(const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
    parent.append(node);return node;
  };
  const routes=svg("g",{});
  for(const [kind,color] of [["alert","#c32b28"],["info","#1647cf"],["physical","#252b30"]]){
    const marker=svg("marker",{id:"oa-"+kind,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:14,markerHeight:14,markerUnits:"userSpaceOnUse",orient:"auto"},routes);
    svg("path",{d:"M0 0 L10 5 0 10 Z",fill:color},marker);
  }
  for(const [d,x,y,label,kind] of oaRoutes){
    const color={alert:"#c32b28",info:"#1647cf",physical:"#252b30"}[kind];
    svg("path",{d,stroke:color,fill:"none",class:"spatial-route","marker-end":"url(#oa-"+kind+")"},routes);
    const text=svg("text",{x,y,fill:color,"text-anchor":"middle",class:"spatial-label"},routes);
    text.textContent=label;
    if(label==="Patient, medical") svg("tspan",{x,dy:19},text).textContent="record";
  }
  const boxes=physical.map(([id,label])=>{
    const group=svg("g",{class:"actor-box"});
    svg("rect",{x:-127,y:-54,width:254,height:108},group);
    const name=svg("text",{x:0,y:42,"text-anchor":"middle",class:"spatial-label"},group);
    name.textContent=label;
    return [id,group,name];
  });
  const tmas=svg("g",{transform:"translate(840 160)",class:"actor-box"});
  svg("rect",{x:-103,y:-54,width:206,height:108},tmas);
  svg("text",{x:0,y:-12,"text-anchor":"middle","dominant-baseline":"central",class:"spatial-label"},tmas).textContent="TMAS doctor";
  svg("text",{x:0,y:12,"text-anchor":"middle","dominant-baseline":"central",class:"spatial-label spatial-copy"},tmas).textContent="Remote medical advice";
  let slot;
  let time=0,target=0,frame=0,last=null;
  let started=false;
  const dialog=document.querySelector("#modal");
  new MutationObserver(()=>{
    if(dialog.open && frame) halt();
  }).observe(dialog,{attributes:true,attributeFilter:["open"]});
  function syncMotionButton(){
    const button=slot?.querySelector("[data-pose=toggle]");
    if(!button) return;
    button.textContent=frame?"Pause motion":"Play motion";
    button.disabled=(!frame && time===target) || reduced.matches;
  }

  function project(p,cam){
    const [a,b,k,ox,oy,oz]=cam;
    const x=p[0]-ox,y=p[1]-oy,z=p[2]-oz;
    return [W*.5+(x*Math.cos(a)-y*Math.sin(a))*k,H*.52+((x*Math.sin(a)+y*Math.cos(a))*Math.sin(b)-z*Math.cos(b))*k];
  }
  function inWorld(x,y,z){
    const [,b,k,ox,oy,oz]=abstract;
    return [(x-W*.5)/k+ox,((y-H*.52)/k+(z-oz)*Math.cos(b))/Math.sin(b)+oy,z];
  }
  function paint(){
    const t=ease(clamp(time-1));
    const camera=time<=1?mix(opening,coastCam,ease(time)):mix(coastCam,abstract,t);
    const actors=new Map();
    const entries=[];
    for(const [id,pose] of baseEntries){
      const actor=physical.find(item=>item[0]===id);
      if(!physicalIds.has(id)){
        if(t<.999) entries.push([id,[...pose.slice(0,4),pose[4]*(1-t)]]);
        continue;
      }
      const [,label,x,y]=actor;
      const modelZ=pose[2]+2;
      const destination=[...inWorld(x,y-8,modelZ),pose[3]*(id==="heli"?4.8:.54),pose[4]];
      const position=mix(pose,destination,t);
      entries.push([id,position]);
      const nameAnchor=project([position[0],position[1],position[2]+(1-t)*(id==="coordination_centre"?11:5)],camera);
      actors.set(id,[interpolate(nameAnchor[0],x,t),interpolate(nameAnchor[1]+(1-t)*(id==="coordination_centre"?-33:31),y,t),label]);
    }
    const image=renderNPR(entries,camera,W,H,1.15);
    ctx.fillStyle="#fafbf9";
    ctx.fillRect(0,0,W,H);
    ctx.drawImage(image,0,0,W,H);
    for(const [id,group,name] of boxes){
      const [x,y]=actors.get(id);
      group.setAttribute("transform","translate("+x+" "+y+")");
      group.querySelector("rect").style.opacity=clamp((t-.35)/.65);
      name.setAttribute("y",interpolate(0,41,t));
    }
    const semantics=clamp((t-.65)/.35);
    routes.style.opacity=semantics;
    tmas.style.opacity=semantics;
    stage.dataset.pose=time.toFixed(3);
  }
  function halt(){
    if(frame) cancelAnimationFrame(frame);
    frame=0;last=null;syncMotionButton();
  }
  function move(destination){
    target=destination;
    halt();
    if(reduced.matches){time=target;paint();syncMotionButton();return;}
    const tick=now=>{
      const delta=last===null?0:Math.min((now-last)/900,.12);
      last=now;
      const distance=target-time;
      if(Math.abs(distance)<=delta) time=target;
      else time+=Math.sign(distance)*delta;
      paint();
      if(time!==target) frame=requestAnimationFrame(tick);
      else halt();
    };
    frame=requestAnimationFrame(tick);
    syncMotionButton();
  }
  return {show(next){
    if(!next){halt();return;}
    slot=next;
    slot.querySelector(".spatial-status").hidden=true;
    slot.querySelector(".spatial-window").append(stage);
    const isOA=slot.dataset.spatial==="oa";
    const map=slot.querySelector("[data-pose=map]");
    const model=slot.querySelector("[data-pose=actors]");
    function choose(actors){
      map?.setAttribute("aria-pressed",String(!actors));
      model?.setAttribute("aria-pressed",String(actors));
      if(isOA && actors && time<1) time=1;
      move(actors?2:1);
    }
    if(map) map.onclick=()=>choose(false);
    if(model) model.onclick=()=>choose(true);
    const motion=slot.querySelector("[data-pose=toggle]");
    if(motion) motion.onclick=()=>{if(frame) halt();else move(target);};
    slot.querySelector(".spatial-window").onwheel=isOA ? event=>{
      if(dialog.open || Math.abs(event.deltaY)<14) return;
      event.preventDefault();
      const destination=event.deltaY>0 ? 2 : 1;
      if(destination!==target) choose(destination===2);
    } : null;
    const replay=slot.querySelector("[data-pose=replay]");
    if(replay) replay.onclick=()=>{time=0;move(1);};
    if(!started){time=isOA?1:0;started=true;}
    choose(isOA);
  }};
}
