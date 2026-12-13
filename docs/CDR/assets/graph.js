const ns="http://www.w3.org/2000/svg";
function element(parent, tag, attrs, value) {
  const node=document.createElementNS(ns,tag);
  for(const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
  if(value) node.textContent=value;
  parent.append(node);
  return node;
}
function diagram(host,label) {
  const svg=element(host,"svg",{viewBox:"0 0 1000 680",role:"group","aria-label":label,class:"engineering-graph"});
  const defs=element(svg,"defs",{});
  for(const [color,kind] of [["#1647cf","info"],["#c32b28","alert"],["#252b30","physical"]]){
    const marker=element(defs,"marker",{id:host.dataset.diagram+"-"+kind,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:14,markerHeight:14,markerUnits:"userSpaceOnUse",orient:"auto-start-reverse"});
    element(marker,"path",{d:"M0 0 L10 5 0 10 Z",fill:color});
  }
  return svg;
}
function edge(svg,points,label,x,y,kind="info",arrow=true){
  const color={info:"#1647cf",alert:"#c32b28",physical:"#252b30"}[kind];
  const className=arrow ? "graph-route" : "graph-association";
  const attrs={d:points,stroke:color,fill:"none",class:className,pathLength:1};
  if(arrow) attrs["marker-end"]="url(#"+svg.parentNode.dataset.diagram+"-"+kind+")";
  element(svg,"path",attrs);
  if(label){
    const text=element(svg,"text",{x,y,class:"graph-edge-label",fill:color});
    const exchange=label.match(/^(\d+)( · .+)$/);
    if(exchange){
      element(text,"tspan",{class:"engineering-id"},exchange[1]);
      text.append(exchange[2]);
    } else text.textContent=label;
  }
}
function box(svg,x,y,w,h,rows,options={}){
  const group=element(svg,"g",{class:"graph-node"+(options.accent?" emphasized":"")});
  if(options.register || options.capella || options.lab!==undefined){
    group.setAttribute("role","button");group.setAttribute("tabindex","0");
    group.setAttribute("aria-label",rows.join(" · "));
    if(options.register){
      group.dataset.register=options.register;
      group.dataset.filter=options.filter||"";
    } else {
      if(options.capella) group.dataset.capella=options.capella;
      if(options.lab!==undefined) group.dataset.lab=options.lab;
    }
    group.addEventListener("keydown",event=>{
      if(event.key==="Enter" || event.key===" "){
        event.preventDefault();event.stopPropagation();
        group.dispatchEvent(new MouseEvent("click",{bubbles:true}));
      }
    });
  }
  element(group,"rect",{x,y,width:w,height:h});
  const lineHeight=23;
  const firstLine=y+((options.headingHeight ?? h)-lineHeight*(rows.length-1))/2;
  rows.forEach((row,index)=>{
    const role=index===0 ? "graph-title" : "graph-copy";
    const isIdentifier=/^(?:A\d+|LC-\d+(?:\.\d+)?|(?:M|SC|SN|SF|StR|SyR)-\d+|S\d+(?:(?:,\s*|–)S\d+)*)$/.test(row);
    element(group,"text",{x:x+w/2,y:firstLine+index*lineHeight,class:role+(isIdentifier?" engineering-id":"")},row);
  });
}
function caption(svg,x,y,text,attrs={}){
  return element(svg,"text",{x,y,class:"graph-caption",...attrs},text);
}
export { element, diagram, edge, box, caption };
