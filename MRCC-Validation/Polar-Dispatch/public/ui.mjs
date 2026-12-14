import {activeCase,caseClosure} from './case-lifecycle.mjs';
import {coordinationDue,coordinationView,coordinationWorkspace} from './coordination.mjs';
import {missionOf,acceptedRoute} from './mission.mjs';
import {groupOptions,chosenGroup,rerouteAdvice} from './planner.mjs';
import {timelinePanel,clearancePanel,coordinationDetails,journal,shiftStrip,updateShiftClocks,missionAction,minutesLabel} from './mission-ui.mjs';
import {readState,submitAction,loadCoast,sampleUrl,exerciseUrl} from './client.mjs';
import {exerciseTransitKnots,isAircraft,levels,queue,plans} from './dispatch.mjs';
import {ic} from './icons.mjs';
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=s=>s[0]+s.slice(1).toLowerCase();
const tag=(s,name)=>'<span class="tag '+esc(s.toLowerCase())+'">'+esc(name||title(s))+'</span>';
const btn=(label,action,cls='secondary',attrs='',icon='')=>'<button class="'+cls+'" data-act="'+action+'" '+attrs+'>'+(icon?ic(icon,15):'')+label+'</button>';
const attr=(key,value)=>'data-'+key+'="'+esc(value)+'"';
const coords=o=>!Number.isFinite(o.lat)||!Number.isFinite(o.lon)?'Position unconfirmed':Math.abs(o.lat).toFixed(2)+'°'+(o.lat>=0?'N':'S')+' · '+Math.abs(o.lon).toFixed(2)+'°'+(o.lon>=0?'E':'W');
const utc=date=>new Date(date).toISOString().slice(11,16)+' UTC';
const dt=date=>new Date(date).toISOString().slice(0,16).replace('T',' ')+' UTC';
const km=n=>Math.round(n).toLocaleString('en')+' km';
const detail=(k,v)=>'<div class="detailrow"><span>'+esc(k)+'</span><span>'+esc(v)+'</span></div>';
const names={overview:['dashboard','Overview'],directory:['layers','Resource directory'],requests:['inbox','Requests']};
let data,selected,coast='',page='overview',catalog='facilities',query='',zoom=1,center=[488,148],loaded='',dialogState=null,working=false;
const cnow=()=>data.cases.find(c=>c.id===selected&&activeCase(c));
function toast(message){const el=document.querySelector('#toast');el.textContent=message;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.textContent='',4500)}
function clock(){const instant=new Date();updateShiftClocks(document,instant);document.querySelector('#clock').textContent=instant.toISOString().slice(11,19)+' UTC'}clock();setInterval(clock,1000);
function nav(){
 for(const b of document.querySelectorAll('nav button')){
 const key=b.dataset.page, pending=data?.cases.filter(c=>activeCase(c)&&c.mission?.coordination?.phase==='active'&&!c.mission.coordination.wasReady).length;
 b.innerHTML=ic(names[key][0],16)+names[key][1]+(key==='requests'&&pending?' <span class="count">'+pending+'</span>':'');
 b.classList.toggle('active',page===key);if(page===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
}
let polling=false;
async function refresh(force=false, tick=false,{preserveScroll=false}={}){
 if(tick&&polling)return;
 if(tick)polling=true;
 try{
  let next=await readState();
  const now=new Date().toISOString();
  if(tick&&!working){
   const shared=coordinationWorkspace(next,now);
   const due=shared.cases.filter(c=>coordinationDue(c,shared,now));
   if(due.length){
    await Promise.allSettled(due.map(c=>submitAction({action:'coordination',type:'tick',caseId:c.id})));
    next=await readState();
   }
  }
  const projected=coordinationWorkspace(next,now),signature=JSON.stringify(projected);
  if(force||signature!==loaded){
   data=projected;loaded=signature;
   if(!cnow()){
    selected=queue(data)[0]?.c.id;focusPoint=null;routeSignature='';zoom=1;center=[488,148];
   }
   const position=preserveScroll?{left:window.scrollX,top:window.scrollY}:null;
   render();
   if(position&&(window.scrollX!==position.left||window.scrollY!==position.top)){
    window.scrollTo({...position,behavior:'instant'});
   }
  }
 }finally{if(tick)polling=false}
}
const post=submitAction;
function heading(name,sub,extra=''){return '<div class="page-head"><div><h1>'+name+'</h1><p class="subtitle">'+sub+'</p></div>'+extra+'</div>'}
const importButton=()=>btn('Import case','import','primary','','upload');
function stat(label,n,sub,i,tone){return '<article class="stat"><div><span class="label">'+label+'</span><strong class="num">'+String(n).padStart(2,'0')+'</strong><span class="sm">'+sub+'</span></div><span class="tile-icon '+tone+'">'+ic(i,20)+'</span></article>'}
function activeResource(kind,id){return data.requests.some(r=>r.kind===kind&&r.resource===id&&r.status==='Accepted')}
function stats(){const cases=data.cases.filter(activeCase),urgent=cases.filter(c=>levels.indexOf(c.level)<2).length;
 return '<section class="stats" aria-label="Operational totals">'+stat('Active cases',cases.length,'Registered vessel incidents','cases','mint')+stat('High urgency',urgent,'Urgent and critical cases','pulse','rose')+stat('Medical facilities',data.facilities.length,data.facilities.filter(f=>f.available&&!activeResource('facility',f.id)).length+' exercise slots available','hospital','blue')+stat('Transport records',data.fleet.length,data.fleet.filter(a=>isAircraft(a)&&a.ready&&!activeResource('transport',a.id)).length+' exercise aircraft ready','plane','lav')+'</section>'}
const operationalPosition=c=>c.externalPosition?{...c,...c.externalPosition}:c;
const x=lon=>(lon-46)*7.4,y=lat=>(82.2-lat)*18.3;
let focusPoint=null,routeSignature='',warningKey='';
function planView(c){
 const groups=groupOptions(plans(c,data.facilities,data.fleet,data.requests));
 const p=c.mission?.params||{},assigned=acceptedRoute(c,data);
 const facilityId=p.facility||assigned?.facility.id;
 const group=chosenGroup(groups,facilityId);
 const chosen=group&&group.facility.id===facilityId?group.aircraft.find(o=>o.a.id===(p.transport||assigned?.aircraft.id)):undefined;
 return {groups,group,chosen,facilityId};
}
function frame(points){
 const xs=points.map(o=>x(o.lon)),ys=points.map(o=>y(o.lat));
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 center=[(left+right)/2,(top+bottom)/2];
 zoom=Math.max(.35,Math.min(2.15,976/(right-left+140),296/(bottom-top+95)));
}
function mapChart(){
 const vessel=cnow(), w=976/zoom,h=296/zoom, px=center[0]-w/2, py=center[1]-h/2;
 const projected=o=>x(o.lon).toFixed(1)+' '+y(o.lat).toFixed(1);
 const {group,chosen}=vessel?planView(vessel):{},confirmed=vessel&&acceptedRoute(vessel,data);
 const direction=(from,to)=>{
  const dx=x(to.lon)-x(from.lon),dy=y(to.lat)-y(from.lat);
  if(Math.hypot(dx,dy)<2)return '';
  return '<path d="m-4 -3 6 3-6 3" fill="none" stroke="#f6d26f" stroke-width="1.7" transform="translate('+(x(from.lon)+dx*.55)+' '+(y(from.lat)+dy*.55)+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')"/>';
 };
 const route=confirmed?'<polyline class="confirmed-route" points="'+[confirmed.aircraft,confirmed.pickup,confirmed.facility].map(o=>x(o.lon)+','+y(o.lat)).join(' ')+'" fill="none" stroke="#f6d26f" stroke-width="3" vector-effect="non-scaling-stroke"><title>Accepted flight: '+esc(confirmed.aircraft.id)+' → '+esc(confirmed.rendezvous?.vessel.model??vessel.vessel)+' → '+esc(confirmed.facility.name)+'</title></polyline>'+direction(confirmed.aircraft,confirmed.pickup)+direction(confirmed.pickup,confirmed.facility):'';
 const seaRoute=confirmed?.rendezvous?'<polyline class="rendezvous-leg" points="'+[confirmed.vessel,confirmed.pickup].map(o=>x(o.lon)+','+y(o.lat)).join(' ')+'" fill="none" stroke="#75dfcf" stroke-width="2.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"><title>Vessel transit to the rendezvous</title></polyline>':'';
 const halo=(o,colour)=>o?'<circle class="selected-pin" cx="'+x(o.lon)+'" cy="'+y(o.lat)+'" r="12.5" fill="none" stroke="'+colour+'" stroke-width="2" vector-effect="non-scaling-stroke"/>':'';
 const focus=focusPoint?.caseId===selected?focusPoint:null;
 const mapLabel=focus?'<div class="mapfocus">'+ic('pin',13)+' '+esc(focus.name)+' · '+esc(coords(focus))+'</div>':'';
 const label=(lon,lat,name,cls='sea')=>'<text x="'+x(lon)+'" y="'+y(lat)+'" text-anchor="middle" fill="'+(cls==='sea'?'#889faf':'#8aa59e')+'" font-size="'+(cls==='land'?13:11)+'" letter-spacing="'+(cls==='land'?6:2.4)+'">'+name+'</text>';
 let grid='';
 for(let lon=40;lon<=180;lon+=10)grid+='<path d="M'+x(lon)+' -140v600"/><text stroke="none" fill="#6c919d" x="'+(x(lon)+4)+'" y="'+(py+14/zoom)+'" font-size="9">'+lon+'°E</text>';
 for(let lat=60;lat<=85;lat+=5)grid+='<path d="M-200 '+y(lat)+'h1600"/>';
 const waypoints=[[50,70.6],[59,71.3],[66,73.6],[71,74.65],[78,75.15],[85,75.68],[92,76.25],[99,77.8],[105,78.03],[111,77.53],[115,75.62],[121,74.1],[133,74.05],[139,73.9],[145,72.45],[152,71.9],[162,70.6],[175,70.95]];
 const corridor=waypoints.map(([lon,lat],i)=>(i?'L':'M')+x(lon).toFixed(1)+' '+y(lat).toFixed(1)).join(' ');
 const marker=(o,action,shape,name)=>'<g transform="translate('+projected(o)+')" class="mapmarker" role="button" tabindex="0" aria-label="'+esc(name)+'" data-act="'+action+'" '+attr('id',o.id)+'><title>'+esc(name)+'</title>'+shape+'</g>';
 const facilities=data.facilities.filter(f=>Number.isFinite(f.lat)&&Number.isFinite(f.lon)).map(f=>marker(f,'fdetail','<rect x="-6" y="-6" width="12" height="12" rx="2.2" fill="#62c8b4" stroke="#102e36"/><path d="M-3.5 0h7M0-3.5v7" stroke="#153f40" stroke-width="1.9"/><text x="1" y="19" font-size="11" text-anchor="middle" fill="#e0eeec" style="paint-order:stroke;stroke:#29464c;stroke-width:2.5px">'+esc(f.place)+'</text>',f.name)).join('');
 const vehicles=data.fleet.filter(a=>Number.isFinite(a.lat)&&Number.isFinite(a.lon)).map(a=>marker(a,'adetail',
   isAircraft(a)?'<path d="M0 0l10-6" stroke="#a8d9f3"/><circle r="1.7" fill="#a8d9f3"/><g transform="translate(10,-6)"><circle r="7.7" fill="#213f51" stroke="#769bb3"/><path d="m-4 1 8-4-4 8-1-3z" fill="#a8d9f3"/></g>':
     '<circle r="8" fill="#213f51" stroke="#75dfcf"/><path d="M-5 0h10L3 3h-6zM-2 0v-3h4v3" fill="none" stroke="#75dfcf" stroke-width="1.2"/>',
   a.model+' · '+a.id)).join('');
 const ships=[...data.cases.filter(c=>c.id!==selected&&activeCase(c)),...(vessel?[vessel]:[])].map(c=>{
 const active=c.id===selected;return marker(operationalPosition(c),'pick', (active?'<circle r="17" fill="#ff9961" fill-opacity=".13" stroke="#ffab76" stroke-opacity=".48"/><circle r="10" fill="#ff9961" fill-opacity=".18"/>':'')+'<path class="core" d="m0-6 6 6-6 6-6-6Z" stroke="#3e352e" fill="#ffa36e"/>'+(active?'<g transform="translate(12,-26)"><rect width="'+(c.id.length*6.4+13)+'" height="18" rx="3" fill="#f3a16f"/><text x="6" y="12.6" fill="#39291e" font-size="10.5" font-weight="bold">'+esc(c.id)+'</text></g>':''),c.vessel)}).join('');
 return '<div class="mapbody"><svg class="chart" role="group" aria-label="Interactive Northern Sea Route map" viewBox="'+[px,py,w,h].join(' ')+'" preserveAspectRatio="xMidYMid meet"><defs><pattern id="waves" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#7796a7" opacity=".2"/></pattern></defs><rect x="-3000" y="-2000" width="6000" height="4000" fill="#112f3e"/><path d="'+coast+'" fill="#314d53" stroke="#739191" stroke-width=".9" stroke-linejoin="round"/><rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#waves)"/><g stroke="#7c9aa8" stroke-opacity=".18" stroke-dasharray="2 5">'+grid+'</g><path d="'+corridor+'" fill="none" stroke="#6ab9b2" stroke-width="1.8" stroke-dasharray="6 5"/>'+label(77,78.55,'KARA SEA')+label(131,77.2,'LAPTEV SEA')+label(160,74.5,'EAST SIBERIAN SEA')+label(102,67.6,'RUSSIA','land')+seaRoute+route+halo(group?.facility,'#6bf2c8')+halo(chosen?.a,'#a3d9ff')+facilities+vehicles+ships+'</svg>'+mapLabel+'<div class="mapcompass">N<div class="compass-tip"></div></div><div class="mapcontrols">'+btn(ic('plus',14),'zoomIn','',zoom>=5?'disabled aria-label="Zoom in"':'aria-label="Zoom in"')+btn(ic('minus',14),'zoomOut','',zoom<=1?'disabled aria-label="Zoom out"':'aria-label="Zoom out"')+btn(ic('locate',14),'resetmap','','aria-label="Reset map extent"')+'</div></div>';
}
function mapLegend(){
 const booked=cnow()&&acceptedRoute(cnow(),data);
 const transit=booked?.rendezvous?esc(booked.vessel.vessel)+' → '+esc(booked.rendezvous.vessel.id)+' by sea · ':'';
 return '<div class="legend"><span><i class="vkey"></i>Vessel case</span><span><b class="fkey">✚</b>Facility</span><span class="akey">'+ic('plane',12)+'Transport</span><span><i class="rkey"></i>Route corridor</span></div>'+
   (booked?'<div class="booked"><b>Accepted route</b> '+transit+esc(booked.aircraft.id)+' → '+esc(booked.rendezvous?.vessel.id??booked.vessel.vessel)+' → '+esc(booked.facility.name)+'</div>':'');
}
function mapPanel(){return '<section class="panel"><div class="section-head"><div>'+ic('map',18)+'<h2>Operational map</h2></div><div class="overview-actions">'+btn('Operational context','context','smallbtn')+btn(ic('expand',15),'expand','iconbtn','aria-label="Expand map"')+'</div>'+'</div>'+mapChart()+mapLegend()+'</section>'}
const canClearQueue=()=>data.cases.length>0||data.legacyRequests.length>0;
function listPanel(rows){
 const items=rows.map(({c})=>'<button class="case-row '+(c.id===selected?'chosen':'')+'" data-act="pick" '+attr('id',c.id)+
   ' aria-pressed="'+(c.id===selected)+'"><div><div class="qname">'+esc(c.vessel)+'</div><div class="qid">'+esc(c.id)+' · '+utc(c.time)+'</div></div>'+tag(c.level)+'</button>').join('');
 return '<section class="panel queue"><div class="section-head"><div>'+ic('list',18)+'<h2>Case queue</h2><span class="pillcount">'+rows.length+'</span></div>'+
   btn('Clear queue','prepare-clear','smallbtn danger',canClearQueue()?'':'disabled')+'</div>'+
   '<div class="queueScroll">'+(items||'<p class="empty">Import a case to start the queue.</p>')+'</div><div class="queuefoot">'+
   ic('chevs',14)+'Urgency, then fewest available facilities</div></section>';
}
function caseHistory(){
 const archived=data.cases.filter(c=>!activeCase(c)).sort((a,b)=>caseClosure(b).at.localeCompare(caseClosure(a).at));
 const rows=(cases,label)=>cases.map(c=>'<button class="case-row history-row" data-act="history-case" '+attr('id',c.id)+
   '><div><div class="qname">'+esc(c.vessel)+'</div><div class="qid">'+esc(c.id)+' · '+esc(dt(caseClosure(c).at))+'</div></div>'+tag('Closed',label)+'</button>').join('');
 const completed=rows(archived.filter(c=>caseClosure(c).reason==='completed'),'Handover complete');
 const cleared=rows(archived.filter(c=>caseClosure(c).reason==='cleared'),'Cleared');
 return '<section class="panel missionpanel" id="processed"><div class="section-head"><div><h2>Recently processed cases</h2></div></div>'+
   (completed||'<p class="empty">Cases appear here after hospital handover.</p>')+
   (cleared?'<details class="coord-context" data-keep-open="cleared"><summary>Cleared cases</summary>'+cleared+'</details>':'')+'</section>';
}
function planLocks(c){
 const holds=data.requests.filter(r=>r.caseId===c.id&&r.status==='Accepted');
 return {facility:holds.some(r=>r.kind==='facility'),transport:holds.some(r=>r.kind==='transport')};
}
function requestFor(kind,id,dest){return data.requests.find(r=>r.caseId===selected&&r.kind===kind&&r.resource===id&&r.destination===dest&&r.status!=='Released')}
function resourceRequest(kind,o){
 const item=kind==='facility'?o.f:o.a,r=requestFor(kind,item.id,o.f.id);
 if(r){
  const label=r.escalation?'Action required':r.decision==='CONDITIONAL'?'Conditional':r.currentApproval===false?'Reserved':r.status;
  const badge=tag(r.escalation||r.decision==='CONDITIONAL'?'Pending':r.status,label);
  return r.status==='Accepted'?'<span class="resource-actions">'+badge+
    btn('Withdraw','coord-prepare-withdraw','smallbtn danger',attr('id',r.id)+' '+attr('label',kind)+' '+attr('legacy',r.coordinated?'no':'yes')+
     ' aria-label="Withdraw '+kind+' acceptance"')+'</span>':badge;
 }
 return (kind==='facility'?o.available:o.transportAvailable)?'':tag('Unavailable');
}
function recommendedActions(c,view){
 if(!view.active)return '';
 const rejected=view.rows.find(r=>r.status==='REJECTED'),hard=view.plan.hard.find(f=>f.hard);
 if(hard?.code==='NO_CAPABLE_FACILITY')return '';
 const action=view.groups.find(g=>['ACTION REQUIRED','CONDITIONAL','STALE'].includes(g.status));
 if(!rejected&&!hard&&!action)return '';
 const p=c.mission.params;
 const fallback=plans(c,data.facilities,data.fleet,data.requests).find(o=>o.transportAvailable&&
   (rejected?.checkId==='PATIENT_ACCEPTANCE'?o.f.id!==p.facility:
    rejected?.checkId==='TRANSPORT_ACCEPTANCE'?o.a.id!==p.transport:o.f.id!==p.facility||o.a.id!==p.transport));
 const lock=planLocks(c);
 const alternative=(rejected||hard)&&fallback&&!lock.transport&&(!lock.facility||fallback.f.id===p.facility)?btn('Select '+esc(fallback.f.place)+' · '+esc(fallback.a.id),'plan-transport','smallbtn',
   attr('id',fallback.a.id)+' '+attr('dest',fallback.f.id)):'';
 return '<aside class="recommended" aria-label="Recommended Actions"><div><b>Recommended actions</b><p>'+
   esc(rejected?.reason||hard?.reason||action?.summary)+'</p></div><div class="recommended-actions">'+alternative+
   btn('Review mission parameters','mission-params','smallbtn')+'</div></aside>';
}
function resourceSelector({kind,item,caption,selected:chosen,blocked,destination}){
 const controlId='select-'+kind+'-'+item.id;
 const name=kind==='facility'?item.name:item.model;
 const label='Select '+name+(kind==='transport'?' '+item.id:'');
 const attributes=attr('id',item.id)+(destination?' '+attr('dest',destination):'')+
   ' id="'+esc(controlId)+'" aria-label="'+esc(label)+'" aria-pressed="'+chosen+'"'+blocked;
 return '<div class="resource-choice"><label class="resource-name" for="'+esc(controlId)+'"><strong>'+esc(name)+'</strong><small>'+esc(caption)+'</small></label>'+
   btn(chosen?ic('check',12)+'Selected':'Select','plan-'+kind,'smallbtn select-resource',attributes)+'</div>';
}
function responseTable(c,plan){
 const {groups,group,chosen,facilityId}=planView(c);
 const locks=planLocks(c),p=missionOf(c).params;
 if(!group)return '<aside class="recommended" aria-label="Receiving facility required"><div><b>No confirmed receiving facility</b>'+
   '<p>Record a TMAS assessment and obtain confirmation that a receiving site can provide the required care for this case.</p></div>'+
   '<div class="recommended-actions">'+btn('Record receiving referral','mission-referral','smallbtn')+'</div></aside>';
 const facilities=groups.map(g=>{
  const f=g.facility,count=g.aircraft.filter(o=>o.transportAvailable).length;
  const isSelected=f.id===facilityId;
  const locked=(locks.facility||locks.transport)&&f.id!==(p.facility||group.facility.id);
  const blocked=locked?' disabled title="Withdraw the accepted resource before choosing another facility"':'';
  const caption=[f.place,...(g.first.referral?[f.exerciseReferral?'Exercise referral hub':'Documented referral']:[]),count+' aircraft'].join(' · ');
  return '<div class="optionrow'+(isSelected?' selected':g===group?' shown':'')+'">'+
    resourceSelector({kind:'facility',item:f,caption,selected:isSelected,blocked})+
    resourceRequest('facility',g.first)+'</div>';
 }).join('');
 const release=new Date(plan.departure);
 const transports=group.aircraft.map(o=>{
  const isSelected=chosen?.a.id===o.a.id;
  const schedule=isSelected?plan.schedule:null;
  const arrival=schedule?new Date(schedule.arrival):new Date(+release+Math.ceil(o.eta)*60000);
  const duration=schedule?(+arrival-+release)/60000:o.eta;
  const etaLabel=utc(arrival)+(arrival.toISOString().slice(0,10)!==release.toISOString().slice(0,10)?' · '+arrival.toISOString().slice(5,10):'');
  const r=requestFor('transport',o.a.id,group.facility.id);
  const blocked=locks.transport&&o.a.id!==(p.transport||chosen?.a.id)?' disabled title="Withdraw the accepted transport before choosing another aircraft"':'';
  return '<tr class="'+(isSelected?'selected ':'')+(r?'response-'+r.status.toLowerCase():'')+'"><td><div class="cellline">'+
    resourceSelector({kind:'transport',item:o.a,caption:o.a.id+' · '+o.a.base,selected:isSelected,blocked,destination:group.facility.id})+
    resourceRequest('transport',o)+'</div></td><td class="mono">'+km(o.total)+'</td><td>'+
    btn(etaLabel+' '+ic('info',12),'routeinfo','quiet mono',attr('id',o.a.id)+' '+attr('dest',o.f.id))+
    '<div class="sm">'+minutesLabel(duration)+' after release</div></td></tr>';
 }).join('');
 const advice=rerouteAdvice(group);
 const warning=advice?'<div class="planwarn">'+esc(advice)+(group.first.available?
   '<div class="smallnote">'+btn(plan.rendezvous?'Review rendezvous':'Plan a rendezvous','mission-params','smallbtn')+'</div>':'')+'</div>':'';
 const rendezvous=plan.rendezvous;
 const timing=rendezvous&&rendezvous.seaMinutes!==null?
   'ETA includes '+minutesLabel(rendezvous.seaMinutes)+' of vessel travel at '+exerciseTransitKnots+' kn (exercise), '+rendezvous.transferMinutes+' min for transfer, and aircraft mobilisation and flight.':
   'Estimates include mobilisation, pickup and delivery.';
 return '<div class="planmatrix"><div class="faclist"><div class="matrixhead">Medical facility</div>'+facilities+'</div><div class="airlist"><div class="matrixhead">Aircraft for '+esc(group.facility.name)+'</div><div class="tablewrap"><table><thead><tr><th>Transport resource</th><th>Flight distance</th><th>Est. arrival</th></tr></thead><tbody>'+transports+'</tbody></table></div>'+warning+'</div></div>'+
   '<p class="planfoot">Assumed release at '+utc(release)+'. '+timing+'</p>';
}
function casePanel(row,now){
 const c=row.c,coordination=coordinationView(c,data,now);
 return timelinePanel(c)+'<section class="panel" id="plan"><div class="section-head case-title"><div class="section-title">'+ic('route')+
   '<h2>Response plan</h2><span class="id">'+esc(c.id)+'</span></div><div class="case-actions">'+tag(c.level)+
   btn('Clear case','prepare-clear-case','smallbtn danger',attr('id',c.id))+'</div></div><div class="case-info">'+
   [['Vessel',c.vessel],['Suspected diagnosis',c.diagnosis],['Required treatment',c.treatment]].map(([k,v])=>'<div><div class="upper">'+k+'</div><strong>'+esc(v)+'</strong></div>').join('')+
   btn('Case details '+ic('chevron',12),'caseinfo','quiet')+'</div>'+responseTable(c,coordination.plan)+recommendedActions(c,coordination)+
   '</section>'+clearancePanel(c,data,now);
}
function overview(now){
 const rows=queue(data),c=cnow();
 if(c){
 const route=acceptedRoute(c,data),signature=route?[c.id,route.aircraft.id,route.facility.id,route.rendezvous?.vessel.id].join('/'):'';
 if(signature&&signature!==routeSignature){frame([route.aircraft,route.vessel,route.pickup,route.facility]);focusPoint=null}
 routeSignature=signature;
 const g=planView(c).group,advice=rerouteAdvice(g),key=advice?c.id+'/'+g.facility.id:'';
 if(key&&key!==warningKey)queueMicrotask(()=>toast(advice));warningKey=key;
 }
 return heading('Operations overview','Northern Sea Route · Medical evacuation coordination',importButton())+shiftStrip()+stats()+'<div class="board">'+mapPanel()+listPanel(rows)+'</div>'+(rows.length?casePanel(rows.find(r=>r.c.id===selected)||rows[0],now):'')+caseHistory();
}
function catalogCard(o,isFacility){
 const busy=activeResource(isFacility?'facility':'transport',o.id);
 const status=busy?tag('Unavailable','Committed'):o.exercise?tag('Ready',isFacility?'Exercise slot':'Exercise ready'):tag('neutral','Unconfirmed');
 const inventory=isFacility?o.profile:o.type+' · '+o.operator;
 return '<article class="catalog"><div class="split"><div class="tile-icon '+(isFacility?'blue':'lav')+'">'+ic(isFacility?'hospital':'plane',20)+'</div>'+status+'</div><div><div class="upper">'+esc(o.id)+'</div><h2 style="margin:4px 0">'+esc(isFacility?o.name:o.model)+'</h2><span class="sm">'+ic('pin',12)+' '+esc(isFacility?o.place:o.base)+'</span></div><p>'+esc(inventory)+'</p><div class="split"><span class="sm">'+(isFacility?'Medical facility':o.quantity!=null?'Reported quantity: '+o.quantity:'Fleet record')+'</span>'+btn('View details '+ic('chevron',12),isFacility?'fdetail':'adetail','quiet',attr('id',o.id))+'</div></article>';

}
function directory(){const isF=catalog==='facilities';const rows=(isF?data.facilities:data.fleet).slice().sort((a,b)=>Number(!!b.exercise)-Number(!!a.exercise)||a.id.localeCompare(b.id)).filter(o=>JSON.stringify(o).toLowerCase().includes(query.toLowerCase()));
 return heading('Resource directory','Northern Sea Route workbook inventory · Exercise-ready resources appear first.')+'<div class="filterbar"><div class="tabs">'+['facilities','fleet'].map(k=>btn(k==='fleet'?'Transport ('+data.fleet.length+')':'Medical facilities ('+data.facilities.length+')','tabcat',k===catalog?'on':'',attr('key',k))).join('')+'</div><label class="findbox">'+ic('search',15)+'<input id="search" aria-label="Search resources" placeholder="Search resources" value="'+esc(query)+'"></label></div><div class="catalogs">'+(rows.map(o=>catalogCard(o,isF)).join('')||'<div class="empty">No matching resources.</div>')+'</div>'}
function recipient(r){return r.kind==='facility'?data.facilities.find(f=>f.id===r.resource)?.name:data.fleet.find(a=>a.id===r.resource)?.model+' · '+r.resource}
function requestsPage(){
 const missions=data.cases.filter(c=>c.mission?.coordination).map(c=>({c,view:coordinationView(c,data)}));
 const legacy=data.legacyRequests||[];
 const text=missions.map(({c,view})=>'<section class="panel requestcard"><div class="section-head"><div class="reqheading"><div class="tile-icon mint">'+ic('inbox')+
   '</div><div><div class="upper">'+esc(c.id)+' · Revision '+view.q.revision+'</div><h3>'+esc(c.vessel)+'</h3><p class="sm">'+esc(activeCase(c)?view.label:caseClosure(c).reason==='completed'?'Handover complete':'Cleared')+
   '</p></div></div><div class="actions">'+btn('Open case','coord-open','smallbtn',attr('id',c.id))+'</div></div></section>').join('');
 const older=legacy.length?'<details class="panel coord-context"><summary>Previous manual exercise records</summary>'+
   legacy.slice().sort((a,b)=>b.updated.localeCompare(a.updated)).map(r=>'<div class="logentry"><b>'+esc(r.caseId)+' · '+esc(recipient(r))+
   '</b><small>'+esc(r.status)+' · '+dt(r.updated)+'</small></div>').join('')+'</details>':'';
 return heading('Coordination activity','Case-level status and recorded exercise exchanges.')+
   (text||'<section class="panel empty"><h2>No coordination sessions yet</h2><p class="subtitle">Select a response plan and initiate coordination.</p></section>')+older;
}
function render(now=new Date().toISOString()){
 const opened=[...app.querySelectorAll('[data-keep-open][open]')].map(e=>e.dataset.keepOpen);
 const active=document.activeElement?.dataset;
 nav();app.innerHTML=page==='overview'?overview(now):page==='directory'?directory():requestsPage();
 for(const el of app.querySelectorAll('[data-keep-open]'))el.open=opened.includes(el.dataset.keepOpen);
 if(active?.act&&!modal.open){
  [...app.querySelectorAll('[data-act]')].find(e=>e.dataset.act===active.act&&e.dataset.id===active.id&&e.dataset.dest===active.dest)?.focus({preventScroll:true});
 }
 updateShiftClocks(document,new Date(now));
 if(dialogState?.type==='map'&&modal.open){modal.querySelector('.modalbody').innerHTML=mapChart()+mapLegend()+'<div id="formerr" role="alert" class="formerr err"></div>'}
 if(dialogState?.type==='coord-detail'&&modal.open){
  const chosen=data.cases.find(c=>c.id===dialogState.caseId),info=chosen&&coordinationDetails(chosen,data,dialogState.group);
  if(info){const body=modal.querySelector('.modalbody');if(body)body.innerHTML=info.html}
 }
}
function show(type,name,html,obj={}){
 dialogState={type,...obj};modal.classList.toggle('bigmap',type==='map');
 modal.innerHTML='<div class="modalhead"><h2>'+esc(name)+'</h2>'+btn(ic('x',16),'close','iconbtn','aria-label="Close dialog"')+'</div><div class="modalbody">'+html+'<div id="formerr" role="alert" class="formerr err"></div></div>';
 modal.setAttribute('aria-label',name);if(!modal.open)modal.showModal();
}
const close=()=>{modal.close();dialogState=null};
function planInfo(o){
 const rendezvous=o.rendezvous;
 const transfer=rendezvous?detail('Vessel → rendezvous',km(rendezvous.seaKm)+' · '+minutesLabel(rendezvous.seaMinutes))+
   detail('Rendezvous transfer',minutesLabel(rendezvous.transferMinutes)):'';
 const pickup=rendezvous?'rendezvous':'vessel';
 return transfer+detail('Base → '+pickup,km(o.pickup))+detail((rendezvous?'Rendezvous':'Vessel')+' → facility',km(o.leg))+
   detail('Base → facility directly',km(o.direct))+detail('Total flight / range',km(o.total)+' / '+km(o.a.range))+
   detail('Cruise speed',o.a.speed+' km/h')+detail('Mobilisation',o.a.launch+' min')+detail('Estimated facility arrival',minutesLabel(o.eta)+' after release');
}
function resourceDetail(kind,id){const isF=kind==='facility',o=(isF?data.facilities:data.fleet).find(r=>r.id===id);if(!o)return;
 const committed=activeResource(kind,id);
 const metric=(n,unit)=>n==null?'Unconfirmed':n.toLocaleString('en')+' '+unit;
 const known=detail('Workbook ID',o.id)+detail('Workbook status',o.inventoryStatus)
  +(isF?detail('Settlement',o.place)+detail('Reported capabilities',o.profile)+detail('Live admission / beds','Unconfirmed'):
    detail('Resource type',o.type)+detail('Operator',o.operator)+detail('Reported base',o.reportedBase)+detail('Reported quantity',o.quantity??'Unconfirmed')+detail('Reference range',metric(o.range,'km'))+detail('Cruise / economic speed',metric(o.speed,'km/h'))+detail('Maximum speed',metric(o.maxSpeed,'km/h')));
 const scenario=detail('Planning status',committed?'Committed':o.exercise?'Available in exercise':'Unconfirmed')+detail('Current coordinates',coords(o))+
 (isF?detail('Medical staff',o.staff.join(', ')||'Unconfirmed')+detail('Medicine and supplies',Object.entries(o.medicines).map(([n,q])=>n+' × '+q).join(', ')||'Unconfirmed')+o.services.map(s=>detail(s.diagnosis,s.treatment)).join(''):
 detail('Current staging point',o.exercise?o.base:'Unconfirmed')+detail('Payload',metric(o.payload,'kg'))+detail('Stretcher capable',o.stretcher==null?'Unconfirmed':o.stretcher?'Yes':'No')+detail('Mobilisation',metric(o.launch,'min')));
 const links=(o.urls||[]).filter(u=>u.startsWith('https://')).map((u,i)=>'<a class="demo-link" target="_blank" rel="noreferrer" href="'+esc(u)+'">Workbook source '+(i+1)+'</a>').join(' · ');
 show('resource',isF?o.name:o.model+' · '+o.id,known+'<div class="smallnote">'+links+'</div><h3 class="smallnote">Exercise planning inputs</h3>'+scenario+'<div class="notice">Workbook entries identify facilities and transport types. Scenario positions, on-duty staff, medicine stocks and readiness apply only to this exercise.</div>');

}
function caseDetails(){const c=cnow();show('case','Case details',detail('Mission',c.id)+detail('Vessel',c.vessel)+detail('Coordinates',coords(operationalPosition(c)))+detail('Reported',dt(c.time))+detail('Clinical urgency',c.level)+detail('Patient ID',c.patient)+detail('Suspected diagnosis',c.diagnosis)+detail('Required treatment',c.treatment)+detail('Stretcher required',c.stretcher?'Yes':'No')+detail('Required payload',c.payload+' kg'+(c.assumed?' (exercise default)':''))+['Heart rate (bpm)','Blood pressure (mmHg)','SpO₂ (%)','Consciousness'].map((k,i)=>c.vitals[i]?detail(k,c.vitals[i]):'').join(''))}
function contextView(c){
 const {plan,q}=coordinationView(c,data);
 const weather=plan.feeds.WEATHER,ice=plan.feeds.ICE;
 const entries=[
  ['Vessel position',coords(operationalPosition(c))],['Weather',weather?weather.payload.windSpeedMps+' m/s wind · '+weather.payload.visibilityM+' m visibility':'Awaiting current weather'],
  ['Ice concentration',ice?ice.payload.concentrationPercent+'%':'Awaiting current ice data'],
  ['Navigation warnings',plan.feeds.NAVIGATION_WARNING?(plan.feeds.NAVIGATION_WARNING.payload.warnings.map(x=>typeof x==='string'?x:x.code).join(', ')||'No warning entries reported'):'Awaiting route coverage'],
  ['Airspace restrictions',plan.feeds.AIRSPACE_RESTRICTIONS?(plan.feeds.AIRSPACE_RESTRICTIONS.payload.restrictions.map(x=>typeof x==='string'?x:x.code).join(', ')||'No restriction entries reported'):plan.air?'Awaiting route coverage':'No aviation leg'],
  ['Facility capacity feed',plan.feeds.MEDICAL_AVAILABILITY?String(plan.feeds.MEDICAL_AVAILABILITY.payload.availableICUBeds)+' ICU beds reported':'Awaiting resource update'],
  ['Transport feed',plan.feeds.TRANSPORT_AVAILABILITY?.payload.availability??'Awaiting resource update'],
 ];
 show('context','Operational context',entries.map(([key,value])=>detail(key,value)).join('')+
   '<p class="notice">'+(q?'Simulation data for this case. Operational acceptance appears in the clearance panel.':'Initiate coordination to load simulation feeds for this plan.')+'</p>');
}
function openImport(){
 show('import','Import a case','<label class="droparea" id="droparea">'+ic('upload',28)+'<b>Drop your case JSON here</b><span class="sm">or choose a file from your device · 128 KB max.</span><input id="filepick" type="file" accept=".json,application/json"></label><p class="smallnote">The mission ID, vessel position, patient needs and clinical urgency will be added to the case queue.</p><div class="actions"><a class="demo-link" href="'+sampleUrl+'" download="case.json">Download example JSON</a><a class="demo-link" href="'+exerciseUrl+'" download="C-048.json">Download C-048 JSON</a></div>');
}
async function importFile(file){
 if(!file)return;if(working)return;working=true;
 try{if(file.size>131072)throw Error('File exceeds the 128 KB limit.');let raw;try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{throw Error('Invalid JSON. Check the file syntax.')}
 const j=await post({action:'import',case:raw});selected=j.id;page='overview';zoom=1;center=[488,148];await refresh(true);close();toast(j.id+' registered and ranked.');
 }catch(e){showError(e)}finally{working=false}
}
function showError(e){const el=document.querySelector('#formerr');if(modal.open&&el)el.textContent=e.message;else toast(e.message)}
function redrawMap(){const map=modal.open&&dialogState?.type==='map'?modal:app;const el=map.querySelector('.mapbody');if(el)el.outerHTML=mapChart()}
function go(pageName){page=pageName;if(modal.open)close();render();window.scrollTo({top:0})}
async function act(b){
 const {act:k,id,dest,key}=b.dataset;
 if(k==='prepare-clear'){
  if(!canClearQueue())return;
  show('clear','Clear all cases','<p>Permanently delete all active and archived cases, including their requests and event history, and release their reservations. You can import the same JSON files again.</p><div class="actions">'+
    btn('Keep cases','close')+btn('Delete all cases','clear-queue','secondary danger')+'</div>');return
 }
 if(k==='prepare-clear-case'){
  const c=data.cases.find(record=>record.id===id);
  if(working||!c)return;
  show('clear-case','Clear case '+c.id,detail('Vessel',c.vessel)+
    '<p>Permanently delete this case, its requests and its event history, and release its reservations.</p><div class="actions">'+
    btn('Keep case','close')+btn('Delete case','clear-case','secondary danger')+'</div>',{caseId:c.id,registeredAt:c.registeredAt??null});return
 }
 if(k==='clear-queue'||k==='clear-case'){
  const singleCase=k==='clear-case';
  const dialog=dialogState;
  if(working||dialog?.type!==(singleCase?'clear-case':'clear'))return;
  working=true;
  try{
   const target=singleCase?{caseId:dialog.caseId,registeredAt:dialog.registeredAt}:{};
   const result=await post({action:k,permanent:true,...target});close();warningKey='';
   await refresh(true);toast(singleCase?dialog.caseId+' deleted.':result.count+' '+(result.count===1?'case':'cases')+' deleted.');
  }finally{working=false}return
 }
 if(k==='history-case'){
  const c=data.cases.find(c=>c.id===id);
  const result=c&&caseClosure(c);
  if(result)show('history',c.id+' · '+c.vessel,detail('Status',result.reason==='completed'?'Hospital handover complete':'Cleared from queue')+
   detail('Archived at',dt(result.at))+timelinePanel(c,true)+'<details class="coord-context"><summary>Case event journal</summary>'+journal(c,data)+'</details>'+
   '<div class="actions">'+btn('Clear case','prepare-clear-case','secondary danger',attr('id',c.id))+'</div>');
  return
 }
 if(k.startsWith('coord-')){
  if(k==='coord-open'){if(data.cases.some(c=>c.id===id&&!activeCase(c)))return act({dataset:{act:'history-case',id}});selected=id;routeSignature='';focusPoint=null;go('overview');app.querySelector('#clearance')?.scrollIntoView?.({block:'center'});return}
  const c=cnow();if(!c||working)return;
  if(k==='coord-detail'){
   const details=coordinationDetails(c,data,id);if(details)show('coord-detail',details.label,details.html,{group:id,caseId:c.id});return
  }
  if(k==='coord-prepare-withdraw'){
   show('withdraw','Withdraw '+(b.dataset.label||'approval'),'<p>This releases the selected approval and updates any dependent clearances.</p><div class="actions">'+
     btn('Keep approval','close')+btn('Withdraw','coord-withdraw','secondary danger')+'</div>',
     {target:id,legacy:b.dataset.legacy==='yes',caseId:c.id,version:c.editVersion??0});return
  }
  if(k==='coord-prepare-cancel'){
   show('coord-cancel','Cancel mission coordination','<p>Cancellation closes the active exercise requests and releases provisional reservations.</p><div class="actions">'+
     btn('Keep coordinating','close')+btn('Cancel coordination','coord-cancel','secondary danger')+'</div>');return
  }
  working=true;
  try{
   if(k==='coord-withdraw'){
    const d=dialogState;
    if(d?.type!=='withdraw'||d.caseId!==c.id)return;
    await post(d.legacy?{action:'release',id:d.target}:{action:'coordination',caseId:c.id,version:d.version,type:'withdraw',target:d.target});
   }else await post({action:'coordination',caseId:c.id,version:c.editVersion??0,type:k==='coord-cancel'?'cancel':'initiate'});
   if(modal.open)close();await refresh(true);
   toast(k==='coord-withdraw'?'Approval withdrawn.':k==='coord-cancel'?'Coordination cancelled.':'Eligible requests sent.');
  }finally{working=false}return
 }
 if(k.startsWith('mission-')){
  if(working)return;
  const c=cnow(),dialog=dialogState||{};
  if(!c)return;
  const now=new Date().toISOString();
  const target={caseId:c.id,registeredAt:c.registeredAt??null};
  const showForCase=(type,name,html,fields)=>show(type,name,html,{...fields,...target});
  const save=async fields=>{
   if(dialog.caseId!==target.caseId||dialog.registeredAt!==target.registeredAt)throw Error('This case changed. Reopen it and try again.');
   await post({...fields,...target,action:'mission',version:dialog.version??c.editVersion??0});
   close();await refresh(true);toast('Mission record updated.');
  };
  working=true;
  try{
   if(k==='mission-params')render(now);
   await missionAction(k.slice(8),id,{c,state:data,show:showForCase,save,toast,now});
  }finally{working=false}return
 }
 if(k==='plan-facility'||k==='plan-transport'){
  if(working)return;
  const c=cnow();if(!c)return;
  const isFacility=k==='plan-facility',view=planView(c),group=isFacility?view.groups.find(g=>g.facility.id===id):view.groups.find(g=>g.facility.id===dest);
  if(!group)return;
  const locks=planLocks(c), current=missionOf(c).params;
  if(group.facility.id!==current.facility&&(locks.facility||locks.transport)){
   toast('Withdraw the accepted resource before changing the destination.');return
  }
  if(!isFacility&&id!==current.transport&&locks.transport){
   toast('Withdraw the accepted transport before choosing another aircraft.');return
  }
  const aircraft=isFacility?null:group.aircraft.find(o=>o.a.id===id)?.a;
  if(!isFacility&&!aircraft)return;
  const target=aircraft||group.facility,p=missionOf(c).params;
  const patch={facility:group.facility.id,transport:isFacility?(p.facility===id?p.transport:''):id};
  if(aircraft){
   const airLegs=['Helicopter','Fixed-wing'];
   patch.legs=p.legs.some(l=>airLegs.includes(l))?p.legs.map(l=>airLegs.includes(l)?aircraft.type:l):[...p.legs,aircraft.type];
  }
  working=true;
  try{
   await post({action:'mission',caseId:c.id,version:c.editVersion??0,type:'params',patch});
   focusPoint={...target,name:isFacility?target.name:target.id+' · '+target.model,caseId:c.id};
   frame([target,operationalPosition(c)]);
   await refresh(true,false,{preserveScroll:true});
   const advice=rerouteAdvice(group);if(advice)toast(advice);
   app.querySelector('[data-act="plan-'+(isFacility?'facility':'transport')+'"][aria-pressed="true"]')?.focus({preventScroll:true});
  }finally{working=false}return
 }
 if(k==='close'){close();return}
 if(k==='import'){if(!data?.validation)openImport();return}
 if(k==='pick'){if(!data.cases.some(c=>c.id===id&&activeCase(c)))return;if(selected!==id){focusPoint=null;routeSignature='';zoom=1;center=[488,148]}selected=id;if(dialogState?.type==='map'&&modal.open)close();render();return}
 if(k==='expand'){show('map','Operational map',mapChart()+mapLegend());return}
 if(['zoomIn','zoomOut','resetmap'].includes(k)){
   if(k==='resetmap'){zoom=1;center=[488,148]}else{zoom=Math.max(1,Math.min(5,zoom*(k==='zoomIn'?1.6:.625)));center=zoom===1?[488,148]:center}redrawMap();return
 }
 if(k==='tabcat'){catalog=key;query='';render();return}
 if(k==='fdetail'||k==='adetail'){resourceDetail(k==='fdetail'?'facility':'transport',id);return}
 if(k==='context'){if(cnow())contextView(cnow());return}
 if(k==='caseinfo'){caseDetails();return}if(k==='routeinfo'){const o=plans(cnow(),data.facilities,data.fleet,data.requests).find(o=>o.f.id===dest&&o.a?.id===id);if(!o)return;show('route','Flight estimate',detail('Aircraft',o.a.model+' · '+o.a.id)+detail('Receiving facility',o.f.name)+planInfo(o)+'<div class="notice">Great-circle exercise estimate. Weather, fuel reserves, refuelling and handover time require separate planning.</div>');return}

}
document.addEventListener('click',e=>{const n=e.target.closest('[data-page]');if(n&&data)return go(n.dataset.page);const b=e.target.closest('[data-act]');if(b)act(b).catch(showError)});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('g.mapmarker')){e.preventDefault();act(e.target)}});
document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;const pos=e.target.selectionStart;render();const field=document.querySelector('#search');field.focus();field.setSelectionRange(pos,pos)}});
document.addEventListener('change',e=>{if(e.target.id==='filepick')importFile(e.target.files[0])});
document.addEventListener('dragover',e=>{if(!data?.validation&&e.dataTransfer.types.includes('Files')){e.preventDefault();document.body.classList.add('dragging');document.querySelector('#droparea')?.classList.add('hover')}});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget){document.body.classList.remove('dragging');document.querySelector('#droparea')?.classList.remove('hover')}});
document.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('dragging');if(!data||data.validation||!e.dataTransfer.files.length)return;openImport();if(e.dataTransfer.files.length>1){showError(Error('Import one case file at a time.'));return}importFile(e.dataTransfer.files[0])});
modal.addEventListener('close',()=>{if(!modal.open)dialogState=null});
nav();
async function boot(){try{coast=await loadCoast();await refresh(true);setInterval(()=>refresh(false,true).catch(()=>{}),650)}catch(e){app.innerHTML='<section class="panel empty"><p>Workspace unavailable. Check the connection and reload.</p><button id="retry">Retry</button></section>';document.querySelector('#retry').onclick=boot}}
boot();
