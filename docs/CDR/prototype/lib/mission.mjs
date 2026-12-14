// Shared by the Worker, SQLite server and standalone browser build.
import {activeCase} from './case-lifecycle.mjs';
import {planRendezvous,referralSites} from './dispatch.mjs';

export const dutyZones = [
 ['UTC','UTC'],['Murmansk · MSK','Europe/Moscow'],['Dikson','Asia/Krasnoyarsk'],['Tiksi','Asia/Yakutsk'],['Pevek','Asia/Anadyr']
];
const zonedFormats=dutyZones.map(([,timeZone])=>new Intl.DateTimeFormat('en-GB',{timeZone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'}));
export function dutyTime(moment,index){
 const p=Object.fromEntries(zonedFormats[index].formatToParts(moment).map(v=>[v.type,v.value]));
 const raw=p.timeZoneName.replace('GMT','');
 return {time:[p.hour,p.minute,p.second].join(':'),date:p.day+'.'+p.month,year:p.year,offset:'UTC'+(raw.startsWith('-')?'-':'+')+String(Math.abs(Number(raw))).padStart(2,'0')};
}
export function moscowStamp(value){const z=dutyTime(new Date(value),1);return z.date+'.'+z.year+' '+z.time+' MSK'}
export const orgRegistry=Object.fromEntries([
 ['MRCC','MRCC / MRSC','Maritime rescue coordination'],['NATIONAL','GMRSCC','National maritime rescue coordination'],['MRS','Marine Rescue Service','Maritime rescue resources'],['NSR','NSR Authority / Glavsevmorput','Navigation coordination'],['ICE','Rosatomflot','Icebreaker coordination'],['FAVT','Rosaviation','Aviation regulatory framework'],['ARCC','ARCC','Aviation search and rescue coordination'],['ATS','ATS / ATM authorities','Required airspace authorizations'],['EMERCOM','EMERCOM','Emergency response resources'],['MET','Roshydromet','Weather forecasts'],['AARI','AARI','Arctic ice information'],['PORT','Port Captain','Port coordination'],['FMBA','FMBA','Medical assistance'],['REGION','Regional medical authorities','Medical evacuation coordination'],['TMAS','TMAS','Clinical assessment and evacuation requirements'],['HOSP','Receiving hospital','Patient acceptance'],['AIR','Aviation operator','Aircraft and crew readiness'],['MASTER','Vessel operator / Master','Vessel and rendezvous readiness'],['BORDER','Border authorities','Conditional border coordination'],['CUSTOMS','Customs authorities','Conditional customs coordination']
].map(([id,name,role])=>[id,{id,name,role,integration:'Exercise inbox',contact:null}]));
for(const org of Object.values(orgRegistry)){
 org.category=['TMAS','HOSP','FMBA','REGION'].includes(org.id)?'Medical':['MET','AARI'].includes(org.id)?'Environmental':['AIR','MASTER','MRS','ICE','EMERCOM'].includes(org.id)?'Resource operator':'Coordination or authority';
 org.communicationMethod='Manual simulation';org.supportedConfirmationTypes=[org.role];
}
export const regReferences=[
 ['SAR Convention, 1979','IMO'],['SOLAS, Chapter V','IMO'],['IAMSAR Manual, Volume II','IMO / ICAO'],['IAMSAR Manual, Volume III','IMO / ICAO'],['Medical Assistance at Sea','IMO','MSC/Circ.960'],['Medical Information Exchange','IMO','MSC.1/Circ.1218'],['Polar Code','IMO'],['Government Resolution No. 1928','Russian Federation'],['Maritime SAR Basin Plans','Marine Rescue Service'],['Government Resolution No. 1487','Russian Federation'],['Russian Air Code, Article 88','Russian Federation'],['Government Resolution No. 912','Russian Federation'],['Government Resolution No. 138','Russian Federation'],['Federal Law No. 323-FZ','Russian Federation'],['Federal Law No. 152-FZ','Russian Federation']
].map(([title,authority,number],i)=>({id:'REF-'+String(i+1).padStart(3,'0'),title,authority,number:number||null,documentDate:null,revisionDate:null,applicableSections:[],lastVerifiedAt:null,status:'Unverified',url:authority.includes('IMO')?'https://www.imo.org/':i===8?'https://morspas.ru/gmskts/basseynovye-plany/':'https://publication.pravo.gov.ru/'}));
export const clearanceGroups={REG:'Regulations & procedures',MED:'Medical readiness',TRN:'Transport & clearances',ENV:'Weather, ice & navigation',COM:'Mission coordination'};
export const modes={planning:'Choosing response',direct:'Direct evacuation',icebreaker:'Transfer via icebreaker',onboard:'Care on board'};
import {coordinationInputs,coordinationProfiles} from './coordination-rules.mjs';

export const legTypes=['Helicopter','Fixed-wing','Icebreaker','Rescue vessel','Rescue boat','Ground ambulance'];
export const flags={airspace:'Airspace clearance required',iceSupport:'Icebreaker assistance required',port:'Port access required',border:'Border coordination required',customs:'Customs coordination required',international:'International coordination required',restricted:'Restricted-area access required',airSAR:'Aviation SAR coordination required'};
export const environmentFields={wind:'Wind speed and direction',visibility:'Visibility',ceiling:'Cloud ceiling',temperature:'Air temperature',icing:'Icing conditions',sea:'Sea state',ice:'Ice concentration and thickness',warnings:'Navigation warnings',issued:'Forecast issued (UTC)',valid:'Forecast valid until (UTC)',coverage:'Forecast route coverage'};
export const missionFields={backup:'Backup response plan',route:'Mission route / rendezvous',window:'Extraction window',deadline:'Latest handover time',care:'Required medical care',constraints:'Patient transport constraints'};
const definitions=[
 ['REG-01','SAR jurisdiction established','MRCC','Verify','always','route'],
 ['REG-02','Applicable procedures selected','MRCC','Verify','always','mode,legs'],
 ['REG-03','Regulatory restrictions assessed','MRCC','Verify','always','route,legs,port,border,customs,restricted,international'],
 ['REG-04','Restricted-area access recorded','MRCC','Approval','restricted','route,restricted'],
 ['REG-05','Border coordination recorded','BORDER','Approval','border','route,border'],
 ['REG-06','Customs coordination recorded','CUSTOMS','Approval','customs','route,customs'],
 ['REG-07','International SAR coordination confirmed','NATIONAL','Confirm','international','route,international'],
 ['REG-08','Port access authorization recorded','PORT','Approval','port','route,port'],
 ['MED-01','Medical assessment received','TMAS','Confirm','always','care,constraints'],
 ['MED-02','Evacuation requirements confirmed','TMAS','Confirm','evac','mode,care,constraints,deadline'],
 ['MED-03','Hospital acceptance confirmed','HOSP','Confirm','evac','facility,care,deadline'],
 ['MED-04','Medical team and equipment confirmed','FMBA','Confirm','always','transport,care,constraints'],
 ['TRN-01','Transport asset assigned','AIR','Confirm','evac','facility,transport,marineAsset,legs'],
 ['TRN-02','Crew and vehicle readiness confirmed','AIR','Confirm','evac','transport,legs,route'],
 ['TRN-03','Flight plan status confirmed','AIR','Confirm','aviation','transport,legs,route,window'],
 ['TRN-04','Required airspace clearance confirmed','ATS','Approval','airspace','route,transport,window,airspace,legs'],
 ['TRN-05','Extraction method accepted','AIR','Confirm','evac','mode,transport,window,route,constraints'],
 ['TRN-06','Icebreaker assistance confirmed','ICE','Confirm','iceSupport','route,transport,iceSupport,legs'],
 ['TRN-07','Maritime rendezvous confirmed','MASTER','Confirm','maritime','route,marineAsset,legs'],
 ['TRN-08','Maritime asset and ice navigation accepted','MRS','Confirm','maritime','marineAsset,iceReport,legs,route'],
 ['TRN-09','Flight feasibility and landing or extraction site confirmed','AIR','Confirm','aviation','transport,legs,route,window,weather'],
 ['TRN-10','Aviation SAR coordination confirmed','ARCC','Confirm','airSAR','transport,legs,route,airSAR'],
 ['ENV-01','Weather forecast received','MET','Verify','evac','weather,window,route'],
 ['ENV-02','Ice conditions received','AARI','Verify','evac','iceReport,route'],
 ['ENV-03','Navigation restrictions assessed','NSR','Verify','evac','route,iceReport,window'],
 ['ENV-04','Operational conditions accepted','AIR','Confirm','evac','weather,iceReport,transport,route,window,legs'],
 ['COM-01','Communication established','MRCC','Verify','always','mode'],
 ['COM-02','Rendezvous and handover agreed','MASTER','Confirm','evac','facility,transport,route,deadline'],
 ['COM-03','Contingency plan established','MRCC','Verify','always','backup,mode,route'],
 ['COM-04','Mission task acknowledged','MRS','Confirm','evac','transport,legs,mode']
];
export const checkDefs=definitions.map(([id,name,org,action,condition,deps])=>({id,name,org,action,condition,deps:deps.split(','),mandatory:true,group:id.split('-')[0]}));
export const stageNames={signal:'Request submitted',registered:'Case registered',assessment:'TMAS assessment',decision:'MRCC decision',depart:'Departure',rendezvous:'Rendezvous transfer',iceboard:'Icebreaker reception',delivery:'Patient arrival',handover:'Hospital handover',reassess:'Reassessment',complete:'Care completed'};
const stageBranches={planning:[],direct:['depart','delivery','handover'],icebreaker:['depart','iceboard','delivery','handover'],onboard:['reassess','complete']};
const clean=(s,max=500)=>typeof s==='string'?s.trim().slice(0,max):'';
function must(value,message){if(!value)throw Error(message)}
function validStamp(v){return typeof v==='string'&&Number.isFinite(Date.parse(v))}
function field(v,name){const val=clean(v);must(val,'Enter '+name+'.');return val}
export function missionOf(c){
 if(c.mission)return structuredClone(c.mission);
 const m={revision:1,params:{mode:'planning',facility:'',transport:'',legs:[],care:c.treatment,env:{}},checks:{},audit:[],events:[],deviations:[]};
 // These two original training cases carry a small, explicitly simulated handover log.
 const branch=c.id==='NSR-023'&&c.vessel==='MV Polar Star'?'direct':c.id==='NSR-022'&&c.vessel==='MV Arktika'?'onboard':null;
 if(branch){
   m.params.mode=branch;m.params.legs=branch==='direct'?['Helicopter']:[];
   for(const [i,stage] of ['registered','assessment','decision'].entries()){
     const at=new Date(Date.parse(c.time)+(i+1)*60000).toISOString();
     m.events.push({id:c.id+'-exercise-'+stage,stage,mode:stage==='decision'?branch:undefined,occurred_at:at,recorded_at:at,accepted:true,actor:'Exercise coordinator',reference:'Training scenario log'});
   }
 }
 return m;
}
export function applicable(d,p){
 const moving=p.mode!=='onboard',aviation=moving&&p.legs.some(l=>['Helicopter','Fixed-wing'].includes(l)),sea=moving&&(p.mode==='icebreaker'||p.legs.some(l=>['Icebreaker','Rescue vessel','Rescue boat'].includes(l)));
 const expressions={always:[true,'Applies to every case.'],evac:[moving,'The response includes evacuation or evacuation planning.'],aviation:[aviation,'The itinerary includes an aviation leg.'],maritime:[sea,'The itinerary includes a maritime leg.'],airSAR:[aviation&&p.airSAR,'The aviation plan calls for SAR coordination.'],airspace:[aviation&&p.airspace,'An aviation leg requires airspace clearance.'],iceSupport:[sea&&(p.iceSupport||p.mode==='icebreaker'),'The maritime plan requires icebreaker assistance.']};
 const [yes,rule]=expressions[d.condition]??[!!p[d.condition],flags[d.condition]+'.'];
 return {yes:!!yes,reason:yes?rule:'Condition does not apply to the current plan. '+rule};
}
export function usesProviderInbox(id,p){
 return id==='MED-03'||(id==='TRN-01'&&(!p.legs.length||p.legs.some(l=>['Helicopter','Fixed-wing'].includes(l))));
}
export function providerFor(d,c,m,state){
 const p=m.params,kind=d.id==='MED-03'?'facility':d.id==='TRN-01'?'transport':null;
 if(!kind||!usesProviderInbox(d.id,p))return null;
 return state.requests.find(r=>r.caseId===c.id&&r.kind===kind&&r.resource===p[kind]&&r.destination===p.facility)??null;
}
export function evaluated(c,state,now=new Date().toISOString()){
 const m=missionOf(c),p=m.params;
 const rows=checkDefs.map(d=>{
  const check=m.checks[d.id]??{},rule=applicable(d,p),provider=providerFor(d,c,m,state);
  let status=check.status??'Not started',evidence=check.evidence??null;
  const staleProvider=provider&&(check.providerAt??evidence?.providerAt)!==provider.updated;
  if(provider&&(!check.status||staleProvider)&&['MED-03','TRN-01'].includes(d.id)){
    status=({Accepted:'Received',Declined:'Failed',Pending:'Request sent',Released:'Reassessment required'})[provider.status];
  }
  if(evidence&&provider&&evidence.providerAt===provider.updated&&provider.status!=='Accepted'&&status==='Confirmed')status='Reassessment required';
  if(check.status==='Reassessment required'&&provider?.status!=='Declined'&&(!provider||provider.updated<=check.updated))status='Reassessment required';
  if(['Received','Confirmed'].includes(status)&&evidence?.validUntil&&Date.parse(evidence.validUntil)<=Date.parse(now))status='Expired';
  if(['ENV-01','ENV-04'].includes(d.id)&&status==='Confirmed'&&p.env.valid&&Date.parse(p.env.valid)<=Date.parse(now))status='Expired';
  if(!rule.yes)status='Not applicable';
  const org=d.org==='AIR'&&p.legs.length&&!p.legs.some(l=>['Helicopter','Fixed-wing'].includes(l))?'MRS':d.org;
  return {...d,org,...rule,status,evidence,provider,check};
 });
 const active=rows.filter(r=>r.yes),blocks=active.filter(r=>r.status!=='Confirmed'),failed=blocks.filter(r=>r.status==='Failed'),stale=blocks.filter(r=>['Expired','Reassessment required'].includes(r.status));
 const readiness=failed.length?'Not ready':stale.length?'Reassessment required':!blocks.length?'Ready for authorized dispatch':active.every(r=>r.status==='Not started')?'Not assessed':'Awaiting confirmation';
 return {m,rows,active,blocks,failed,stale,readiness};
}
function addAudit(m,now,entry){
 m.audit.push({id:crypto.randomUUID(),revision:m.revision,recorded_at:now,actor:'Exercise coordinator',source:'Simulation',...entry});
}
function changeParams(m,input,now,actor){
 const p=m.params,delta={};const changed=[];
 for(const [k,v] of Object.entries(input)){
  if(Object.hasOwn(flags,k)){must(typeof v==='boolean'||(k==='airspace'&&v===null),'Invalid mission condition.');delta[k]=v}
  else if(k==='mode'){must(Object.hasOwn(modes,v),'Invalid response mode.');delta.mode=v}
  else if(k==='legs'){must(Array.isArray(v)&&v.length<=6&&v.every(l=>legTypes.includes(l)),'Invalid transport leg.');delta.legs=[...v]}
  else if(k==='env'){must(v&&typeof v==='object','Invalid environment report.');delta.env={...p.env};for(const [key,value] of Object.entries(v)){must(Object.hasOwn(environmentFields,key),'Unknown weather field.');delta.env[key]=clean(value);if(['issued','valid'].includes(key)&&delta.env[key])must(validStamp(delta.env[key]),'Enter a valid UTC forecast time.');}}
  else if(k==='coordinationProfile'){must(Object.hasOwn(coordinationProfiles,v),'Invalid exercise profile.');delta[k]=v}
  else if(Object.hasOwn(coordinationInputs,k)){
   delta[k]=clean(v);
   if(['departureAt','eta'].includes(k)&&delta[k])must(validStamp(delta[k]),'Enter a valid UTC time.');
  }
  else if(Object.hasOwn(missionFields,k)||['facility','transport','marineAsset','rendezvousVessel','operatorNote'].includes(k))delta[k]=clean(v,k==='operatorNote'?1000:500);
  else throw Error('Unknown mission parameter.');
 }
 if(delta.env?.valid&&delta.env?.issued)must(Date.parse(delta.env.valid)>Date.parse(delta.env.issued),'Forecast validity must follow its issue time.');
 for(const [k,v] of Object.entries(delta))if(JSON.stringify(p[k]??(typeof v==='boolean'?false:''))!==JSON.stringify(v)){
  if(k==='env'){for(const key of Object.keys(v))if(v[key]!==p.env[key])changed.push(['ice','sea'].includes(key)?'iceReport':'weather')}
  else changed.push(k);
 }
 if(!changed.length)return;
 if(changed.some(key=>key!=='operatorNote'))m.revision++;
 for(const d of checkDefs){
  const old=m.checks[d.id];
  if(old&&old.status!=='Not started'&&d.deps.some(k=>changed.includes(k))){
   addAudit(m,now,{checkId:d.id,from:old.status,to:'Reassessment required',reason:'Changed '+[...new Set(changed.filter(k=>d.deps.includes(k)))].join(', '),evidence:old.evidence,actor});
   old.status='Reassessment required';old.updated=now;
  }
 }
 Object.assign(p,delta);addAudit(m,now,{reason:'Mission configuration updated',changes:delta,actor});
}
export function operationStages(c){
 const m=missionOf(c),decision=[...m.events].reverse().find(e=>e.stage==='decision'&&e.accepted);
 const mode=decision?.mode??'planning';
 const stages=mode==='direct'&&m.params.rendezvousVessel?['depart','rendezvous','delivery','handover']:stageBranches[mode];
 return ['signal','registered','assessment','decision',...stages].map(key=>{
  const event=[...m.events].reverse().find(e=>e.stage===key&&e.accepted&&(stages.includes(key)?e.branch===mode&&e.decisionId===decision.id:true));
  const at=key==='signal'?c.time:key==='registered'?(c.registeredAt||event?.occurred_at):event?.occurred_at;
  return {key,name:stageNames[key],at:at||null,status:at?'Recorded':key==='registered'?'Registered · time unavailable':'Pending'};
 });
}
export function acceptedRoute(c,state){
 if(!activeCase(c))return null;
 const confirmed=state.requests.filter(r=>r.caseId===c.id&&r.status==='Accepted'&&r.currentApproval!==false);
 const f=confirmed.find(r=>r.kind==='facility'),a=confirmed.find(r=>r.kind==='transport'&&r.destination===f?.resource);
 if(!f||!a)return null;
 const aircraft=state.fleet.find(t=>t.id===a.resource),facility=state.facilities.find(t=>t.id===f.resource);
 const vessel=c.externalPosition?{...c,...c.externalPosition}:c;
 const rendezvous=planRendezvous(c,state.fleet,vessel);
 const pickup=rendezvous?rendezvous.point:vessel;
 return [aircraft,vessel,facility,pickup].every(o=>o&&Number.isFinite(o.lat)&&Number.isFinite(o.lon))?{aircraft,vessel,facility,pickup,rendezvous}:null;
}
export function editMission(c,state,input,now,readiness){
 const m=missionOf(c),actor=clean(input.actor)||'Exercise coordinator';
 const log=(entry)=>addAudit(m,now,{...entry,actor});
 for(const row of evaluated({...c,mission:m},state,now).rows.filter(r=>r.status==='Expired'&&r.check.status!=='Expired')){
   const record=m.checks[row.id];if(!record)continue;
   log({checkId:row.id,from:record.status,to:'Expired',reason:'Evidence or forecast validity elapsed',evidence:structuredClone(record.evidence??null)});
   record.status='Expired';record.updated=now;
 }
 if(input.type==='expiry')return {...c,mission:m};
 if(input.type==='params'){
  const patch={...input.patch};
  must(!Object.hasOwn(patch,'mode'),'Record an MRCC decision to change the response mode.');
  if(patch.facility)must(state.facilities.some(f=>f.id===patch.facility),'Unknown facility.');
  if(patch.transport)must(state.fleet.some(a=>a.id===patch.transport),'Unknown transport.');
  const vessel=patch.rendezvousVessel||patch.marineAsset;
  if(vessel)must(state.fleet.some(a=>a.id===vessel&&!['Helicopter','Fixed-wing'].includes(a.type)),'Unknown maritime resource.');
  changeParams(m,patch,now,actor);
 }else if(input.type==='referral'){
  const facility=referralSites(c,state).find(f=>f.id===input.facilityId);
  must(facility,'Select an available receiving facility with known coordinates.');
  const reference=field(input.reference,'a capability confirmation');
  const revision=m.revision;
  const transport=m.params.facility===facility.id?m.params.transport:'';
  changeParams(m,{facility:facility.id,transport},now,actor);
  if(m.revision===revision)m.revision++;
  m.referral={facilityId:facility.id,diagnosis:c.diagnosis,treatment:c.treatment,reference,recorded_at:now,actor};
  log({reason:'Receiving capability recorded for '+facility.name,reference});
 }else if(input.type==='event'){
  const {stage}=input;
  must(Object.hasOwn(stageNames,stage)&&!['signal','registered'].includes(stage),'Invalid stage.');
  must(validStamp(input.at)&&Date.parse(input.at)<=Date.parse(now)&&Date.parse(input.at)>=Date.parse(c.time),'Event time must fall between the report and recording time.');
  must(typeof input.accepted==='boolean','Enter the event disposition.');
  const eventId=crypto.randomUUID();
  const ref=clean(input.reference)||undefined;
  const previous=operationStages({...c,mission:m}),current=previous.find(s=>s.key===stage);
  must(current,'This stage does not belong to the recorded response.');
  if(stage==='decision')must(input.mode!=='planning'&&Object.hasOwn(modes,input.mode),'Select a response mode.');
  if(input.accepted){
   const prior=previous[previous.indexOf(current)-1];
   if(stage!=='assessment')must(prior?.at&&Date.parse(prior.at)<=Date.parse(input.at),'Record the preceding accepted stage first.');
   if(stage==='depart')must(readiness ?? (evaluated({...c,mission:m},state,now).readiness==='Ready for authorized dispatch'),'Operational clearance is incomplete.');
   if(!['decision','assessment'].includes(stage))must(!current.at,'This stage already has an accepted event.');
   if(stage==='decision')changeParams(m,{mode:input.mode,legs:input.mode==='onboard'?[]:input.mode==='icebreaker'?['Helicopter','Icebreaker']:m.params.legs.length?m.params.legs:['Helicopter']},now,actor);
  }
  const latest=[...m.events].reverse().find(e=>e.stage==='decision'&&e.accepted);
  const event={id:eventId,stage,mode:stage==='decision'?input.mode:undefined,branch:m.params.mode,decisionId:latest?.id,occurred_at:new Date(input.at).toISOString(),recorded_at:now,accepted:input.accepted,reference:ref,actor};
  const notes=clean(input.notes,1000);
  if(notes)event.notes=notes;
  if(stage==='assessment')event.medicalScope={care:m.params.care??c.treatment,constraints:m.params.constraints??''};
  m.events.push(event);log({reason:stageNames[stage]+' event '+(input.accepted?'accepted':'rejected'),reference:ref});
 }else if(input.type==='deviation'){
  const entry={actor,recorded_at:now};for(const k of ['reason','procedure','decisionMaker','reference','constraints','mitigation'])entry[k]=field(input[k],k);
  m.deviations.push(entry);log({reason:'Exercise deviation recorded',reference:entry.reference});
 }else if(input.type==='check'){
  const row=evaluated({...c,mission:m},state,now).rows.find(r=>r.id===input.id);
  must(row?.yes,'This check is not applicable to the current plan.');
  const ch=m.checks[row.id]??={status:'Not started'},old=row.status,verb=input.verb;
  const ref=clean(input.reference),comment=clean(input.comment),issuer=clean(input.issuer);
  if(verb==='comment'){field(comment,'a comment');ch.comment=comment}
  else if(verb==='reassess'){ch.status='Reassessment required';field(comment,'a reassessment reason')}
  else if(verb==='fail'){field(comment,'a failure reason');ch.status='Failed'}
  else if(verb==='request'){must(row.action!=='Verify','Internal checks do not use an external request.');ch.status='Request sent';ch.request={id:crypto.randomUUID(),sentAt:now,simulated:true};ch.evidence=null}
  else if(verb==='receive'||verb==='verify'){
   must(verb==='verify'?row.action==='Verify':row.action!=='Verify','Invalid evidence action for this check.');
   if(verb==='verify'&&row.id==='ENV-01'&&m.params.env.valid)must(Date.parse(m.params.env.valid)>Date.parse(now),'The forecast has expired. Update the weather report first.');
   if(verb==='receive')must(['Request sent','Pending','Reassessment required','Failed','Expired','Received'].includes(old),'Record a request before its response.');
   const outcome=verb==='verify'?'Accepted':input.outcome;
   must(['Accepted','Rejected','Conditional','Clarification','No response'].includes(outcome),'Select a response outcome.');
   if(!['Clarification','No response'].includes(outcome)){field(ref,'an evidence reference');field(issuer,'the evidence source')}
   if(input.validUntil)must(validStamp(input.validUntil),'Invalid validity date.');
   if(outcome==='Conditional')field(input.restrictions,'the operating restrictions');
   ch.evidence={reference:ref,source:issuer,receivedAt:now,validUntil:input.validUntil||null,restrictions:clean(input.restrictions),outcome,simulated:true,providerAt:row.provider?.updated||null,verifiedBy:verb==='verify'?actor:null};
   if(verb==='verify'&&input.validUntil)must(Date.parse(input.validUntil)>Date.parse(now),'Evidence has expired.');
   ch.status=verb==='verify'?'Confirmed':outcome==='Rejected'?'Failed':['Clarification','No response'].includes(outcome)?'Pending':'Received';
  }else if(verb==='validate'){
   must(row.action!=='Verify'&&old==='Received','A received response is required.');
   if((row.id==='TRN-08'||(row.id==='TRN-01'&&!usesProviderInbox(row.id,m.params))))must(m.params.marineAsset,'Select the maritime resource in mission parameters first.');
   if(usesProviderInbox(row.id,m.params))must(row.provider?.status==='Accepted','Accept the selected resource in the provider inbox first.');
   if(row.provider?.status==='Accepted'&&(!ch.evidence||ch.evidence.providerAt!==row.provider.updated))
    ch.evidence={reference:row.provider.id,source:orgRegistry[row.org].name,receivedAt:row.provider.updated,providerAt:row.provider.updated,simulated:true,outcome:'Accepted'};
   must(ch.evidence?.reference&&ch.evidence?.source,'Evidence and issuer are required.');
   if(ch.evidence.validUntil)must(Date.parse(ch.evidence.validUntil)>Date.parse(now),'Evidence has expired.');
   if(ch.evidence.outcome==='Conditional'){field(comment,'how the current plan meets the restrictions');must(input.met===true,'The restrictions must be satisfied.');}
   ch.evidence.verifiedBy=actor;ch.evidence.validatedAt=now;ch.status='Confirmed';
  }else throw Error('Unknown check action.');
  ch.providerAt=row.provider?.updated??null;ch.updated=now;log({checkId:row.id,from:old,to:ch.status,reason:comment||verb,evidence:structuredClone(ch.evidence??null),request:structuredClone(ch.request??null)});
 }else throw Error('Unknown mission action.');
 return {...c,mission:m};
}
export function exportMission(c,state,now=new Date().toISOString()){
 const result=evaluated(c,state,now);return {missionId:c.id,simulation:true,exportedAt:now,revision:result.m.revision,readiness:result.readiness,blocking:result.blocks.map(d=>d.id),parameters:result.m.params,referral:result.m.referral,checks:result.rows,events:result.m.events,audit:result.m.audit,deviations:result.m.deviations,requests:state.requests.filter(r=>r.caseId===c.id)};
}
