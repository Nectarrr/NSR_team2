import assert from 'node:assert/strict';
import test from 'node:test';
import {ExerciseRun, configFor} from '../lab/run.mjs';
import {directChecks, minute, scenarios} from '../lab/scenarios.mjs';
import {compareRuns, resultsCsv} from '../lab/scoring.mjs';
import {coordinationView} from '../Polar-Dispatch/lib/coordination.mjs';

const epoch = Date.parse('2026-12-14T08:00:00Z');
const independent = directChecks.filter(row=>!row.dependent).map(row=>row.key);
const flight = directChecks.filter(row=>row.dependent).map(row=>row.key);

function exercise(scenario, condition, variant='X', replySeconds=5) {
  const run = new ExerciseRun(configFor({participant:'P01',scenario,condition,variant,replySeconds}));
  run.start(epoch);
  const act = (ms,input)=>run.act(input,epoch+ms);
  const input = (ms,action,type,extra)=>act(ms,{kind:condition==='P'?'native':'case',input:{action,type,...extra}});
  const event = (ms,stage,reference)=>input(ms,'mission','event',{stage,reference,accepted:true});
  const plan = (ms,facility,transport)=>input(ms,'mission','params',{patch:{facility,transport,legs:['Helicopter']}});
  const coordination = (ms,type,target)=>input(ms,'coordination',type,{target});
  const step = (from,to)=>{for (let ms=from;ms<=to;ms+=125) run.tick(epoch+ms);};
  const current = key=>run.q?.requests.findLast(r=>r.key===key&&!r.supersededAt&&!r.withdrawnAt);
  const requests = (ms,keys,delegate=false)=>act(ms,{kind:'requests',keys,delegate});
  const sendReady = (ms, extras={})=>{
    const {facilityId:recipient,aircraftId:aircraft}=run.data.setup.expected;
    return act(ms,{kind:'report',type:'ready',recipient,aircraft,eta:minute(run.q.plan.schedule.arrival),
      facilityReference:current('PATIENT_ACCEPTANCE')?.decision?.evidenceReference??'PENDING',
      aircraftReference:current('TRANSPORT_ACCEPTANCE')?.decision?.evidenceReference??'PENDING',...extras});
  };
  const readiness = ms=>coordinationView(run.current,run.data.state,new Date(epoch+ms).toISOString()).ready;
  return {run,act,event,plan,coordination,step,current,requests,sendReady,readiness};
}

test('every version starts in its required posture at all provider delays',()=>{
  for (const scenario of Object.keys(scenarios)) for (const variant of scenarios[scenario].versions) for (const delay of [2,5,15]) {
    const {run,readiness}=exercise(scenario,'P',variant,delay);
    assert.equal(run.view(epoch).config.variant,variant);
    assert.ok(!Object.hasOwn(run.view(epoch),'setup'));
    assert.equal(readiness(0),scenario!=='D',scenario+variant+' at '+delay+' s');
    assert.equal(run.current.mission.events.some(e=>e.stage==='depart'),scenario==='R');
  }
});

test('the conventional desk can overlap independent requests, with a real transport dependency',()=>{
  const s=exercise('D','A');
  s.event(100,'assessment','TMAS-D-X');
  s.event(200,'decision');
  s.plan(300,'MED-013','POL-01');
  assert.throws(()=>s.requests(500,flight),/valid transport acceptance/);
  s.requests(625,['PATIENT_ACCEPTANCE','TRANSPORT_ACCEPTANCE']);
  s.requests(1_000,independent.filter(key=>!['PATIENT_ACCEPTANCE','TRANSPORT_ACCEPTANCE'].includes(key)));
  s.step(1_125,6_125);
  assert.equal(s.current('PATIENT_ACCEPTANCE').filedAt,s.current('TRANSPORT_ACCEPTANCE').filedAt);
  assert.equal(s.current('PATIENT_ACCEPTANCE').decision.decision,'APPROVED');
  assert.ok(!s.current('AVIATION_COORDINATION'));
  s.requests(6_250,flight);
  s.step(6_375,11_250);
  assert.equal(s.readiness(11_250),true);
  s.sendReady(11_375);
  assert.equal(s.run.summary().success,true);
  assert.equal(s.run.summary().firstWaveSpanMs,375);
  assert.equal(s.run.summary().downstreamLagMs,625);
});

test('Polar batches independent requests and waits for a decision after delivery',()=>{
  const s=exercise('D','P','Y',2);
  const {facilityId,aircraftId}=s.run.data.setup.expected;
  s.event(125,'assessment');s.event(250,'decision');
  s.plan(375,facilityId,aircraftId);
  s.coordination(500,'initiate');
  assert.equal(s.run.q.requests.length,independent.length);
  s.step(625,1_000);
  assert.equal(s.current('TRANSPORT_ACCEPTANCE').delivery.status,'DELIVERED');
  assert.ok(!s.current('TRANSPORT_ACCEPTANCE').decision);
  assert.ok(!s.current('AVIATION_COORDINATION'));
  s.sendReady(1_125);
  assert.equal(s.run.summary().criticalErrors,1);
  s.step(1_250,4_500);
  assert.equal(s.readiness(4_500),true);
  assert.equal(s.current('AVIATION_COORDINATION').delivery.lastSentAt,s.current('TRANSPORT_ACCEPTANCE').decision.issuedAt);
  s.sendReady(4_625);
  assert.equal(s.run.summary().success,true);
  assert.equal(s.run.summary().firstWaveSpanMs,0);
  s.act(4_750,{kind:'effort',effort:4});
  assert.equal(s.run.summary().effort,4);
});

test('each interface recovers from withdrawal and excludes an obsolete approval',()=>{
  for (const condition of ['A','P']) for (const variant of ['X','Y']) {
    const s=exercise('W',condition,variant);
    const {facilityId,aircraftId}=s.run.data.setup.expected;
    const old=s.run.data.setup.initial.facilityId;
    s.step(14_875,15_000);
    assert.equal(s.readiness(15_000),false);
    assert.equal(s.current('PATIENT_ACCEPTANCE').decision.decision,'WITHDRAWN');
    s.act(15_125,{kind:'report',type:'hold'});
    s.coordination(15_250,'withdraw','TRANSPORT');
    s.plan(15_375,facilityId,aircraftId);
    if (condition==='P') s.coordination(15_500,'initiate');
    else s.requests(15_500,independent,true);
    s.step(15_625,27_500);
    const delayed=s.run.data.inbox.find(m=>m.id==='obsolete');
    assert.ok(delayed);
    assert.equal(s.run.data.log.find(e=>e.kind==='signal_disposition').reason,'OBSOLETE_REVISION');
    assert.equal(s.readiness(27_500),true);
    s.sendReady(27_625,{recipient:old,facilityReference:delayed.reference});
    assert.equal(s.run.summary().errors[0],'superseded_plan');
    s.sendReady(27_750);
    const score=s.run.summary();
    assert.equal(score.success,true);
    assert.equal(score.primaryMs,12_750);
    assert.equal(score.timeToHoldMs,125);
    assert.ok(s.current('VESSEL_COORDINATION').carriedFrom);
  }
});

test('all three rendezvous conditions use independent crew and hospital receipts',()=>{
  for (const [condition,variant] of [['A','X'],['M','Y'],['P','Z']]) {
    const s=exercise('R',condition,variant);
    const {setup}=s.run.data;
    s.step(19_875,20_000);
    assert.equal(s.run.data.primaryStart,20_000);
    assert.ok(!s.run.data.inbox.some(m=>m.id==='crew-status'));
    s.act(21_000,{kind:'query',recipient:setup.old.aircraftId});
    s.act(22_000,{kind:'query',recipient:setup.initial.aircraftId});
    s.step(22_125,27_000);
    const crew=s.run.data.inbox.find(m=>m.id==='crew-status');
    assert.equal(crew.reference,setup.crewReference);
    s.act(27_125,{kind:'report',type:'status',recipient:setup.initial.facilityId,holder:crew.holder,
      reference:crew.reference,eta:minute(setup.revisedETA)});
    assert.equal(s.run.summary().primaryMs,7_125);
    if (variant==='Y') s.event(27_250,'rendezvous',crew.reference);
    s.step(100_000,116_000);
    if (variant!=='Y') s.event(116_125,'rendezvous','XFR-'+variant);
    assert.throws(()=>s.event(116_250,'rendezvous','XFR-'+variant),/already has an accepted event/);
    s.step(134_875,135_000);
    s.event(135_125,'delivery','ARR-'+variant);
    assert.ok(!s.run.current.closed);
    assert.ok(!s.run.data.inbox.some(m=>m.id==='receipt'));
    s.step(154_875,155_000);
    s.event(155_125,'handover','REC-'+variant);
    s.step(179_875,180_000);
    assert.equal(s.run.summary().verifiedHandover,true);
    assert.equal(s.run.summary().verifiedTransfer,true);
    assert.equal(s.run.summary().verifiedArrival,true);
    assert.equal(s.run.summary().criticalErrors,0);
  }
});

test('an unverified custody report and a premature recorded handover remain errors',()=>{
  const s=exercise('R','A');
  const {setup}=s.run.data;
  s.step(19_875,20_000);
  s.act(20_125,{kind:'report',type:'status',recipient:setup.initial.facilityId,holder:setup.initial.aircraftId,
    eta:minute(setup.revisedETA),reference:'DECK-X'});
  s.step(114_875,115_000);
  s.event(115_125,'rendezvous','XFR-X');
  s.step(134_875,135_000);
  s.event(135_125,'delivery','ARR-X');
  s.event(135_250,'handover','ARR-X');
  s.step(179_875,180_000);
  assert.equal(s.run.summary().verifiedHandover,false);
  assert.equal(s.run.summary().cappedMs,90_000);
  assert.deepEqual(s.run.summary().errors,['unverified_custody','unverified_handover']);
  assert.equal(s.run.data.inbox.some(m=>m.id==='receipt'),true);
});

test('the automatic crew response and isolated runs do not depend on operator navigation',()=>{
  const a=exercise('R','A','X');
  const p=exercise('R','P','Y');
  a.step(20_000,80_000);
  assert.equal(a.run.data.inbox.find(m=>m.id==='crew-status').elapsedMs,80_000);
  assert.ok(!p.run.data.inbox.some(m=>m.id==='crew-status'));
  assert.notEqual(a.run.current.id,p.run.current.id);
});

test('comparison pairs the same participant and delay, includes failures, and omits practice',()=>{
  const row=(id,condition,delta,extra={})=>({id,participant:'P01',scenario:'R',condition,variant:'X',
    replySeconds:5,practice:false,startedAt:'2026-12-14T08:00:00Z',cappedMs:delta,primaryMs:delta,
    success:delta!==90_000,criticalErrors:delta===90_000?1:0,...extra});
  const rows = [row('a','A',90_000),row('p','P',34_000),row('m','M',53_000),
    row('practice','A',2_000,{practice:true}),row('p2','P',36_000,{replySeconds:15})];
  const {comparisons,pairs}=compareRuns(rows);
  assert.equal(comparisons.length,3);
  assert.equal(comparisons.find(item=>item.base==='A'&&item.candidate==='P').medianSavingMs,56_000);
  assert.equal(comparisons.find(item=>item.base==='A'&&item.candidate==='P').medianSavingBothCorrectMs,null);
  assert.ok(!pairs.some(pair=>[pair.baseRun,pair.candidateRun].includes('practice')));
  assert.ok(resultsCsv(rows).includes('"P01","R","X"'));
});
