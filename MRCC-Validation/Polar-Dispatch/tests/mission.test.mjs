import test from 'node:test';
import assert from 'node:assert/strict';
import {caseSeed,facilitySeed,fleetSeed,plans} from '../lib/dispatch.mjs';
import {changeFor} from '../lib/changes.mjs';
import {missionOf,editMission,evaluated,acceptedRoute,operationStages,checkDefs,applicable,dutyTime,exportMission} from '../lib/mission.mjs';
import {groupOptions,chosenGroup,rerouteAdvice} from '../lib/planner.mjs';

const stamp='2026-11-26T12:10:00.000Z',later='2026-11-26T12:30:00.000Z';
const state=()=>({cases:structuredClone(caseSeed),facilities:facilitySeed,fleet:fleetSeed,requests:[]});
function demo(s){const c=changeFor(s,{action:'demo'},stamp).row;s.cases.push(c);return c}
function persist(s,input,time=stamp){
 const {table,row}=changeFor(s,input,time),index=s[table].findIndex(r=>r.id===row.id);
 if(index<0)s[table].push(row);else s[table][index]=row;return row;
}
function acceptPair(s,c,order=['facility','transport']){
 const p=missionOf(c).params;
 for(const kind of order){
  const r=persist(s,{action:'request',caseId:c.id,kind,resource:p[kind],destination:p.facility});
  persist(s,{action:'reply',id:r.id,status:'Accepted'});
 }
}
function ready(s){
 let c=demo(s);acceptPair(s,c);
 for(const d of evaluated(c,s,stamp).active){
  if(d.status==='Confirmed')continue;
  const base={type:'check',id:d.id,actor:'Exercise tester'};
  if(!['MED-03','TRN-01'].includes(d.id)){
    c=editMission(c,s,{...base,verb:'request'},stamp);
    c=editMission(c,s,{...base,verb:'receive',outcome:'Accepted',reference:'EX-'+d.id,issuer:'Exercise issuer'},stamp);
  }
  c=editMission(c,s,{...base,verb:'validate'},stamp);
 }
 return c;
}
test('one facility exposes every feasible aircraft with its own estimates',()=>{
 const s=state(),c=s.cases.find(c=>c.id==='NSR-023'),groups=groupOptions(plans(c,s.facilities,s.fleet,[]));
 assert.equal(groups.length,new Set(groups.map(g=>g.facility.id)).size);
 const tiksi=chosenGroup(groups,'MED-013');assert.deepEqual(tiksi.aircraft.map(o=>o.a.id),['POL-01','POL-02']);
 assert.notEqual(tiksi.aircraft[0].total,tiksi.aircraft[1].total);assert.notEqual(tiksi.aircraft[0].eta,tiksi.aircraft[1].eta);
 assert.equal(rerouteAdvice(tiksi),'');assert.match(rerouteAdvice(chosenGroup(groups,'MED-010')),/vessel route change/);
});
test('only paired acceptances create a route, independent of reply order',()=>{
 for(const order of [['facility','transport'],['transport','facility']]){
  const s=state(),c=demo(s),p=c.mission.params;let last;
  for(const kind of order){
   assert.equal(acceptedRoute(c,s),null);
   last=persist(s,{action:'request',caseId:c.id,kind,resource:p[kind],destination:p.facility});
   persist(s,{action:'reply',id:last.id,status:'Accepted'});
  }
  const r=acceptedRoute(c,s);assert.deepEqual([r.aircraft.id,r.vessel.id,r.facility.id],[p.transport,c.id,p.facility]);
  assert.equal(acceptedRoute(s.cases[0],s),null);persist(s,{action:'release',id:last.id});
  assert.equal(acceptedRoute(c,s),null);assert.deepEqual(s.requests.at(-1).history.map(e=>e.status),['Pending','Accepted','Released']);
 }
});
test('shift clocks use local calendar dates across midnight',()=>{
 const t=new Date(stamp);assert.deepEqual(dutyTime(t,1),{date:'26.11',year:'2026',time:'15:10:00',offset:'UTC+03'});
 assert.deepEqual(dutyTime(t,4),{date:'27.11',year:'2026',time:'00:10:00',offset:'UTC+12'});
});
test('per-case applicable checks evaluate every leg',()=>{
 const s=state(),c=demo(s),d=checkDefs.find(x=>x.id==='TRN-04');
 for(const [legs,expected] of [[['Rescue boat'],false],[['Icebreaker','Fixed-wing'],true],[['Helicopter'],true]])assert.equal(applicable(d,{mode:'direct',airspace:true,legs}).yes,expected);
 const result=evaluated(c,s,stamp);assert.equal(result.readiness,'Awaiting confirmation');assert.ok(result.active.length<result.rows.length);
 assert.equal(evaluated(s.cases[0],s,stamp).readiness,'Not assessed');
 assert.throws(()=>editMission(c,s,{type:'check',id:'REG-07',verb:'verify'},stamp),/not applicable/);
 assert.throws(()=>editMission(c,s,{type:'check',id:'REG-01',verb:'skip'},stamp),/Unknown/);
});
test('evidence from the responsible participant must be recorded and validated',()=>{
 const s=state();let c=demo(s);const base={type:'check',id:'TRN-04'};
 assert.throws(()=>editMission(c,s,{...base,verb:'verify'},stamp),/Invalid evidence/);
 c=editMission(c,s,{...base,verb:'request'},stamp);
 assert.throws(()=>editMission(c,s,{...base,verb:'receive',outcome:'Accepted'},stamp),/reference/);
 c=editMission(c,s,{...base,verb:'receive',outcome:'Conditional',restrictions:'Exercise daylight only',reference:'EX-4',issuer:'Exercise ATS',validUntil:'2026-11-26T12:20:00Z'},stamp);
 assert.throws(()=>editMission(c,s,{...base,verb:'validate',comment:'Reviewed'},stamp),/restrictions/);
 c=editMission(c,s,{...base,verb:'validate',comment:'Exercise daylight verified',met:true},stamp);
 assert.equal(c.mission.checks['TRN-04'].evidence.simulated,true);
 assert.equal(evaluated(c,s,later).readiness,'Reassessment required');
 c=editMission(c,s,{type:'expiry'},later);assert.equal(c.mission.audit.at(-1).to,'Expired');
});
test('conditional and rejected responses, clarification and no reply',()=>{
 const s=state(),base={type:'check',id:'MED-01'};
 for(const [outcome,status] of [['Rejected','Failed'],['Clarification','Pending'],['No response','Pending']]){
  let c=demo(state());c=editMission(c,s,{...base,verb:'request'},stamp);
  c=editMission(c,s,{...base,verb:'receive',outcome,reference:'TEST',issuer:'Exercise TMAS'},stamp);
  assert.equal(c.mission.checks['MED-01'].status,status);
  if(status==='Failed')assert.equal(evaluated(c,s,stamp).readiness,'Not ready');
 }
});
test('readiness and accepted route do not dispatch an aircraft',()=>{
 const s=state();let c=ready(s);assert.equal(evaluated(c,s,stamp).readiness,'Ready for authorized dispatch');
 assert.equal(operationStages(c).find(e=>e.key==='depart').at,null);
 c=editMission(c,s,{type:'event',stage:'depart',accepted:true,at:stamp,reference:'Exercise dispatch order'},later);
 assert.equal(operationStages(c).find(e=>e.key==='depart').at,stamp);
 assert.equal(c.mission.events.at(-1).recorded_at,later);
 assert.equal(operationStages(c).find(e=>e.key==='delivery').at,null);
 c=editMission(c,s,{type:'event',stage:'delivery',accepted:false,at:stamp,reference:'Rejected report'},later);
 assert.equal(operationStages(c).find(e=>e.key==='delivery').at,null);assert.equal(c.mission.events.at(-1).accepted,false);
});
test('mission changes invalidate targeted evidence and preserve unrelated checks',()=>{
 for(const [patch,affected,untouched] of [[{facility:'MED-013'},'MED-03','REG-01'],[{transport:'POL-01'},'TRN-02','MED-03'],[{env:{wind:'Changed'}},'ENV-04','MED-03']]){
  const s=state();let c=ready(s);c=editMission(c,s,{type:'params',patch},later);
  assert.equal(c.mission.checks[affected].status,'Reassessment required');
  assert.equal(evaluated(c,s,later).rows.find(r=>r.id===untouched).status,'Confirmed');
  assert.ok(c.mission.audit.some(e=>e.checkId===affected&&e.evidence?.reference));
 }
});
test('event journal branches re-use the registered decision for the selected case',()=>{
 const s=state();const direct=s.cases.find(c=>c.id==='NSR-023'),onboard=s.cases.find(c=>c.id==='NSR-022');
 assert.ok(operationStages(direct).some(e=>e.key==='handover'));assert.ok(operationStages(onboard).some(e=>e.key==='complete'));
 let c=editMission(direct,s,{type:'event',stage:'decision',mode:'icebreaker',at:stamp,accepted:true,reference:'Exercise MRCC decision'},later);
 assert.ok(operationStages(c).some(e=>e.key==='iceboard'));assert.equal(exportMission(c,s,later).events.at(-1).occurred_at,stamp);
 assert.throws(()=>editMission(c,s,{type:'event',stage:'depart',at:stamp,accepted:true,reference:'Test'},later),/clearance/);
});
