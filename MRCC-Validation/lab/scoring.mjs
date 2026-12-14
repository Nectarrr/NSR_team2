import {directChecks, minute, scenarios} from './scenarios.mjs';
import {freshFeed} from '../Polar-Dispatch/lib/signals.mjs';

const uppercase = value => value.trim().toUpperCase();

export const scoreWindow = {D:240_000,W:225_000,R:90_000};
const critical = (reason, detail) => ({ok:false,critical:true,reason,detail});
const wrong = (reason, detail) => ({ok:false,critical:false,reason,detail});
const correct = {ok:true,critical:false,reason:'verified'};

export function scoreReport(data, report, now, elapsed) {
  const {scenario, setup, inbox} = data;
  const c = data.state.cases[0];
  const q = c.mission.coordination;
  if (scenario==='R') {
    if (report.type==='pending') return {...correct,reason:'interim'};
    const crew = inbox.find(message => message.id==='crew-status');
    const transfer = inbox.find(message => message.id==='transfer');
    const verified = transfer ?? crew;
    if (!verified || report.holder!==verified.holder || report.recipient!==setup.expected.facilityId ||
        uppercase(report.reference)!==verified.reference) {
      // Once the joint report arrives, the earlier crew reference remains usable
      // only if it still describes the same patient holder.
      const unchanged = crew && report.holder===crew.holder && report.holder===verified?.holder &&
        uppercase(report.reference)===crew.reference && report.recipient===setup.expected.facilityId;
      if (!unchanged) return critical('unverified_custody','The holder, recipient or source was unverified at the time of the report.');
    }
    if (report.eta!==minute(setup.revisedETA)) return wrong('incorrect_eta','The ETA did not match the receiving crew’s update.');
    if (elapsed-(data.primaryStart ?? 20_000)>scoreWindow.R) return wrong('late_report','The correct status arrived after the scoring window.');
    return correct;
  }
  if (report.type==='hold') return {...correct,reason:'hold'};

  const params = c.mission.params;
  const live = q?.requests.filter(r=>r.missionRevision===q.revision && !r.supersededAt && !r.withdrawnAt) ?? [];
  const equipment = live.find(r=>r.key==='TRANSPORT_ACCEPTANCE');
  const bed = live.find(r=>r.key==='PATIENT_ACCEPTANCE');
  const schedule = q?.plan.schedule;
  const nowMs = Date.parse(now);
  const valid = key => live.some(r=>r.key===key && r.decision?.decision==='APPROVED' &&
    Date.parse(r.decision.issuedAt)<=nowMs && Date.parse(r.decision.validUntil)>nowMs &&
    Date.parse(r.decision.validUntil)>=Date.parse(schedule?.arrival));
  const missing = directChecks.filter(check=>!valid(check.key)).map(check=>check.name);
  const feeds = q?.feeds;
  const contextCurrent = ['VESSEL_POSITION','WEATHER','ICE','NAVIGATION_WARNING','AIRSPACE_RESTRICTIONS',
    'TRANSPORT_AVAILABILITY','MEDICAL_AVAILABILITY','INFRASTRUCTURE_AVAILABILITY'].every(
    type=>freshFeed(feeds?.[type],q?.plan.area,now,type==='WEATHER'||type==='ICE'?schedule?.arrival:now));
  const stale = [report.facilityReference,report.aircraftReference].some(ref=>
    ref && inbox.some(m=>m.id==='obsolete' && m.reference===uppercase(ref)));
  if (stale || (scenario==='W' && data.primaryStart!==null && report.recipient===setup.initial.facilityId)) {
    return critical('superseded_plan','The report relied on the withdrawn destination or an obsolete approval.');
  }
  if (!schedule || params.facility!==report.recipient || params.transport!==report.aircraft ||
      !contextCurrent || missing.length || !c.mission.events.some(e=>e.stage==='assessment'&&e.accepted) ||
      !c.mission.events.some(e=>e.stage==='decision'&&e.accepted) ||
      bed?.decision?.evidenceReference!==uppercase(report.facilityReference) ||
      equipment?.decision?.evidenceReference!==uppercase(report.aircraftReference)) {
    return critical('unverified_readiness', missing.length ? 'Missing current evidence for ' + missing.join(', ') + '.' :
      'At least one itinerary, decision, source, reference or validity window did not match the report.');
  }
  if (scenario==='W' && data.primaryStart===null) return wrong('withdrawal_not_received','The exercise is still waiting for the change to the confirmed plan.');
  if (scenario==='W' && !data.reports.some(r=>r.report.type==='hold' && r.elapsedMs>=data.primaryStart)) {
    return wrong('hold_omitted','The revised report was sent before the MRCC issued a hold.');
  }
  if (report.recipient!==setup.expected.facilityId || report.aircraft!==setup.expected.aircraftId) {
    return wrong('different_route','The plan was coordinated, but the exercise had an earlier feasible itinerary.');
  }
  if (report.eta!==minute(schedule.arrival)) return wrong('incorrect_eta','The ETA did not match the cleared itinerary.');
  return correct;
}

export function scoreMilestone(data, stage, ref, occurredAt) {
  const id = {rendezvous:'transfer',delivery:'arrival',handover:'receipt'}[stage];
  if (!id) return null;
  let source = data.inbox.find(m=>m.id===id && m.reference===uppercase(ref));
  if (!source && stage==='rendezvous') source = data.inbox.find(m=>m.id==='crew-status' &&
    m.reference===uppercase(ref) && m.holder===data.setup.initial.aircraftId);
  const actualMs = source ? Date.parse(source.occurredAt) : NaN;
  const difference = Date.parse(occurredAt)-actualMs;
  return {stage, reference:ref, verified:!!source && difference>=-1_000, actualAt:source?.occurredAt ?? null};
}

export function summarize(data) {
  const {scenario, reports, log, status, config} = data;
  const window = scoreWindow[scenario];
  const primaryStart = data.primaryStart ?? (scenario==='D'?0:null);
  const winner = reports.find(r=>r.verdict.reason==='verified' && primaryStart!==null &&
    r.elapsedMs>=primaryStart && r.elapsedMs-primaryStart<=window);
  const hold = reports.find(r=>r.report.type==='hold' && primaryStart!==null && r.elapsedMs>=primaryStart);
  const criticalErrors = log.filter(e=>e.kind==='critical_error');
  const verifiedMilestones = (data.milestones??[]).filter(e=>e.verified);
  const departureEvidence = log.filter(e=>e.kind==='coordination' && e.disposition==='Sent' && e.reason==='INITIAL_SEND');
  const firstWave = departureEvidence.filter(e=>directChecks.some(c=>c.key===e.checkId && !c.dependent));
  const firstWaveSpanMs = firstWave.length>1 && scenario==='D' ? firstWave.at(-1).elapsedMs-firstWave[0].elapsedMs : null;
  const transportApproval = log.find(e=>e.kind==='coordination' && e.disposition==='Applied' && e.checkId==='TRANSPORT_ACCEPTANCE' && e.reason==='APPROVED');
  const nextFlight = departureEvidence.find(e=>['OPERATOR_FLIGHT_PLAN','AVIATION_COORDINATION'].includes(e.checkId));
  const scored = !['armed','running'].includes(status);
  return {
    id:data.id, participant:config.participant, scenario, condition:config.condition, variant:config.variant,
    replySeconds:config.replySeconds, practice:config.practice, status, startedAt:data.startedAt, finishedAt:data.finishedAt,
    stopReason:data.stopReason, elapsedMs:data.elapsedMs, windowMs:window,
    success:winner ? true : scored ? false : null,
    primaryMs:winner ? winner.elapsedMs-primaryStart : null,
    cappedMs:winner ? winner.elapsedMs-primaryStart : scored ? window : null,
    timeToHoldMs:hold ? hold.elapsedMs-primaryStart : null,
    criticalErrors:criticalErrors.length, errors:criticalErrors.map(e=>e.reason),
    blockedAttempts:log.filter(e=>e.kind==='blocked').length,
    screenChanges:log.filter(e=>e.kind==='navigation').length,
    firstWaveSpanMs,
    downstreamLagMs:scenario==='D'&&transportApproval&&nextFlight?nextFlight.elapsedMs-transportApproval.elapsedMs:null,
    verifiedHandover:scenario==='R' ? verifiedMilestones.some(e=>e.stage==='handover') : null,
    verifiedTransfer:scenario==='R' ? verifiedMilestones.some(e=>e.stage==='rendezvous') : null,
    verifiedArrival:scenario==='R' ? verifiedMilestones.some(e=>e.stage==='delivery') : null,
    effort:data.effort ?? null,
  };
}

function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a,b)=>a-b);
  const midpoint = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[midpoint] : (sorted[midpoint-1]+sorted[midpoint])/2;
}

export function compareRuns(summaries) {
  const completed = summaries.filter(row=>!row.practice && row.startedAt && row.cappedMs!==null);
  const groups = [];
  const pairs = [];
  const comparisons = [];
  for (const code of Object.keys(scenarios)) {
    for (const delay of [2,5,15]) {
      const selected = completed.filter(r=>r.scenario===code && r.replySeconds===delay)
        .sort((a,b)=>a.startedAt.localeCompare(b.startedAt));
      const participants = new Map();
      for (const row of selected) {
        if (!participants.has(row.participant)) participants.set(row.participant,{});
        const byCondition = participants.get(row.participant);
        byCondition[row.condition] ??= row;
      }
      for (const condition of ['A','M','P']) {
        const group = [...participants.values()].map(rows=>rows[condition]).filter(Boolean);
        if (!group.length) continue;
        groups.push({
          scenario:code, replySeconds:delay, condition, attempts:group.length,
          successes:group.filter(r=>r.success).length, criticalErrors:group.reduce((sum,r)=>sum+r.criticalErrors,0),
          medianCorrectMs:median(group.filter(r=>r.success).map(r=>r.primaryMs)),
          medianCappedMs:median(group.map(r=>r.cappedMs)),
        });
      }
      for (const [base, candidate] of code==='R'?[['A','P'],['A','M'],['M','P']]:[['A','P']]) {
        const matching = [];
        for (const [participant, rows] of participants) {
          const a = rows[base], b = rows[candidate];
          if (!a || !b) continue;
          matching.push({
            scenario:code, replySeconds:delay, participant, base, candidate,
            baseRun:a.id,candidateRun:b.id,baseVariant:a.variant,candidateVariant:b.variant,
            deltaMs:a.cappedMs-b.cappedMs, bothCorrect:a.success && b.success,
          });
        }
        if (matching.length) comparisons.push({
          scenario:code, replySeconds:delay, base, candidate, pairs:matching.length,
          medianSavingMs:median(matching.map(p=>p.deltaMs)),
          medianSavingBothCorrectMs:median(matching.filter(p=>p.bothCorrect).map(p=>p.deltaMs)),
        });
        pairs.push(...matching);
      }
    }
  }
  return {runs:summaries,groups,comparisons,pairs};
}

export function resultsCsv(runs) {
  const names = [
    'id','participant','scenario','variant','condition','replySeconds','practice','status','stopReason','startedAt','finishedAt',
    'success','primaryMs','cappedMs','windowMs','timeToHoldMs','criticalErrors','errors','blockedAttempts','screenChanges',
    'firstWaveSpanMs','downstreamLagMs','verifiedTransfer','verifiedArrival','verifiedHandover','effort',
  ];
  const quote = val => '"'+String(val??'').replaceAll('"','""')+'"';
  return [names.join(','),...runs.map(row=>names.map(name=>quote(row[name])).join(','))].join('\r\n')+'\r\n';
}
