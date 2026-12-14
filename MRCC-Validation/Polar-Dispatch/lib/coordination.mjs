import {activeCase} from './case-lifecycle.mjs';
import {after,canonical,fingerprint,freshFeed,feedExpires,processSignal,timeMs} from './signals.mjs';
import {coordinationGraph,coordinationGroups,coordinationProfiles,hydroState,issuerName,planForCoordination} from './coordination-rules.mjs';
import {acknowledgementDelay,replyDeadline,responseDelay,retryDelay,retryLimit,simulationAdapter,simulatedWithdrawalDelay} from './coordination-adapters.mjs';
import {missionOf} from './mission.mjs';

const approved = 'APPROVED';
const primaryKind = {PATIENT_ACCEPTANCE:'facility',TRANSPORT_ACCEPTANCE:'transport'};
const baseStatuses = new Set(['EXPIRED','TIMEOUT','COMMUNICATION_ERROR','INVALID_RESPONSE','ACTION_REQUIRED','WITHDRAWN']);
const rejectionText = {
  NO_ICU_CAPACITY:'Receiving facility reports no ICU capacity.',
  ACCEPTANCE_WITHDRAWN:'The receiving facility withdrew its acceptance.',
  TRANSPORT_UNAVAILABLE:'The transport operator reports the asset unavailable.',
  SIMULATED_NETWORK_TIMEOUT:'No delivery after the allowed retries. Escalate through the exercise coordination channel.',
};
const describeReason = (code, fallback) => rejectionText[code] || fallback || (code ? code.toLowerCase().replaceAll('_',' ') : '');
const humanInput = name => ({
  facilityId:'receiving facility',medicalRequirements:'authorized medical assessment',eta:'arrival estimate',resourceId:'transport resource',
  extractionPoint:'extraction point',destination:'destination',extractionArrangement:'extraction method',flightRoute:'flight route',
  schedule:'departure and arrival',aircraftType:'aircraft type',landingSite:'landing site',environment:'current weather and ice',
  maritimeRoute:'maritime route',restrictions:'navigation restriction assessment',transportConfiguration:'transport configuration',
})[name] || name.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();

const liveRequests = q => q?.requests.filter(r => !r.supersededAt && r.missionRevision === q.revision) ?? [];
const appendCoordinationAudit = (q, now, disposition, reason, extra = {}) => q.audit.push({at:now,disposition,reason,...extra});
const refusalFor = (q,node) => q?.conflicts.findLast(x=>x.external && x.key===node.key && x.target===node.target);
function validDecision(r,node,now){
  return !r?.withdrawnAt && r?.decision?.decision === approved && timeMs(r.decision.validUntil) > timeMs(now) &&
    timeMs(r.decision.validUntil) >= timeMs(node.validThrough);
}
function rowFor(node, q, plan, now) {
  const request = liveRequests(q).find(r=>r.key===node.key && r.scopeFingerprint===node.scopeFingerprint);
  const verdict = request?.decision;
  const refusal = refusalFor(q,node);
  const row = {...node,request,verdict,issuer:issuerName(verdict?.sender ?? request?.recipient ?? node.recipient)};
  const result = (status, reason, extra={}) => ({...row,status,reason,...extra});
  if (node.applicability==='no') return result('NOT_APPLICABLE','');
  if (node.applicability==='unknown') return result('ACTION_REQUIRED',
    node.checkId==='AVIATION_COORDINATION'&&plan.air?'Record whether airspace clearance is required.':'Confirm the transport itinerary to resolve applicability.');
  if (request?.withdrawnAt || q?.withdrawals?.some(entry=>entry.key===node.key&&entry.scopeFingerprint===node.scopeFingerprint)) {
    return result('WITHDRAWN','Withdrawn by the coordinator.',{evidence:verdict});
  }
  if (verdict && ['REJECTED','WITHDRAWN'].includes(verdict.decision)) return result('REJECTED',
    describeReason(verdict.reasonCode,verdict.reasonCode ? undefined : 'External participant refused.'),{evidence:verdict});
  if (refusal && !validDecision(request,node,now)) return result('REJECTED',describeReason(refusal.reasonCode),{evidence:refusal.evidence});
  const hard = plan.hard.find(v=>v.hard&&v.group===node.group);
  if (hard) return result('ACTION_REQUIRED',hard.reason);
  if (node.missing.length) return result('ACTION_REQUIRED','Requires '+node.missing.map(humanInput).join(', ')+'.');
  if (verdict) {
    if (timeMs(verdict.validUntil) <= timeMs(now) || timeMs(verdict.validUntil) < timeMs(node.validThrough)) {
      return result('EXPIRED','Decision does not cover the planned execution window.');
    }
    if (verdict.decision==='CONDITIONAL') return result('CONDITIONAL','Awaiting '+row.issuer+' clarification: '+
      verdict.conditions.map(item => (item.requiredEvidence || item.text || item.code).replaceAll('_',' ').toLowerCase()).join(', ')+'.',{evidence:verdict});
    return result(approved,'Decision valid for this plan.',{evidence:verdict});
  }
  if (request?.escalation) return result(request.delivery.status==='COMMUNICATION_ERROR'?'COMMUNICATION_ERROR':'TIMEOUT',request.escalation);
  if (request?.lastInvalidResponse) return result('INVALID_RESPONSE','A response failed validation. Awaiting a valid replacement.');
  if (request) return result(request.delivery.status==='DELIVERED'?'PENDING':'SENT',
    request.delivery.status==='DELIVERED'?'Delivered · awaiting external decision.':'Awaiting delivery acknowledgement.');
  return result('READY_TO_SEND','Eligible when coordination is active.');
}

function scopeRows(plan, q, now) {
  const rows = coordinationGraph(plan).map(node=>rowFor(node,q,plan,now));
  return rows.map(row=>{
    if (row.applicability!=='yes' || !row.prerequisites.length || ['REJECTED','WITHDRAWN'].includes(row.status)) return row;
    const waiting = row.prerequisites.find(id=>!rows.some(r=>r.checkId===id&&r.status===approved));
    return waiting ? {...row,status:'WAITING_DEPENDENCY',reason:'Awaiting valid transport acceptance.'} : row;
  });
}

function displayGroup(group, rows, findings, hydro) {
  if (group.id==='HYDROMET') {
    if (!hydro) return null;
    return {...group,status:hydro,summary:({UPDATED:'Weather and ice cover the planned window.',STALE:'Weather or ice needs a fresh update.',UNAVAILABLE:'Awaiting weather and ice coverage.'})[hydro],rows:[]};
  }
  const visible = rows.filter(r=>r.group===group.id && r.applicability!=='no');
  const relevant = findings.filter(f=>f.group===group.id);
  if (!visible.length && !relevant.length) return null;
  const rejection = visible.find(row=>row.status==='REJECTED');
  const violated = relevant.find(r=>r.hard);
  const action = visible.find(row=>baseStatuses.has(row.status));
  const conditional = visible.find(row=>row.status==='CONDITIONAL');
  const pending = visible.find(row=>row.status!==approved);
  const status = rejection || violated ? 'BLOCKED' : action || relevant.length ? 'ACTION REQUIRED' :
    conditional ? 'CONDITIONAL' : pending || !visible.length ? 'PENDING' : 'CONFIRMED';
  return {...group,rows:visible,status,summary:rejection?.reason || violated?.reason || action?.reason ||
    relevant[0]?.reason || conditional?.reason || pending?.reason || 'All applicable decisions cover the planned window.'};
}

export function coordinationView(c, state, now = new Date().toISOString()) {
  const m = missionOf(c), q = m.coordination;
  const plan = planForCoordination(c,m,state,q?.anchor ?? now,now);
  const active = activeCase(c) && q?.phase==='active';
  const hydro = hydroState(plan,q,now);
  const rows = scopeRows(plan,active ? q : null,now);
  const groups = coordinationGroups.map(group=>displayGroup(group,rows,plan.hard,hydro)).filter(Boolean);
  const applicableRows = rows.filter(r=>r.applicability!=='no'&&r.blocking);
  const fullyApproved = applicableRows.length>0 && applicableRows.every(r=>r.status===approved);
  const ready = active && fullyApproved && !plan.hard.length && (!hydro || hydro==='UPDATED');
  const label = ready ? 'Ready for authorized execution' : !active ?
    q?.phase==='cancelled'?'Coordination cancelled':'Coordination not initiated' :
    groups.some(g=>g.status==='BLOCKED')?'Blocked' : groups.some(g=>g.status==='ACTION REQUIRED')?'Action required' :
    groups.some(g=>g.status==='CONDITIONAL')?'Conditional approval' : 'Awaiting confirmation';
  const canResume=active&&rows.some(row=>row.status==='WITHDRAWN');
  return {q,plan,rows,groups,ready,label,active,canResume};
}

function outbound(q,node,now,carried){
  const payload = structuredClone(node.payload);
  const unique = [q.plan.missionId,q.revision,node.key,node.recipient,node.target,node.scopeFingerprint];
  const request = {
    requestId:crypto.randomUUID(), idempotencyKey:fingerprint(unique), missionId:q.plan.missionId,
    missionRevision:q.revision,key:node.key,checkId:node.checkId,group:node.group,label:node.label,recipient:node.recipient,target:node.target,
    scopeFingerprint:node.scopeFingerprint,scope:structuredClone(node.scope),payload,filedAt:now,deadline:after(now,replyDeadline),
    reusable:node.reusable,delivery:{status:carried?'DELIVERED':'QUEUED',attempts:0},decisionHistory:[],
  };
  if (carried) {
    request.decision=structuredClone(carried.decision);request.carriedFrom=carried.requestId;
    appendCoordinationAudit(q,now,'Reused','UNCHANGED_SCOPE',{requestId:request.requestId,checkId:node.checkId,reference:request.decision.evidenceReference});
  } else appendCoordinationAudit(q,now,'Queued','REQUEST_FILED',{requestId:request.requestId,checkId:node.checkId,recipient:node.recipient});
  q.requests.push(request);
  return request;
}

function notifyParticipants(q, event, now, recipients) {
  for (const [recipient,target] of recipients.filter(pair=>pair[1])) {
    const key = canonical([q.revision,event,recipient,target]);
    if (q.notifications.some(notice=>notice.key===key)) continue;
    q.notifications.push({key,requestId:crypto.randomUUID(),missionId:q.plan.missionId,missionRevision:q.revision,
      recipient,target,event,createdAt:now,delivery:{status:'QUEUED'}});
  }
}
function notificationRecipients(plan) {
  return [['FACILITY',plan.destination],['TRANSPORT_OPERATOR',plan.resource?.id],['VESSEL_MASTER',plan.missionId],
    ['ATS_PARTICIPANT',plan.air?plan.aircraft?.id:null],['MARITIME_PARTICIPANT',plan.sea?plan.marine?.id:null]];
}
function targetsFromRequests(q) {
  return q.requests.filter(r=>r.missionRevision===q.revision).map(r=>[r.recipient,r.target]);
}

function scopeSet(plan) {
  return canonical(coordinationGraph(plan).map(node=>[node.key,node.applicability,node.scopeFingerprint]));
}
const planFindings = plan => canonical(plan.hard);

export function coordinationDue(c,state,now) {
  if(!activeCase(c))return false;
  const q=c.mission?.coordination;
  if (!q) return false;
  if (q.nextActionAt && timeMs(q.nextActionAt)<=timeMs(now)) return true;
  if (q.phase!=='active') return false;
  const plan=planForCoordination(c,c.mission,state,q.anchor,now);
  return planFindings(plan)!==q.findings || scopeSet(plan)!==q.scopeSet;
}

function freeze(q, m, plan, now) {
  q.revision=m.revision;
  q.plan={missionId:plan.missionId,area:plan.area,targets:plan.targets,parameters:structuredClone(m.params),
    schedule:plan.schedule,frozenAt:now};
  q.scopeSet=scopeSet(plan);
  q.findings=planFindings(plan);
}
function revised(c, state, now, elevate = false) {
  const m=c.mission,q=m.coordination;
  const prev = liveRequests(q);
  const oldRecipients=targetsFromRequests(q);
  if (elevate) m.revision++;
  const plan=planForCoordination(c,m,state,q.anchor,now);
  for (const old of prev) old.supersededAt=now;
  for (const [kind,target] of Object.entries(plan.targets)) if (q.plan.targets[kind]!==target) delete q.feeds[kind];
  freeze(q,m,plan,now);
  for (const node of coordinationGraph(plan)) {
    if (node.applicability!=='yes'||node.missing.length||!node.reusable) continue;
    const reusable = prev.find(old => old.reusable && old.key===node.key && old.scopeFingerprint===node.scopeFingerprint &&
      canonical(old.scope)===canonical(node.scope) && validDecision(old,node,now));
    if (reusable) outbound(q,node,now,reusable);
  }
  q.wasReady=false;
  appendCoordinationAudit(q,now,'Revised','PLAN_REVISED',{revision:q.revision});
  notifyParticipants(q,'Plan revised',now,[...oldRecipients,...notificationRecipients(plan)]);
}

function started(c,state,now) {
  const m = c.mission;
  if (m.coordination?.phase==='active') return;
  if (m.coordination) {
    m.revision++;
    Object.assign(m.coordination,{phase:'active',anchor:now,startedAt:now,claims:[],withdrawals:[],nextActionAt:now,wasReady:false});
  } else {
    m.coordination={phase:'active',anchor:now,startedAt:now,feeds:{},requests:[],notifications:[],conflicts:[],
      claims:[],withdrawals:[],seen:[],audit:[],nextActionAt:now,wasReady:false};
  }
  const q = m.coordination, plan = planForCoordination(c,m,state,q.anchor,now);
  q.profile={name:Object.hasOwn(coordinationProfiles,m.params.coordinationProfile)?m.params.coordinationProfile:'standard',target:plan.destination};
  freeze(q,m,plan,now);
  appendCoordinationAudit(q,now,'Initiated','PLAN_FROZEN',{revision:q.revision});
}
function refreshFeeds(q, plan, now, adapter) {
  for (const type of plan.relevantFeeds) {
    const latest=plan.feeds[type];
    if (freshFeed(latest,plan.area,now)) continue;
    const result=adapter.feed(type,plan,now);
    processSignal(q,result.message,result.channel,now);
  }
}

function fileAndSend(q,view,now,adapter) {
  for (const row of view.rows) {
    if (row.status!=='READY_TO_SEND') continue;
    adapter.eligible?.(row,q,now);
    if (adapter.mayFile?.(row,q) !== false) outbound(q,row,now);
  }
  for (const r of liveRequests(q)) {
    if (r.withdrawnAt || r.decision || r.escalation) continue;
    const elapsed=timeMs(now)-timeMs(r.delivery.lastSentAt);
    if (timeMs(now)>=timeMs(r.deadline)) {
      r.escalation=r.delivery.status==='COMMUNICATION_ERROR' ? rejectionText.SIMULATED_NETWORK_TIMEOUT :
        'No external decision by the response deadline. Escalate or revise the plan.';
      appendCoordinationAudit(q,now,'Escalated','RESPONSE_DEADLINE',{requestId:r.requestId,checkId:r.checkId});
      continue;
    }
    if (r.delivery.status==='QUEUED' || (r.delivery.status!=='DELIVERED'&&elapsed>=retryDelay(r.delivery.attempts) && r.delivery.attempts<retryLimit)) {
      // The persisted outbox stages the whole eligible batch in this transaction.
      r.delivery.status='SENT';r.delivery.attempts++;r.delivery.lastSentAt=now;
      appendCoordinationAudit(q,now,'Sent',r.delivery.attempts===1?'INITIAL_SEND':'RETRY',{requestId:r.requestId,checkId:r.checkId});
    }
  }
}

function deriveConflicts(q,view,now) {
  for (const row of view.rows.filter(r=>r.status==='REJECTED'&&['REJECTED','WITHDRAWN'].includes(r.verdict?.decision))) {
    const verdict=row.verdict;
    if (q.conflicts.some(x=>x.eventId===verdict.messageId)) continue;
    q.conflicts.push({eventId:verdict.messageId,type:'EXTERNAL_DECISION_CONFLICT',external:true,key:row.key,
      checkId:row.checkId,target:row.target,resourceId:row.target,missionRevision:q.revision,at:now,
      reasonCode:verdict.reasonCode,evidenceReference:verdict.evidenceReference,evidence:structuredClone(verdict)});
  }
  for (const f of view.plan.hard.filter(f=>f.hard)) {
    const eventId=fingerprint([q.revision,f.code,f.resourceId]);
    if (!q.conflicts.some(x=>x.eventId===eventId)) q.conflicts.push({eventId,type:'FEASIBILITY_CONFLICT',
      checkId:f.group,resourceId:f.resourceId,missionRevision:q.revision,at:now,reasonCode:f.code});
  }
}

const heldClaim = (claim, now) => claim.held === true || timeMs(claim.validUntil)>timeMs(now);
function updateClaims(q,view,now){
  const active=liveRequests(q);
  q.claims=q.claims.filter(claim=>
    heldClaim(claim,now)&&!active.some(r=>primaryKind[r.checkId]===claim.kind&&r.target===claim.resource&&
      ['REJECTED','WITHDRAWN'].includes(r.decision?.decision))).map(claim=>({...claim,held:true,currentApproval:false}));
  for(const row of view.rows){
    const kind=primaryKind[row.checkId];
    if(!kind||row.status!==approved||!row.target||!view.plan.destination)continue;
    const claim={kind,resource:row.target,destination:view.plan.destination,held:true,currentApproval:true,
      validUntil:new Date(row.verdict.validUntil).toISOString(),requestId:row.request.requestId};
    q.claims=q.claims.filter(existing=>existing.kind!==kind);
    q.claims.push(claim);
  }
}
function updateWake(q,view,now,adapter) {
  const times=[];
  for(const r of liveRequests(q)){
    if(r.withdrawnAt)continue;
    if(r.decision){
      const expiry=timeMs(r.decision.validUntil);
      if(expiry>timeMs(now))times.push(expiry);
      if(q.profile.name==='withdrawal'&&r.checkId==='PATIENT_ACCEPTANCE'&&r.target===q.profile.target&&r.decision.decision===approved)
        times.push(timeMs(r.decision.issuedAt)+simulatedWithdrawalDelay);
    }else if(!r.escalation){
      times.push(timeMs(r.deadline));
      if(r.delivery.status!=='DELIVERED'&&r.delivery.attempts<retryLimit)
        times.push(timeMs(r.delivery.lastSentAt)+retryDelay(r.delivery.attempts));
      if(r.delivery.status==='SENT') times.push(timeMs(r.delivery.lastSentAt)+acknowledgementDelay);
      const responseTime=timeMs(r.delivery.lastSentAt)+(adapter.responseDelay ?? responseDelay);
      const silence=['timeout','error'].includes(q.profile.name)&&r.checkId==='PATIENT_ACCEPTANCE'&&r.target===q.profile.target;
      if(!silence&&responseTime>timeMs(now))times.push(responseTime);
    }
  }
  for(const f of view.plan.relevantFeeds) {
    const current=view.plan.feeds[f];
    times.push(current?feedExpires(current):timeMs(now)+15000);
  }
  if(view.plan.eta&&timeMs(view.plan.eta)>timeMs(now))times.push(timeMs(view.plan.eta));
  if(q.notifications.some(n=>n.delivery.status!=='DELIVERED'))times.push(timeMs(now)+acknowledgementDelay);
  q.nextActionAt=times.length ? new Date(Math.max(timeMs(now)+100,Math.min(...times.filter(Number.isFinite)))).toISOString() : null;
}

function lifecycle(q,view,now){
  const recipients = notificationRecipients(view.plan);
  if (q.claims.some(c=>c.kind==='facility')) notifyParticipants(q,'Facility accepted',now,recipients.filter(([role])=>role==='TRANSPORT_OPERATOR'));
  if (q.claims.some(c=>c.kind==='transport')) notifyParticipants(q,'Transport accepted',now,recipients.filter(([role])=>role==='VESSEL_MASTER'));
  const allDecisions=view.rows.filter(r=>r.applicability!=='no');
  if(allDecisions.length && allDecisions.every(r=>r.status===approved)) notifyParticipants(q,'Applicable coordination completed',now,recipients);
  for (const row of view.rows.filter(r=>r.status==='CONDITIONAL'&&r.verdict)) {
    const event='Clarification requested · '+row.checkId;
    notifyParticipants(q,event,now,[[row.verdict.sender,row.target]]);
  }
  if (view.ready && !q.wasReady) {
    notifyParticipants(q,'Ready for authorized execution',now,recipients);
    appendCoordinationAudit(q,now,'Ready','AUTHORIZED_EXECUTION_AVAILABLE',{revision:q.revision});
  }
  q.wasReady=view.ready;
}

export function advanceCoordination(c,state,now,adapter=simulationAdapter) {
  const q=c.mission.coordination;
  if (q.phase==='active') {
    if (q.revision!==c.mission.revision) revised(c,state,now);
    let view=coordinationView(c,state,now);
    refreshFeeds(q,view.plan,now,adapter);
    view=coordinationView(c,state,now);
    const scopes=scopeSet(view.plan);
    // Data first received on initiation can unlock requests within that same frozen revision.
    // Once requests exist, material changes to their scopes require a new revision.
    if(scopes!==q.scopeSet){
      const changedActive=liveRequests(q).some(r=>!view.rows.some(row=>row.key===r.key&&row.applicability==='yes'&&row.scopeFingerprint===r.scopeFingerprint));
      if(changedActive)revised(c,state,now,true);
      else q.scopeSet=scopes;
    }
    for (const r of liveRequests(q).filter(r=>!r.escalation&&!r.withdrawnAt)) {
      for (const {message,channel} of adapter.signals(r,now,q.profile)) processSignal(q,message,channel,now);
    }
    view=coordinationView(c,state,now);
    deriveConflicts(q,view,now);
    for(const row of view.rows.filter(r=>r.status==='EXPIRED'&&r.request&&!r.request.expiryLoggedAt)){
      row.request.expiryLoggedAt=now;
      appendCoordinationAudit(q,now,'Expired','VALIDITY_WINDOW_CLOSED',{checkId:row.checkId,requestId:row.request.requestId,reference:row.verdict?.evidenceReference});
    }
    fileAndSend(q,view,now,adapter);
    updateClaims(q,view,now);
    lifecycle(q,view,now);
    q.findings=planFindings(view.plan);
    updateWake(q,view,now,adapter);
  }
  for(const notice of q.notifications) {
    if(notice.delivery.status==='QUEUED') {notice.delivery.status='SENT';notice.delivery.lastSentAt=now;continue}
    if(notice.delivery.status==='SENT'&&timeMs(now)-timeMs(notice.delivery.lastSentAt)>=acknowledgementDelay) {
      const ack=adapter.notification(notice,now);processSignal(q,ack.message,ack.channel,now);
    }
  }
  if(q.phase==='cancelled')q.nextActionAt=q.notifications.some(n=>n.delivery.status==='SENT') ? after(now,acknowledgementDelay) : null;
  return c;
}

function nodesFor(c,state,now){
  return new Map(coordinationGraph(planForCoordination(c,c.mission,state,c.mission.coordination.anchor,now)).map(node=>[node.key,node]));
}

function scopeChanged(before,after,key){
  return before.get(key)?.scopeFingerprint!==after.get(key)?.scopeFingerprint ||
    before.get(key)?.applicability!==after.get(key)?.applicability;
}

export function assertPlanEditable(previous,c,state,now){
  const old=missionOf(previous).params, next=c.mission.params;
  const accepted=state.requests.filter(r=>r.caseId===c.id&&r.status==='Accepted');
  if(old.facility!==next.facility&&accepted.some(r=>r.kind==='facility'||r.kind==='transport')){
    throw Error('Withdraw the accepted facility or transport before changing the destination.');
  }
  const changedTransport=['transport','marineAsset','rendezvousVessel'].some(key=>(old[key]??'')!==(next[key]??''));
  if(changedTransport&&accepted.some(r=>r.kind==='transport'))throw Error('Withdraw the accepted transport before changing it.');
  if(c.mission.coordination?.phase!=='active'||c.mission.revision===previous.mission?.revision)return;
  const before=nodesFor(previous,state,now), after=nodesFor(c,state,now);
  const blocking=liveRequests(previous.mission.coordination).filter(r=>
    !r.withdrawnAt&&r.decision?.decision===approved&&scopeChanged(before,after,r.key)&&
    !(r.checkId==='PATIENT_ACCEPTANCE'&&changedTransport&&old.facility===next.facility));
  if(blocking.length)throw Error('Withdraw the '+blocking[0].label.toLowerCase()+' approval before revising this plan.');
}

export function withdrawApprovals(previous,state,target,now,adapter=simulationAdapter){
  const c={...previous,mission:missionOf(previous)},q=c.mission.coordination;
  if(q?.phase!=='active')throw Error('This case has no active coordination.');
  const view=coordinationView(c,state,now);
  const group=view.groups.find(g=>g.id===target);
  const active=liveRequests(q);
  const requested=group ? active.filter(r=>!r.withdrawnAt&&r.decision?.decision===approved&&group.rows.some(row=>row.request?.requestId===r.requestId))
    : q.requests.filter(r=>r.requestId===target&&!r.withdrawnAt&&r.decision?.decision===approved&&
      (active.includes(r)||q.claims.some(claim=>claim.requestId===r.requestId)));
  if(!requested.length)throw Error('The approval has already changed.');
  const kinds=new Set(requested.map(r=>primaryKind[r.checkId]).filter(Boolean));
  const affected=new Set(requested);
  if(kinds.size){
    const altered={...c,mission:structuredClone(c.mission)},p=altered.mission.params;
    // Use the existing scope calculation to identify clearances that depend on a released destination or aircraft.
    if(kinds.has('facility'))p.facility='';
    if(kinds.has('transport'))Object.assign(p,{transport:'',marineAsset:'',rendezvousVessel:''});
    const before=nodesFor(c,state,now),after=nodesFor(altered,state,now);
    for(const r of active)if(!primaryKind[r.checkId]&&scopeChanged(before,after,r.key)&&!r.withdrawnAt&&
        !['REJECTED','WITHDRAWN'].includes(r.decision?.decision))affected.add(r);
    for(const claim of q.claims){
      if(!kinds.has(claim.kind))continue;
      const request=q.requests.find(r=>r.requestId===claim.requestId);
      if(request&&!request.withdrawnAt)affected.add(request);
    }
    for(const r of active){
      if(!r.withdrawnAt&&requested.some(approval=>approval.checkId===r.checkId&&approval.target===r.target))affected.add(r);
    }
  }
  q.withdrawals??=[];
  for(const r of affected){
    r.withdrawnAt=now;
    q.withdrawals.push({key:r.key,scopeFingerprint:r.scopeFingerprint,at:now});
    appendCoordinationAudit(q,now,'Withdrawn','COORDINATOR_WITHDRAWAL',{checkId:r.checkId,requestId:r.requestId,reference:r.decision?.evidenceReference});
  }
  q.claims=q.claims.filter(claim=>![...affected].some(r=>
    primaryKind[r.checkId]===claim.kind&&r.target===claim.resource));
  q.wasReady=false;
  notifyParticipants(q,'Approval withdrawn',now,[...affected].map(r=>[r.recipient,r.target]));
  return advanceCoordination(c,state,now,adapter);
}

export function finishCase(previous,closure,now){
  const c={...previous,closed:closure};
  if(!previous.mission?.coordination)return c;
  c.mission=missionOf(previous);
  const q=c.mission.coordination;
  q.phase=closure.reason;q.wasReady=false;q.claims=[];q.nextActionAt=null;
  for(const request of liveRequests(q))request.supersededAt=now;
  appendCoordinationAudit(q,now,'Closed',closure.reason==='completed'?'HOSPITAL_HANDOVER_COMPLETED':'CASE_CLEARED');
  return c;
}

export function coordinationAction(previous,state,action,now,adapter=simulationAdapter) {
  if (adapter.kind!=='simulation') throw Error('Live coordination requires an authenticated backend worker.');
  const c={...previous,mission:missionOf(previous)};
  if (action==='initiate') {
    const q=c.mission.coordination;
    if(q?.phase==='active'){
      if(!coordinationView(c,state,now).canResume)return previous;
      q.withdrawals=[];
      c.mission.revision++;
    }else started(c,state,now);
  } else if (action==='cancel') {
    const q=c.mission.coordination;
    if (q?.phase!=='active') return previous;
    const recipients=targetsFromRequests(q);
    q.phase='cancelled';q.claims=[];q.wasReady=false;
    for(const request of liveRequests(q))request.supersededAt=now;
    appendCoordinationAudit(q,now,'Cancelled','COORDINATION_CANCELLED');
    notifyParticipants(q,'Coordination cancelled',now,recipients);
  } else if (action==='tick') {
    if(!coordinationDue(c,state,now))return previous;
  } else throw Error('Unknown coordination action.');
  return advanceCoordination(c,state,now,adapter);
}

// An adapter-owned entry point for asynchronous delivery. The browser has no
// request action that accepts arbitrary envelopes or authentication metadata.
export function receiveCoordinationSignal(previous,state,{message,channel},now,adapter=simulationAdapter){
  if(channel?.adapter!=='simulation')throw Error('Live inbound coordination is disabled in this exercise build.');
  const c={...previous,mission:missionOf(previous)},q=c.mission.coordination;
  if(!q)throw Error('No matching coordination session.');
  const result=processSignal(q,message,channel,now);
  if(result.disposition==='Applied'&&q.phase==='active')advanceCoordination(c,state,now,adapter);
  return {c,result};
}

export function coordinationEdited(c,previous,state,input,now,adapter=simulationAdapter) {
  if(c.mission.coordination?.phase!=='active')return c;
  const q=c.mission.coordination;
  if (c.mission.revision!==previous.mission?.revision || input.type==='event' || input.type==='check') advanceCoordination(c,state,now,adapter);
  if(input.type==='event'&&input.stage==='depart'&&input.accepted) {
    notifyParticipants(q,'Authorized execution recorded',now,notificationRecipients(coordinationView(c,state,now).plan));
    q.nextActionAt=now;
  }
  return c;
}

// Project validated reservations into the existing map, facility list and airframe
// planner. No independent approval is created in the legacy request store.
export function coordinationWorkspace(state,now=new Date().toISOString()){
 const old = state.requests.filter(r=>!r.coordinated);
 const activeRecords=new Map(state.cases.filter(activeCase).map(c=>[c.id,c]));
 const requests=old.filter(r=>activeRecords.has(r.caseId)&&!activeRecords.get(r.caseId).mission?.coordination);
 const cases=state.cases.map(c=>{
   const q=c.mission?.coordination;
   if(!activeRecords.has(c.id)||!q||q.phase!=='active')return c;
   const vessel=q.feeds.VESSEL_POSITION;
   for(const r of liveRequests(q)){
     const kind=primaryKind[r.checkId];
     if(!kind||!q.plan.targets.MEDICAL_AVAILABILITY)continue;
     if(r.withdrawnAt)continue;
     const claim=q.claims.find(a=>a.kind===kind&&a.resource===r.target&&heldClaim(a,now));
     const decision=r.decision?.decision;
     const status=claim?'Accepted':['REJECTED','WITHDRAWN'].includes(decision)?'Declined':'Pending';
     requests.push({id:claim?.requestId??r.requestId,caseId:c.id,kind,resource:r.target,destination:q.plan.targets.MEDICAL_AVAILABILITY,
       status,created:r.filedAt,updated:r.decision?.issuedAt??r.filedAt,coordinated:true,decision,delivery:r.delivery.status,
       escalation:r.escalation,currentApproval:claim?.currentApproval});
   }
   for(const claim of q.claims.filter(claim=>heldClaim(claim,now))){
     if(!requests.some(r=>r.caseId===c.id&&r.kind===claim.kind&&r.resource===claim.resource&&r.status==='Accepted')){
       requests.push({id:claim.requestId,caseId:c.id,kind:claim.kind,resource:claim.resource,destination:claim.destination,
         status:'Accepted',created:q.startedAt,updated:q.startedAt,coordinated:true,currentApproval:claim.currentApproval});
     }
   }
   for (const refusal of q.conflicts.filter(r=>r.external&&primaryKind[r.checkId])) {
     const kind=primaryKind[refusal.checkId],destination=kind==='facility'?refusal.target:q.plan.targets.MEDICAL_AVAILABILITY;
     if(destination&&!requests.some(r=>r.caseId===c.id&&r.resource===refusal.target&&r.destination===destination&&r.kind===kind)){
       requests.push({id:refusal.eventId,caseId:c.id,kind,resource:refusal.target,destination,status:'Declined',
         created:refusal.at,updated:refusal.at,coordinated:true,decision:'REJECTED'});
     }
   }
   return freshFeed(vessel,q.plan.area,now)&&vessel.payload.vesselId===c.id ?
     {...c,externalPosition:{lat:vessel.payload.latitude,lon:vessel.payload.longitude}} : c;
 });
 return {...state,cases,requests,legacyRequests:state.legacyRequests??old};
}
