import {parseCase} from './dispatch.mjs';
import {checkDefs,missionOf} from './mission.mjs';

export const c048Example = {
  mission_id:'C-048',
  timestamp:'2026-11-26T10:00:00Z',
  vessel:{name:'MV Nord',latitude:77.6,longitude:104.2},
  patient:{patient_id:'EX-048',suspected_diagnosis:'Acute appendicitis',required_treatment:'Surgery and intensive care'},
  evacuation:{clinical_urgency:'URGENT',stretcher_required:true},
  exercise:{scenario:'C-048',receiving_facility_id:'MED-010',transport_id:'POL-02',extraction_method:'Exercise hoist pickup'}
};

export function c048Case(input,state,now){
  if(input?.exercise?.scenario!=='C-048'||typeof input.mission_id!=='string'||input.mission_id.trim()!=='C-048')return null;
  const row=parseCase(input);
  const {receiving_facility_id:facility,transport_id:transport,extraction_method:extractionMethod}=input.exercise;
  const aircraft=state.fleet.find(a=>a.id===transport && ['Helicopter','Fixed-wing'].includes(a.type));
  if(!state.facilities.some(f=>f.id===facility)||!aircraft)throw Error('The C-048 exercise requires a known facility and aircraft.');
  row.drill=true;
  row.exerciseSourceId='C-048';
  row.registeredAt=now;
  row.mission=missionOf(row);
  const m=row.mission;
  Object.assign(m.params,{mode:'direct',legs:[aircraft.type],airspace:true,facility,transport,
    extractionMethod:typeof extractionMethod==='string'&&extractionMethod.trim()?extractionMethod.trim().slice(0,240):'Exercise hoist pickup',
    backup:'Alternate destination reviewed by exercise coordinator'});
  m.events=['assessment','decision'].map(stage=>({id:crypto.randomUUID(),stage,
    mode:stage==='decision'?'direct':undefined,accepted:true,occurred_at:now,recorded_at:now,
    actor:'Exercise coordinator',reference:'C-048 exercise brief'}));
  for(const d of checkDefs.filter(d=>d.action==='Verify')){
    const evidence={reference:'EX-048-'+d.id,source:'Exercise brief',simulated:true,receivedAt:now,verifiedBy:'Exercise coordinator'};
    m.checks[d.id]={status:'Confirmed',evidence};
    m.audit.push({id:crypto.randomUUID(),revision:1,recorded_at:now,actor:'Exercise coordinator',
      source:'Simulation',checkId:d.id,from:'Not started',to:'Confirmed',reason:'Initial exercise evidence',evidence});
  }
  for(const id of ['MED-03','TRN-04'])m.checks[id]={status:'Pending'};
  return row;
}
