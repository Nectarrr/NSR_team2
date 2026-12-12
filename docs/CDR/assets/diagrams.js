import { a0, a2, risks, stakeholderGroups } from "./registers.js";

import { element, diagram, edge, box, caption } from "./graph.js";
import { mbseViews } from "./mbse-views.js";

function idef(host){
  const svg=diagram(host,"IDEF0 A2 function decomposition");
  element(svg,"rect",{x:175,y:166,width:647,height:370,class:"graph-boundary"});
  caption(svg,498,195,"A2 · ASSESS SITUATION AND DETERMINE RESCUE PLAN",{"text-anchor":"middle"});
  edge(svg,"M20 350 H175","Case data",24,335);
  edge(svg,"M500 94 V166","Weather, rules and protocols",251,75);
  edge(svg,"M822 321 H972",null,0,0);
  edge(svg,"M822 401 H972",null,0,0);
  caption(svg,836,294,"Rescue plan → A3");
  caption(svg,836,365,"Treatment advice");
  caption(svg,836,387,"and plan → A4");
  edge(svg,"M500 610 V536","Ship crew, MRCC and Ambulance System",210,643,"physical");
  const lines=[
    ["Receive and validate","case data"],["Assess route and","extraction window"],["Assess clinical urgency","and evacuation conditions"],
    ["Compare response","and evacuation options"],["Define receiving","facility requirements"],["Select plan, backups","and mission requirements"]
  ];
  a2.forEach(([id],i)=>box(svg,196+i%2*308,215+Math.floor(i/2)*96,295,86,[id,...lines[i]],{register:"idef",filter:id}));
}
function overviewFunctions(host){
  const svg=diagram(host,"IDEF0 A0 selected functions and exchanges");
  caption(svg,28,49,"A0 · AMBULANCE SYSTEM");
  const controls=element(svg,"text",{x:28,y:86,class:"graph-caption"},"Weather and ice · medical protocols · SAR and aviation rules");
  controls.setAttribute("aria-label","Selected A0 controls");
  const origins=[[30,132],[352,132],[674,132],[30,427],[352,427],[674,427]];
  edge(svg,"M302 188 H352","Case data",288,117);
  edge(svg,"M624 188 H674","Rescue plan",604,117);
  edge(svg,"M472 244 V315 H166 V427","Treatment advice and plan",146,299);
  edge(svg,"M799 244 V351 H488 V427","Tasking and resources",578,335);
  edge(svg,"M302 480 H352","Stabilized patient",221,408,"physical");
  edge(svg,"M624 480 H674","Patient / ETA / condition",574,408,"physical");
  const labels=[
    ["Report the emergency"],["Assess the situation","Determine rescue plan"],["Allocate rescue resources","for the mission"],
    ["Stabilise and prepare","patient for evacuation"],["Evacuate the patient","to the hospital"],["Receive the patient","Start definitive care"]
  ];
  a0.forEach(([id],i)=>box(svg,...origins[i],272,112,[id,...labels[i]],{register:"idefA0",filter:id,accent:i===1}));
  caption(svg,28,605,"Selected A0 relationships · open a node for the register");
}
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
const draw={idef:overviewFunctions,...mbseViews,requirements:stakeholders,interfaces,risk};
for(const host of document.querySelectorAll("[data-diagram]")) draw[host.dataset.diagram](host);
const functionHost=document.querySelector('[data-diagram="idef"]');
for(const button of document.querySelectorAll("[data-idef-view]")){
  button.addEventListener("click",()=>{
    for(const choice of document.querySelectorAll("[data-idef-view]")) choice.setAttribute("aria-pressed",String(choice===button));
    functionHost.replaceChildren();
    (button.dataset.idefView==="A0" ? overviewFunctions : idef)(functionHost);
  });
}
