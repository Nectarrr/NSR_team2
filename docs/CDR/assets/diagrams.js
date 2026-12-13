import { risks, stakeholderGroups } from "./registers.js";

import { element, diagram, edge, box, caption } from "./graph.js";
import { mbseViews } from "./mbse-views.js";

function stakeholders(host){
  const svg=diagram(host,"Stakeholder groups and traceability");
  const positions=[[18,95],[660,95],[660,420],[18,420],[340,536]];
  positions.forEach(([x,y])=>edge(svg,"M500 340 L"+(x+160)+" "+(y+48),null,0,0,"info",false));
  box(svg,345,280,310,119,["AMBULANCE SYSTEM","Stakeholders → needs","→ requirements → evidence"],{register:"needs",accent:true});
  const short=[
    ["Timely physician access","and appropriate care"],["Continuity of care","and timely handover"],["Safe and feasible","mission execution"],
    ["Case registration","and task distribution"],["Lawful operation","and accountability"]
  ];
  stakeholderGroups.forEach(([label,ids],i)=>box(svg,...positions[i],320,105,[label,...short[i],ids],{register:"stakeholders",filter:ids}));
}
function interfaces(host){
  const svg=diagram(host,"Selected ES-3 flight and handover interfaces");
  edge(svg,"M415 260 V152 H671","14 · Flight plan",463,135);
  edge(svg,"M727 186 V315 H550","15 · Flight acceptance",739,294);
  edge(svg,"M285 300 H233 V170 H203","16 · Flight ETA",30,266);
  edge(svg,"M203 176 H235 V419 H804 V483","18 · Pre-alert",535,404);
  edge(svg,"M415 350 V524 H671","25 · Patient, medical record",430,473,"physical");
  box(svg,35,135,168,75,["MRCC"]);
  box(svg,285,260,265,90,["Ambulance System","Flight planning and escort"]);
  box(svg,671,113,278,73,["Rosaviation"]);
  box(svg,671,483,278,85,["Hospital","Receive and treat patient"]);
  caption(svg,36,631,"ES-3 · selected interfaces · full exchange register available");
}
function risk(host){
  const grid=document.createElement("div");
  grid.className="risk-grid";
  grid.setAttribute("role","group");
  grid.setAttribute("aria-label","PDR impact and probability matrix");
  const add=(tag,text,className)=>{
    const node=document.createElement(tag);node.textContent=text;node.className=className;grid.append(node);return node;
  };
  add("span","P ↓ / I →","risk-axis");
  for(let impact=1;impact<=5;impact++) add("span",impact,"risk-axis");
  for(let likelihood=5;likelihood>=1;likelihood--){
    add("span",likelihood,"risk-axis");
    for(let impact=1;impact<=5;impact++){
      const items=risks.filter(row=>row[2]===impact && row[3]===likelihood);
      const node=add(items.length?"button":"span",items.map(row=>row[0]).join(" · ") || "—","risk-cell"+(items.length?" occupied":""));
      if(items.length){
        node.dataset.register="risk";
        node.dataset.filter=items.map(row=>row[0]).join(", ");
        node.setAttribute("aria-label","Impact "+impact+", probability "+likelihood+": "+items.map(row=>row[0]).join(", "));
      }
    }
  }
  host.append(grid);
  const note=document.createElement("p");
  note.className="graph-footnote";
  note.textContent="P = Probability · I = Impact · PDR ratings";
  host.append(note);
}
const draw={...mbseViews,requirements:stakeholders,interfaces,risk};
for(const host of document.querySelectorAll("[data-diagram]")) draw[host.dataset.diagram](host);
