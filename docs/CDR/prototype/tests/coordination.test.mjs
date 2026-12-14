import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {distance,example,facilitySeed,fleetSeed,plans,withExerciseReferralResources} from '../lib/dispatch.mjs';
import {changeFor} from '../lib/changes.mjs';
import {acceptedRoute,operationStages} from '../lib/mission.mjs';
import {coordinationView,coordinationWorkspace,receiveCoordinationSignal} from '../lib/coordination.mjs';
import {controllerRouting} from '../lib/signal-contract.mjs';
import {verifyRouting} from '../lib/coordination-rules.mjs';
import {processSignal,validateSignal,after,freshFeed} from '../lib/signals.mjs';
import {productionAdapter,responseDelay,simulatedWithdrawalDelay,simulationAdapter} from '../lib/coordination-adapters.mjs';

const fixture = new URL('../integration/external-signals/',import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path,fixture),'utf8'));
const clock = '2026-12-03T10:05:00.000Z';
const moment = offset=>after(clock,offset);
const firstReply = responseDelay;
const finalReply = firstReply+responseDelay;
const providerRevocation = firstReply+simulatedWithdrawalDelay;
const registry = read('fixtures/request-registry.json');
const fixtureRequests = Object.fromEntries(registry.map(item=>[item.checkId,item]));
const fixtureQueue = () => ({phase:'active',revision:1,plan:{missionId:'DEMO-048',area:{id:'DEMO-AREA',points:[],allowNamedArea:true}},
  requests:registry.map(r=>({...r,delivery:{status:'SENT'}})),feeds:{},notifications:[{...registry[0],delivery:{status:'SENT'}}],audit:[],seen:[]});
const channel = (message,target)=>({adapter:'simulation',principal:message.sender,target});
const inbound = (q,path,overrides={},source=null)=>{const message={...read('incoming/'+path+'.json'),...overrides};return processSignal(q,message,source??channel(message),clock)};
function scenario(patch={},profile='standard',sample=null) {
  const state={cases:[],facilities:facilitySeed,fleet:fleetSeed,requests:[]};
  const save=(input,offset=0)=>{
    const {row,table}=changeFor(state,{caseId:sample?.mission_id??'C-048',...input},moment(offset));
    const i=state[table].findIndex(x=>x.id===row.id);
    if(i===-1)state[table].push(row);else state[table][i]=row;
    return row;
  };
  save(sample?{action:'import',case:sample}:{action:'demo'});
  if(profile!=='standard'||Object.keys(patch).length)save({action:'mission',type:'params',patch:{...patch,coordinationProfile:profile}});
  const action=(type,offset=0)=>save({action:'coordination',type},offset);
  const c=()=>state.cases[0],view=(offset=0)=>coordinationView(c(),coordinationWorkspace(state,moment(offset)),moment(offset));
  return {state,save,c,view,action};
}

const specialistCase={
 ...example,mission_id:'NSR-109',timestamp:moment(-60000),
 vessel:{name:'MV Arctic Beacon',latitude:72.28,longitude:153.66},
 patient:{patient_id:'EX-109',suspected_diagnosis:'Suspected stroke','required treatment':'Specialist stroke assessment'},
 evacuation:{clinical_urgency:'URGENT',stretcher_required:true}
};

test('NSR-109 can reach the exercise referral hub after a positioned rescue vessel rendezvous',()=>{
 const previous={facilities:facilitySeed.filter(f=>!f.exerciseReferral),fleet:fleetSeed.filter(a=>a.id!=='EX-SAR-01')};
 const upgraded=withExerciseReferralResources(previous);
 assert.deepEqual(withExerciseReferralResources(upgraded),upgraded);
 const s=scenario({},'standard',specialistCase);
 const options=()=>plans(s.c(),s.state.facilities,s.state.fleet,[]);
 assert.equal(options().length,1);
 assert.equal(options()[0].f.id,'EX-HUB-01');
 assert.equal(options()[0].a,null);
 s.save({action:'mission',type:'params',patch:{facility:'EX-HUB-01',rendezvousVessel:'SAR-01'}});
 assert.equal(options()[0].a,null);
 assert.ok(s.view().plan.hard.some(f=>f.code==='RENDEZVOUS_POSITION_REQUIRED'));
 s.save({action:'mission',type:'params',patch:{rendezvousVessel:'EX-SAR-01'}});
 const [option]=options();
 assert.equal(option.a.id,'HEL-04');
 assert.ok(option.total<=option.a.range);
 assert.ok(distance(option.a,s.c())+distance(s.c(),option.f)>option.a.range);
 const duration=option.rendezvous.seaMinutes+option.rendezvous.transferMinutes+option.a.launch+option.flightMinutes;
 assert.ok(Math.abs(option.eta-duration)<1e-9);
 s.save({action:'mission',type:'params',patch:{transport:option.a.id,legs:[option.a.type]}});
 const record=(stage,offset,mode)=>s.save({action:'mission',type:'event',stage,at:moment(offset),accepted:true,mode},offset);
 record('assessment',0);
 record('decision',0,'direct');
 s.action('initiate');
 s.action('tick',firstReply);
 assert.equal(s.view(firstReply).ready,false);
 s.action('tick',finalReply);
 const accepted=s.view(finalReply);
 assert.equal(accepted.ready,true);
 assert.deepEqual(accepted.rows.filter(r=>r.checkId==='PATIENT_TRANSFER').map(r=>r.status),['APPROVED','APPROVED']);
 const route=acceptedRoute(s.c(),coordinationWorkspace(s.state,moment(finalReply)));
 assert.deepEqual(route.pickup,option.rendezvous.point);
 assert.equal(route.facility.id,'EX-HUB-01');
 record('depart',finalReply+100);
 const transferAt=Math.ceil(option.rendezvous.seaMinutes*60000)+finalReply;
 record('rendezvous',transferAt);
 const arrivalAt=Date.parse(accepted.plan.schedule.arrival)-Date.parse(clock)+20000;
 record('delivery',arrivalAt);
 record('handover',arrivalAt+100);
 assert.ok(operationStages(s.c()).every(stage=>stage.at));
 assert.equal(s.c().closed.reason,'completed');
 assert.equal(s.c().mission.coordination.claims.length,0);
});

test('a rendezvous cannot supply unlisted care, and a documented referral applies to only that case',()=>{
 const raw={...specialistCase,mission_id:'UNKNOWN-CARE',patient:{...specialistCase.patient,suspected_diagnosis:'Unlisted need'}};
 const s=scenario({rendezvousVessel:'EX-SAR-01'},'standard',raw);
 assert.equal(plans(s.c(),s.state.facilities,s.state.fleet,[]).length,0);
 assert.ok(s.view().plan.hard.some(f=>f.code==='NO_CAPABLE_FACILITY'));
 assert.throws(()=>s.save({action:'mission',type:'referral',facilityId:'EX-HUB-01'}),/capability confirmation/);
 s.save({action:'mission',type:'referral',facilityId:'EX-HUB-01',reference:'Exercise clinician and receiving team confirmed care and equipment'});
 const [referral]=plans(s.c(),s.state.facilities,s.state.fleet,[]);
 assert.equal(referral.f.id,'EX-HUB-01');
 assert.equal(referral.referral,true);
 assert.equal(referral.a.id,'HEL-04');
 assert.equal(s.view().ready,false);
 assert.equal(plans({...s.c(),id:'ANOTHER-CASE',mission:undefined},s.state.facilities,s.state.fleet,[]).length,0);
});

test('every attached fixture validates at the specified clock and routing rejects malformed references',()=>{
  for(const directory of ['decisions','scenarios','feeds','transport']){
    for(const file of readdirSync(new URL('incoming/'+directory+'/',fixture))){
      const m=read('incoming/'+directory+'/'+file);
      assert.equal(validateSignal(m,clock),'',file);
      if(directory==='decisions')assert.equal(fixtureRequests[m.checkId].requestId,m.requestId);
    }
  }
  const cycle=structuredClone(controllerRouting);
  cycle.requestRules[0].prerequisiteDecisions=['PATIENT_ACCEPTANCE'];
  assert.throws(()=>verifyRouting(cycle),/cycle/);
  cycle.requestRules[0].prerequisiteDecisions=['MISSING'];
  assert.throws(()=>verifyRouting(cycle),/Missing/);
  assert.throws(()=>productionAdapter(),/disabled/);
});
test('canonical ingress authenticates separately from JSON, validates scope, isolates invalid and obsolete messages',()=>{
  const q=fixtureQueue();
  const decision='decisions/patient_acceptance';
  assert.equal(inbound(q,decision,{}, {adapter:'simulation',principal:'Unknown'}).reason,'UNAUTHORIZED_SENDER');
  assert.equal(inbound(q,decision,{scopeFingerprint:'unrelated'}).reason,'SCOPE_MISMATCH');
  assert.equal(inbound(q,decision,{requestId:'missing'}).disposition,'Quarantined');
  assert.equal(inbound(q,decision,{issuedAt:'2026-02-31T10:00:00Z'}).reason,'INVALID_SCHEMA');
  assert.equal(inbound(q,decision,{conditions:null}).reason,'INVALID_SCHEMA');
  assert.equal(inbound(q,'scenarios/obsolete_revision').disposition,'Ignored');
  assert.equal(q.requests[0].decision,undefined);
  assert.equal(inbound(q,decision).disposition,'Applied');
  assert.equal(inbound(q,decision).disposition,'Duplicate');
  assert.equal(inbound(q,decision,{decision:'REJECTED',reasonCode:'CAPACITY'}).reason,'CONFLICTING_REPLAY');
  assert.equal(inbound(q,'scenarios/withdrawal').disposition,'Applied');
  assert.equal(inbound(q,decision,{messageId:'OTHER',issuerSequence:3}).reason,'OUT_OF_ORDER_DECISION');
  assert.equal(q.requests[0].decision.decision,'WITHDRAWN');
});
test('request delivery, notification receipt, transport failure and feed updates cannot approve decisions',()=>{
  const q=fixtureQueue();
  assert.equal(inbound(q,'transport/communication_error').disposition,'Applied');
  assert.equal(q.requests[0].delivery.status,'COMMUNICATION_ERROR');
  assert.equal(inbound(q,'transport/notification_ack').disposition,'Applied');
  assert.equal(q.notifications[0].delivery.status,'DELIVERED');
  assert.equal(q.requests[0].delivery.status,'COMMUNICATION_ERROR');
  assert.equal(inbound(q,'transport/delivery_ack').disposition,'Applied');
  assert.equal(q.requests[0].delivery.status,'DELIVERED');
  assert.equal(q.requests[0].decision,undefined);
  assert.equal(inbound(q,'feeds/weather').disposition,'Applied');
  assert.equal(inbound(q,'feeds/ice',{messageId:'uncovered',coverage:{areaId:'OTHER'}}).reason,'UNCORRELATED_COVERAGE');
  assert.equal(inbound(q,'feeds/weather',{messageId:'bad',payload:{windSpeedMps:8,visibilityM:-1}}).reason,'INVALID_FEED');
  assert.equal(inbound(q,'feeds/weather',{messageId:'later',payload:{windSpeedMps:8,visibilityM:8000}}).reason,'OUT_OF_ORDER_FEED');
  assert.equal(q.requests[0].decision,undefined);
});
test('file independent decisions in one batch, then unlock operator flight planning and ATS after transport acceptance',()=>{
 const s=scenario();s.action('initiate');
 const q=s.view().q,initial=q.requests.map(r=>r.checkId);
 for(const id of ['PATIENT_ACCEPTANCE','TRANSPORT_ACCEPTANCE','VESSEL_COORDINATION','LANDING_SITE','MEDICAL_HANDOVER'])assert.ok(initial.includes(id),id);
 assert.ok(q.requests.every(r=>r.delivery.lastSentAt===clock));
 assert.notEqual(q.requests[0].idempotencyKey,q.requests[1].idempotencyKey);
 assert.ok(!initial.includes('AVIATION_COORDINATION'));assert.ok(!initial.includes('OPERATOR_FLIGHT_PLAN'));
 assert.equal(s.view().ready,false);assert.equal(s.view().groups.find(g=>g.id==='HYDROMET').status,'UPDATED');
 const reused=s.action('initiate');assert.equal(reused.mission.coordination.requests.length,initial.length);
 s.action('tick',420);assert.equal(s.view(420).q.requests[0].delivery.status,'DELIVERED');assert.equal(s.view(420).q.requests[0].decision,undefined);
 s.action('tick',firstReply);const next=s.view(firstReply).q.requests;
 assert.equal(next.find(r=>r.checkId==='AVIATION_COORDINATION').delivery.status,'SENT');
 assert.equal(s.view(firstReply).ready,false);
 s.action('tick',finalReply);assert.equal(s.view(finalReply).ready,true);
 assert.equal(operationStages(s.c()).find(e=>e.key==='depart').at,null);
 assert.ok(acceptedRoute(s.c(),coordinationWorkspace(s.state,moment(finalReply))));
 assert.ok(s.view(finalReply).q.notifications.some(n=>n.event==='Ready for authorized execution'));
 s.save({action:'mission',type:'event',stage:'depart',accepted:true,at:moment(finalReply+100),reference:'Exercise dispatch order'},finalReply+200);
 assert.ok(s.view(finalReply+200).q.notifications.some(n=>n.event==='Authorized execution recorded'));
});
test('unknown applicability blocks and a maritime-only plan hides aviation',()=>{
 const unknown=scenario({airspace:null});unknown.action('initiate');unknown.action('tick',1300);
 assert.equal(unknown.view(1300).groups.find(g=>g.id==='AVIATION').status,'ACTION REQUIRED');
 assert.equal(unknown.view(1300).ready,false);
 const maritime={legs:['Rescue vessel'],transport:'',marineAsset:'SAR-01',route:'Exercise coast rendezvous',maritimeRestrictions:'Exercise review complete',eta:moment(18000000)};
 const sea=scenario(maritime);sea.action('initiate');
 assert.ok(sea.view().groups.some(g=>g.id==='MARITIME'));assert.ok(!sea.view().groups.some(g=>g.id==='AVIATION'));
 assert.ok(sea.view().q.requests.some(r=>r.checkId==='MARITIME_COORDINATION'));assert.ok(!sea.view().q.requests.some(r=>r.checkId==='AVIATION_COORDINATION'));
 const mixed=scenario({...maritime,legs:['Helicopter','Rescue vessel'],transport:'POL-02',transferDetails:'Sheltered exercise transfer'});
 mixed.action('initiate');
 assert.ok(mixed.view().groups.some(g=>g.id==='AVIATION'));assert.ok(mixed.view().groups.some(g=>g.id==='MARITIME'));
 assert.equal(mixed.view().q.requests.filter(r=>r.checkId==='PATIENT_TRANSFER').length,2);
});
test('conditional, withdrawn and refused decisions block readiness and record issuer, claims and structured conflicts',()=>{
 for(const profile of ['conditional','withdrawal','refusal']){
  const s=scenario({},profile);s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
  if(profile==='withdrawal'){assert.equal(s.view(finalReply).ready,true);s.action('tick',providerRevocation)}
  const view=s.view(providerRevocation);
  assert.equal(view.ready,false);assert.equal(view.groups.find(g=>g.id==='MEDICAL').status,profile==='conditional'?'CONDITIONAL':'BLOCKED');
  assert.equal(view.rows.find(r=>r.checkId==='PATIENT_ACCEPTANCE').verdict.sender,'FACILITY');
  assert.equal(acceptedRoute(s.c(),coordinationWorkspace(s.state,moment(providerRevocation))),null);
  if(profile!=='conditional')assert.equal(view.q.conflicts.find(r=>r.external).checkId,'PATIENT_ACCEPTANCE');
 }
});
test('subordinate site rejection blocks the transport group even if the primary providers accepted',()=>{
 const s=scenario();s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
 const req=s.view(finalReply).q.requests.find(r=>r.checkId==='LANDING_SITE');
 const message={...req.decision,messageId:'SITE-UNAVAILABLE',issuerSequence:2,decision:'REJECTED',reasonCode:'SITE_UNAVAILABLE',issuedAt:moment(finalReply+200)};
 const {c}=receiveCoordinationSignal(s.c(),coordinationWorkspace(s.state,moment(finalReply+200)),{message,channel:channel(message,req.target)},moment(finalReply+200));
 s.state.cases[0]=c;
 const v=s.view(finalReply+200);
 assert.equal(v.groups.find(g=>g.id==='TRANSPORT').status,'BLOCKED');
 assert.equal(v.ready,false);assert.equal(v.q.conflicts.at(-1).evidence.sender,'SITE_OPERATOR');
});
test('stale coverage refreshes without promotion, and short validity cannot authorize execution',()=>{
 const s=scenario();s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
 const q=s.view(finalReply).q,old=q.feeds.WEATHER.messageId;
 const stale=moment(31*60000);
 assert.equal(freshFeed(q.feeds.WEATHER,q.plan.area,stale),false);
 s.action('tick',31*60000);
 assert.notEqual(s.view(31*60000).q.feeds.WEATHER.messageId,old);
 const t=scenario();t.action('initiate');t.action('tick',firstReply);t.action('tick',finalReply);
 const req=t.view(finalReply).q.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE');
 const message={...req.decision,messageId:'SHORT-VALIDITY',issuerSequence:2,issuedAt:moment(finalReply+100),validUntil:moment(finalReply+600)};
 t.state.cases[0]=receiveCoordinationSignal(t.c(),coordinationWorkspace(t.state,moment(finalReply+200)),{message,channel:channel(message,req.target)},moment(finalReply+200)).c;
 assert.equal(t.view(finalReply+200).rows.find(r=>r.checkId==='PATIENT_ACCEPTANCE').status,'EXPIRED');
 assert.equal(t.view(finalReply+200).ready,false);
});
test('timeout, bounded retries and communication escalation leave external decisions unset',()=>{
 for(const profile of ['timeout','error']){
  const s=scenario({},profile);s.action('initiate');
  for(const t of [400,1700,2200,5000,5600,10000,18100])s.action('tick',t);
  const evidence=s.view(18100).q.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE');
  assert.equal(evidence.decision,undefined);assert.equal(evidence.delivery.attempts,profile==='error'?3:1);
  assert.match(evidence.escalation,/Escalate/);assert.equal(s.view(18100).ready,false);
 }
});
test('revision preserves selected unaffected decisions, supersedes changed requests and refuses stale replies',()=>{
 const s=scenario({},'refusal');s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
 const prior=s.view(finalReply).q;
 const aircraft=prior.claims.find(claim=>claim.kind==='transport');
 s.save({action:'coordination',type:'withdraw',target:aircraft.requestId},finalReply+100);
 const revisedAt=finalReply+200;
 s.save({action:'mission',type:'params',patch:{facility:'MED-013'}},revisedAt);
 const q=s.view(revisedAt).q;
 assert.ok(q.revision>prior.revision);const changed=q.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE'&&r.missionRevision===q.revision);
 assert.ok(changed);assert.notEqual(changed.requestId,prior.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE').requestId);
 assert.ok(q.requests.some(r=>r.checkId==='VESSEL_COORDINATION'&&r.carriedFrom));
 assert.ok(q.notifications.some(n=>n.event==='Plan revised'));
 const old=prior.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE'),message={...old.decision,messageId:'OLD-REVISION',issuerSequence:2};
 const next=receiveCoordinationSignal(s.c(),s.state,{message,channel:channel(message,old.target)},moment(revisedAt+100));
 assert.equal(next.result.reason,'OBSOLETE_REVISION');
 const acceptedAt=revisedAt+responseDelay;
 s.action('tick',acceptedAt);
 assert.equal(s.view(acceptedAt).q.requests.find(r=>r.requestId===changed.requestId).decision.decision,'APPROVED');
 for(const [index,claim] of s.view(acceptedAt).q.claims.entries()){
  s.save({action:'coordination',type:'withdraw',target:claim.requestId},acceptedAt+100+index);
 }
 s.save({action:'mission',type:'params',patch:{facility:'MED-010'}},acceptedAt+200);
 assert.equal(s.view(acceptedAt+200).rows.find(r=>r.checkId==='PATIENT_ACCEPTANCE').status,'REJECTED');
});
test('accepted selections stay locked and unavailable to other cases until the matching withdrawal',()=>{
 const s=scenario();s.action('initiate');s.action('tick',firstReply-250);
 assert.equal(s.view(firstReply-250).q.claims.length,0);
 s.action('tick',firstReply);s.action('tick',finalReply);
 const claims=s.view(finalReply).q.claims;
 const facility=claims.find(claim=>claim.kind==='facility'),transport=claims.find(claim=>claim.kind==='transport');
 assert.ok(facility&&transport);
 const c=s.c(),other={...c,id:'EX-OTHER',mission:undefined};
 s.state.cases.push(other);
 const workspace=offset=>coordinationWorkspace(s.state,moment(offset));
 const options=offset=>plans(other,s.state.facilities,s.state.fleet,workspace(offset).requests);
 assert.equal(options(finalReply).find(o=>o.f.id===facility.resource).available,false);
 assert.ok(!options(finalReply).some(o=>o.a?.id===transport.resource));
 assert.throws(()=>s.save({action:'mission',type:'params',patch:{facility:'MED-013'}},finalReply+50),/Withdraw/);
 assert.throws(()=>s.save({action:'mission',type:'params',patch:{transport:''}},finalReply+50),/Withdraw/);
 s.save({action:'mission',type:'params',patch:{operatorNote:'Confirm patient information with the master.'}},finalReply+75);
 assert.equal(s.c().mission.params.operatorNote,'Confirm patient information with the master.');
 assert.ok(s.view(finalReply+75).ready);
 s.save({action:'coordination',type:'withdraw',target:transport.requestId},finalReply+100);
 assert.equal(acceptedRoute(s.c(),workspace(finalReply+100)),null);
 assert.equal(options(finalReply+100).find(o=>o.f.id===facility.resource).available,false);
 assert.ok(options(finalReply+100).some(o=>o.a?.id===transport.resource));
 const stale=s.view(finalReply+100).q.requests.find(r=>r.requestId===transport.requestId);
 const message={...stale.decision,messageId:'AFTER-WITHDRAW',issuerSequence:2};
 assert.equal(receiveCoordinationSignal(s.c(),workspace(finalReply+100),{message,channel:channel(message,stale.target)},moment(finalReply+150)).result.reason,'APPROVAL_WITHDRAWN');
 s.action('tick',finalReply+responseDelay+200);
 assert.equal(s.view(finalReply+responseDelay+200).rows.find(r=>r.checkId==='TRANSPORT_ACCEPTANCE').status,'WITHDRAWN');
 assert.deepEqual(s.view(finalReply+responseDelay+200).q.claims.map(claim=>claim.kind),['facility']);
 s.save({action:'coordination',type:'withdraw',target:facility.requestId},finalReply+responseDelay+300);
 assert.equal(options(finalReply+responseDelay+300).find(o=>o.f.id===facility.resource).available,true);
 s.save({action:'mission',type:'params',patch:{facility:'MED-013'}},finalReply+responseDelay+400);
 assert.equal(s.c().mission.params.facility,'MED-013');
});
test('cancellation and concurrent cases preserve history and prevent duplicate reservation',()=>{
 const s=scenario();s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
 const other={...structuredClone(s.c()),id:'EX-OTHER',mission:{...structuredClone(s.c().mission),coordination:undefined}};
 s.state.cases.push(other);
 s.save({caseId:other.id,action:'coordination',type:'initiate'},finalReply+100);
 const v=coordinationView(s.state.cases[1],coordinationWorkspace(s.state,moment(finalReply+100)),moment(finalReply+100));
 assert.equal(v.ready,false);assert.ok(v.plan.hard.some(f=>f.code==='AIRCRAFT_ROUTE_INFEASIBLE'));
 s.action('cancel',finalReply+300);
 const q=s.view(finalReply+300).q;assert.equal(q.phase,'cancelled');assert.equal(q.claims.length,0);
 assert.ok(q.requests.every(r=>r.supersededAt));assert.ok(q.notifications.some(n=>n.event==='Coordination cancelled'));
 assert.equal(acceptedRoute(s.c(),coordinationWorkspace(s.state,moment(finalReply+300))),null);
});

test('conditional terms need a correlated clarification from the issuer',()=>{
 const q=fixtureQueue();
 assert.equal(inbound(q,'scenarios/conditional').disposition,'Applied');
 assert.equal(inbound(q,'decisions/patient_acceptance',{messageId:'NO-REF',issuerSequence:2}).reason,'CLARIFICATION_REFERENCE_REQUIRED');
 assert.equal(q.requests[0].decision.decision,'CONDITIONAL');
 assert.equal(inbound(q,'decisions/patient_acceptance',{messageId:'HAS-REF',issuerSequence:3,
   payload:{clarifies:q.requests[0].decision.evidenceReference}}).disposition,'Applied');
 assert.equal(q.requests[0].decision.decision,'APPROVED');
});
test('a material weather update supersedes the scoped operator decision and retains the hospital acceptance',()=>{
 const s=scenario();s.action('initiate');s.action('tick',firstReply);s.action('tick',finalReply);
 const old=s.view(finalReply),at=moment(finalReply+1200);
 const newWeather=simulationAdapter.feed('WEATHER',old.plan,at,{WEATHER:{windSpeedMps:18,visibilityM:3200}});
 s.state.cases[0]=receiveCoordinationSignal(s.c(),coordinationWorkspace(s.state,at),newWeather,at).c;
 const v=s.view(finalReply+1200),decision=v.rows.find(r=>r.checkId==='EXTRACTION_FEASIBILITY');
 assert.ok(v.q.revision>old.q.revision);
 assert.equal(v.rows.find(r=>r.checkId==='PATIENT_ACCEPTANCE').status,'APPROVED');
 assert.notEqual(decision.status,'APPROVED');assert.equal(v.ready,false);
 assert.equal(v.plan.feeds.WEATHER.payload.windSpeedMps,18);
 assert.ok(v.q.requests.some(r=>r.checkId===decision.checkId&&r.supersededAt));
});
