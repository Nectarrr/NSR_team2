import {activeCase} from './case-lifecycle.mjs';
import {medicalInventory,transportInventory} from './inventory.mjs';
import {hasCoordinates} from './signals.mjs';
export const levels = ['CRITICAL','URGENT','PRIORITY','ROUTINE'];
const norm = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function textField(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > 240) throw Error('Enter a valid '+label+'.');
  return value.trim();
}
function number(value, label, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw Error('Invalid '+label+'.');
  return value;
}
export function parseCase(raw) {
  const {patient:p={}, vessel:v={}, evacuation:e={}} = raw || {};
  const id=textField(raw?.mission_id,'mission_id');
  const level=textField(e?.clinical_urgency,'clinical urgency').toUpperCase();
  if (!levels.includes(level)) throw Error('Clinical urgency must be '+levels.join(', ')+'.');
  if (typeof e.stretcher_required!=='boolean') throw Error('stretcher_required must be true or false.');
  const stamp=raw.timestamp;
  if (!stamp || typeof stamp!=='string' || !Number.isFinite(Date.parse(stamp))) throw Error('A valid case timestamp is required.');
  return {id, time:new Date(stamp).toISOString(), vessel:textField(v?.name,'vessel name'),
    lat:number(v?.latitude,'vessel latitude',-90,90),lon:number(v?.longitude,'vessel longitude',-180,180),
    patient:textField(p?.patient_id,'patient ID'),diagnosis:textField(p.suspected_diagnosis,'suspected diagnosis'),
    treatment:textField(p['required treatment']??p.required_treatment,'required treatment'),level,stretcher:e.stretcher_required,
    payload:number(e.required_payload_kg??200,'required payload (kg)',1,50000),assumed:e.required_payload_kg==null,
    runway:v.runway_available===true, vitals:[p.heart_rate_bpm,p.blood_pressure_mmhg,p.spo2_percent,p.consciousness].map(x=>['string','number'].includes(typeof x)?String(x).slice(0,40):null)};
}
export const example = {mission_id:'MEDEVAC-001',timestamp:'2026-11-26T10:30:00Z',vessel:{name:'Example Vessel',mmsi:'000000000',latitude:76.45,longitude:112.30},patient:{patient_id:'P-001',suspected_diagnosis:'Acute abdominal pain','required treatment':'Take abdominal pills',heart_rate_bpm:110,blood_pressure_mmhg:'100/65',spo2_percent:96,consciousness:'Alert'},evacuation:{clinical_urgency:'URGENT',stretcher_required:true},attachments:['medical_report.pdf','ecg.pdf']};
const abdominal={diagnosis:'Acute abdominal pain',treatment:'Take abdominal pills',medicine:'Abdominal medication pack'};
const fracture={diagnosis:'Suspected fracture',treatment:'Fracture immobilisation',medicine:'Splint kit'};
const burn={diagnosis:'Thermal burn',treatment:'Burn dressing',medicine:'Burn dressing kit'};
const wound={diagnosis:'Hand laceration',treatment:'Wound closure',medicine:'Suture kit'};
const exerciseReferralHub={
 id:'EX-HUB-01',name:'East Siberian Specialist Hub (exercise)',place:'East Siberian coast',
 profile:'Simulated specialist referral and handover',inventoryStatus:'Exercise referral hub',
 lat:70.60,lon:162.60,services:[{diagnosis:'Suspected stroke',treatment:'Specialist stroke assessment'}],
 staff:['Exercise specialist team'],medicines:{},exercise:true,exerciseReferral:true,available:true,runway:false
};
const exerciseRescueVessel={
 id:'EX-SAR-01',model:'East Siberian rescue vessel (exercise)',type:'Rescue vessel',
 operator:'Exercise maritime coordination',base:'East Siberian Sea',inventoryStatus:'Exercise rendezvous',
 lat:71.30,lon:161.20,exercise:true,ready:true,stretcher:true
};
// Only these named scenarios have exercise readiness, payload and position inputs.
const medicalExercise = {
 'MED-009':[69.40,86.18,[abdominal,fracture,wound],['General practitioner','Trauma nurse']],
 'MED-010':[71.98,102.47,[abdominal,burn,fracture,wound],['Emergency physician','Surgeon','Nurse']],
 'MED-013':[71.64,128.87,[abdominal,fracture,burn],['Emergency physician','Nurse']],
 'MED-006':[71.27,72.07,[wound,fracture],['General practitioner','Nurse']],
 'MED-026':[69.70,170.30,[wound,burn,abdominal],['Emergency physician','Nurse']]
};
export const facilitySeed=[...medicalInventory.map(f=>{
 const scenario=medicalExercise[f.id];
 const [lat,lon,services,staff]=scenario??[null,null,[],[]];
 return {...f,lat,lon,services,staff,exercise:!!scenario,available:scenario?true:null,runway:!!scenario,
  medicines:Object.fromEntries(services.map((s,i)=>[s.medicine,8+i*3]))};
}),exerciseReferralHub];
const aircraftExercise={
 'POL-01':['Tiksi',71.70,128.91,2400], 'POL-02':['Cape Chelyuskin',77.70,104.25,2400],
 'HEL-04':['Pevek',69.80,170.58,4000], 'HEL-03':['Sabetta',71.22,72.05,4000],
 'POL-04':['Khatanga',71.98,102.49,4500],
 'CHU-01':['Dikson',73.49,80.40,2200]
};
export const fleetSeed=[...transportInventory.map(a=>{
 const stage=aircraftExercise[a.id];if(!stage)return a;
 const [base,lat,lon,payload]=stage;
 return {...a,base,lat,lon,payload,exercise:true,ready:true,stretcher:true,launch:a.type==='Fixed-wing'?25:12};
}),exerciseRescueVessel];
const includeExerciseResource=(records,resource)=>records.some(record=>record.id===resource.id)?records:[...records,resource];
export function withExerciseReferralResources(state){
 return {...state,
  facilities:includeExerciseResource(state.facilities,exerciseReferralHub),
  fleet:includeExerciseResource(state.fleet,exerciseRescueVessel)};
}
const casesData=[
 ['NSR-024','MV Severny Veter',74.48,82.42,'URGENT',abdominal,'08:42'],
 ['NSR-023','MV Polar Star',72.82,125.33,'PRIORITY',fracture,'08:16'],
 ['NSR-022','MV Arktika',70.65,168.1,'PRIORITY',burn,'07:54'],
 ['NSR-021','MV Yamal',72.42,72.63,'ROUTINE',wound,'07:20']
];
export const caseSeed=casesData.map(([id,vessel,lat,lon,level,s,time],i)=>parseCase({...example,mission_id:id,timestamp:'2026-11-26T'+time+':00Z',vessel:{name:vessel,latitude:lat,longitude:lon},patient:{patient_id:'P-02'+(4-i),suspected_diagnosis:s.diagnosis,required_treatment:s.treatment},evacuation:{clinical_urgency:level,stretcher_required:i!==3,required_payload_kg:200}}));
export function distance(a,b) {
 const rad=Math.PI/180, dlat=(b.lat-a.lat)*rad,dlon=(b.lon-a.lon)*rad;
 const h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2;
 return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
export const isAircraft=asset=>['Fixed-wing','Helicopter'].includes(asset?.type);
// The exercise holds the rescue vessel at its staged rendezvous point.
export const exerciseTransitKnots=18;
export function planRendezvous(c,fleet,origin=c.externalPosition??c){
 const params=c.mission?.params;
 if(!params?.rendezvousVessel||params.mode==='onboard')return null;
 const vessel=fleet.find(a=>a.id===params.rendezvousVessel&&!isAircraft(a));
 const point=hasCoordinates(vessel)?{lat:vessel.lat,lon:vessel.lon}:null;
 const seaKm=point&&hasCoordinates(origin)?distance(origin,point):null;
 return {vessel,point,seaKm,seaMinutes:seaKm===null?null:seaKm/(exerciseTransitKnots*1.852)*60,transferMinutes:20};
}
export function facilityCapability(c,f){
 if(!f)return null;
 const service=f.services.find(s=>norm(s.diagnosis)===norm(c.diagnosis)&&norm(s.treatment)===norm(c.treatment));
 if(service)return {service};
 if(c.drill===true&&(c.exerciseSourceId??c.id)==='C-048'&&['MED-010','MED-013'].includes(f.id))return {};
 const referral=c.mission?.referral;
 if(referral?.facilityId===f.id&&referral.diagnosis===c.diagnosis&&referral.treatment===c.treatment&&referral.reference){
  return {reference:referral.reference};
 }
 return null;
}
export function referralSites(c,state){
 return state.facilities.filter(f=>f.available&&hasCoordinates(f)&&f.staff.length&&
  !state.requests.some(r=>r.caseId!==c.id&&r.kind==='facility'&&r.resource===f.id&&r.status==='Accepted'));
}
export function plans(c, facilities, fleet, requests, {origin=c.externalPosition??c,rendezvous=planRendezvous(c,fleet,origin)}={}) {
 const pickupPoint=rendezvous?rendezvous.point:origin;
 const reserved=(kind,id)=>requests.some(r=>r.caseId!==c.id && r.kind===kind && r.resource===id && r.status==='Accepted');
 const declined=(kind,id,dest)=>requests.some(r=>r.caseId===c.id&&r.kind===kind&&r.resource===id&&r.destination===dest&&r.status==='Declined');
 const results=[];
 for(const f of facilities) {
   const capability=facilityCapability(c,f);
   if(!capability)continue;
   const medicine=capability.service?.medicine;
   const open=f.available&&hasCoordinates(f)&&!!f.staff.length&&(!medicine||f.medicines[medicine]>0)&&!reserved('facility',f.id);
   const available=open&&!declined('facility',f.id,f.id);
   const referral=Boolean(f.exerciseReferral||capability.reference);
   const leg=hasCoordinates(pickupPoint)&&hasCoordinates(f)?distance(pickupPoint,f):null;
   let found=false;
   if(open&&leg!==null&&(!rendezvous||rendezvous.seaMinutes!==null))for(const a of fleet) {
     if(!a.ready || !isAircraft(a) || !Number.isFinite(a.range) || !Number.isFinite(a.speed) || a.speed<=0 || !Number.isFinite(a.payload) || !hasCoordinates(a) || reserved('transport',a.id) || a.payload<c.payload || (c.stretcher&&!a.stretcher) || (a.type==='Fixed-wing'&&(rendezvous||!c.runway||!f.runway))) continue;
     const pickup=distance(a,pickupPoint),direct=distance(a,f),total=pickup+leg;
     if(total>a.range) continue;
     const flightMinutes=total/a.speed*60;
     const eta=a.launch+flightMinutes+(rendezvous?rendezvous.seaMinutes+rendezvous.transferMinutes:0);
     results.push({f,a,available,referral,transportAvailable:available&&!declined('transport',a.id,f.id),pickup,leg,direct,total,flightMinutes,eta,rendezvous}); found=true;
   }
   if(!found)results.push({f,a:null,available,referral,leg,eta:Infinity,rendezvous});
 }
 const urgent=levels.indexOf(c.level)<2;
 return results.sort((x,y)=>Number(y.available)-Number(x.available)||Number(!!y.transportAvailable)-Number(!!x.transportAvailable)||Number(!!y.a)-Number(!!x.a)||(urgent?x.eta-y.eta:(x.total??Infinity)-(y.total??Infinity))||x.leg-y.leg||x.f.id.localeCompare(y.f.id));
}
export function queue(data) {
 const rows=data.cases.filter(activeCase).map(c=>({c,options:plans(c,data.facilities,data.fleet,data.requests)}));
 const coverage=r=>r.options.filter(o=>o.available).reduce((set,o)=>set.add(o.f.id),new Set()).size;
 return rows.sort((x,y)=>levels.indexOf(x.c.level)-levels.indexOf(y.c.level)||coverage(x)-coverage(y)||x.c.time.localeCompare(y.c.time)||x.c.id.localeCompare(y.c.id));
}
