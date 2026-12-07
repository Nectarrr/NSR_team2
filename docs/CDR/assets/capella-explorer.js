import { inspectorLayout, openModal } from "./lab.js";

const root = new URL("./capella/", import.meta.url);
let snapshotRequest;
const content = new Map();
const dialog = document.querySelector("#modal");
const names = {OCB:"Operational capabilities",OAB:"Operational activity",OAIB:"Operational activity interactions",
  CSA:"System context and boundary",MCB:"System missions and capabilities",SAB:"System architecture",LAB:"Logical architecture",
  "ES-1":"Treatment at the ship","ES-2":"Direct evacuation","ES-3":"Evacuation through an icebreaker"};

async function read(url){
  const response=await fetch(url);
  if(!response.ok) throw new Error("Capella source unavailable: "+url);
  return response;
}
export function readSnapshot(){
  snapshotRequest ??= read(new URL("model.json",root)).then(r=>r.json()).catch(error=>{
    snapshotRequest=undefined;
    throw error;
  });
  return snapshotRequest;
}
function readSvg(file){
  if(!content.has(file)) content.set(file,read(new URL(file,root)).then(r=>r.text()).catch(error=>{
    content.delete(file);
    throw error;
  }));
  return content.get(file);
}
function display(tag,text,parent,className){
  const node=document.createElement(tag);node.textContent=text;
  if(className) node.className=className;
  parent.append(node);return node;
}
function button(text,parent,activate,className){
  const node=display("button",text,parent,className);node.type="button";node.onclick=activate;return node;
}

export async function inspectCapella(key, { name, event, collection, title } = {}){
  const snapshot=await readSnapshot();
  const views=collection ?? (key.startsWith("ES-")?["ES-1","ES-2","ES-3"]:Object.keys(names).filter(k=>!k.startsWith("ES-")));
  const assets=await readSvg(snapshot.views[key].svg);
  if(dialog.open) return;
  openModal(title ?? "Capella / "+snapshot.views[key].title,"",
    "Final Capella snapshot · "+snapshot.project+" · SHA-256 "+snapshot.semanticSha256.slice(0,12),
    inspectorLayout(snapshot.views[key].visible.length),new URL(snapshot.views[key].svg,root).href);

  const search=dialog.querySelector("#modelSearch");
  const list=dialog.querySelector("#modelList");
  const details=dialog.querySelector("#modelDetail");
  const viewport=dialog.querySelector("#labviewport");
  const footer=dialog.querySelector("#modalSource");
  footer.textContent="Original SVG ↗";
  const nav=document.createElement("nav");
  nav.className="capella-views";
  nav.setAttribute("aria-label","Capella diagrams");
  dialog.querySelector(".toolrow").before(nav);
  const tabs=new Map();
  let active;
  let selected;
  let viewBox;
  let base;
  let svg;
  let layer;
  let hits;
  let request=0;
  let drag;
  let moved=false;
  for(const candidate of views) tabs.set(candidate,button(candidate,nav,()=>switchView(candidate).catch(showError)));
  for(const [id,tab] of tabs) tab.title=names[id];

  function showError(){
    if(!viewport.isConnected) return;
    viewport.replaceChildren();
    display("p","The original SVG diagram could not be opened.",viewport,"register-empty");
  }
  function apply(){
    svg.setAttribute("viewBox",viewBox.join(" "));
    dialog.querySelector("#zoomRead").textContent=Math.round(100*base[2]/viewBox[2])+"%";
  }
  function zoom(factor, point){
    if(!svg) return;
    const [x,y,w,h]=viewBox;
    const ratio=Math.max(.10,Math.min(1.7,w*factor/base[2]))*base[2]/w;
    const {x:cx,y:cy}=point ?? {x:x+w/2,y:y+h/2};
    viewBox=[cx+(x-cx)*ratio,cy+(y-cy)*ratio,w*ratio,h*ratio];
    apply();
  }
  function focusSelection(){
    const shapes=hits.get(selected);
    if(!shapes?.length) return;
    const box=(shapes.find(shape=>shape.dataset.hitKind==="label") ?? shapes[0]).getBBox();
    const scale=base[2]/base[3];
    const pad=Math.max(35,Math.max(box.width,box.height)*.25);
    const w=Math.min(base[2],Math.max(base[2]*.34,box.width+2*pad,(box.height+2*pad)*scale));
    const h=w/scale;
    viewBox=[box.x+(box.width-w)/2,box.y+(box.height-h)/2,w,h];
    apply();
  }
  function showList(){
    const query=search.value.trim().toLowerCase();
    list.replaceChildren();
    for(const id of active.visible){
      const record=snapshot.records[id];
      if(![record.name,record.type,id].some(value=>value.toLowerCase().includes(query))) continue;
      const item=button(record.name,list,()=>{select(id);focusSelection();},"modelitem");
      item.classList.toggle("current",id===selected);
      const ends=record.links.Source?.[0] && record.links.Target?.[0]
        ? " · "+snapshot.records[record.links.Source[0]].name+" → "+snapshot.records[record.links.Target[0]].name : "";
      display("small",record.type+ends,item);
    }
    if(!list.children.length) display("p","No matching elements.",list);
  }
  function subcomponentFunctions(id){
    const queue=[...(snapshot.records[id].links.Subcomponents ?? [])];
    const found=new Set();
    const seen=new Set();
    for(const child of queue){
      if(seen.has(child)) continue;
      seen.add(child);
      const links=snapshot.records[child].links;
      for(const allocation of links["Allocated functions"] ?? []) found.add(allocation);
      queue.push(...(links.Subcomponents ?? []));
    }
    return [...found];
  }
  function select(id){
    if(!snapshot.records[id]) return;
    selected=id;
    for(const [uid,shapes] of hits) for(const shape of shapes) shape.classList.toggle("chosen",uid===id);
    const record=snapshot.records[id];
    details.replaceChildren();
    display("div",[record.type,record.layer].filter(Boolean).join(" · "),details,"kind");
    display("h3",record.name,details);
    display("div",id,details,"id");
    const ordinal=active.messages?.indexOf(id) ?? -1;
    if(ordinal>=0) display("p","Event "+(ordinal+1)+" of "+active.messages.length,details);
    const relations={...record.links};
    const inherited=subcomponentFunctions(id);
    if(inherited.length) relations["Allocated functions in subcomponents"]=inherited;
    for(const [section,ids] of Object.entries(relations)){
      if(!ids.length) continue;
      display("h4",section,details);
      for(const uid of ids){
        const reference=snapshot.records[uid];
        button(reference.name+" · "+reference.type,details,()=>{select(uid);focusSelection();},"refbtn");
      }
    }
    if(!hits.has(id)) display("p","This element is available in the model index. The SVG has no uniquely matched label.",details);
    details.scrollTop=0;
    showList();
  }
  function hotspot(id,attrs,kind="label"){
    const node=document.createElementNS(svg.namespaceURI,"rect");
    for(const [attr,value] of Object.entries(attrs)) node.setAttribute(attr,value);
    node.setAttribute("class","hit");
    node.setAttribute("fill","transparent");
    node.setAttribute("stroke","transparent");
    node.setAttribute("tabindex","0");
    node.setAttribute("role","button");
    node.setAttribute("aria-label",snapshot.records[id].name);
    node.dataset.modelId=id;
    node.dataset.hitKind=kind;
    node.onclick=()=>{if(!moved) select(id);};
    node.onkeydown=e=>{
      if(e.key==="Enter" || e.key===" "){e.preventDefault();select(id);}
    };
    layer.append(node);
    (hits.get(id) ?? hits.set(id,[]).get(id)).push(node);
  }
  async function switchView(id, initialSvg){
    const myRequest=++request;
    const incoming=snapshot.views[id];
    const body=initialSvg ?? await readSvg(incoming.svg);
    if(!viewport.isConnected || myRequest!==request) return;
    const parsed=new DOMParser().parseFromString(body,"image/svg+xml").documentElement;
    if(parsed.localName!=="svg") throw new Error("Invalid Capella SVG: "+incoming.svg);
    svg=document.importNode(parsed,true);
    base=svg.getAttribute("viewBox").trim().split(/\s+/).map(Number);
    active=incoming;
    viewBox=[...base];
    hits=new Map();
    layer=document.createElementNS(svg.namespaceURI,"g");
    viewport.replaceChildren(svg);
    const labels=[...svg.querySelectorAll("text")];
    const rects=[...svg.querySelectorAll("rect")].map(node=>[
      node.x.baseVal.value,node.y.baseVal.value,node.width.baseVal.value,node.height.baseVal.value
    ]).filter(([, ,w,h])=>w>18 && h>18 && w*h<base[2]*base[3]*.6);
    const lines=[...svg.querySelectorAll("line")].map(node=>[
      node.x1.baseVal.value,node.y1.baseVal.value,node.x2.baseVal.value,node.y2.baseVal.value
    ]).filter(([x,y,r,b])=>y===b && Math.abs(r-x)>32);
    svg.append(layer);
    const labelAreas=[];
    const shapeAreas=[];
    for(const [uid,indices] of active.hits){
      const boxes=indices.map(index=>labels[index].getBBox());
      const x=Math.min(...boxes.map(b=>b.x))-3;
      const y=Math.min(...boxes.map(b=>b.y))-2;
      const right=Math.max(...boxes.map(b=>b.x+b.width))+3;
      const bottom=Math.max(...boxes.map(b=>b.y+b.height))+2;
      labelAreas.push([uid,{x,y,width:right-x,height:bottom-y}]);
      const type=snapshot.records[uid].type;
      if(type==="SequenceMessage"){
        const baseline=labels[indices.at(-1)].y.baseVal.getItem(0).value;
        const matching=lines.filter(([left,height,end])=>height-baseline===2 &&
          Math.min(left,end)<=x+3 && Math.max(left,end)>=right-3);
        if(matching.length===1){
          const [left,height,end]=matching[0];
          shapeAreas.push([uid,{x:Math.min(left,end),y:height-4,width:Math.abs(end-left),height:8},"message line"]);
        }
      } else if(!/(?:Exchange|Relationship|Involvement|Realization|Include|Extend)$/.test(type)){
        const rect=rects.filter(([left,top,w,h])=>left<=x+8 && top<=y+8 &&
          left+w>=right-8 && top+h>=bottom-6).sort((a,b)=>a[2]*a[3]-b[2]*b[3])[0];
        if(rect){
          const [left,top,w,h]=rect;
          shapeAreas.push([uid,{x:left,y:top,width:w,height:h},"shape"]);
        }
      }
    }
    shapeAreas.sort((a,b)=>b[1].width*b[1].height-a[1].width*a[1].height);
    for(const [uid,area,kind] of shapeAreas) hotspot(uid,area,kind);
    for(const [uid,area] of labelAreas) hotspot(uid,area);
    for(const [view,tab] of tabs) tab.setAttribute("aria-pressed",String(view===id));
    dialog.querySelector("#modalTitle").textContent="Capella / "+active.title;
    dialog.querySelector("#modalSub").textContent=names[id]+" · original SVG and Capella model properties";
    dialog.querySelector('label[for="modelSearch"]').textContent="SEARCH MODEL ELEMENTS / "+active.visible.length;
    footer.href=new URL(active.svg,root).href;
    search.value="";
    apply();
    const initial=id===key && event>0 ? active.messages?.[event-1] : undefined;
    const matching=id===key && name ? active.visible.find(uid=>snapshot.records[uid].name===name) : undefined;
    const defaultId=id==="LAB" ? active.visible.find(uid=>snapshot.records[uid].name.startsWith("LC-01 ")) : active.messages?.[0];
    select(initial ?? matching ?? defaultId ?? active.visible[0]);
    if(initial) focusSelection();
  }
  viewport.addEventListener("wheel",e=>{
    if(!svg) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY*.0014),new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()));
  },{passive:false});
  viewport.onpointerdown=e=>{
    if(!svg || e.button!==0) return;
    drag={x:e.clientX,y:e.clientY,view:[...viewBox],scale:svg.getScreenCTM().a};
    moved=false;
  };
  viewport.onpointermove=e=>{
    if(!drag) return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(Math.hypot(x,y)<4) return;
    moved=true;
    viewport.classList.add("dragging");
    viewBox=[drag.view[0]-x/drag.scale,drag.view[1]-y/drag.scale,...drag.view.slice(2)];
    apply();
  };
  viewport.onpointerup=viewport.onpointerleave=viewport.onpointercancel=()=>{
    drag=null;viewport.classList.remove("dragging");
  };
  dialog.querySelector("#zin").onclick=()=>zoom(.75);
  dialog.querySelector("#zout").onclick=()=>zoom(1.33);
  dialog.querySelector("#zfit").onclick=()=>{if(svg){viewBox=[...base];apply();}};
  dialog.querySelector("#zselect").onclick=focusSelection;
  search.oninput=showList;
  await switchView(key,assets);
}
