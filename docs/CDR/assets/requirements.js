import {stakeholderGroups} from "./registers.js";
import {element} from "./graph.js";

const slide = document.querySelector(".requirements-slide");
const canvas = slide.querySelector(".requirements-canvas");
const scene = canvas.querySelector(".requirements-scene");
const stageLabel = slide.querySelector("[data-requirements-stage]");
const nodes = new Map();
const stages = [
  "Operating scene",
  "Stakeholder landscape",
  "Needs by stakeholder group",
  "From needs to requirements",
  "Maritime compliance",
  "System Requirements Specification",
  "Verification",
];

const needs = {
  "SN-01": "24/7 physician access",
  "SN-02": "Timely access to suitable care",
  "SN-04": "Continuity of care",
  "SN-05": "Urgency, destination and ETA",
  "SN-07": "Safe EMERCOM tasking",
  "SN-08": "Hospital pre-alert and handover",
  "SN-09": "Airspace and border-zone compliance",
  "SN-13": "Care when flights are blocked",
  "SN-14": "Clinical protocols and data protection",
};
const groupNeeds = [
  ["SN-01","SN-02"], ["SN-04","SN-08"], ["SN-05","SN-13"],
  ["SN-07","SN-13"], ["SN-09","SN-14"],
];
const representativeStr = [
  ["StR-02","First physician contact after referral"],
  ["StR-30","Handover with the record of care"],
  ["StR-06","Report urgency and destination to MRCC"],
  ["StR-34","Fly within approved operating limits"],
  ["StR-36","Get air traffic clearance for every flight"],
];


const systemExamples = {
  "SyR-02": ["Physician assignment after receipt of case data", /within \d+ minutes/],
  "SyR-04": ["Receive clinical data as voice, text and still images"],
  "SyR-09": ["Urgency and destination to MRCC", /within \d+ minutes/, /at least \d+ %/],
  "SyR-17": ["Annual remote consultation availability", /at least [\d.]+ %/],
  "SyR-22": ["Medical cargo temperature during delivery", /\+\d+ °C to \+\d+ °C/],
  "SyR-24": ["Flight ETA to MRCC after receipt of tasking", /within \d+ minutes/],
  "SyR-25": ["Pick-up instructions in each flight ETA"],
  "SyR-28": ["Start flight after Rosaviation acceptance"],
  "SyR-30": ["Pick up on the planned route if urgency permits"],
  "SyR-33": ["Reach the pick-up point after take-off", /\d+ km/, /within [\d.]+ hours/],
  "SyR-37": ["Ambient operating temperature", /−\d+ °C to \+\d+ °C/],
  "SyR-43": ["Transport one lying patient with at least one medical staff member"],
  "SyR-45": ["Patient transport after embarkation", /\d[\d,]* km/, /within \d+ hours/],
  "SyR-47": ["Hospital handover with record from first physician contact"],
  "SyR-49": ["Protect patient data in each exchange under 152-FZ and 323-FZ"],
};

const complianceGroups = [
  {rows:["CMP-30"], title:"Russian aviation rules", links:[["CMP-30","SyR-28"]]},
  {rows:["CMP-01"], title:"MLC 2006 · MSC/Circ.960", links:[["CMP-01","SyR-17"]]},
  {rows:["CMP-17","CMP-19"], title:"SAR Convention · SOLAS · IAMSAR", links:[["CMP-17","SyR-24"],["CMP-19","SyR-25"]]},
  {rows:["CMP-21","CMP-25"], title:"Polar Code · NSR Navigation Rules", links:[["CMP-21","SyR-04"],["CMP-25","SyR-30"]]},
  {rows:["CMP-29"], title:"Federal Law 323-FZ", links:[["CMP-29","SyR-49"]]},
];


const cases = ["SyR-09","SyR-33","SyR-47","SyR-28","SyR-37"];
const methods = {T:"Test", A:"Analysis", I:"Inspection", D:"Demonstration"};
const verificationChecks = {
  "SyR-09": "Run exercises and analyse 12 months of case records in service.",
  "SyR-33": "Test a 500 km flight and analyse winter performance.",
  "SyR-47": "Inspect hospital handover records.",
  "SyR-28": "Check flight records for Rosaviation acceptance.",
  "SyR-37": "Run a cold-weather test and review qualification data.",
};

const ids = (value, pattern) => [...new Set(String(value ?? "").match(pattern) ?? [])];
const needIds = value => ids(value, /SN-\d+/g);
const stakeholderIds = value => ids(value, /\bS\d+\b/g);
const syrIds = value => ids(value, /SyR-\d+/g);
const index = table => new Map(table.rows.map(row => [row[0], row]));
const methodOf = row => String(row[9]??"").split(/,\s*/).filter(Boolean).map(code=>methods[code]??code).join(" + ");

function criterionOf(row) {
  const clause = row[1].replace(/^The Ambulance System shall /,"")
    .replace("the urgency class and the recommended destination to the MRCC","urgency class and recommended destination to MRCC")
    .replace("of the receipt of the case data","of receiving case data")
    .replace("of the take-off","of take-off")
    .replace("with the medical record of the care given since the first physician contact","with the care record from first physician contact")
    .replace("after the receipt of the flight acceptance from Rosaviation","after Rosaviation accepts the flight")
    .replace("for at least 90 % of the cases","in at least 90 % of cases")
    .replace(/(\d) (°C|%|km)/g,"$1\u00a0$2");
  return clause[0].toUpperCase()+clause.slice(1);
}

export function assessmentTable(data) {
  const rows = index(data.systemRequirements);
  return {
    title:"Verification methods and criteria",
    source:data.systemRequirements.source+" · ConOps traceability",
    columns:["SyR","Verification method","Documented check","Required behaviour","Evidence reviewed"],
    rows:cases.filter(id=>rows.has(id)).map(id=>{
      const row = rows.get(id);
      return [id,methodOf(row),row[10],row[1],
        id==="SyR-47" ? "The ES-3 playback depicts the handover. The reviewed records contain no completed inspection of hospital handover records." : null];
    }),
  };
}

let sceneRender;
function showOperatingScene() {
  if (sceneRender) return;
  const target = scene.querySelector("canvas");
  // Use the same coast camera, models and renderer as the previous ConOps chapter.
  sceneRender = import(new URL("../conops/world.js",import.meta.url)).then(async world=>{
    await world.worldReady;
    const models = Object.entries({...world.sceneFixed,...world.parked})
      .filter(([id])=>id!=="satellite");
    const coast = world.renderNPR(models,world.coastCam,1170,560,2);
    target.width = coast.width;
    target.height = coast.height;
    const context = target.getContext("2d",{alpha:false});
    context.fillStyle = getComputedStyle(slide).getPropertyValue("--paper");
    context.fillRect(0,0,target.width,target.height);
    context.drawImage(coast,0,0);
    scene.dataset.ready = "true";
  }).catch(error=>{
    scene.dataset.ready = "false";
    if (slide.dataset.step==="1") stageLabel.textContent = "Operating scene unavailable";
    console.error(error);
    sceneRender = undefined;
  });
}


function append(parent, tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function addQuantities(parent,text) {
  const quantities = /(?<![\w-])(?:[+−]\d+(?:\.\d+)?\s*°C(?:\s+to\s+[+−]\d+\s*°C)?|\d+(?:[.,]\d+)?\s*(?:%|km\b|minutes?\b|hours?\b|months?\b)|\d+(?= defined system requirements)|24\/7|one(?= lying patient| medical staff member))/gi;
  let end = 0;
  for (const match of text.matchAll(quantities)) {
    parent.append(text.slice(end,match.index));
    append(parent,"span",match[0],"req-quantity");
    end = match.index+match[0].length;
  }
  parent.append(text.slice(end));
}

function stakeholderLinks() {
  const svg = element(canvas,"svg",{class:"requirements-relations",viewBox:"0 0 1700 728",role:"img",
    "aria-label":"Medical alerts from crews to MRCC. MRCC exchanges case data and clinical advice with medical providers and coordinates tasking and availability with rescue operators. Aviation authorities and rescue operators exchange flight plans and acceptance."});
  const defs = element(svg,"defs",{});
  const tip = element(defs,"marker",{id:"stakeholder-tip",viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:10,markerHeight:10,orient:"auto-start-reverse"});
  element(tip,"path",{d:"M0 0 L10 5 L0 10 Z"});
  // Selected relationships from the ConOps medical alert, clinical, tasking and flight clearance exchanges.
  for (const [d,x,y,label,twoWay] of [
    ["M65 154 H27 V577 H1355 V501",690,585,"Flight plan and acceptance",true],
    ["M1065 154 H1140",1103,88,"Case data and advice",true],
    ["M480 449 H558 V180 H635",526,328,"Medical alert"],
    ["M1045 205 V246 H1230 V397",1230,329,"Tasking and availability",true],
  ]) {
    element(svg,"path",{d,"marker-end":"url(#stakeholder-tip)",...(twoWay?{"marker-start":"url(#stakeholder-tip)"}:{})});
    element(svg,"text",{x,y,"text-anchor":"middle"},label);
  }
  element(svg,"path",{d:"M850 205 V277",class:"stakeholder-context"});
}

function node(key, title, {label, copy, kind = "", description, count, emphasis} = {}) {
  const element = append(canvas, "div", "", "requirements-node");
  element.dataset.node = key;
  element.dataset.kind = kind;
  element.setAttribute("aria-hidden", "true");
  if (description) element.title = description;
  if (label) append(element, "span", label, "req-id");
  const heading = append(element, "span", "", "req-title");
  addQuantities(heading,title);
  if (count !== undefined) append(heading, "strong", String(count));
  if (emphasis?.length) {
    const values = append(heading, "span", "", "req-values");
    for (const value of emphasis) {
      append(values, "span", " · ");
      append(values, "strong", value, "req-quantity");
    }
  }
  if (copy) addQuantities(append(element, "span", "", "req-copy"),copy);
  nodes.set(key, element);
}



function layout() {
  const positions = new Map();
  return {positions, place(key,x,y,w,h,options={}) {
    positions.set(key,{x,y,w,h,...options});
  }};
}

function draw({positions}, step) {
  for (const [key,element] of nodes) {
    const position = positions.get(key);
    const entering = element.dataset.visible !== "true";
    element.dataset.visible = String(Boolean(position));
    element.setAttribute("aria-hidden",String(!position));
    if (!position) {
      delete element.dataset.unfold;
      continue;
    }
    element.style.setProperty("--x",position.x+"px");
    element.style.setProperty("--y",position.y+"px");
    element.style.setProperty("--enter",(entering ? position.delay ?? 0 : 0)+"s");
    element.style.setProperty("--move-delay",(position.moveDelay ?? 0)+"s");
    element.style.width = position.w+"px";
    element.style.height = position.h+"px";
    if (position.unfold && entering) element.dataset.unfold = "";
    else delete element.dataset.unfold;
  }
  scene.setAttribute("aria-hidden",String(step!==1));
  stageLabel.textContent = stages[step-1];
}

function setup(data) {
  const stakeholders = index(data.stakeholders);
  const need = index(data.needs);
  const str = index(data.stakeholderRequirements);
  const syr = index(data.systemRequirements);
  const compliance = index(data.compliance);
  const flows = Array.from({length:7},layout);
  const [operating,landscape,needFlow,derive,regulate,spec,verify] = flows;
  stakeholderLinks();

  const groupOrder = [0,1,3,2,4];
  const sceneAnchors = [[535,581],[1135,308],[715,305],[300,316],[492,100]];
  const groupLayouts = [[50,397],[1140,101],[635,101],[1140,397],[65,101]];
  node("soi","NSR Ambulance System",{copy:"System of Interest",kind:"centre"});
  landscape.place("soi",603,277,494,132);

  node("origin-heading","Stakeholder groups",{kind:"heading"});
  node("needs-heading","Stakeholder needs",{kind:"heading"});
  node("str-heading","Stakeholder requirements",{kind:"heading"});
  needFlow.place("origin-heading",84,0,440,48);
  needFlow.place("needs-heading",568,0,1060,48);
  derive.place("needs-heading",84,0,610,48);
  derive.place("str-heading",737,0,879,48);

  for (const [i,groupIndex] of groupOrder.entries()) {
    const [label, rawIds] = stakeholderGroups[groupIndex];
    const range = rawIds.match(/^S(\d+)–S(\d+)$/);
    const members = (range ? Array.from({length:Number(range[2])-Number(range[1])+1}, (_,k) => "S"+(Number(range[1])+k)) :
      stakeholderIds(rawIds)).filter(id => stakeholders.has(id));
    const key = "group-"+i;
    node(key, label.replace(/\b(crews|providers|operators)\b/, word=>word[0].toUpperCase()+word.slice(1)),
      {kind:"group", copy:range ? members[0]+"–"+members.at(-1) : members.join(", "),
        description:members.map(id=>id+" "+stakeholders.get(id)[1]).join(" · ")});
    operating.place(key,...sceneAnchors[i],270,50);
    landscape.place(key,...groupLayouts[i],430,104,{delay:i*.045});
    const y = 67+i*123;
    needFlow.place(key,84,y,440,88,{moveDelay:i*.21});

    const [requirement,short] = representativeStr[i];
    const parents = needIds(str.get(requirement)?.[3]);
    const shownParents = [];
    groupNeeds[i].forEach((id,j)=>{
      const record = need.get(id);
      if (!stakeholderIds(record?.[2]).some(member=>members.includes(member))) return;
      const needKey = "need-"+i+"-"+id;
      node(needKey,needs[id],{label:id,kind:"derivation",description:record[1]});
      needFlow.place(needKey,568+j*535,y,512,88,{delay:.30+i*.24+j*.10,unfold:true});
      if (parents.includes(id)) shownParents.push(needKey);
    });
    if (shownParents.length) {
      const width = shownParents.length===1 ? 610 : 296;
      shownParents.forEach((parent,j)=>derive.place(parent,84+j*(width+18),y,width,88));
      node(requirement,short,{label:requirement,kind:"derivation",description:str.get(requirement)[1]});
      derive.place(requirement,737,y,879,88,{delay:.30+i*.16,unfold:true});
    }
  }

  for (const [id,[label,...numbers]] of Object.entries(systemExamples)) {
    if (!syr.has(id)) continue;
    node(id,label,{label:id,kind:"system",description:syr.get(id)[1],
      emphasis:numbers.map(pattern=>syr.get(id)[1].match(pattern)?.[0]).filter(Boolean)});
  }
  node("reg-heading","Regulatory source",{kind:"heading"});
  node("ref-heading","Referenced system requirements",{kind:"heading"});
  regulate.place("reg-heading",24,0,510,48);
  regulate.place("ref-heading",582,0,1094,48);
  for (const [i,group] of complianceGroups.entries()) {
    const key = "reg-"+i;
    const records = group.rows.map(id=>compliance.get(id)).filter(Boolean);
    const supported = group.links.filter(([cmp,id])=>nodes.has(id) && syrIds(compliance.get(cmp)?.[5]).includes(id));
    if (!records.length || !supported.length) continue;
    const y = 64+i*118;
    const recordIds = records.map(row=>row[0]).join(" / ");
    node(key,group.title,{kind:"regulation",label:recordIds,
      description:records.map(row=>row[2]+" · "+row[3]+" · "+row[6]).join(" / ")});
    regulate.place(key,24,y,510,96,{delay:i*.14,unfold:true});
    supported.forEach(([,id],j)=>{
      regulate.place(id,582+j*556,y,supported.length===1 ? 1094 : 538,96,{delay:.14+i*.14+j*.06,unfold:true});
    });
  }


  const categories = [
    {type:"Functional",rect:[0,48,546,246],examples:[["SyR-25","SyR-43"]]},
    {type:"Interface",rect:[577,48,546,246],examples:[["SyR-04","SyR-47"]]},
    {type:"Constraint",label:"Constraints",rect:[1154,48,546,246],examples:[["SyR-28","SyR-49"]]},
    {type:"Performance",rect:[0,320,1123,360],examples:[["SyR-02","SyR-09","SyR-17"],["SyR-33","SyR-45"]]},
    {type:"Environmental",rect:[1154,320,546,360],examples:[["SyR-22","SyR-37"]]},
  ];
  node("srs-total",syr.size+" defined system requirements",{kind:"heading"});
  spec.place("srs-total",0,-3,850,40);
  for (const [i,{type,label,rect,examples}] of categories.entries()) {
    const [x,y,w] = rect;
    const key = "category-"+i;
    node(key,label??type,{kind:"category",count:[...syr.values()].filter(row=>row[2]===type).length});
    spec.place(key,...rect,{delay:i*.06});
    for (const [col,items] of examples.entries()) for (const [row,id] of items.entries()) {
      if (nodes.has(id) && syr.get(id)[2]===type) {
        spec.place(id,x+15+col*554,y+62+row*94,w>600?539:w-30,83,{delay:i*.06+row*.025});
      }
    }
  }



  for (const [key,label,x,w] of [
    ["syr-heading","System requirement",24,430],
    ["method-heading","Verification method",500,442],
    ["criterion-heading","Success criterion",982,694],
  ]) {
    node(key,label,{kind:"heading"});
    verify.place(key,x,0,w,48);
  }
  for (const [i,id] of cases.entries()) {
    const row = syr.get(id);
    if (!row || !nodes.has(id)) continue;
    const method = "method-"+id;
    const criterion = "criterion-"+id;
    node(method,methodOf(row),{kind:"method",copy:verificationChecks[id],description:row[10]});
    node(criterion,criterionOf(row),{kind:"criterion",description:row[1]});
    const y = 62+i*128;
    verify.place(id,24,y,430,112);
    verify.place(method,500,y,442,112,{delay:.25+i*.23,unfold:true});
    verify.place(criterion,982,y,694,112,{delay:.40+i*.23,unfold:true});
  }
  const refresh = () => {
    const step = Number(slide.dataset.step);
    draw(flows[step-1],step);
    if (step===1 && slide.classList.contains("is-active")) showOperatingScene();
  };
  refresh();
  new MutationObserver(refresh).observe(slide,{attributes:true,attributeFilter:["data-step","class"]});
}



export const requirementsData = fetch(new URL("./requirements-data.json",import.meta.url))
  .then(response => {
    if (!response.ok) throw Error("The requirements workbook index could not be loaded.");
    return response.json();
  });

requirementsData.then(setup)
  .catch(error => {
    console.error(error);
    stageLabel.textContent = "The local requirements workbook index could not be loaded.";
  })
  .finally(() => canvas.setAttribute("aria-busy","false"));
