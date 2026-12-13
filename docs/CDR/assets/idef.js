import {inspectorLayout,openModal,onInspectorClose} from "./lab.js";
import {tables} from "./registers.js";
import {flows,sheets} from "./idef-data.js";
import {artwork} from "./idef-art.js";

const slide = document.querySelector(".idef-slide");
const board = slide.querySelector(".idef-board");
const title = slide.querySelector("[data-idef-title]");
const up = slide.querySelector("[data-idef-up]");
const originalButton = slide.querySelector("[data-idef-original]");
const registerButton = slide.querySelector("[data-idef-register]");
const modal = document.querySelector("#modal");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const svgNamespace = "http://www.w3.org/2000/svg";
const source = sheet => new URL("../IDEF0/"+sheet.file,import.meta.url);
const measure = document.createElement("canvas").getContext("2d");
const type = {title:20, code:16, flow:16};
const diagramTitles = {
  A3:"Allocate rescue resources",
  A4:"Stabilise & ready for evacuation",
  A6:"Intake and definitive care",
  A12:"Preliminary medical assessment",
  A13:"Contact the nuclear icebreaker for advanced help",
  A22:"Assess route and extraction window",
  A24:"Compare response and evacuation options",
  A25:"Set facility requirements",
  A26:"Select plan, backups and mission requirements",
};
const catalog = new Map(Object.entries(sheets).filter(([level])=>level!=="A4")
  .flatMap(([level,sheet])=>sheet.nodes.map(([id,label,bounds])=>[id,{level,label,bounds}])));

let level = "A-0";
let selected;
let busy = false;
let typographyPending = false;

function parentOf(id) {
  return id==="A-0" ? null : id==="A0" ? "A-0" : "A0";
}

function svg(tag, attributes = {}) {
  const element = document.createElementNS(svgNamespace,tag);
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
}

function wrappedTitle(value,maxWidth,font) {
  measure.font = '600 '+font+'px "IBM Plex Sans", system-ui, sans-serif';
  const lines = [];
  let line = "";
  for (const word of value.split(" ")) {
    const candidate = line ? line+" "+word : word;
    if (line && measure.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  lines.push(line);
  return lines;
}

function nodeCorner(width,height) {
  return Math.min(14,Math.min(width,height)*.11);
}

function drawNode(art,node,label,[x,y,w,h],units) {
  const shape = svg("g",{class:"idef-node","aria-hidden":"true"});
  const padding = 6*units;
  const idSize = type.code*units;
  const size = type.title*units;
  const start = y+20*units;
  const titleHeight = y+h-padding-start;
  const lines = wrappedTitle(diagramTitles[node] ?? label,w-2*padding,size);
  const step = size*1.1;
  const cx = x+w/2;
  const cy = start+titleHeight/2-(lines.length-1)*step/2;
  shape.append(svg("rect",{x,y,width:w,height:h,rx:nodeCorner(w,h),class:"idef-card"}));
  const code = svg("text",{x:x+padding,y:y+16*units,class:"idef-code","font-size":idSize});
  code.textContent = node;
  shape.append(code);
  for (const [i,line] of lines.entries()) {
    const text = svg("text",{x:cx,y:cy+i*step,"font-size":size,class:"idef-node-label"});
    text.textContent = line;
    shape.append(text);
  }
  art.append(shape);
}

function drawArtwork(layer,sheet) {
  const diagram = artwork[sheet.file.replace(".svg","")];
  const [left,top,width,height] = sheet.view;
  const units = Math.max(width/(board.clientWidth || 1712),height/(board.clientHeight || 780));
  for (const [transform,d] of diagram.strokes) {
    layer.append(svg("path",{d,transform,class:"idef-wire"}));
  }
  for (const [transform,d] of diagram.tips) {
    layer.append(svg("path",{d,transform,class:"idef-tip","fill-rule":"evenodd"}));
  }
  if (diagram.arrowends.length) {
    const marker = svg("marker",{id:"idef-arrow-a1",markerWidth:23,markerHeight:19,
      refX:21,refY:9,viewBox:"0 0 23 19",markerUnits:"userSpaceOnUse",orient:"auto"});
    marker.append(svg("path",{d:"M0 1 21 9 0 17Z",class:"idef-tip"}));
    const defs = svg("defs");
    defs.append(marker);
    layer.append(defs);
    for (const d of diagram.arrowends) {
      layer.append(svg("path",{d,class:"idef-wire","marker-end":"url(#idef-arrow-a1)"}));
    }
  }
  const font = type.flow*units;
  measure.font = '500 '+font+'px "IBM Plex Sans", system-ui, sans-serif';
  for (const [x,y,label,anchor="start"] of diagram.labels) {
    const textWidth = measure.measureText(label).width;
    const centre = anchor==="middle" ? textWidth/2 : 0;
    if (sheet===sheets.A4 && (x-centre<left || x-centre+textWidth>left+width || y-font<top || y>top+height)) continue;
    const labelX = Math.min(left+width-4-textWidth+centre,Math.max(left+4+centre,x));
    const labelY = Math.min(top+height-.4*font,Math.max(top+font,y));
    const line = svg("text",{x:labelX,y:labelY,class:"idef-flow-label","font-size":font,"text-anchor":anchor});
    line.textContent = label;
    layer.append(line);
  }
  const nodeSheet = sheet===sheets.A4 ? sheets.A0 : sheet;
  for (const [node,label,bounds] of nodeSheet.nodes) {
    drawNode(layer,node,label,bounds,units);
  }
}

function showSelection(id,{focus=false} = {}) {
  selected = id;
  for (const node of board.querySelectorAll("[data-idef-node]")) {
    const active = node.dataset.idefNode===id;
    node.classList.toggle("idef-selected",active);
    if (!sheets[node.dataset.idefNode] || level==="A4") node.setAttribute("aria-pressed",String(active));
    if (active && focus) node.focus({preventScroll:true});
  }
}

function render(id,view = sheets[id].view) {
  const sheet = sheets[id];
  const page = svg("svg",{viewBox:view.join(" "),class:"idef-page",role:"group",
    "data-source":source(sheet),"aria-label":id+" "+sheet.title});
  const [x,y,w,h] = sheet.view;
  const layer = svg("svg",{x,y,width:w,height:h,viewBox:sheet.view.join(" "),overflow:"hidden"});
  drawArtwork(layer,sheet);
  page.append(layer);
  for (const [node,label,[x,y,w,h]] of sheet.nodes) {
    const opens = Boolean(sheets[node] && node!==id);
    const target = svg("rect",{x,y,width:w,height:h,rx:nodeCorner(w,h),id:"idef-node-"+node,
      class:"idef-hit",role:"button",tabindex:0,"data-idef-node":node,
      "aria-label":node+" · "+label+(opens?" · Open diagram":"")});
    const tooltip = svg("title");
    tooltip.textContent = node+" · "+label;
    target.append(tooltip);
    function activate() {
      if (busy) return;
      if (opens) void navigate(node,{focus:up});
      else showSelection(node);
    }
    target.addEventListener("click",activate);
    target.addEventListener("keydown",event=>{
      if (!["Enter"," "].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      activate();
    });
    page.append(target);
  }
  board.replaceChildren(page);
  return page;
}

function cameraView(view,scale,center) {
  const [x,y,w,h] = view;
  const [cx,cy] = center ?? [x+w/2,y+h/2];
  return [cx-w*scale/2,cy-h*scale/2,w*scale,h*scale];
}

function toward(sheet,node) {
  const bounds = sheet.nodes.find(([id])=>id===node)?.[2];
  if (!bounds) return cameraView(sheet.view,.78);
  const [x,y,w,h] = bounds;
  const scale = Math.max(.29,w/sheet.view[2]*1.36,h/sheet.view[3]*1.36);
  return cameraView(sheet.view,scale,[x+w/2,y+h/2]);
}

function move(page,from,to,duration,startOpacity=1,endOpacity=1) {
  const set = (view,opacity)=>{
    page.setAttribute("viewBox",view.join(" "));
    page.style.opacity = opacity;
  };
  if (motion.matches || !slide.classList.contains("is-active")) {
    set(to,endOpacity);
    return Promise.resolve();
  }
  set(from,startOpacity);
  return new Promise(resolve=>{
    const start = performance.now();
    function frame(now) {
      const t = Math.min(1,(now-start)/duration);
      const ease = t*t*(3-2*t);
      const view = from.map((value,i)=>value+(to[i]-value)*ease);
      set(view,startOpacity+(endOpacity-startOpacity)*ease);
      if (t===1) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

function updateTitle() {
  const parent = parentOf(level);
  slide.dataset.level = level;
  title.textContent = level+" · "+sheets[level].title;
  up.hidden = !parent;
  if (parent) up.textContent = "← "+parent;
}

async function navigate(next,{focus=title,highlight} = {}) {
  if (next===level || busy || !sheets[next]) return;
  busy = true;
  board.inert = true;
  originalButton.disabled = true;
  registerButton.disabled = true;
  up.disabled = true;
  const previous = level;
  const old = sheets[previous];
  const target = sheets[next];
  const goingUp = parentOf(previous)===next;
  try {
    if (old.file===target.file) {
      await move(board.firstElementChild,old.view,target.view,510);
      render(next);
    } else {
      const exit = goingUp ? cameraView(old.view,1.1) : toward(old,next);
      const enter = goingUp ? toward(target,previous) : cameraView(target.view,.84);
      await move(board.firstElementChild,old.view,exit,260,1,.12);
      const page = render(next,enter);
      await move(page,enter,target.view,300,.12,1);
    }
    level = next;
    updateTitle();
    showSelection(highlight ?? (goingUp ? previous : next==="A4" ? next : undefined));
  } finally {
    busy = false;
    if (typographyPending) refreshTypography();
    board.inert = false;
    originalButton.disabled = false;
    registerButton.disabled = false;
    up.disabled = false;
    if (slide.classList.contains("is-active")) {
      const node = board.querySelector(".idef-selected");
      (node ?? (focus.hidden ? title : focus)).focus({preventScroll:true});
    }
  }
}

async function reveal(id) {
  const location = catalog.get(id);
  if (!location) return;
  if (level==="A4" && id==="A4") {
    showSelection(id,{focus:true});
    return;
  }
  if (level!==location.level) {
    if (location.level!=="A-0" && location.level!=="A0" && level!=="A0") await navigate("A0");
    await navigate(location.level,{highlight:id});
  }
  showSelection(id,{focus:true});
}

function showNodeRegister() {
  if (modal.open || busy) return;
  const sheet = sheets[level];
  openModal("Decomposition register",level+" · "+sheet.title,
    level==="A4" ? "Source: A0. The supplied set has no separate A4 sheet." : sheet.file,
    '<div class="idef-register"><nav class="idef-register-nodes" aria-label="Diagram nodes"></nav><div class="idef-register-detail"></div></div>',
    source(sheet));
  const root = modal.querySelector(".idef-register");
  const list = root.querySelector("nav");
  const detail = root.querySelector(".idef-register-detail");
  const text = (tag,value,parent)=>{
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  const button = (label,parent,action)=>{
    const item = text("button",label,parent);
    item.type = "button";
    item.onclick = action;
    return item;
  };
  function closeTo(action) {
    onInspectorClose(()=>void action());
    modal.close();
  }
  function choose(id) {
    const location = catalog.get(id);
    detail.replaceChildren();
    for (const entry of list.children) entry.setAttribute("aria-pressed",String(entry.dataset.node===id));
    text("h3",id+" · "+location.label,detail);
    const actions = document.createElement("div");
    actions.className = "idef-register-actions";
    detail.append(actions);
    button("Show "+id+" in diagram",actions,()=>closeTo(()=>reveal(id)));
    if (sheets[id] && id!==level) button("Open "+id,actions,()=>closeTo(()=>navigate(id)));
    const links = flows.filter(([from,to])=>from===id || to===id);
    if (links.length) {
      const linked = text("ul","",detail);
      for (const [from,to,label] of links) {
        const outgoing = from===id;
        const other = outgoing ? to : from;
        const direction = outgoing ? "Output" : "Input";
        const item = text("li",(label ? direction+" · "+label : direction)+" ",linked);
        button(other,item,()=>closeTo(()=>reveal(other)));
      }
    }
  }
  for (const [id,label] of sheet.nodes) {
    const entry = button(id+" · "+label,list,()=>choose(id));
    entry.dataset.node = id;
  }
  choose(sheet.nodes.some(([id])=>id===selected) ? selected : sheet.nodes[0][0]);
  if (level==="A2") {
    const icom = text("details","",root);
    text("summary","A2 inputs, controls, outputs and mechanisms",icom);
    const definitions = text("dl","",icom);
    for (const [name,value] of tables.icom.rows) {
      text("dt",name,definitions);
      text("dd",value,definitions);
    }
  }
}

function showOriginal() {
  if (modal.open || busy) return;
  const rootSheet = sheets[level];
  openModal("IDEF0 / Original SVG","",rootSheet.file,inspectorLayout(rootSheet.nodes.length),source(rootSheet));
  const explorer = modal.querySelector(".explorer");
  explorer.classList.add("idef-source");
  const viewport = explorer.querySelector("#labviewport");
  const search = explorer.querySelector("#modelSearch");
  const list = explorer.querySelector("#modelList");
  const detail = explorer.querySelector("#modelDetail");
  const link = modal.querySelector("#modalSource");
  const linkLabel = link.textContent;
  link.textContent = "Original file ↗";
  onInspectorClose(()=>{ link.textContent = linkLabel; });
  explorer.querySelector(".toolrow span:last-child").textContent = "Scroll to zoom · drag to pan · click a function";
  let diagram, view, base, currentLevel, active, drag;
  const hits = new Map();
  let request = 0;

  function button(label,parent,action,className="") {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    item.className = className;
    item.onclick = action;
    parent.append(item);
    return item;
  }

  function camera(next) {
    view = next;
    diagram.setAttribute("viewBox",view.join(" "));
    explorer.querySelector("#zoomRead").textContent = Math.round(base[2]/view[2]*100)+"%";
  }

  function zoom(factor,point) {
    if (!diagram || !view) return;
    const [x,y,w,h] = view;
    const ratio = Math.min(2,Math.max(.1,factor*w/base[2]))*base[2]/w;
    const {x:cx,y:cy} = point ?? {x:x+w/2,y:y+h/2};
    camera([cx+(x-cx)*ratio,cy+(y-cy)*ratio,w*ratio,h*ratio]);
  }

  function focusSelection() {
    const node = hits.get(active);
    if (!node) return;
    const {x,y,width,height} = node.getBBox();
    const scale = base[2]/base[3];
    const w = Math.max(width*1.5,height*1.5*scale,base[2]*.32);
    const h = w/scale;
    camera([x+(width-w)/2,y+(height-h)/2,w,h]);
  }

  function showList() {
    list.replaceChildren();
    const query = search.value.trim().toLowerCase();
    for (const [id,label] of sheets[currentLevel].nodes) {
      const name = id+" · "+label;
      if (!name.toLowerCase().includes(query)) continue;
      const item = button(name,list,()=>{ select(id); focusSelection(); },"modelitem");
      item.classList.toggle("current",id===active);
    }
    if (!list.children.length) list.textContent = "No matching functions.";
  }

  function select(id) {
    active = id;
    for (const [node,hit] of hits) {
      hit.classList.toggle("chosen",node===id);
      hit.setAttribute("aria-pressed",String(node===id));
    }
    detail.replaceChildren();
    const {label} = catalog.get(id);
    const heading = document.createElement("h3");
    heading.textContent = id+" · "+label;
    detail.append(heading);
    if (sheets[id] && id!==currentLevel) button("Open "+id,detail,()=>void load(id),"refbtn");
    const parent = parentOf(currentLevel);
    if (parent) button("← "+parent,detail,()=>void load(parent),"refbtn");
    for (const [from,to,label] of flows) {
      if (from!==id && to!==id) continue;
      const outgoing = from===id;
      const other = outgoing ? to : from;
      button([outgoing ? "Output" : "Input",other,label].filter(Boolean).join(" · "),detail,()=>{
        if (hits.has(other)) { select(other); focusSelection(); }
        else void load(catalog.get(other).level,other);
      },"refbtn");
    }
    showList();
  }

  async function load(id,highlight) {
    const pending = ++request;
    const sheet = sheets[id];
    viewport.setAttribute("aria-busy","true");
    try {
      const response = await fetch(source(sheet));
      if (!response.ok) throw new Error(response.statusText);
      const parsed = new DOMParser().parseFromString(await response.text(),"image/svg+xml").documentElement;
      if (parsed.localName!=="svg") throw new Error("Invalid SVG");
      if (!viewport.isConnected || pending!==request) return;
      diagram = document.importNode(parsed,true);
      currentLevel = id;
      base = [0,0,...sheet.size];
      viewport.replaceChildren(diagram);
      camera([...base]);
      const layer = svg("g");
      hits.clear();
      for (const [node,label,[x,y,width,height]] of sheet.nodes) {
        const hit = svg("rect",{x,y,width,height,class:"hit",fill:"transparent",tabindex:0,role:"button",
          "aria-label":node+" · "+label,"data-idef-source-node":node});
        hit.onclick = ()=>{ if (!viewport.classList.contains("dragging")) select(node); };
        hit.onkeydown = event=>{
          if (!["Enter"," "].includes(event.key)) return;
          event.preventDefault();
          select(node);
        };
        hits.set(node,hit);
        layer.append(hit);
      }
      diagram.append(layer);
      explorer.querySelector('label[for="modelSearch"]').textContent = "Search functions · "+sheet.nodes.length;
      modal.querySelector("#modalSub").textContent = id+" · "+sheet.title;
      modal.querySelector("#modalFoot").textContent = id==="A4" ? "A4 is shown on the original A0 sheet." : sheet.file;
      link.href = source(sheet);
      search.value = "";
      select(highlight ?? sheet.nodes[0][0]);
      if (highlight || id==="A4") focusSelection();
    } catch (error) {
      if (viewport.isConnected && pending===request) viewport.textContent = "The original SVG diagram could not be opened.";
    } finally {
      if (pending===request) viewport.removeAttribute("aria-busy");
    }
  }

  viewport.addEventListener("wheel",event=>{
    const matrix = diagram?.getScreenCTM();
    if (!matrix) return;
    event.preventDefault();
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    zoom(Math.exp(event.deltaY*.0014),point);
  },{passive:false});
  viewport.onpointerdown = event=>{
    const scale = diagram?.getScreenCTM()?.a;
    if (event.button!==0 || !scale) return;
    drag = {x:event.clientX,y:event.clientY,view:[...view],scale};
  };
  viewport.onpointermove = event=>{
    if (!drag) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!viewport.classList.contains("dragging") && Math.hypot(dx,dy)<4) return;
    viewport.classList.add("dragging");
    const [x,y,w,h] = drag.view;
    camera([x-dx/drag.scale,y-dy/drag.scale,w,h]);
  };
  viewport.onpointerup = viewport.onpointerleave = viewport.onpointercancel = ()=>{
    drag = null;
    setTimeout(()=>viewport.classList.remove("dragging"),0);
  };
  search.oninput = ()=>{ if (currentLevel) showList(); };
  explorer.querySelector("#zin").onclick = ()=>zoom(.75);
  explorer.querySelector("#zout").onclick = ()=>zoom(1.33);
  explorer.querySelector("#zfit").onclick = ()=>{ if (diagram) camera([...base]); };
  explorer.querySelector("#zselect").onclick = focusSelection;
  void load(level);
}

export function stepIdef(direction) {
  if (!slide.classList.contains("is-active") || modal.open) return false;
  if (busy) return true;
  const next = direction<0 ? parentOf(level) : level==="A-0" ? "A0" : null;
  if (!next) return false;
  void navigate(next);
  return true;
}

document.addEventListener("keydown",event=>{
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      document.querySelector(".overview.open, .notes-overlay.open")) return;
  if (event.target.closest?.("input, select, textarea, [contenteditable]")) return;
  if (["Enter"," "].includes(event.key) && event.target.closest?.("a, button, [role=button]")) return;
  const direction = ["ArrowLeft","PageUp","Backspace"].includes(event.key) ? -1
    : ["ArrowRight","PageDown","Enter"," "].includes(event.key) ? 1 : 0;
  if (direction && stepIdef(direction)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},{capture:true});

up.onclick = ()=>void navigate(parentOf(level));
originalButton.onclick = showOriginal;
registerButton.onclick = showNodeRegister;
render(level);
updateTitle();

function refreshTypography() {
  if (!board.clientWidth || !board.clientHeight) return;
  if (busy) {
    typographyPending = true;
    return;
  }
  typographyPending = false;
  const focus = board.contains(document.activeElement) ? document.activeElement.dataset.idefNode : undefined;
  render(level);
  showSelection(selected);
  if (focus) board.querySelector("#idef-node-"+focus)?.focus({preventScroll:true});
}
new ResizeObserver(refreshTypography).observe(board);
document.fonts.load('600 20px "IBM Plex Sans"').then(refreshTypography);
