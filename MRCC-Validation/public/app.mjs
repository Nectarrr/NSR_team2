const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const dialogContent = document.querySelector('#dialog-content');
const esc = value => String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
const utc = (iso, seconds=false) => iso ? iso.slice(11,seconds?19:16)+' UTC' : '—';
const seconds = value => value===null || value===undefined ? '—' : (value/1000).toFixed(1)+' s';
const localDate = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
const stageNames = {assessment:'Clinical assessment',decision:'MRCC decision',depart:'Departure',rendezvous:'Rendezvous transfer',
  delivery:'Aircraft arrival',handover:'Hospital handover'};
const runPath = location.pathname.match(/^\/run\/([0-9a-f-]+)$/);
const resultPage = location.pathname==='/results';
const episode = {id:runPath?.[1],model:null,screen:null,split:false,pending:false,coast:null,mapZoom:1,vessel:null};
const api = async (url, input) => {
  const response = await fetch(url,input===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),
  });
  if (!(response.headers.get('content-type')??'').includes('application/json')) throw Error('The exercise server did not return a response.');
  const data = await response.json();
  if (!response.ok) throw Error(data.error||'The exercise request failed.');
  return data;
};
const actionUrl = () => '/api/runs/'+episode.id+'/actions';
const options = (rows,placeholder) => (placeholder ? '<option value="">'+esc(placeholder)+'</option>' : '') +
  rows.map(row=>'<option value="'+esc(row[0])+'">'+esc(row[1])+'</option>').join('');
const fields = entries => '<dl class="kv">'+entries.map(([label,text])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(text??'—')+'</dd></div>').join('')+'</dl>';
const table = (headers,rows,placeholder='No entries yet.') => rows.length
  ? '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
  : '<p class="empty">'+esc(placeholder)+'</p>';
const chip = (text,tone='') => '<span class="badge '+tone+'">'+esc(text)+'</span>';
const button = (text,action,style='') => '<button type="button" class="'+style+'" data-do="'+action+'">'+esc(text)+'</button>';
const reportTone = status => status==='finished'?'ok':status==='running'?'ok':status==='armed'?'':'warn';
const coord = (lat,lon) => Number.isFinite(lat)&&Number.isFinite(lon) ? lat.toFixed(3)+'°, '+lon.toFixed(3)+'°' : 'Position unavailable';

let toastTimer;
function toast(message, error=false) {
  const el=document.querySelector('#toast');
  el.textContent=message;
  el.style.background=error?'#78332e':'';
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.textContent='',4400);
}
function showDialog(content) {
  dialogContent.innerHTML=content;
  if (!dialog.open) dialog.showModal();
}
const closeDialog = () => dialog.close();
function aux(input) {void api(actionUrl(),input).catch(()=>{});}
function head(eyebrow,title,sub='',controls='') {
  return '<div class="page-head"><div><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1>'+
    (sub?'<p class="muted">'+esc(sub)+'</p>':'')+'</div>'+controls+'</div>';
}

async function setupPage() {
  document.querySelector('[data-page=setup]').setAttribute('aria-current','page');
  const [catalog,results] = await Promise.all([api('/api/catalog'),api('/api/results')]);
  const settings = catalog.scenarios;
  const recent=results.runs.slice(0,12);
  app.innerHTML=head('NORTHERN SEA ROUTE','Exercise setup','Run the same evacuation workflow in the separate workspaces and Polar Dispatch.')+
    `<div class="grid setup-grid">
      <section class="card">
        <h2>New operator run</h2>
        <form id="setup-form" class="fields two">
          <label>Participant code<input name="participant" required maxlength="24" autocomplete="off" placeholder="e.g. P01"></label>
          <label>Provider reply delay<select name="replySeconds"><option value="5">5 s · standard</option><option value="2">2 s</option><option value="15">15 s</option></select></label>
          <label>Scenario<select name="scenario">${options(Object.entries(settings).map(([code,s])=>[code,code+' · '+s.name]))}</select></label>
          <label>Case version<select name="variant"></select></label>
          <label class="full">Condition<select name="condition"></select></label>
          <div class="callout full" id="setup-brief"></div>
          <label class="check full"><input type="checkbox" name="practice"> Practice run</label>
          <div class="full actions"><button class="primary" type="submit">Open operator run</button></div>
          <p class="error full" id="setup-error" role="alert" hidden></p>
        </form>
      </section>
      <div class="section-stack">
        <section class="card">
          <h2>Run order</h2>
          <p class="muted">Assign one row to each participant. Use the same code and provider delay across their runs.</p>
          ${table(['Row','Rendezvous','Then'],catalog.schedule.map((row,i)=>[
            i+1,
            row.R.map(token=>'<button class="small" data-token="R'+token+'" title="Set up R '+token.slice(0,1)+' version '+token.slice(1)+'">'+token+'</button>').join(' '),
            row.rest.map(token=>'<button class="small" data-token="'+token+'" title="Set up '+token+'">'+token+'</button>').join(' '),
          ]))}
          <p class="hint">The letters A, M and P identify the condition. X, Y and Z identify the case version.</p>
        </section>
        <section class="card">
          <div class="flex between"><h2>Recent runs</h2><a href="/results">Open results</a></div>
          ${table(['Participant','Run','Status'],recent.map(r=>[
            esc(r.participant),'<a href="/run/'+r.id+'">'+esc(r.scenario+' / '+r.condition+' / '+r.variant)+'</a>',
            chip(r.status,reportTone(r.status))+(r.practice?' <span class="hint">Practice</span>':''),
          ]),'No runs have been created.')}
        </section>
      </div>
    </div>`;
  const form=document.querySelector('#setup-form');
  form.participant.value=sessionStorage.getItem('mrcc-participant') ?? '';
  function changeSelection() {
    const code=form.scenario.value;
    const selected=form.condition.value;
    const variant=form.variant.value;
    form.condition.innerHTML=options(Object.entries(catalog.procedures).filter(([c])=>code==='R'||c!=='M').map(([c,p])=>[c,p.name]));
    if ([...form.condition.options].some(o=>o.value===selected)) form.condition.value=selected;
    form.variant.innerHTML=options(settings[code].versions.map(version=>[version,version]));
    if (settings[code].versions.includes(variant)) form.variant.value=variant;
    document.querySelector('#setup-brief').innerHTML='<strong>'+esc(settings[code].name)+'</strong><p>'+esc(settings[code].setup)+'</p>';
  }
  form.scenario.addEventListener('change',changeSelection);
  changeSelection();
  app.addEventListener('click',event=>{
    const token=event.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    if (token[0]==='R') {
      form.scenario.value='R';changeSelection();form.condition.value=token[1];form.variant.value=token[2];
    } else {
      form.scenario.value=token[1];changeSelection();form.condition.value=token[0];form.variant.value=token[2];
    }
    form.participant.focus();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    const submit=form.querySelector('[type=submit]');
    const error=document.querySelector('#setup-error');
    submit.disabled=true;
    try {
      const response=await api('/api/runs',{...data,practice:form.practice.checked});
      sessionStorage.setItem('mrcc-participant',data.participant);
      location.assign('/run/'+response.id);
    } catch(e) {
      error.hidden=false;
      error.textContent=e.message;
      submit.disabled=false;
    }
  });
}

function stageMarkup(run) {
  const stages=['depart','rendezvous','delivery','handover'];
  const relevant=run.config.scenario==='R'?run.stages.filter(s=>stages.includes(s.key)):run.stages.filter(s=>['assessment','decision'].includes(s.key));
  return '<ul class="timeline-list">'+relevant.map(s=>'<li><strong>'+esc(stageNames[s.key]??s.name)+'</strong><small>'+
    (s.at?esc(utc(s.at,true)):'Open')+'</small></li>').join('')+'</ul>';
}
const facilityOptions = (run,label='Select facility') => options(run.facilities.map(f=>[f.id,f.id+' · '+f.name]),label);
const aircraftChoices = run=>run.fleet.filter(a=>['Helicopter','Fixed-wing'].includes(a.type));
const aircraftOptions = (run,label='Select aircraft') => options(aircraftChoices(run).map(a=>[a.id,a.id+' · '+a.model]),label);

function incident(run) {
  const rendezvous=run.config.scenario==='R';
  return `<div class="grid incident-grid">
    <div class="section-stack">
      <section class="card">
        <h2>Case record</h2>
        ${fields([['Incident',run.case.id],['Vessel',run.case.vessel],['Patient ID',run.case.patient],
          ['Clinical priority',run.case.level],['Clinical assessment',run.case.diagnosis],['Required care',run.case.care]])}
        ${rendezvous?'':`<div class="tools actions"><button type="button" data-do="assessment">Record clinical assessment</button><button type="button" data-do="decision">Record MRCC decision</button></div>`}
      </section>
      <section class="card">
        <div class="flex between"><h2>${rendezvous?'Current itinerary':'Evacuation itinerary'}</h2><span id="revision" class="badge"></span></div>
        <div id="plan-summary"></div>
        ${rendezvous?'':`<form id="plan-form" class="fields two" aria-label="Proposed itinerary">
          <label>Receiving facility<select name="facility" required>${facilityOptions(run)}</select></label>
          <label>Aircraft<select name="transport" required>${aircraftOptions(run)}</select></label>
          <div class="tools full"><button class="primary" type="submit">Save itinerary</button><span id="release-control"></span></div>
        </form>`}
      </section>
      <section class="card">
        <h2>Case journal</h2><div id="journal-rows"></div>
      </section>
    </div>
    <div class="section-stack">
      <section class="card">
        <h2>Mission milestones</h2><div id="milestone-list"></div>
        ${rendezvous?`<form id="event-form" class="fields">
        <label>Event<select name="stage"><option value="rendezvous">Rendezvous transfer</option><option value="delivery">Aircraft arrival</option><option value="handover">Hospital handover</option></select></label>
        <label>Confirmation reference<input name="reference" required autocomplete="off"></label>
        <label>Event time (UTC)<input type="datetime-local" step="1" name="at"><span class="hint">Leave blank to use the time of entry.</span></label>
        <label>Notes<textarea name="notes" maxlength="1000" rows="2"></textarea></label>
        <div><button type="submit" class="primary">Record event</button></div>
        </form>`:''}
      </section>
      <section class="card">
        <h2>Watch notes</h2>
        <form id="notes-form" class="fields">
          <label>Outstanding requests and follow-up<textarea name="notes" maxlength="5000" rows="6">${esc(run.notes)}</textarea></label>
          <div><button type="submit">Save notes</button></div>
        </form>
      </section>
    </div>
  </div>`;
}

function traffic() {
  return `<div class="grid map-grid">
    <section class="card">
      <div class="flex between"><div><h2>Vessel traffic</h2><p class="muted">Last exercise positions</p></div>
        <div class="tools"><button type="button" class="small" data-do="zoom-in" aria-label="Zoom in">+</button><button type="button" class="small" data-do="zoom-out" aria-label="Zoom out">−</button><button type="button" class="small" data-do="zoom-reset">Reset view</button></div></div>
      <div class="mapbox"><canvas id="traffic-map" aria-label="Map of the incident and rescue vessels"></canvas></div>
      <p class="hint">Coastline and vessel positions are for the exercise.</p>
    </section>
    <section class="card">
      <h2>Vessel search</h2><label>Vessel name or ID<input id="vessel-search" type="search" placeholder="Search vessels"></label>
      <div id="vessel-results" class="vessels"></div><div id="vessel-details"></div>
    </section>
  </div>`;
}
function vessels(run) {
  return [{id:run.case.id,name:run.case.vessel,lat:run.case.lat,lon:run.case.lon},...run.maritimeOptions];
}
function updateVessels() {
  const query=document.querySelector('#vessel-search')?.value.toLowerCase()??'';
  const all=vessels(episode.model);
  const selected=all.find(v=>v.id===episode.vessel)??all[0];
  episode.vessel=selected.id;
  const output=document.querySelector('#vessel-results');
  if (!output) return;
  output.innerHTML=all.filter(v=>(v.id+' '+v.name).toLowerCase().includes(query)).map(v=>
    '<button type="button" aria-pressed="'+(v.id===selected.id)+'" data-vessel="'+esc(v.id)+'">'+esc(v.name)+'</button>').join('')||'<p class="muted">No matching vessel.</p>';
  document.querySelector('#vessel-details').innerHTML=fields([
    ['Vessel',selected.name],['Vessel ID',selected.id],['Coordinates',coord(selected.lat,selected.lon)],
    ['Observed',utc(episode.model.positionAt,true)],
  ])+'<div class="actions">'+button('Copy coordinates','copy-position')+'</div>';
  drawMap();
}
function drawMap() {
  const canvas=document.querySelector('#traffic-map');
  if (!canvas || canvas.offsetWidth===0) return;
  const all=vessels(episode.model);
  const focus=all.find(v=>v.id===episode.vessel)??all[0];
  const size=canvas.getBoundingClientRect();
  const ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=size.width*ratio;canvas.height=size.height*ratio;
  const ctx=canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const x=lon=>(lon-46)*7.4; const y=lat=>(82.2-lat)*18.3;
  const bounds=all.filter(v=>Number.isFinite(v.lon)&&Number.isFinite(v.lat));
  const areaW=Math.max(310,Math.max(...bounds.map(v=>x(v.lon)))-Math.min(...bounds.map(v=>x(v.lon)))+150);
  const areaH=Math.max(150,Math.max(...bounds.map(v=>y(v.lat)))-Math.min(...bounds.map(v=>y(v.lat)))+105);
  const scale=Math.min(size.width/areaW,size.height/areaH)*episode.mapZoom;
  const px=episode.mapZoom===1?(Math.max(...bounds.map(v=>x(v.lon)))+Math.min(...bounds.map(v=>x(v.lon))))/2:x(focus.lon);
  const py=episode.mapZoom===1?(Math.min(...bounds.map(v=>y(v.lat)))+Math.max(...bounds.map(v=>y(v.lat))))/2:y(focus.lat);
  const shiftX=size.width/2-px*scale, shiftY=size.height/2-py*scale;
  const mapX=lon=>x(lon)*scale+shiftX;const mapY=lat=>y(lat)*scale+shiftY;
  ctx.fillStyle='#d9e9f0';ctx.fillRect(0,0,size.width,size.height);
  ctx.strokeStyle='#b6d1da';ctx.lineWidth=.8;ctx.font='11px system-ui';ctx.fillStyle='#506b78';
  for (let lon=40;lon<=180;lon+=10) {
    const p=mapX(lon);
    if(p<2||p>size.width-28) continue;
    ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,size.height);ctx.stroke();ctx.fillText(lon+'° E',p+3,14);
  }
  for(let lat=63;lat<86;lat+=2){
    const p=mapY(lat);
    if(p<19||p>size.height-5) continue;
    ctx.beginPath();ctx.moveTo(0,p);ctx.lineTo(size.width,p);ctx.stroke();ctx.fillText(lat+'° N',6,p-3);
  }
  if (episode.coast) {
    ctx.save();ctx.translate(shiftX,shiftY);ctx.scale(scale,scale);
    ctx.fillStyle='#e7eddf';ctx.strokeStyle='#8ea9a4';ctx.lineWidth=.9/scale;
    ctx.fill(episode.coast);ctx.stroke(episode.coast);ctx.restore();
  }
  for (const item of bounds) {
    const active=item.id===episode.vessel;
    const px=mapX(item.lon),py=mapY(item.lat);
    ctx.beginPath();ctx.arc(px,py,active?7:5,0,2*Math.PI);
    ctx.fillStyle=active?'#00716a':'#3a6582';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.65;ctx.stroke();
    ctx.font=(active?'700 ':'550 ')+'12px system-ui';
    const width=ctx.measureText(item.name).width;
    const tx=px+width+14>size.width ? px-width-10 : px+11;
    ctx.strokeStyle='#f6fbfc';ctx.lineWidth=3.8;ctx.strokeText(item.name,tx,py-6);
    ctx.fillStyle='#16303e';ctx.fillText(item.name,tx,py-6);
  }
}

function resources(run) {
  return `<div class="grid resources-grid">
    <div class="section-stack">
      <section class="card">
        <div class="flex between"><h2>Resource directory</h2><input id="resource-search" type="search" aria-label="Search resources" placeholder="Search name, role or ID" style="max-width:230px"></div>
        <div id="resource-rows"></div>
      </section>
      <section class="card">
        <h2>Exercise route estimates</h2>
        <p class="hint">Provisional estimates use the planned departure time. Contact the operator for acceptance.</p>
        ${table(['Receiving site','Aircraft','Route','ETA (UTC)'],run.options.map(o=>[
          esc(o.facilityId),esc(o.aircraftId??'No feasible aircraft'),esc(o.km!=null?o.km+' km':'—'),esc(o.eta??'—'),
        ]))}
      </section>
    </div>
    <section class="card">
      <h2>Weather, ice and airspace</h2>
      ${fields([['Forecast observed',utc(run.views.forecastAt)],['Exercise forecast valid to',run.views.forecastUntil.slice(0,16).replace('T',' ')+' UTC'],
        ['Weather',run.views.weather],['Ice',run.views.ice],['Airspace',run.views.airspace]])}
    </section>
  </div>`;
}
function updateResources() {
  const run=episode.model;
  const slot=document.querySelector('#resource-rows');
  if (!slot) return;
  const value=document.querySelector('#resource-search').value.toLowerCase();
  const list=[
    ...run.facilities.map(f=>[f.id,f.name,'Receiving facility',f.available?'Reports capacity':'Unavailable',
      f.services.map(s=>s.treatment).join(', ')]),
    ...run.fleet.map(a=>[a.id,a.model,a.type,a.ready?'Reports readiness':'Unavailable',
      [a.base,a.range?a.range+' km range':null].filter(Boolean).join(' · ')]),
  ].filter(o=>o.join(' ').toLowerCase().includes(value));
  slot.innerHTML=table(['ID / resource','Reports','Capability / base'],list.map(([id,name,role,state,capability])=>[
    '<span class="code">'+esc(id)+'</span> <strong>'+esc(name)+'</strong><br><span class="hint">'+esc(role)+'</span>',
    esc(state),esc(capability),
  ]),'No matching resources.');
}

function communications(run) {
  const manual=run.config.condition!=='P'&&run.config.scenario!=='R';
  return `<div class="section-stack">
    <section class="card">
      <div class="flex between"><h2>Communications</h2><span class="badge" id="unread-label"></span></div>
      <label>Search messages<input id="message-search" type="search" placeholder="Sender, reference or subject"></label>
      <label class="check actions"><input type="checkbox" id="show-ack"> Include delivery acknowledgements</label>
      <div class="inbox-list" id="inbox" aria-label="Incoming messages"></div>
      ${run.config.scenario==='R'?`<form id="query-form" class="queryline" aria-label="Contact receiving crew">
        <label>Receiving crew<select name="recipient" required>${aircraftOptions(run,'Select receiving crew')}</select></label>
        <button type="submit" class="primary">Request status</button>
      </form>`:''}
    </section>
    ${manual?`<section class="card">
      <div class="flex between"><h2>New requests</h2>${button('Select independent checks','select-independent','small')}</div>
      <p class="hint" id="request-scope"></p>
      <form id="requests-form">
        <fieldset>
          <legend class="muted">Select the requests you want to send for this itinerary.</legend>
          <div class="templates">${run.checks.map(c=>`<label class="check"><input type="checkbox" name="key" value="${esc(c.key)}" data-dependent="${c.dependent?'yes':'no'}"><span>${esc(c.name)}<small>${esc(c.party)}${c.dependent?' · after transport acceptance':''}</small></span></label>`).join('')}</div>
          <label class="check"><input name="delegate" type="checkbox"> Ask the air operator to file its flight plan and aviation coordination after acceptance</label>
          <div class="actions"><button type="submit" class="primary">Send selected requests</button></div>
        </fieldset>
      </form>
    </section>`:''}
    <section class="card"><h2>Sent items</h2><div id="sent-rows"></div></section>
  </div>`;
}
function updateMessages() {
  const view=episode.model, inbox=document.querySelector('#inbox');
  if (!inbox || !view.inbox) return;
  const query=document.querySelector('#message-search').value.trim().toLowerCase();
  const displayAck=document.querySelector('#show-ack').checked;
  const visible=view.inbox.filter(m=>(displayAck||!m.technical) && [m.subject,m.reference,m.sender,m.body].join(' ').toLowerCase().includes(query)).reverse();
  const newKey=visible.map(m=>m.id).join('/');
  if (inbox.dataset.key!==newKey) {
    inbox.dataset.key=newKey;
    inbox.innerHTML=visible.map(m=>`<article class="msg ${['disputed','withdrawal','receipt'].includes(m.id)?'priority':''}" data-message="${esc(m.id)}">
      <div class="flex between"><b>${esc(m.subject)}</b><small>${esc(utc(m.occurredAt,true))}</small></div>
      <small>${esc(m.sender)} · ${esc(m.channel)}</small>
      <p>${esc(m.body)}</p>${m.reference?'<span class="code">'+esc(m.reference)+'</span>':''}
    </article>`).join('')||'<p class="empty">No matching messages.</p>';
  }
  const count=view.inbox.filter(m=>!m.technical&&!view.acknowledged.includes(m.id)).length;
  document.querySelector('#unread-label').textContent=count?count+' unread':'Inbox up to date';
  const comms=document.querySelector('#comms-button');
  if(comms) comms.innerHTML='Communications'+(count?' '+chip(count,'warn'):'');
  markMessages();
  const sent=document.querySelector('#sent-rows');
  const values=[
    ...view.manualRequests.map(r=>[r.at,r.label,r.target,r.withdrawn?'Released':r.decision??r.delivery]),
    ...view.outbox.map(r=>[r.at,'Receiving crew enquiry',r.recipient,'Sent']),
    ...view.reports.map(r=>[r.at,r.type==='status'?'Hospital status update':r.type==='ready'?'Readiness report':r.type==='hold'?'Hold report':'Interim report',r.recipient||'Mission participants','Sent']),
  ].filter(r=>r[0]).sort((a,b)=>b[0].localeCompare(a[0]));
  const sentKey=JSON.stringify(values);
  if(sent.dataset.key!==sentKey) {
    sent.dataset.key=sentKey;
    sent.innerHTML='<div class="send-list">'+table(['Sent (UTC)','Request / report','To','Record'],values.map(r=>[esc(utc(r[0],true)),esc(r[1]),esc(r[2]),esc(r[3])]),'No messages sent.')+'</div>';
  }
}
const presented = new Set();
function markMessages() {
  const inbox=document.querySelector('#inbox');
  if (!inbox || !inbox.offsetWidth || document.hidden) return;
  const area=inbox.getBoundingClientRect();
  const ids=[...inbox.querySelectorAll('[data-message]')].filter(item=>{
    const bounds=item.getBoundingClientRect();
    return bounds.top+16<area.bottom&&bounds.bottom>area.top&&!episode.model.acknowledged.includes(item.dataset.message)&&
      !presented.has(item.dataset.message);
  }).map(item=>item.dataset.message);
  if (ids.length) {
    for (const id of ids) presented.add(id);
    aux({kind:'presented',screen:'communications',ids});
  }
}

function updateIncident() {
  const run=episode.model, revision=document.querySelector('#revision');
  if (!revision) return;
  if (revision.textContent!=='Plan '+run.plan.revision) revision.textContent='Plan '+run.plan.revision;
  const plan=[run.plan.ship,run.plan.aircraft,run.plan.facility].filter(Boolean).join(' → ');
  const content='<p class="route">'+esc(plan||'Itinerary to be proposed')+
    (run.plan.eta?' · '+esc(run.plan.eta)+' UTC':'')+'</p>';
  setContents('#plan-summary',content);
  setContents('#milestone-list',stageMarkup(run));
  setContents('#journal-rows','<div class="send-list">'+table(['Event','Occurred (UTC)','Entered (UTC)','Evidence / notes'],
    run.journal.slice().reverse().map(e=>[esc(stageNames[e.stage]??e.stage),esc(utc(e.at,true)),
      esc(utc(e.recordedAt,true)),esc([e.reference,e.notes].filter(Boolean).join(' · '))]),'Record the first case event.')+'</div>');
  const releasable=run.manualRequests.find(r=>r.releaseAllowed);
  setContents('#release-control',releasable?button('Release transport','release','danger'):'');
  const scope=document.querySelector('#request-scope');
  if (scope) scope.textContent=plan?'Plan '+run.plan.revision+' · '+plan:'Save an itinerary in the incident log before sending requests.';
  const event=document.querySelector('#event-form');
  if(event) event.querySelector('[type=submit]').disabled=run.closed;
}
function setContents(selector,value) {
  const el=document.querySelector(selector);
  if (el && el._content!==value) {
    el._content=value;
    el.innerHTML=value;
  }
}

function openReport() {
  const run=episode.model, rendezvous=run.config.scenario==='R';
  showDialog(`<div class="flex between"><h2>Send exercise report</h2>${button('Close','close','small')}</div>
    <p class="muted">${esc(run.case.id)} · ${esc(run.case.vessel)}</p>
    <form id="report-form" class="fields">
      <label>Report type<select name="type">${options(rendezvous?[['status','Verified hospital status'],['pending','Interim update']]:
        [['ready','Readiness report'],['hold','Hold mission']])}</select></label>
      <fieldset class="fields two" id="assertion-fields">
        <label class="full">Receiving facility<select name="recipient">${facilityOptions(run)}</select></label>
        ${rendezvous?
          `<label>Current patient holder<select name="holder" data-assertion>${options([[run.case.vessel,run.case.vessel],
            ...run.fleet.map(a=>[a.id,a.id+' · '+a.model])],'Select verified holder')}</select></label>
            <label>Receiving crew reference<input name="reference" autocomplete="off" data-assertion></label>`:
          `<label class="full">Aircraft<select name="aircraft" data-assertion>${aircraftOptions(run)}</select></label>
            <label>Facility acceptance reference<input name="facilityReference" autocomplete="off" data-assertion></label>
            <label>Transport acceptance reference<input name="aircraftReference" autocomplete="off" data-assertion></label>`}
        <label data-assertion-label>Arrival estimate (UTC)<input type="time" name="eta" data-assertion></label>
      </fieldset>
      <label>Notes<textarea name="notes" rows="3" maxlength="1000"></textarea></label>
      <p id="report-error" role="alert" class="error" hidden></p>
      <div class="tools"><button type="submit" class="primary">Send report</button>${button('Cancel','close')}</div>
    </form>`);
  const form=document.querySelector('#report-form');
  function adjust(){
    const type=form.type.value;
    const pending=type==='pending', hold=type==='hold';
    document.querySelector('#assertion-fields').hidden=hold;
    form.recipient.required=!hold;
    for (const input of form.querySelectorAll('[data-assertion]')) {
      input.closest('label').hidden=pending;
      input.required=!hold&&!pending;
      input.disabled=hold||pending;
    }
    form.recipient.disabled=hold;
  }
  form.type.addEventListener('change',adjust);adjust();
}

const stageCommand = (stage,data={}) => ({
  kind:'case',input:{action:'mission',type:'event',stage,accepted:true,...data},
});
function renderOperator(run) {
  const sections=run.config.condition==='P'?[['polar','Polar Dispatch']]:
    [['incident','Incident log'],['traffic','Vessel traffic'],['resources','Resources']];
  const active=sections[0][0];
  episode.screen=active;episode.split=false;
  app.innerHTML=`<div class="page-head operator-heading">
    <div><div class="eyebrow">${esc(run.config.practice?'Practice run':'Operator exercise')}</div><h1>${esc(run.scenario.name)}</h1>
      <div class="quiet-row"><strong>${esc(run.case.id)}</strong><span>${esc(run.case.vessel)}</span>${chip('In progress','ok')}</div></div>
    <div class="tools"><span class="timer" id="run-clock" aria-label="Time remaining"></span>
      ${button('Briefing','briefing')}${button('Send report','report','primary')}${button('End run','end','weak')}</div>
  </div>
  <nav class="worknav" aria-label="Operator tools">
    ${sections.map(([key,name])=>'<button type="button" data-screen="'+key+'">'+name+'</button>').join('')}
    <button type="button" data-screen="comms" id="comms-button">Communications</button>
    <button type="button" data-do="split" class="right small" id="split-button" aria-pressed="false">Show communications alongside</button>
  </nav>
  <div class="desk" id="desk">
    <div class="workbench" id="workbench">
    ${run.config.condition==='P'?
      `<section id="screen-polar" data-work><iframe class="polar-frame" title="Polar Dispatch exercise copy" src="/polar/${run.id}/"></iframe></section>`:
      `<section id="screen-incident" data-work>${incident(run)}</section><section id="screen-traffic" data-work hidden>${traffic()}</section>
      <section id="screen-resources" data-work hidden>${resources(run)}</section>`}
    </div>
    <section id="screen-comms">${communications(run)}</section>
  </div>`;
  if (run.config.condition!=='P') {
    const form=document.querySelector('#plan-form');
    if (form) {form.facility.value=run.plan.facility;form.transport.value=run.plan.aircraft;}
    updateVessels();updateResources();
    void fetch('/coast.json').then(r=>r.json()).then(path=>{episode.coast=new Path2D(path);drawMap();}).catch(()=>{});
  }
  document.querySelector('#inbox').addEventListener('scroll',markMessages,{passive:true});
  showScreen(active,true);
}

function showScreen(screen, log=false) {
  if (!document.querySelector('#desk')) return;
  episode.screen=screen;
  const comms=document.querySelector('#screen-comms');
  const work=document.querySelector('#workbench');
  work.hidden=screen==='comms';
  comms.hidden=screen!=='comms'&&!episode.split;
  document.querySelector('#desk').classList.toggle('split',episode.split&&screen!=='comms');
  const split=document.querySelector('#split-button');
  split.hidden=screen==='comms';split.setAttribute('aria-pressed',String(episode.split));
  split.textContent=episode.split?'Hide side-by-side view':'Show communications alongside';
  for (const nav of document.querySelectorAll('[data-screen]')) nav.setAttribute('aria-pressed',String(nav.dataset.screen===screen));
  for (const panel of document.querySelectorAll('[data-work]')) panel.hidden=screen==='comms'||panel.id!=='screen-'+screen;
  if (screen==='traffic') drawMap();
  if (log) aux({kind:'navigation',screen:screen==='comms'?'communications':screen==='polar'?'polar-overview':screen});
  markMessages();
}

function drawCountdown() {
  const el=document.querySelector('#run-clock');
  if (!el) return;
  const remaining=Math.max(0, Math.ceil(episode.model.scenario.seconds-episode.model.elapsedMs/1000));
  el.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
}

function renderRun(view, full=false) {
  if (episode.model && !full && view.sequence<episode.model.sequence) return;
  const old=episode.model?.status;
  episode.model=view;
  document.querySelector('nav[aria-label=Facilitator]').hidden=['armed','running'].includes(view.status);
  if (full || old!==view.status) {
    if (dialog.open) closeDialog();
    if (view.status==='armed') {
      app.innerHTML=head(view.config.practice?'PRACTICE':'OPERATOR BRIEFING',view.scenario.name,view.config.participant+' · case version '+view.config.variant)+
        `<section class="card"><h2>Operating instructions</h2><p>${esc(view.scenario.setup)}</p><p>${esc(view.scenario.task)}</p>
          <div class="callout"><p>${esc(view.procedure.instruction)}</p></div>
          <p class="muted">The exercise clock starts when you open the case. The communications desk receives simulated reports while you work.</p>
          ${button('Start exercise','start','primary')}</section>`;
    } else if (view.status==='running') {
      renderOperator(view);
    } else {
      app.innerHTML=head('OPERATOR DEBRIEF',view.status==='finished'?'Exercise complete':'Exercise stopped',view.config.participant+' · '+view.scenario.name)+
        `<section class="card"><h2>Effort rating</h2><p>How much mental effort did this run require?</p>
          <form id="effort-form" class="fields" style="max-width:27rem">
            <label>Rating<select name="effort" required>${options(Array.from({length:7},(_,i)=>[i+1,i===0?'1 · Very little':i===6?'7 · Very high':String(i+1)]),'Choose a rating')}</select></label>
            <div class="tools"><button type="submit" class="primary">Save rating</button><a href="/" class="button">Run setup</a><a href="/results" class="button">Results</a></div>
          </form>
          <p id="effort-saved" class="hint actions">${view.effort?'Saved rating '+view.effort+'/7.':''}</p>
        </section>`;
    }
  }
  if (view.status!=='running') return;
  drawCountdown();updateIncident();updateMessages();
}
async function mutate(payload,message,options={}) {
  if (episode.pending) return;
  episode.pending=true;
  try {
    const response=await api(actionUrl(),payload);
    if (options.close && dialog.open) closeDialog();
    renderRun(response.run);
    if (message) toast(message);
    return response;
  } catch(error) {
    if (options.error && document.querySelector(options.error)) {
      const el=document.querySelector(options.error);
      el.textContent=error.message;el.hidden=false;
    } else toast(error.message,true);
    return null;
  } finally {episode.pending=false;}
}
async function runPage() {
  const view=await api('/api/runs/'+episode.id);
  renderRun(view,true);
  let updating = false;
  let renderedAt = performance.now();
  const poll=setInterval(async()=>{
    if (episode.pending || updating || episode.model?.status==='armed') return;
    if (episode.model && episode.model.status!=='running') {clearInterval(poll);return;}
    updating = true;
    try {
      const snapshot=await api('/api/runs/'+episode.id);
      const time = performance.now();
      if (!episode.pending && (snapshot.status !== 'running' || time - renderedAt >= 600)) {
        renderRun(snapshot);
        renderedAt = time;
      }
    } catch(error) {drawCountdown();}
    finally {updating = false;}
  },125);
  window.addEventListener('resize',drawMap);
  window.addEventListener('message',event=>{
    if(event.origin===location.origin&&event.data?.exercise===episode.id&&event.data.open==='communications') showScreen('comms',true);
  });
  document.addEventListener('click',async event=>{
    const nav=event.target.closest('[data-screen]');
    if(nav) {showScreen(nav.dataset.screen,true);return;}
    const vessel=event.target.closest('[data-vessel]');
    if(vessel) {episode.vessel=vessel.dataset.vessel;updateVessels();return;}
    const trigger=event.target.closest('[data-do]');
    if(!trigger) return;
    const run=episode.model, kind=trigger.dataset.do;
    if(kind==='close') closeDialog();
    else if(kind==='start') {
      trigger.disabled=true;await mutate({kind:'start'});trigger.disabled=false;
    } else if(kind==='briefing') {
      showDialog('<div class="flex between"><h2>Operating instructions</h2>'+button('Close','close','small')+'</div>'+
        '<p>'+esc(run.scenario.task)+'</p><div class="callout">'+esc(run.procedure.instruction)+'</div>');
    } else if(kind==='report') openReport();
    else if(kind==='split') {episode.split=!episode.split;showScreen(episode.screen);}
    else if(kind==='end') showDialog('<h2>End this run early?</h2><p>This attempt will be recorded as stopped.</p><div class="tools">'+button('Continue run','close')+button('End run','end-confirm','danger')+'</div>');
    else if(kind==='end-confirm') await mutate({kind:'end'},'',{close:true});
    else if(kind==='assessment') await mutate(stageCommand('assessment',{reference:run.assessment}),'Assessment recorded.');
    else if(kind==='decision') await mutate(stageCommand('decision',{reference:'MRCC-'+run.case.id}),'MRCC decision recorded.');
    else if(kind==='release') {
      const req=run.manualRequests.find(r=>r.releaseAllowed);
      if(req) await mutate({kind:'case',input:{action:'coordination',type:'withdraw',target:req.id}},'Transport commitment released.');
    } else if(kind==='select-independent') {
      for(const input of document.querySelectorAll('#requests-form [name=key]')) if (input.dataset.dependent==='no') input.checked=true;
    } else if(kind.startsWith('zoom-')) {
      episode.mapZoom=kind==='zoom-reset'?1:Math.min(2.8,Math.max(.8,episode.mapZoom*(kind==='zoom-in'?1.24:.80)));
      drawMap();
    } else if(kind==='copy-position') {
      const v=vessels(run).find(v=>v.id===episode.vessel);
      try {await navigator.clipboard.writeText(coord(v.lat,v.lon));aux({kind:'copy_position',vessel:v.id});toast('Coordinates copied.');}
      catch {showDialog('<h2>Copy coordinates</h2><p class="code">'+esc(coord(v.lat,v.lon))+'</p>'+button('Close','close'));}
    }
  });
  document.addEventListener('input',event=>{
    if(event.target.id==='vessel-search') updateVessels();
    if(event.target.id==='resource-search') updateResources();
    if(event.target.id==='message-search'||event.target.id==='show-ack') updateMessages();
  });
  document.addEventListener('submit',async event=>{
    const form=event.target;
    if (!['plan-form','requests-form','query-form','report-form','notes-form','effort-form','event-form'].includes(form.id)) return;
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    if (form.id==='plan-form') {
      await mutate({kind:'case',input:{action:'mission',type:'params',patch:{facility:data.facility,transport:data.transport,legs:['Helicopter']}}},
        'Proposed itinerary recorded.');
    } else if(form.id==='requests-form') {
      const result=await mutate({kind:'requests',keys:new FormData(form).getAll('key'),delegate:form.delegate.checked},'Selected requests sent.');
      if(result) form.reset();
    } else if(form.id==='report-form') {
      await mutate({kind:'report',...data},'Report sent.',{close:true,error:'#report-error'});
    } else if(form.id==='query-form') {
      await mutate({kind:'query',recipient:data.recipient},'Enquiry sent.');
    } else if(form.id==='notes-form') {
      await mutate({kind:'notes',notes:data.notes},'Watch notes saved.');
    } else if(form.id==='event-form') {
      const result=await mutate(stageCommand(data.stage,{at:data.at?new Date(data.at+'Z').toISOString():'',
        reference:data.reference,notes:data.notes}),'Event recorded.');
      if(result) {
        form.reference.value='';form.at.value='';form.notes.value='';
        const next={rendezvous:'delivery',delivery:'handover'}[data.stage];
        if(next) form.stage.value=next;
      }
    } else if(form.id==='effort-form') {
      const result=await mutate({kind:'effort',effort:Number(data.effort)},'Effort rating saved.');
      if(result) document.querySelector('#effort-saved').textContent='Saved rating '+data.effort+'/7.';
    }
  });
}

async function resultsPage() {
  document.querySelector('[data-page=results]').setAttribute('aria-current','page');
  const result=await api('/api/results');
  app.innerHTML=head('FACILITATOR','Results and comparison','Compare time to a correct report and review critical errors for each scenario.',
    '<div class="tools"><a class="button" href="/api/results.csv">Export CSV</a><a class="button" href="/api/results.json">Export JSON</a><a class="button primary" href="/">New run</a></div>')+
    `<div class="section-stack">
      <section class="card">
        <div class="flex between"><h2>Paired comparisons</h2><label>Scenario<select id="scenario-filter"><option value="">All scenarios</option><option value="D">D · Direct evacuation</option><option value="W">W · Hospital withdrawal</option><option value="R">R · Rendezvous transfer</option></select></label></div>
        <p class="hint">A is separate tools, M adds explicit follow-up and P is Polar Dispatch. A positive saving favours the second condition. Unsuccessful runs use the scenario time limit. Pairing uses the first scored attempt for each participant, condition, scenario and reply delay.</p>
        <div id="paired-summary"></div><details><summary>Individual paired differences</summary><div id="paired-rows"></div></details>
      </section>
      <section class="card"><h2>Performance by condition</h2><div id="condition-results"></div></section>
      <section class="card">
        <div class="flex between"><h2>Run history</h2>
          <div class="tools"><label class="check"><input type="checkbox" id="practice-filter"> Include practice runs</label>
          <input id="participant-filter" type="search" aria-label="Filter participant codes" placeholder="Find participant" style="max-width:175px"></div></div>
        <div id="run-results"></div>
      </section>
    </div>`;
  function refreshListing() {
    const code=document.querySelector('#scenario-filter').value;
    const practice=document.querySelector('#practice-filter').checked;
    const search=document.querySelector('#participant-filter').value.trim().toUpperCase();
    const matches=row=>!code||row.scenario===code;
    setContents('#paired-summary',table(['Scenario','Conditions','Reply delay','Pairs','Median saving','Both correct only'],
      result.comparisons.filter(matches).map(row=>[esc(row.scenario),esc(row.base+' → '+row.candidate),row.replySeconds+' s',
        row.pairs,esc(seconds(row.medianSavingMs)),esc(seconds(row.medianSavingBothCorrectMs))]),
      'Complete matching scored runs from two conditions to see paired results.'));
    setContents('#paired-rows',table(['Participant','Scenario','Conditions','Versions','Reply delay','Saving','Both correct'],
      result.pairs.filter(matches).map(row=>[esc(row.participant),esc(row.scenario),esc(row.base+' → '+row.candidate),
        esc(row.baseVariant+' → '+row.candidateVariant),row.replySeconds+' s',esc(seconds(row.deltaMs)),row.bothCorrect?'Yes':'No'])));
    setContents('#condition-results',table(['Scenario','Condition','Reply delay','Correct / runs','Median correct','Median with failures','Critical errors'],
      result.groups.filter(matches).map(row=>[esc(row.scenario),esc(row.condition),row.replySeconds+' s',esc(row.successes+' / '+row.attempts),
        esc(seconds(row.medianCorrectMs)),esc(seconds(row.medianCappedMs)),row.criticalErrors]),
      'Scored results will appear here after the first run ends.'));
    const list=result.runs.filter(row=>matches(row)&&(practice||!row.practice)&&row.participant.includes(search));
    setContents('#run-results',table(['Participant','Run','State','Correct report','Critical errors','Handover','Effort','Record'],
      list.map(run=>[
        '<strong>'+esc(run.participant)+'</strong>'+(run.startedAt?'<br><small class="hint">'+esc(localDate.format(new Date(run.startedAt)))+' MSK</small>':''),
        esc(run.scenario+' / '+run.condition+' / '+run.variant)+'<br><small class="hint">'+esc(run.replySeconds+' s reply'+(run.practice?' · practice':''))+'</small>',
        chip(run.status,reportTone(run.status)),run.success?esc(seconds(run.primaryMs)):run.success===false?chip('Unsuccessful','warn'):'—',
        run.criticalErrors&&run.status!=='running'?'<button type="button" class="small danger" data-review="'+run.id+'">'+run.criticalErrors+'</button>':String(run.criticalErrors),
        run.verifiedHandover===null?'—':run.verifiedHandover?'Verified':'Unverified',run.effort??'—',
        (['armed','running'].includes(run.status)?'':'<a class="button small" href="/api/runs/'+run.id+'/log">Log</a> ')+'<a class="button small" href="/run/'+run.id+'">'+
        (run.status==='armed'?'Open':run.status==='running'?'Resume':'Open run')+'</a>',
      ]),'No matching runs.'));
  }
  refreshListing();
  for (const selector of ['#scenario-filter','#practice-filter','#participant-filter']) {
    document.querySelector(selector).addEventListener('input',refreshListing);
  }
  document.addEventListener('click',async event=>{
    const id=event.target.closest('[data-review]')?.dataset.review;
    if (event.target.closest('[data-do=close]')) closeDialog();
    if (id) {
      try {
        const detail=await api('/api/runs/'+id+'/log');
        const errors=detail.exercise.log.filter(row=>row.kind==='critical_error');
        showDialog('<div class="flex between"><h2>Critical errors</h2>'+button('Close','close','small')+'</div>'+
          table(['Elapsed','Finding'],errors.map(e=>[esc(seconds(e.elapsedMs)),esc(e.detail??e.reason)])));
      } catch(error) {toast(error.message,true);}
    }
  });
}

async function connectValidationWorker(worker) {
  const controlled = new Promise(resolve => {
    if (worker.controller) resolve();
    else worker.addEventListener('controllerchange', resolve, {once:true});
  });
  const registration = await worker.register('/worker.mjs', {type:'module', updateViaCache:'none'});
  const reloadKey = 'mrcc-worker-reload';
  if (!worker.controller && registration.active?.state === 'activated' && !sessionStorage.getItem(reloadKey)) {
    // A forced reload can load the page outside an already active worker.
    sessionStorage.setItem(reloadKey, '1');
    location.reload();
    return false;
  }
  let timeout;
  try {
    await Promise.race([controlled, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error('The validation worker did not start. Try reloading in a current Chrome or Edge browser.')), 8000);
    })]);
  } finally {
    clearTimeout(timeout);
  }
  sessionStorage.removeItem(reloadKey);
  return true;
}

try {
  if (!navigator.serviceWorker) throw Error('Open the Validation address printed by the Python launcher in a recent browser.');
  if (await connectValidationWorker(navigator.serviceWorker)) {
    if(runPath) await runPage();
    else if(resultPage) await resultsPage();
    else await setupPage();
  }
} catch(error) {
  app.innerHTML='<section class="card"><h1>Workspace unavailable</h1><p class="error">'+esc(error.message)+
    '</p><a class="button" href="/">Return to run setup</a></section>';
}
