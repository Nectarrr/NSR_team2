import {openModal} from "./lab.js";
import {tables} from "./registers.js";
import {assessmentTable, requirementsData} from "./requirements.js";

let workbook;
const tabs = [
  ["stakeholders","Stakeholders"],["needs","Needs"],["stakeholderRequirements","Stakeholder requirements"],["systemRequirements","System requirements"]
];
const traceabilityTabs = [
  ...tabs, ["compliance","Compliance matrix"], ["complianceSources","Regulatory sources"],
  ["trace","Traceability matrix"], ["allocation","Functional allocation"], ["assessment","Verification & evidence"],
  ["validation","Validation plan"],
];
const validationPlanLink = "https://nectarrr.github.io/NSR_team2/CDR/evidence/Polar%20Dispatch%20-%20MRCC%20validation%20plan.docx";
const validationPlan = {
  title:"Planned stakeholder validation",
  source:"MRCC MVP · simulated evacuation exercises",
  columns:["Need ID","Stakeholder need","Scenario","Stakeholder review","Evidence to collect","Link"],
  rows:[
    ["SN-02","Suitable care in time","Direct evacuation",
      "Review whether the receiving facility can provide the required care and whether the ETA fits the case window.",
      "Record the chosen facility, ETA and stakeholder feedback."],
    ["SN-05","MRCC coordination","Direct evacuation and hospital withdrawal",
      "Review whether urgency, destination and current ETA support an actionable plan and a decision after withdrawal.",
      "Compare coordination time, correct decisions and critical errors using the exercise records."],
    ["SN-04","Continuity of care","Disputed transfer",
      "Review whether the care record supports continuity from first physician contact to handover.",
      "Record stakeholder feedback on the care record and transfer decisions."],
    ["SN-08","Hospital pre-alert and handover","Disputed transfer and direct evacuation",
      "Review whether the pre-alert and handover record give the receiving team what it needs.",
      "Capture the message and record reviewed and the receiving team's feedback."],
  ].map(row=>[...row,validationPlanLink]),
};
const define = (tag,text,parent,className) => {
  const node=document.createElement(tag);
  node.textContent=text;
  if(className) node.className=className;
  parent.append(node);
  return node;
};

export async function showRegister(key, initial="") {
  const traceability = key==="requirementsEngineering";
  const availableTabs = traceability ? traceabilityTabs : tabs;
  const grouped=traceability || tabs.some(([id])=>id===key);
  let sources=tables;
  if(traceability) key="systemRequirements";
  if(grouped) {
    try {
      if (traceability) {
        const data = await requirementsData;
        sources = {...data, assessment:assessmentTable(data), validation:validationPlan};
      } else {
        workbook ??= fetch("assets/workbook.json").then(response=>{
          if(!response.ok) throw new Error("Requirements workbook index could not be loaded.");
          return response.json();
        });
        sources = await workbook;
      }
    } catch(error) {
      workbook=undefined;
      openModal("Requirements register","Source unavailable","",'<p class="register-empty">The local workbook index could not be loaded.</p>',null);
      return;
    }
  }
  if(!sources[key] || document.querySelector("#modal").open) return;
  openModal(traceability ? "Requirements Register" : grouped ? "Stakeholders and requirements" : sources[key].title,"",
    sources[key].source,'<div class="register"><nav class="register-tabs" aria-label="Registers"></nav><div class="register-tools"></div><div class="register-body"><div class="register-grid"></div><aside class="register-detail" aria-live="polite"></aside></div></div>',null);
  const root=document.querySelector(".register");
  if(traceability) root.classList.add("requirements-register-view");
  const nav=root.querySelector("nav");
  const tools=root.querySelector(".register-tools");
  const label=define("label","Filter",tools);
  const search=define("input","",label);
  search.type="search";
  search.placeholder="ID, keyword, owner…";
  let categoryLabel, category;
  if(traceability) {
    categoryLabel=define("label","Category",tools);
    category=define("select","",categoryLabel);
    category.add(new Option("All categories",""));
    for (const type of [...new Set(sources.systemRequirements.rows.map(row=>row[2]))].sort()) {
      category.add(new Option(type,type));
    }
  }
  const count=define("output","",tools);
  const grid=root.querySelector(".register-grid");
  const details=root.querySelector(".register-detail");
  let selected;

  function select(index,button) {
    selected=index;
    for(const node of grid.querySelectorAll("button")) node.setAttribute("aria-pressed",String(node===button));
    const {columns,rows}=sources[key];
    details.replaceChildren();
    define("h3",String(rows[index][0]),details);
    const list=define("dl","",details);
    for(const [i,column] of columns.entries()){
      define("dt",column,list);
      const value=String(rows[index][i] ?? "—");
      const field=define("dd",value,list);
      const destination=column === "Parent StR" ? "stakeholderRequirements" : column === "Parent need" ? "needs"
        : traceability && column === "Stakeholders" ? "stakeholders"
        : traceability && (column === "System requirements" || column === "SyR") ? "systemRequirements" : null;
      if(destination){
        const ids=value.match(/\b(?:(?:StR|SN|SyR)-\d+|S\d+)\b/g) ?? [];
        if(ids.length) field.replaceChildren();
        for(const id of ids){
          const link=define("button",id,field);
          link.type="button";
          link.onclick=()=>jump(destination,id);
        }
      }
      if(traceability && column === "Link" && /^https?:\/\//i.test(value)) {
        field.replaceChildren();
        const link=define("a","Open documented source",field);
        link.href=value;
        link.target="_blank";
        link.rel="noopener noreferrer";
      }
    }
    details.scrollTop=0;
  }
  function draw(){
    const {columns,rows,title,source}=sources[key];
    document.querySelector("#modalSub").textContent=title;
    document.querySelector("#modalFoot").textContent=source;
    for(const tab of nav.querySelectorAll("button")) tab.setAttribute("aria-pressed",String(tab.dataset.key===key));
    const query=search.value.toLowerCase().trim();
    const groupIds=query.match(/\bs\d+\b/g) ?? [];
    const range=query.match(/^s(\d+)\s*[–-]\s*s(\d+)$/);
    const exactIds=query.split(/,\s*/);
    const byId=query && exactIds.every(id=>rows.some(row=>String(row[0]).toLowerCase()===id));
    if(traceability) categoryLabel.hidden=key!=="systemRequirements";
    const results=rows.map((row,index)=>({row,index})).filter(({row})=>{
      if(traceability && key==="systemRequirements" && category.value && row[2]!==category.value) return false;
      if(key==="stakeholders" && range){
        const number=Number(String(row[0]).slice(1));
        return number>=Number(range[1]) && number<=Number(range[2]);
      }
      if(key==="stakeholders" && groupIds.length && /^[s\d,\s]+$/.test(query)){
        return groupIds.includes(String(row[0]).toLowerCase());
      }
      if(byId) return exactIds.includes(String(row[0]).toLowerCase());
      return row.some(value=>String(value??"").toLowerCase().includes(query));
    });
    count.textContent=results.length+" / "+rows.length+" records";
    grid.replaceChildren();
    details.replaceChildren();
    if(!results.length){ define("p","No matching records.",grid,"register-empty");return; }
    const table=define("table","",grid);
    const header=define("tr","",define("thead","",table));
    const visible=key==="dsm" ? columns : columns.slice(0,key==="risk" ? 5 : 4);
    visible.forEach((name,i)=>{
      const cell=define("th",key==="dsm" && i ? String(i) : name,header);
      cell.scope="col";
      cell.title=name;
    });
    const body=define("tbody","",table);
    let primary, preserved;
    for(const {row,index} of results){
      const tr=define("tr","",body);
      const button=define("button",String(row[0]),define("td","",tr));
      button.type="button";
      button.onclick=()=>select(index,button);
      visible.slice(1).forEach((_,i)=>define("td",String(row[i+1]??"—"),tr));
      primary ??= [index,button];
      if(index===selected) preserved=[index,button];
    }
    select(...(preserved??primary));
  }
  function jump(id,query=""){
    key=id; selected=undefined; search.value=query;
    if(category) category.value="";
    draw();
  }
  if(grouped) for(const [id,title] of availableTabs){
    const button=define("button",title,nav);
    button.type="button";
    button.dataset.key=id;
    button.onclick=()=>jump(id);
  }
  else nav.hidden=true;
  search.value=initial;
  search.oninput=draw;
  if(category) category.onchange=draw;
  draw();
}
