import {missionOf,modes,orgRegistry,regReferences,operationStages,moscowStamp,exportMission,dutyZones,dutyTime,stageNames} from './mission.mjs';
import {coordinationView} from './coordination.mjs';
import {coordinationProfiles,issuerName} from './coordination-rules.mjs';
import {exerciseTransitKnots,isAircraft,referralSites} from './dispatch.mjs';
const mx=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mbtn=(text,act,id='',style='smallbtn')=>'<button type="button" class="'+style+'" data-act="mission-'+act+'" data-id="'+mx(id)+'">'+mx(text)+'</button>';
const mfield=(name,label,value='',type='text')=>'<label class="mf">'+mx(label)+'<input name="'+mx(name)+'" type="'+type+'" value="'+mx(value)+'"'+(type==='datetime-local'?' step="1"':' maxlength="500"')+'></label>';
const mselect=(name,label,items,value)=>'<label class="mf">'+mx(label)+'<select name="'+name+'">'+items.map(([k,v])=>'<option value="'+mx(k)+'" '+(k===value?'selected':'')+'>'+mx(v)+'</option>').join('')+'</select></label>';
const mnotes=(name,label,value='')=>'<label class="mf">'+mx(label)+'<textarea name="'+name+'" rows="3" maxlength="1000">'+mx(value)+'</textarea></label>';
const withdrawButton=(id,label)=>'<button type="button" class="smallbtn danger" data-act="coord-prepare-withdraw" data-id="'+mx(id)+'" data-label="'+mx(label)+'" aria-label="Withdraw '+mx(label)+'">Withdraw</button>';
const canWithdraw = row => row.request?.decision?.decision==='APPROVED'&&!row.request.withdrawnAt;
function coordStatus(value){
 const good=['CONFIRMED','UPDATED','APPROVED','Ready for authorized execution'].includes(value);
 const blocked=['BLOCKED','REJECTED','Blocked'].includes(value);
 const pending=['PENDING','CONDITIONAL','ACTION REQUIRED','STALE','TIMEOUT','EXPIRED','Conditional approval','Awaiting confirmation','Action required'].includes(value);
 const tone=good?'accepted':blocked?'declined':pending?'pending':'neutral';
 const label=value===value.toUpperCase()?value.toLowerCase().replaceAll('_',' '):value;
 return '<span class="tag '+tone+'">'+mx(label[0].toUpperCase()+label.slice(1))+'</span>';
}
const msTime=t=>t?moscowStamp(t):'—';
export function minutesLabel(minutes){
 const rounded=Math.ceil(minutes);
 return rounded>=60?Math.floor(rounded/60)+'h '+rounded%60+'m':rounded+' min';
}
export function shiftStrip(){return '<section class="shiftstrip" aria-label="Duty shift clocks">'+dutyZones.map(([zone],i)=>'<div class="shiftcell"><span>'+mx(zone)+'</span><time data-zone="'+i+'"></time><small data-zdate="'+i+'"></small></div>').join('')+'</section>'}
export function updateShiftClocks(root,instant){for(const cell of root.querySelectorAll('[data-zone]')){const index=Number(cell.dataset.zone),v=dutyTime(instant,index);cell.textContent=v.time;cell.nextElementSibling.textContent=v.date+' · '+v.offset}}
export function timelinePanel(c,readOnly=false){
 const m=missionOf(c),stages=operationStages(c);
 const actions=readOnly?'':'<div class="timeline-actions">'+mbtn('Event journal','journal')+mbtn('Record event','event','','primary')+'</div>';
 const mode=m.params.mode==='direct'&&m.params.rendezvousVessel?'Evacuation via rendezvous':modes[m.params.mode];
 return '<section class="panel missionpanel"><div class="section-head"><div><h2>Operation timeline</h2><span class="sm">'+mx(mode)+'</span></div>'+actions+'</div>'+
   '<div class="timeline">'+stages.map(s=>'<div class="step '+(s.at?'done':'')+'"><b>'+mx(s.name)+'</b><small>'+mx(s.at?msTime(s.at):s.status)+'</small></div>').join('')+'</div>'+
   '<div class="toolsline"><span class="sm">Actual event times · Moscow time</span></div></section>';
}
export function clearancePanel(c,state,now) {
 const {q,groups,label,active,canResume}=coordinationView(c,state,now);
 const header='<div class="section-head"><div><h2>Compliance &amp; operational clearance</h2></div><span class="coord-sim">Simulation</span></div>';
 const start='<button type="button" class="primary" data-act="coord-initiate" '+(active&&!canResume?'disabled':'')+'>'+(canResume?'Resume coordination':'Initiate Mission Coordination')+'</button>';
 const status='<div class="coord-summary"><div role="status">'+coordStatus(label)+(q?'<small class="mono">Revision '+q.revision+'</small>':'')+'</div>'+start+'</div>';
 const participants=groups.map(g=>'<div class="coord-line"><button type="button" class="coord-row" data-act="coord-detail" data-id="'+mx(g.id)+'"><b>'+mx(g.label)+'</b><span>'+mx(g.summary)+'</span>'+coordStatus(g.status)+'<i aria-hidden="true">›</i></button>'+(active&&g.rows.some(canWithdraw)?withdrawButton(g.id,g.label):'')+'</div>').join('');
 const options='<details class="coord-context" data-keep-open="coordination"><summary>Coordination options</summary><div>'+mbtn('Mission parameters','params')+mbtn('Export audit','export')+
   mbtn('Reference registries','registry')+mbtn('Log deviation','deviation')+(!active?mbtn('Exercise response profile','profile'):'')+(active?'<button class="smallbtn danger" data-act="coord-prepare-cancel">Cancel coordination</button>':'')+'</div></details>';
 return '<section class="panel missionpanel coordination" id="clearance">'+header+status+'<div class="coord-groups">'+participants+'</div>'+options+'</section>';
}

export function coordinationDetails(c,state,id) {
 const view=coordinationView(c,state),group=view.groups.find(g=>g.id===id);
 if(!group)return null;
 const feedRows=group.feedTypes.map(type=>{
   const feed=view.q?.feeds[type];
   return '<div class="logentry"><b>'+mx(type==='ICE'?'Ice coverage':'Weather coverage')+'</b>'+
     (feed?'<span>'+mx(issuerName(feed.sender))+' · '+mx(feed.messageId)+'</span><small>Observed '+msTime(feed.observedAt)+
       '<br>Valid until '+msTime(feed.validUntil)+'</small>':'<small>Awaiting an applicable data update.</small>')+'</div>';
 }).join('');
 const rows=group.rows.map(r=>{
   const decision=r.verdict??r.evidence,request=r.request;
   const organization=[...state.facilities,...state.fleet].find(o=>o.id===request?.target);
   return '<article class="logentry"><div class="split"><b>'+mx(r.label)+'</b>'+coordStatus(r.status)+'</div><span>'+mx(r.issuer)+
     (decision?' · '+mx(decision.sender):'')+(organization?' · '+mx(organization.name||organization.model):'')+'</span><p>'+mx(r.reason)+'</p>'+
     (request?'<small>Delivery '+mx(request.delivery.status.toLowerCase().replaceAll('_',' '))+' · '+request.delivery.attempts+
       ' send attempts<br>Request '+mx(request.requestId)+'</small>':'')+
     (decision?'<small>Evidence '+mx(decision.evidenceReference)+'<br>Valid until '+msTime(decision.validUntil)+'</small>':'')+
     (request?.carriedFrom?'<small>Prior decision retained for unchanged scope.</small>':'')+
     (view.active&&canWithdraw(r)?'<div>'+withdrawButton(request.requestId,r.label)+'</div>':'')+'</article>';
 }).join('');
 const findings=view.plan.hard.filter(f=>f.group===id);
 return {label:group.label,html:'<div class="split">'+coordStatus(group.status)+'<small>Simulated sources</small></div>'+
   (findings.length?'<ul class="coord-findings">'+findings.map(f=>'<li>'+mx(f.reason)+'</li>').join('')+'</ul>':'')+feedRows+rows};
}

function paramsForm(c,state,now){
 const {plan}=coordinationView(c,state,now);
 const {params:p,aircraft,schedule,flightMinutes,rendezvous}=plan;
 const facility=state.facilities.find(f=>f.id===plan.destination);
 const summary=[
   ['Incident vessel',c.vessel],
   ['Receiving facility',facility?.name??'Not selected'],
   ['Aircraft',aircraft?aircraft.model+' · '+aircraft.id:'Not selected'],
   ...(rendezvous?[['Rendezvous vessel',rendezvous.vessel?.model??'Not selected'],['Vessel travel',rendezvous.seaMinutes===null?'Rendezvous position needed':
     minutesLabel(rendezvous.seaMinutes)+' at '+exerciseTransitKnots+' kn (exercise)']]:[]),
   ['Estimated flight time',flightMinutes===null?'—':minutesLabel(flightMinutes)],
   ['ETA at facility',schedule?schedule.arrival.slice(0,16).replace('T',' ')+' UTC':'—'],
 ];
 const heldElsewhere=new Set(state.requests.filter(r=>r.kind==='transport'&&r.caseId!==c.id&&r.status==='Accepted').map(r=>r.resource));
 const vessels=state.fleet.filter(a=>!isAircraft(a));
 const choices=[['','No rendezvous'],...vessels.filter(a=>!heldElsewhere.has(a.id)||(p.rendezvousVessel??p.marineAsset)===a.id)
   .map(a=>[a.id,a.model+' · '+a.id+(Number.isFinite(a.lat)&&Number.isFinite(a.lon)?'':' · Position unconfirmed')])];
 const itinerary='<dl class="mission-selection" aria-label="Selected response plan">'+summary.map(([label,value])=>'<dt>'+mx(label)+'</dt><dd>'+mx(value)+'</dd>').join('')+'</dl>';
 if(state.validation)return itinerary;
 return itinerary+'<form id="mission-form">'+mselect('rendezvousVessel','Rendezvous vessel',choices,p.rendezvousVessel??p.marineAsset??'')+
   mnotes('operatorNote','Notes',p.operatorNote)+
   '</form><div class="actions">'+mbtn('Save parameters','saveparams','','primary')+'</div>';
}
export function journal(c,state){
 const m=missionOf(c),entries=[{stage:'Request submitted',occurred_at:c.time,recorded_at:c.registeredAt,accepted:true},...(c.registeredAt?[{stage:'Case registered',occurred_at:c.registeredAt,recorded_at:c.registeredAt,accepted:true}]:[]),...m.events].reverse();
 const providerLog=(state.legacyRequests??state.requests).filter(r=>r.caseId===c.id).flatMap(r=>(r.history?.length?r.history:[{status:r.status,at:r.updated}]).map(h=>({at:h.at,text:r.kind+' '+r.resource+' · '+h.status})));
 const events=entries.map(e=>'<article class="logentry"><b>'+mx(stageNames[e.stage]||e.stage)+' · '+(e.accepted?'Accepted':'Rejected')+'</b>'+
   '<small>Occurred '+msTime(e.occurred_at)+'<br>Recorded '+msTime(e.recorded_at)+'</small>'+
   (e.reference?'<span>'+mx(e.reference)+'</span>':'')+(e.notes?'<p class="event-notes">'+mx(e.notes)+'</p>':'')+'</article>').join('');
 return '<h3>Operational events</h3>'+events+'<h3>Decisions and confirmations</h3>'+[...m.audit.map(e=>({at:e.recorded_at,text:[e.checkId,e.reason,e.from&&e.from+' → '+e.to,e.actor].filter(Boolean).join(' · ')})),...providerLog,...(m.coordination?.audit??[]).map(e=>({at:e.at,text:[e.checkId,e.disposition,e.reason.replaceAll('_',' ').toLowerCase(),e.reference].filter(Boolean).join(' · ')}))].sort((a,b)=>b.at.localeCompare(a.at)).map(e=>'<div class="logentry"><span>'+mx(e.text)+'</span><small>'+msTime(e.at)+'</small></div>').join('');
}
function formData(){return Object.fromEntries(new FormData(document.querySelector('#mission-form')))}
export async function missionAction(key,id,ctx){
 const {c,state,show,save,toast,now}=ctx;
 const m=missionOf(c);
 if(key==='params')show('mission','Mission parameters',paramsForm(c,state,now),{version:c.editVersion??0});
 if(key==='referral'){
  const choices=[['','Select a receiving site'],...referralSites(c,state).map(f=>[f.id,f.name])];
  show('mission','Document receiving referral','<p>Record exercise confirmation of the staff and resources required for <strong>'+mx(c.treatment)+'</strong>. Initiate coordination to request patient acceptance.</p>'+
    '<form id="mission-form">'+mselect('facilityId','Receiving facility',choices,m.referral?.facilityId??'')+
    mnotes('reference','Capability confirmation',m.referral?.reference)+'</form>'+
    '<div class="actions">'+mbtn('Save referral','savereferral','','primary')+'</div>',{version:c.editVersion??0});
 }
 if(key==='journal')show('mission','Case event journal',journal(c,state));
 if(key==='profile')show('mission','Exercise response profile',
   '<form id="mission-form">'+mselect('coordinationProfile','Simulated response',Object.entries(coordinationProfiles),m.params.coordinationProfile??'standard')+
   '</form><div class="actions">'+mbtn('Save profile','saveprofile','','primary')+'</div>',{version:c.editVersion??0});
 if(key==='event'){
  const stamp=new Date().toISOString().slice(0,19);
  const exerciseStages=state.validation?.scenario==='R'?['rendezvous','delivery','handover']:['assessment','decision'];
  const stages=operationStages(c).filter(s=>state.validation?exerciseStages.includes(s.key):!['signal','registered'].includes(s.key));
  show('mission','Record an operational event','<form id="mission-form">'+
    mselect('stage','Event',stages.map(s=>[s.key,s.name]),stages.find(s=>!s.at)?.key)+
    mselect('mode','Response for MRCC decision',Object.entries(modes).filter(([k])=>k!=='planning'),m.params.mode)+
    mfield('at','Actual event time (UTC)',stamp,'datetime-local')+
    (state.validation?.scenario==='R'?mfield('reference','Evidence reference',''):'')+
    mselect('result','Disposition',[['yes','Accepted'],['no','Rejected']],'yes')+
    mfield('actor','Recorded by','Exercise coordinator')+mnotes('notes','Notes (optional)')+
    '</form><div class="actions">'+mbtn('Record event','saveevent','','primary')+'</div>',{version:c.editVersion??0});
 }
 if(key==='deviation')show('mission','Record an exercise deviation','<p class="notice">This record documents a simulated external decision. All outstanding checks retain their status.</p><form id="mission-form">'+Object.entries({reason:'Deviation reason',procedure:'Applicable emergency procedure',decisionMaker:'Responsible decision-maker',reference:'Authorization reference',constraints:'Unresolved constraints',mitigation:'Mitigation measures'}).map(([k,n])=>mfield(k,n)).join('')+'</form><div class="actions">'+mbtn('Record deviation','savedeviation','','primary')+'</div>',{version:c.editVersion??0});
 if(key==='registry')show('mission','Reference registries','<p class="notice">Engineering checklist for simulation. All regulatory references await verification.</p><details open><summary>Organizations ('+Object.keys(orgRegistry).length+')</summary>'+Object.values(orgRegistry).map(o=>'<div class="logentry"><b>'+mx(o.name)+'</b><span>'+mx(o.role)+' · '+mx(o.category)+'</span><small>Exercise inbox · external connection unavailable</small></div>').join('')+'</details><details><summary>Regulatory references ('+regReferences.length+')</summary>'+regReferences.map(r=>'<div class="logentry"><b>'+mx(r.title)+'</b><span>'+mx(r.number||r.id)+' · '+mx(r.authority)+' · Unverified</span><a href="'+mx(r.url)+'" target="_blank" rel="noreferrer">Source starting point</a></div>').join('')+'</details>');
 if(key==='export'){
  const view=coordinationView(c,state);
  const record=exportMission(c,state);
  record.legacyChecks=record.checks;
  record.readiness=view.label;
  record.checks=view.rows.map(r=>({checkId:r.checkId,key:r.key,status:r.status,applicability:r.applicability,reason:r.reason,
    issuer:r.issuer,requestId:r.request?.requestId}));
  record.blocking=view.rows.filter(r=>r.applicability!=='no'&&r.status!=='APPROVED').map(r=>r.key);
  record.planningFindings=view.plan.hard;
  record.coordination=m.coordination;
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  a.href=url;a.download=c.id.replace(/[^a-z0-9_-]/gi,'_')+'-clearance.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Exercise clearance record exported.');return
 }
 if(!key.startsWith('save'))return;
 const form=formData();
 if(key==='saveparams')await save({type:'params',patch:{rendezvousVessel:form.rendezvousVessel,operatorNote:form.operatorNote}});
 else if(key==='savereferral')await save({type:'referral',facilityId:form.facilityId,reference:form.reference});
 else if(key==='saveprofile')await save({type:'params',patch:{coordinationProfile:form.coordinationProfile}});
 else if(key==='saveevent')await save({...form,type:'event',at:form.at.endsWith('Z')?form.at:form.at+'Z',accepted:form.result==='yes'});
 else if(key==='savedeviation')await save({...form,type:'deviation'});
}
