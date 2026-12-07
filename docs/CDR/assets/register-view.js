import {openModal} from "./lab.js";
import {tables} from "./registers.js";

let workbook;
const tabs = [
  ["stakeholders","Stakeholders"],["needs","Needs"],["stakeholderRequirements","Stakeholder requirements"],["systemRequirements","System requirements"]
];
const define = (tag,text,parent,className) => {
  const node=document.createElement(tag);
  node.textContent=text;
  if(className) node.className=className;
  parent.append(node);
  return node;
};

export async function showRegister(key, initial="") {
  const grouped=tabs.some(([id])=>id===key);
  if(grouped) {
    workbook ??= fetch("assets/workbook.json").then(response=>{
      if(!response.ok) throw new Error("Requirements workbook index could not be loaded.");
      return response.json();
    });
    try { await workbook; } catch(error) {
      workbook=undefined;
      openModal("Requirements register","Source unavailable","",'<p class="register-empty">The local workbook index could not be loaded.</p>',null);
      return;
    }
  }
  const sources=grouped ? await workbook : tables;
  if(!sources[key] || document.querySelector("#modal").open) return;
  openModal(grouped ? "Stakeholders and requirements" : sources[key].title,"",
    sources[key].source,'<div class="register"><nav class="register-tabs" aria-label="Registers"></nav><div class="register-tools"></div><div class="register-body"><div class="register-grid"></div><aside class="register-detail" aria-live="polite"></aside></div></div>',null);
  const root=document.querySelector(".register");
  const nav=root.querySelector("nav");
  const tools=root.querySelector(".register-tools");
  const label=define("label","Filter",tools);
  const search=define("input","",label);
  search.type="search";
  search.placeholder="ID, keyword, owner…";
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
      const destination=column === "Parent StR" ? "stakeholderRequirements" : column === "Parent need" ? "needs" : null;
      if(destination){
        const ids=value.match(/(?:StR|SN)-\d+/g) ?? [];
        if(ids.length) field.replaceChildren();
        for(const id of ids){
          const link=define("button",id,field);
          link.type="button";
          link.onclick=()=>jump(destination,id);
        }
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
    const groupIds=query.match(/s\d+/g) ?? [];
    const range=query.match(/^s(\d+)\s*[–-]\s*s(\d+)$/);
    const exactIds=query.split(/,\s*/);
    const byId=query && exactIds.every(id=>rows.some(row=>String(row[0]).toLowerCase()===id));
    const results=rows.map((row,index)=>({row,index})).filter(({row})=>{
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
    key=id; selected=undefined; search.value=query; draw();
  }
  if(grouped) for(const [id,title] of tabs){
    const button=define("button",title,nav);
    button.type="button";
    button.dataset.key=id;
    button.onclick=()=>jump(id);
  }
  else nav.hidden=true;
  search.value=initial;
  search.oninput=draw;
  draw();
}
