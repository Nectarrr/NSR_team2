import { box, caption, diagram, edge, element } from "./graph.js";

function card(svg, key, x, y, w, h, lines, name = lines.join(" "), accent = false) {
  box(svg,x,y,w,h,lines,{capella:key,lab:name,accent});
}
function label(svg,x,y,lines,kind="info",anchor="middle"){
  const color={info:"#1647cf",alert:"#c32b28",physical:"#252b30"}[kind];
  const text=element(svg,"text",{x,y,class:"graph-edge-label",fill:color,"text-anchor":anchor});
  lines.forEach((line,i)=>element(text,"tspan",{x,dy:i?21:0},line));
}
function boundary(svg,x,y,width,height){
  element(svg,"rect",{x,y,width,height,class:"graph-boundary"});
}

function ocb(host){
  const key="OCB";
  const svg=diagram(host,"Operational capabilities and supporting context");
  card(svg,key,258,58,484,88,["Provide qualified medical care","to people on ships"],"Provide qualified medical care to people on ships",true);
  edge(svg,"M500 146 V224 H121",null,0,0,"info",false);
  edge(svg,"M500 224 H871",null,0,0,"info",false);
  label(svg,529,190,["Includes"],"info","start");
  const core=[
    ["Coordinate","the response","Coordinate the medical response"],
    ["Provide remote","medical advice","Provide medical advice remotely"],
    ["Deliver medical","aid to a ship","Deliver medical aid to a ship"],
    ["Evacuate to the","right facility","Evacuate a patient to the right establishment"]
  ];
  core.forEach(([first,second,name],i)=>{
    const x=12+i*250;
    edge(svg,`M${x+109} 224 V296`);
    card(svg,key,x,296,218,87,[first,second],name);
  });
  caption(svg,105,467,"ADDITIONAL OPERATIONAL CAPABILITIES");
  card(svg,key,105,497,370,78,["Maintain response","readiness"],"Maintain response readiness");
  card(svg,key,525,497,370,78,["Govern and fund","the response"],"Govern and fund the response");
}

function oab(host){
  const key="OAB";
  const svg=diagram(host,"Medical emergency responsibilities and selected exchanges");
  const top=151, lower=453;
  const nodes=[
    [28,top,["Ship","Report medical","emergency"],"Report medical emergency"],
    [380,top,["MRCC","Receive alert","Decide and task"],"Decide mode, task assets"],
    [732,top,["TMAS doctor","Remote medical advice"],"Remote medical advice"],
    [28,lower,["Nuclear icebreaker","Receive and treat","aboard"],"Treat on board the icebreaker"],
    [380,lower,["EMERCOM aviation","Embark and escort","patient"],"Transport with medical escort"],
    [732,lower,["Hospital","Receive and treat","patient"],"Receive and treat patient"]
  ];
  edge(svg,"M268 184 H380",null,0,0,"alert");
  label(svg,325,124,["Medical alert"],"alert");
  edge(svg,"M620 184 H732");
  label(svg,676,124,["Case data"]);
  edge(svg,"M497 252 V337 H148 V453");
  label(svg,330,319,["Meeting request"]);
  edge(svg,"M282 499 H380",null,0,0,"physical");
  label(svg,325,424,["Stabilized patient"],"physical");
  edge(svg,"M620 499 H732",null,0,0,"physical");
  label(svg,676,404,["Patient and","medical record"],"physical");
  for(const [x,y,lines,name] of nodes) card(svg,key,x,y,x===28&&y===lower?254:240,101,lines,name,x===380&&y===top);
}

function oaib(host){
  const key="OAIB";
  const svg=diagram(host,"Selected activity-to-activity interactions");
  caption(svg,27,73,"ASSESS THE PATIENT");
  const upper=[
    [27,["Report medical","emergency"],"Report medical emergency"],
    [375,["Remote medical","advice"],"Remote medical advice"],
    [723,["Advise treatment","and destination"],"Advise treatment and destination"]
  ];
  edge(svg,"M267 199 H375");
  label(svg,318,145,["Clinical data"]);
  edge(svg,"M615 199 H723");
  label(svg,667,145,["Assessment"]);
  for(const [x,lines,name] of upper) card(svg,key,x,167,240,90,lines,name);
  caption(svg,27,339,"TRANSFER CARE");
  const transfer=[
    [20,["Treat aboard","the icebreaker"],"Treat on board the icebreaker"],
    [272,["Embark","patient"],"Embark patient"],
    [524,["Transport with","medical escort"],"Transport with medical escort"],
    [776,["Receive and","treat patient"],"Receive and treat patient"]
  ];
  const payloads=[["Stabilized","patient"],["Embarked","patient"],["Patient +","medical record"]];
  for(const [i,[x,lines,name]] of transfer.entries()){
    if(i<3){
      edge(svg,`M${x+202} 510 H${x+252}`,null,0,0,"physical");
      label(svg,x+227,421,payloads[i],"physical");
    }
    card(svg,key,x,465,202,91,lines,name);
  }
}

function csa(host){
  const key="CSA";
  const svg=diagram(host,"Ambulance system boundary and six external parties");
  boundary(svg,300,118,400,447);
  caption(svg,500,165,"SYSTEM OF INTEREST",{"text-anchor":"middle"});
  card(svg,key,340,210,320,158,["Ambulance System","Telemedical advice","Flight planning and transport","Supply delivery by air"],"Ambulance System",true);
  caption(svg,500,431,"Functions within the system boundary",{"text-anchor":"middle"});
  caption(svg,132,88,"EXTERNAL",{"text-anchor":"middle"});
  caption(svg,868,88,"EXTERNAL",{"text-anchor":"middle"});
  const partners=[
    [22,131,["Ship"],"Ship"],[22,279,["MRCC"],"Marine rescue service MRCC"],
    [22,427,["Nuclear icebreaker"],"Nuclear icebreaker"],
    [758,131,["Hospital"],"Hospital"],[758,279,["Rosaviation"],"Rosaviation"],
    [758,427,["Roshydromet"],"Roshydromet"]
  ];
  for(const [x,y,lines,name] of partners) card(svg,key,x,y,248-(x===758?28:0),85,lines,name);
}

function mcb(host){
  const key="MCB";
  const svg=diagram(host,"System missions and the capabilities each mission exploits");
  card(svg,key,54,75,385,98,["M-1","Bring care to the patient","on board"],"M-1 Bring medical care to the patient on board",true);
  card(svg,key,561,75,385,98,["M-2","Bring the patient to","the required level of care"],"M-2 Bring the patient to care of the required level",true);
  const capabilities=[
    [15,["SC-1","Remote medical care","for the ship"],"SC-1 Provide remote medical care to the ship"],
    [258,["SC-2","Deliver medical","supplies to a ship"],"SC-2 Deliver medical supplies to a ship"],
    [525,["SC-3","Evacuate directly","from the ship"],"SC-3 Evacuate patient directrly from the ship"],
    [768,["SC-4","Evacuate through","an icebreaker"],"SC-4 Evacuate a patient through an icebreaker"]
  ];
  for(const [centre,left,right] of [[246,124,367],[754,634,877]]){
    edge(svg,`M${centre} 173 V256 H${left} V354`);
    edge(svg,`M${centre} 256 H${right} V354`);
    label(svg,centre,306,["Exploits"]);
  }
  for(const [x,lines,name] of capabilities) card(svg,key,x,354,217,115,lines,name);
}

function sab(host){
  const key="SAB";
  const svg=diagram(host,"Selected system functions and exchanges across the system boundary");
  boundary(svg,288,171,492,407);
  caption(svg,534,201,"AMBULANCE SYSTEM",{"text-anchor":"middle"});
  const nodes=[
    [22,67,215,91,["MRCC","Receive alert","Decide and task"],"Marine rescue service MRCC"],
    [28,242,162,100,["Ship"],"Ship"],
    [328,224,173,103,["Remote","medical advice"],"Remote medical advice"],
    [576,224,167,103,["Advise","treatment and","destination"],"Advise treatment and destination"],
    [328,440,173,85,["Plan the","flight"],"Plan the flight"],
    [576,440,167,85,["Transport","with medical","escort"],"Transport with medical escort"],
    [824,440,156,85,["Hospital","Receive and","treat patient"],"Recieve and treat patient"]
  ];
  edge(svg,"M237 112 H414 V224");
  label(svg,325,139,["Case data"]);
  edge(svg,"M190 269 H328");
  label(svg,252,251,["Clinical data"]);
  edge(svg,"M660 327 V380 H225 V321 H190");
  label(svg,445,404,["Treatment advice"]);
  edge(svg,"M501 273 H576");
  label(svg,539,353,["Assessment"]);
  edge(svg,"M62 158 V196 H11 V484 H328");
  label(svg,198,467,["Mission tasking"]);
  edge(svg,"M237 83 H935 V440");
  label(svg,779,67,["Pre-alert"]);
  edge(svg,"M743 482 H824",null,0,0,"physical");
  label(svg,851,391,["Patient and","medical record"],"physical");
  for(const [x,y,w,h,lines,name] of nodes) card(svg,key,x,y,w,h,lines,name,x>288&&x<780);
}

function componentGroup(svg,x,y,w,h,rows,children){
  const group=element(svg,"g",{role:"group","aria-label":rows.join(" · ")});
  box(group,x,y,w,h,rows,{capella:"LAB",lab:rows.join(" "),accent:true,headingHeight:60});
  const childWidth=(w-42)/2;
  for(const [i,child] of children.entries()){
    const childX=x+14+(i%2)*(childWidth+14);
    const childY=y+61+Math.floor(i/2)*67;
    card(group,"LAB",childX,childY,childWidth,61,child);
  }
}

function lab(host){
  const key="LAB";
  const svg=diagram(host,"Logical components, their subcomponents and selected exchanges");
  boundary(svg,30,151,940,471);
  caption(svg,500,179,"LOGICAL SYSTEM BOUNDARY",{"text-anchor":"middle"});
  const nodes=[
    [32,30,195,64,["Ship"],"Ship"],
    [264,30,210,64,["MRCC"],"Marine rescue service MRCC"],
    [692,30,257,64,["Rosaviation"],"Rosaviation"],
    [637,226,307,93,["LC-02","Flight operations centre"],"LC-02 Flight operations centre"],
    [637,457,307,95,["LC-04","Medical cargo air delivery"],"LC-04 Medical cargo air delivery"],
    [778,628,166,45,["Hospital"],"Hospital"]
  ];
  edge(svg,"M104 94 V205");
  label(svg,118,128,["Clinical data"],"info","start");
  edge(svg,"M350 94 V172 H266 V205");
  label(svg,367,128,["Medical coordination"],"info","start");
  edge(svg,"M701 226 V116 H775 V94");
  label(svg,735,111,["Flight plan"]);
  edge(svg,"M866 94 V226");
  label(svg,852,143,["Flight acceptance"],"info","end");
  edge(svg,"M659 319 V378 H285 V404");
  label(svg,452,369,["Flight tasking"]);
  edge(svg,"M843 319 V457");
  label(svg,829,419,["Delivery flight tasking"],"info","end");
  edge(svg,"M480 605 V651 H778",null,0,0,"physical");
  label(svg,627,642,["Transfer of the patient"],"physical");
  for(const [x,y,w,h,lines,name] of nodes) card(svg,key,x,y,w,h,lines,name,name.startsWith("LC-"));
  componentGroup(svg,54,205,550,139,["LC-01","Telemedicine centre"],[
    ["LC-01.1","Doctor on duty"],
    ["LC-01.2","Case management service"],
  ]);
  componentGroup(svg,54,404,550,201,["LC-03","Patient air transport"],[
    ["LC-03.1","Flight platform"],
    ["LC-03.2","Patient transfer means"],
    ["LC-03.3","In-flight medical module"],
    ["LC-03.4","Medical escort team"],
  ]);
}
export const mbseViews={ocb,oab,oaib,csa,mcb,sab,lab};
