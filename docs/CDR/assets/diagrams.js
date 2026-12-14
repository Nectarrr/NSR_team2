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
  const scores = [
    [2, 3, 6, 9, 12],
    [2, 3, 5, 8, 11],
    [1, 2, 4, 7, 10],
    [1, 2, 3, 5, 8],
    [1, 1, 2, 3, 5]
  ];
  const table = document.createElement("table");
  table.className = "risk-matrix";
  table.setAttribute("aria-label", "Risk scores by probability and impact");
  const head = table.createTHead().insertRow();
  for (const label of ["Impact →", 1, 2, 3, 4, 5]) {
    const header = document.createElement("th");
    header.scope = "col";
    header.textContent = label;
    head.append(header);
  }
  head.firstElementChild.append(document.createElement("br"), "Probability ↓");
  const body = table.createTBody();
  scores.forEach((row, index) => {
    const probability = scores.length - index;
    const tr = body.insertRow();
    const header = document.createElement("th");
    header.scope = "row";
    header.textContent = probability;
    tr.append(header);

    row.forEach((score, column) => {
      const impact = column + 1;
      const ids = risks.filter(risk => risk[2] === impact && risk[3] === probability).map(risk => risk[0]);
      const cell = tr.insertCell();
      cell.dataset.score = score;
      if (ids.length === 0) {
        cell.textContent = score;
        return;
      }

      const button = document.createElement("button");
      const labels = document.createElement("span");
      labels.textContent = ids.join(", ");
      button.type = "button";
      button.dataset.register = "risk";
      button.dataset.filter = labels.textContent;
      button.setAttribute("aria-label", `Probability ${probability}, impact ${impact}, score ${score}. Open ${labels.textContent}`);
      button.append(String(score), labels);
      cell.append(button);
    });
  });
  host.append(table);
}

function riskTreatments(body){
  const [first, last] = body.dataset.riskRange.split(" ").map(Number);
  for (const [id, name, , , owner, control, treatment] of risks.slice(first - 1, last)) {
    const row = body.insertRow();
    const category = document.createElement("th");
    category.scope = "row";
    const code = document.createElement("span");
    code.className = "engineering-id";
    code.textContent = id;
    category.append(code, name);
    row.append(category);
    for (const text of [treatment, owner, control]) row.insertCell().textContent = text;
  }
}
const draw={...mbseViews,requirements:stakeholders,interfaces,risk};
for(const host of document.querySelectorAll("[data-diagram]")) draw[host.dataset.diagram](host);
for(const body of document.querySelectorAll("[data-risk-range]")) riskTreatments(body);
