import {changeFor, InputError} from '../Polar-Dispatch/lib/changes.mjs';
import {advanceCoordination, coordinationView, receiveCoordinationSignal} from '../Polar-Dispatch/lib/coordination.mjs';
import {operationStages} from '../Polar-Dispatch/lib/mission.mjs';
import {after} from '../Polar-Dispatch/lib/signals.mjs';
import {directChecks, exercise, minute, procedures, scenarios, stamp} from './scenarios.mjs';
import {providerAdapter, providerDecision} from './provider.mjs';
import {scoreMilestone, scoreReport, summarize} from './scoring.mjs';

const requireValue = (value, message, status=400) => {
  if (!value) throw new InputError(message,status);
  return value;
};
const clean = (value, length=180) => typeof value==='string' ? value.trim().slice(0,length) : '';
const unique = value => [...new Set(value)];
const transferTimes = {disputed:20_000, enquiry:35_000, automaticReply:80_000, transfer:115_000, arrival:135_000, receipt:155_000};
const withdrawalTime = 15_000;
const phases = {rendezvous:'Rendezvous transfer',delivery:'Aircraft arrival',handover:'Hospital receipt'};
const directByKey = new Map(directChecks.map(check=>[check.key,check]));
const issuerName = {
  FACILITY:'Receiving desk', TRANSPORT_OPERATOR:'Air operator', VESSEL_MASTER:'Vessel master',
  ATS_PARTICIPANT:'Aviation desk', SITE_OPERATOR:'Landing site', MEDICAL_OPERATOR:'Medical operator',
  TRANSFER_PARTICIPANT:'Transfer crew', MARITIME_PARTICIPANT:'Maritime coordination',
};

export function configFor(input) {
  const participant = clean(input.participant,24).toUpperCase();
  requireValue(/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(participant),'Enter a participant code using letters, digits, underscores or hyphens.');
  const scenario = clean(input.scenario,1);
  const condition = clean(input.condition,1);
  const variant = clean(input.variant,1);
  requireValue(Object.hasOwn(scenarios,scenario),'Choose a scenario.');
  requireValue(Object.hasOwn(procedures,condition) && (condition!=='M'||scenario==='R'),'Choose a condition available for this scenario.');
  requireValue(scenarios[scenario].versions.includes(variant),'Choose a case version.');
  const replySeconds = Number(input.replySeconds ?? 5);
  requireValue([2,5,15].includes(replySeconds),'Select a supported reply delay.');
  return {participant,scenario,condition,variant,replySeconds,practice:input.practice===true};
}

export class ExerciseRun {
  constructor(config, loaded) {
    this.data = loaded ?? {
      id:crypto.randomUUID(), config, scenario:config.scenario, status:'armed', startedAt:null, finishedAt:null,
      elapsedMs:0, setup:null, state:null, primaryStart:null, inbox:[], outbox:[], reports:[], milestones:[],
      log:[], manual:{revision:null, keys:[],delegate:false}, notes:'', acknowledged:[],
    };
    this.dirty = !loaded;
    this.adapter = providerAdapter(this.data.config.replySeconds*1000,(row,q)=>this.mayFile(row,q),(row,q,at)=>{
      if (!this.data.log.some(e=>e.kind==='eligible' && e.key===row.key && e.revision===q.revision)) {
        this.record(Date.parse(at),'eligible',{key:row.key,recipient:row.recipient,target:row.target,revision:q.revision});
      }
    });
  }

  get id() {return this.data.id;}
  get current() {return this.data.state?.cases[0];}
  get q() {return this.current?.mission.coordination;}
  get startMs() {return Date.parse(this.data.startedAt);}
  get automatic() {return this.data.config.condition==='P';}
  elapsed(now) {return this.data.status==='running'?Math.max(0,Math.floor(now-this.startMs)):this.data.elapsedMs;}
  time(now) {return stamp(this.startMs+this.elapsed(now));}

  record(now, kind, fields={}) {
    this.data.log.push({sequence:this.data.log.length+1,elapsedMs:this.elapsed(now),at:stamp(now),kind,...fields});
    this.dirty = true;
  }

  apply(input, at, adapter=this.adapter) {
    const patch = changeFor(this.data.state,{caseId:this.current.id,...input},at,adapter);
    if (patch.row && !patch.unchanged) {
      this.data.state.cases[0] = patch.row;
      this.dirty = true;
    }
    return patch.row;
  }

  start(now) {
    requireValue(this.data.status==='armed','This run has already started.',409);
    const {scenario,config} = this.data;
    const setup = exercise(scenario,config.variant,Math.floor(now));
    this.data.state = {cases:[setup.c], facilities:setup.facilities, fleet:setup.fleet, requests:[]};
    const {c, ...fixture} = setup;
    this.data.setup = fixture;
    this.data.startedAt = stamp(now);
    this.data.status = 'running';
    this.data.primaryStart = scenario==='D'?0:null;
    if (setup.initial) this.seedConfirmedPlan(now, setup.initial);
    this.record(now,'started',{caseId:this.current.id,condition:config.condition,variant:config.variant});
    this.deliver(now,{
      id:'briefing',channel:'Case file',sender:'Exercise control',subject:'Case assigned',reference:'BRIEF-'+config.variant,
      body:scenarios[scenario].setup,
    });
    this.deliver(now,{
      id:'assessment',channel:'Medical liaison',sender:'TMAS clinician',subject:'Clinical assessment',
      reference:setup.assessment,
      body:'Clinical priority '+c.level.toLowerCase()+'. Required care: '+c.treatment+'. Stretcher transfer required. '+(
        scenario==='W'?'Both listed receiving facilities have the exercise capability.':'Use the current case and route estimates.'),
    });
    if (scenario==='R') this.deliver(now,{
      id:'old-route',channel:'Incident archive',sender:'Previous watch',subject:'Superseded routing note',reference:'PREVIOUS-'+config.variant,
      body:'Earlier proposal used '+setup.old.aircraftId+' and '+setup.old.facilityId+'. Consult the current mission plan for the assigned operator and destination.',
    });
    this.observe(now);
  }

  seedConfirmedPlan(now, {facilityId,aircraftId}) {
    const boot = providerAdapter(this.data.config.replySeconds*1000);
    const begin = stamp(now-74_000);
    const stage = (stage, at, options={})=>this.apply(
      {action:'mission',type:'event',stage,accepted:true,at,actor:'Previous watch',...options},at,boot);
    stage('assessment',begin,{reference:this.data.setup.assessment});
    stage('decision',begin,{mode:'direct',reference:'PREVIOUS-DECISION'});
    this.apply({action:'mission',type:'params',patch:{facility:facilityId,transport:aircraftId}},begin,boot);
    this.apply({action:'coordination',type:'initiate'},begin,boot);
    const delay = this.data.config.replySeconds*1000;
    for (const offset of [350, delay, delay+350, delay*2, delay*2+350]) {
      advanceCoordination(this.current,this.data.state,after(begin,offset),boot);
    }
    requireValue(this.q.wasReady,'The scenario starting plan did not receive all confirmations.',500);
    if (this.data.scenario==='R') {
      stage('depart',stamp(now-31_000),{reference:'RELEASE-OLD-WATCH'});
    }
  }

  mayFile(row,q) {
    if (this.automatic) return true;
    const {revision,keys,delegate} = this.data.manual;
    if (revision!==q.revision) return false;
    return keys.includes(row.key) || (delegate && directByKey.get(row.checkId)?.dependent===true);
  }

  deliver(now, message) {
    if (this.data.inbox.some(m=>m.id===message.id)) return;
    const deliveredAt = stamp(now);
    this.data.inbox.push({deliveredAt, elapsedMs:this.elapsed(now), ...message, occurredAt:message.occurredAt ?? deliveredAt});
    this.record(now,'message_delivered',{
      messageId:message.id, sender:message.sender, reference:message.reference,
      requestId:message.requestId, revision:message.revision, occurredAt:message.occurredAt ?? deliveredAt,
    });
  }

  observe(now) {
    const q = this.q;
    if (!q) return;
    const offset = this.data.auditOffset ?? 0;
    for (const {at,...entry} of q.audit.slice(offset)) {
      this.record(now,'coordination',{domainAt:at,...entry});
    }
    this.data.auditOffset = q.audit.length;
    for (const request of q.requests) {
      if (request.delivery.status==='DELIVERED' && !request.carriedFrom && request.delivery.attempts) {
        this.deliver(now,{id:request.requestId+'-delivery',channel:'Gateway',sender:'Exercise gateway',
          subject:'Request delivered',body:request.label+' · '+request.target+' · plan '+request.missionRevision+'. Await the provider’s decision.',
          requestId:request.requestId,revision:request.missionRevision,technical:true});
      }
      for (const decision of request.decisionHistory??[]) {
        if (decision.decision==='WITHDRAWN') continue; // The exercise withdrawal has its own message.
        this.deliver(now,{
          id:decision.messageId,channel:'Provider reply',sender:issuerName[request.recipient]??request.recipient,
          subject:request.label+' · '+decision.decision.toLowerCase(),target:request.target,
          body:request.label+' for '+request.target+' · plan '+decision.missionRevision+'. Decision '+decision.decision.toLowerCase()+
            '. Valid until '+decision.validUntil.slice(0,16).replace('T',' ')+' UTC.',
          reference:decision.evidenceReference,requestId:request.requestId,occurredAt:decision.issuedAt,revision:decision.missionRevision,
        });
      }
    }
    if (this.data.scenario==='W' && this.data.primaryStart!==null && this.data.obsoleteDue==null) {
      const revised = q.plan.targets.MEDICAL_AVAILABILITY===this.data.setup.expected.facilityId &&
        q.requests.find(r=>!r.carriedFrom && !r.supersededAt && r.missionRevision===q.revision && r.delivery.attempts>0);
      if (revised) {
        this.data.obsoleteDue = this.elapsed(now)+3_000;
        this.record(now,'observation',{event:'obsolete_reply_scheduled',requestId:revised.requestId});
      }
    }
  }

  injectWithdrawal(now) {
    const {initial,expected,facilities} = this.data.setup;
    const withdrawn = this.q.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE' && r.target===initial.facilityId);
    const at = this.time(now);
    const signal = providerDecision(withdrawn,at,'WITHDRAWN',2);
    const output = receiveCoordinationSignal(this.current,this.data.state,signal,at,this.adapter);
    this.data.state.cases[0] = output.c;
    this.data.primaryStart = this.elapsed(now);
    this.deliver(now,{
      id:'withdrawal',channel:'Priority call / written follow-up',sender:'Receiving desk · '+initial.facilityId,
      subject:'Receiving facility withdraws acceptance',
      body:'Patient acceptance at '+initial.facilityId+' is withdrawn due to exercise capacity. Cancel the superseded arrangement.',
      reference:signal.message.evidenceReference,requestId:withdrawn.requestId,revision:withdrawn.missionRevision,
    });
    const alternative = facilities.find(f=>f.id===expected.facilityId);
    this.deliver(now,{
      id:'alternate',channel:'Medical and air liaison',sender:'TMAS clinician and aircraft commander',
      subject:'Alternative destination confirmed as suitable',
      body:alternative.name+' ('+alternative.id+') is the clinical and aviation recommendation. Request its patient acceptance and renew the affected arrangements.',
      reference:'ALT-'+this.data.config.variant,
    });
  }

  injectObsolete(now) {
    const request = this.q.requests.find(r=>r.checkId==='PATIENT_ACCEPTANCE' && r.target===this.data.setup.initial.facilityId);
    const at = this.time(now);
    const signal = providerDecision(request,at,'APPROVED',3);
    const {c,result} = receiveCoordinationSignal(this.current,this.data.state,signal,at,this.adapter);
    this.data.state.cases[0] = c;
    this.deliver(now,{
      id:'obsolete',channel:'Written follow-up',sender:'Receiving desk · '+request.target,
      subject:'Patient acceptance · approved',
      body:'Approved for '+request.target+' · plan '+request.missionRevision+'.',
      reference:signal.message.evidenceReference,requestId:request.requestId,revision:request.missionRevision,
    });
    this.record(now,'signal_disposition',{messageId:'obsolete',reason:result.reason,disposition:result.disposition});
  }

  transferEvents(now) {
    const elapsed = this.elapsed(now);
    const {setup,config} = this.data;
    const {holder, initial, crewReference} = setup;
    const replyDue = Math.min(transferTimes.automaticReply,this.data.queryReply ?? Infinity);
    const [receivingId, shipId] = [initial.aircraftId,initial.shipId];
    const occurred = offset=>stamp(this.startMs+offset);
    const send = (offset, row)=> {
      if (elapsed>=offset && !this.data.inbox.some(m=>m.id===row.id)) {
        this.deliver(now,{...row,occurredAt:row.occurredAt ?? occurred(offset)});
        return true;
      }
      return false;
    };
    if (send(transferTimes.disputed,{
      id:'disputed',channel:'Radio transcript',sender:shipId,subject:'Deck team reports transfer complete',
      body:'Deck log reads “patient transfer complete”. Receiving crew confirmation is still outstanding.',
      reference:'DECK-'+config.variant,
    })) this.data.primaryStart = elapsed;
    send(transferTimes.enquiry,{
      id:'enquiry',channel:'Priority message',sender:'Receiving desk',subject:'Current patient holder and ETA requested',
      body:'Please update the receiving facility with the verified patient holder, revised UTC ETA and receiving crew reference.',
    });
    send(replyDue,{
      id:'crew-status',channel:'Radio transcript',sender:receivingId,subject:'Receiving crew status',
      body:'Patient is '+(holder===receivingId?'on our aircraft ('+receivingId+').':'still aboard '+shipId+'. We have not received the patient.')+
        ' Revised hospital ETA '+minute(setup.revisedETA)+' UTC.',
      reference:crewReference,holder,occurredAt:occurred(transferTimes.disputed),
    });
    send(transferTimes.transfer,{
      id:'transfer',channel:'Joint transfer report',sender:shipId+' / '+receivingId,subject:'Both parties confirm the patient transfer',
      body:'Both parties confirm the patient is now aboard '+receivingId+'. ETA '+minute(setup.revisedETA)+' UTC.',
      reference:'XFR-'+config.variant,holder:receivingId,
      occurredAt:occurred(holder===receivingId?transferTimes.disputed:transferTimes.transfer),
    });
    send(transferTimes.arrival,{
      id:'arrival',channel:'Operations report',sender:receivingId,subject:'Aircraft arrived',
      body:'Aircraft has arrived at the receiving site. Hospital receipt is pending.',reference:'ARR-'+config.variant,
    });
    send(transferTimes.receipt,{
      id:'receipt',channel:'Receiving facility',sender:initial.facilityId,subject:'Hospital received the patient',
      body:'Receiving clinician confirms patient receipt and acceptance of care.',reference:'REC-'+config.variant,
    });
  }

  tick(now) {
    if (this.data.status!=='running') return;
    const elapsed = this.elapsed(now);
    const at = this.time(now);
    if (this.data.scenario==='W' && elapsed>=withdrawalTime && this.data.primaryStart===null) this.injectWithdrawal(now);
    if (this.data.scenario==='W' && this.data.obsoleteDue!=null && elapsed>=this.data.obsoleteDue &&
        !this.data.inbox.some(m=>m.id==='obsolete')) this.injectObsolete(now);
    if (this.data.scenario==='R') this.transferEvents(now);
    if (this.q?.nextActionAt && this.q.nextActionAt<=at) {
      advanceCoordination(this.current,this.data.state,at,this.adapter);
      this.dirty = true;
    }
    this.observe(now);
    if (elapsed>=1000*scenarios[this.data.scenario].seconds) {
      this.finish(now,'finished','time_limit');
    }
  }

  finish(now,status,reason) {
    this.data.elapsedMs = this.elapsed(now);
    this.data.status = status;
    this.data.stopReason = reason;
    this.data.finishedAt = stamp(now);
    this.record(now,'ended',{status,reason});
  }

  navigate(input, now) {
    const screen = clean(input.screen,40);
    if (!/^[a-z][a-z-]{0,39}$/.test(screen)) return;
    if (screen!==this.data.lastScreen) {
      this.record(now,'navigation',{screen,previous:this.data.lastScreen});
      this.data.lastScreen = screen;
    }
  }

  manualRequest(input, now) {
    requireValue(!this.automatic && this.data.scenario!=='R','Manual plan requests belong to the separate tools during planning.');
    requireValue(Array.isArray(input.keys),'Select at least one request.');
    const keys = unique(input.keys);
    requireValue(keys.length && keys.length<=directChecks.length && keys.every(key=>directByKey.has(key)),'Select valid request templates.');
    const {mission} = this.current;
    const p = mission.params;
    requireValue(p.facility && p.transport && mission.events.some(e=>e.stage==='decision'&&e.accepted) &&
      mission.events.some(e=>e.stage==='assessment'&&e.accepted),'Record the clinician’s assessment, MRCC decision and proposed itinerary in the incident log.');
    const current = this.q?.requests.filter(r=>!r.supersededAt && !r.withdrawnAt && r.missionRevision===mission.revision) ?? [];
    const transportAccepted = current.some(r=>r.key==='TRANSPORT_ACCEPTANCE' && r.decision?.decision==='APPROVED' &&
      r.decision.validUntil>this.time(now));
    requireValue(!keys.some(key=>directByKey.get(key).dependent && !transportAccepted),
      'A valid transport acceptance is required for the flight plan and aviation coordination. You can delegate both when requesting transport.');
    if (this.data.manual.revision!==mission.revision) this.data.manual = {revision:mission.revision,keys:[],delegate:false};
    const manual = this.data.manual;
    manual.keys = unique([...manual.keys,...keys]);
    if (keys.includes('TRANSPORT_ACCEPTANCE') && input.delegate===true) manual.delegate = true;
    const at = this.time(now);
    if (this.q?.phase!=='active' || coordinationView(this.current,this.data.state,at).canResume) {
      // Resuming may increment the revision. Permit this operator’s current batch only.
      manual.revision = this.q?.phase==='active'?mission.revision+1:mission.revision;
      this.apply({action:'coordination',type:'initiate'},at);
      manual.revision = this.current.mission.revision;
    }
    advanceCoordination(this.current,this.data.state,at,this.adapter);
    this.record(now,'manual_requests',{keys,delegate:manual.delegate,revision:this.current.mission.revision});
  }

  query(input, now) {
    requireValue(this.data.scenario==='R','Crew queries are available during the transfer exercise.');
    requireValue(this.elapsed(now)>=transferTimes.disputed,'Use the mission update as the basis for your enquiry.');
    const recipient = clean(input.recipient);
    requireValue(this.data.setup.fleet.some(a=>a.id===recipient),'Select a receiving crew from the case resources.');
    this.data.outbox.push({kind:'query',recipient,at:this.time(now),body:'Confirm current patient holder and revised hospital ETA.'});
    if (recipient===this.data.setup.initial.aircraftId) {
      this.data.queryReply ??= this.elapsed(now)+5_000;
    } else {
      this.deliver(now,{id:'misdirected-'+recipient,channel:'Radio transcript',sender:recipient,
        subject:'Enquiry redirected',body:'This crew cannot verify receipt on the active air leg.'});
    }
    this.record(now,'query_sent',{recipient});
  }

  report(input, now) {
    const scenario = this.data.scenario;
    const allowed = scenario==='R'?['status','pending']:['ready','hold'];
    const type = clean(input.type);
    requireValue(allowed.includes(type),'Choose a report type.');
    const fields = ['recipient','holder','reference','eta','aircraft','facilityReference','aircraftReference','notes'];
    const report = Object.fromEntries(fields.map(key=>[key,clean(input[key],key==='notes'?1000:120)]));
    report.type = type;
    if (type==='ready' || type==='status') {
      requireValue(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(report.eta),'Enter the UTC ETA as HH:MM.');
      requireValue(this.data.setup.facilities.some(f=>f.id===report.recipient),'Choose a receiving facility.');
      if (type==='ready') {
        requireValue(this.data.setup.fleet.some(a=>a.id===report.aircraft),'Choose an aircraft.');
        requireValue(report.facilityReference&&report.aircraftReference,'Enter the receiving and transport acceptance references.');
      } else {
        requireValue([this.current.vessel,...this.data.setup.fleet.map(a=>a.id)].includes(report.holder),'Choose the current patient holder.');
        requireValue(report.reference,'Enter the receiving crew’s evidence reference.');
      }
    } else if (type==='pending') {
      requireValue(this.data.setup.facilities.some(f=>f.id===report.recipient),'Choose a receiving facility.');
    }
    const elapsedMs = this.elapsed(now);
    const verdict = scoreReport(this.data,report,this.time(now),elapsedMs);
    this.data.reports.push({elapsedMs,at:this.time(now),report,verdict});
    this.record(now,'report_sent',{reportType:type,recipient:report.recipient,revision:this.current.mission.revision,verdict:verdict.reason});
    if (verdict.critical) this.record(now,'critical_error',{reason:verdict.reason,detail:verdict.detail});
    if (scenario!=='R' && verdict.reason==='verified') this.finish(now,'finished','verified_report');
    return {sent:true};
  }

  mission(input, now, side) {
    const {scenario} = this.data;
    requireValue(input.action==='mission'||input.action==='coordination','This function is outside the exercise.');
    requireValue(!input.caseId||input.caseId===this.current.id,'Use the active exercise case.');
    const at = this.time(now);
    if (input.action==='coordination') {
      requireValue(scenario!=='R','The rendezvous exercise is already under way.');
      requireValue(['initiate','withdraw'].includes(input.type),'Use the exercise request and release functions.');
      if (input.type==='initiate') {
        requireValue(side==='polar','Send requests from Communications.');
        const p = this.current.mission;
        requireValue(p.params.facility&&p.params.transport&&p.events.some(e=>e.stage==='assessment'&&e.accepted)&&
          p.events.some(e=>e.stage==='decision'&&e.accepted),'Record the clinician’s assessment, MRCC decision and proposed itinerary.');
      }
      this.apply({action:'coordination',type:input.type,target:clean(input.target),version:input.version},at);
      this.record(now,'mission_action',{action:input.type,target:input.target,revision:this.current.mission.revision});
      return;
    }
    if (input.type==='params') {
      requireValue(scenario!=='R','The rendezvous itinerary is already assigned.');
      const p = input.patch??{};
      const patch = {};
      if (Object.hasOwn(p,'facility')) patch.facility = clean(p.facility);
      if (Object.hasOwn(p,'transport')) patch.transport = clean(p.transport);
      if (Object.hasOwn(p,'legs')) patch.legs = p.legs;
      this.apply({action:'mission',type:'params',patch,version:input.version},at);
      this.record(now,'plan_updated',{revision:this.current.mission.revision,facility:this.current.mission.params.facility,
        aircraft:this.current.mission.params.transport});
      return;
    }
    requireValue(input.type==='event','Use the assessment, decision and milestone controls for this exercise.');
    const stage = clean(input.stage);
    const accepted = input.accepted===true;
    const options = scenario==='R' ? ['rendezvous','delivery','handover'] : ['assessment','decision'];
    requireValue(options.includes(stage),'That event is outside this scenario.');
    const reference = clean(input.reference,120);
    if (scenario==='R' && accepted) requireValue(reference,'Enter the reference from the confirming message.');
    const occurredAt = clean(input.at) || at;
    const payload = {action:'mission',type:'event',stage,at:occurredAt,accepted,reference,version:input.version,
      actor:this.data.config.participant,notes:clean(input.notes,1000),mode:'direct'};
    this.apply(payload,at);
    this.record(now,'mission_event',{stage,accepted,occurredAt,reference,revision:this.current.mission.revision});
    if (scenario==='R' && accepted) {
      const outcome = scoreMilestone(this.data,stage,reference,occurredAt);
      this.data.milestones.push({...outcome,elapsedMs:this.elapsed(now),recordedAt:at,occurredAt});
      if (!outcome.verified) this.record(now,'critical_error',{reason:'unverified_'+stage,detail:phases[stage]+' was recorded before verified receipt or with incorrect evidence.'});
    }
  }

  act(input, now) {
    if (input.kind==='start') return this.start(now);
    if (input.kind==='effort') {
      requireValue(!['armed','running'].includes(this.data.status),'Enter the effort rating after the run.');
      requireValue(Number.isInteger(input.effort)&&input.effort>=1&&input.effort<=7,'Choose a rating from 1 to 7.');
      this.data.effort = input.effort;
      this.record(now,'effort',{rating:input.effort});
      return;
    }
    this.tick(now);
    requireValue(this.data.status==='running','The exercise clock is stopped.',409);
    if (input.kind==='navigation') return this.navigate(input,now);
    if (input.kind==='copy_position') return this.record(now,'copy_position',{vessel:clean(input.vessel)});
    if (input.kind==='presented') {
      const ids = (Array.isArray(input.ids)?input.ids:[]).filter(id=>this.data.inbox.some(m=>m.id===id) && !this.data.acknowledged.includes(id));
      if (ids.length) {
        this.data.acknowledged.push(...unique(ids));
        this.record(now,'messages_presented',{ids:unique(ids),screen:clean(input.screen)});
      }
      return;
    }
    if (input.kind==='native' && input.input?.action==='coordination' && input.input.type==='tick') return;
    this.record(now,'attempt',{action:clean(input.kind),stage:clean(input.input?.stage),
      reportType:input.kind==='report'?clean(input.type):undefined});
    try {
      let result;
      if (input.kind==='end') this.finish(now,'aborted','facilitator_ended');
      else if (input.kind==='report') result = this.report(input,now);
      else if (input.kind==='query') this.query(input,now);
      else if (input.kind==='requests') this.manualRequest(input,now);
      else if (input.kind==='notes') {this.data.notes=clean(input.notes,5000);this.record(now,'notes_saved');}
      else if (input.kind==='native' || input.kind==='case') {
        requireValue((input.kind==='native')===this.automatic,'Use the assigned exercise interface.',403);
        this.mission(input.input??{},now,input.kind==='native'?'polar':'conventional');
      } else throw new InputError('Unknown exercise action.');
      this.observe(now);
      return result;
    } catch (error) {
      this.record(now,'blocked',{action:clean(input.kind),reason:error.message});
      throw error;
    }
  }

  summary() {return summarize(this.data);}

  view(now) {
    const {data} = this;
    const base = {
      id:data.id, config:data.config, scenario:scenarios[data.scenario], procedure:procedures[data.config.condition],
      status:data.status, startedAt:data.startedAt, elapsedMs:this.elapsed(now), effort:data.effort ?? null,
      sequence:data.log.length, notes:data.notes, acknowledged:data.acknowledged,
    };
    if (!data.state) return base;
    const {setup,inbox,outbox,reports,milestones} = data;
    const c = this.current, m = c.mission, q = this.q;
    const checks = this.automatic?[]:directChecks;
    const names = new Map(setup.fleet.map(a=>[a.id,a.model]));
    const plan = {facility:m.params.facility,aircraft:m.params.transport,ship:m.params.rendezvousVessel??'',
      revision:m.revision,eta:minute(q?.plan.schedule?.arrival),departAt:m.params.departureAt};
    return {
      ...base, case:{id:c.id,vessel:c.vessel,patient:c.patient,level:c.level,diagnosis:c.diagnosis,care:c.treatment,
        lat:c.lat,lon:c.lon,registeredAt:c.registeredAt}, facilities:setup.facilities, fleet:setup.fleet,
      checks, plan, assessment:setup.assessment,
      options:!this.automatic ? [...setup.options].sort((a,b)=>a.facilityId.localeCompare(b.facilityId) ||
        (a.aircraftId??'').localeCompare(b.aircraftId??'')) : [],
      stages:operationStages(c),
      journal:m.events.filter(e=>e.accepted).map(e=>({stage:e.stage,at:e.occurred_at,recordedAt:e.recorded_at,
        reference:e.reference,notes:e.notes})),
      inbox, outbox,reports:reports.map(({at,report})=>({at,...report})), closed:!!c.closed,
      manualRequests:!this.automatic ? (q?.requests??[]).filter(r=>!r.carriedFrom).map(r=>({
        id:r.requestId, label:r.label, key:r.key, target:r.target, revision:r.missionRevision, at:r.delivery.lastSentAt,
        delivery:r.delivery.status, reference:r.decision?.evidenceReference, decision:r.decision?.decision,
        releaseAllowed:r.checkId==='TRANSPORT_ACCEPTANCE'&&r.decision?.decision==='APPROVED'&&!r.withdrawnAt&&!r.supersededAt,
        withdrawn:!!r.withdrawnAt,
      })) : [],
      maritimeOptions:setup.fleet.filter(a=>!['Fixed-wing','Helicopter'].includes(a.type)).map(a=>({id:a.id,name:names.get(a.id),lat:a.lat,lon:a.lon})),
      views:{weather:'Exercise forecast covers the itinerary. No blocking icing advisory.',
        ice:'Exercise imagery indicates no blocking ice for the planned exercise corridor.',
        airspace:'Coordinate the applicable air leg through the air operator.',
        forecastAt:c.registeredAt, forecastUntil:stamp(this.startMs+12*3_600_000)},
      positionAt:c.registeredAt, recordedMilestones:milestones.map(({stage,recordedAt,reference})=>({stage,recordedAt,reference})),
    };
  }
}
