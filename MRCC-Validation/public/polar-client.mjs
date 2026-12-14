// Client for the embedded exercise copy. The lab owns the clock and external replies.
const [, , runId] = window.location.pathname.split('/');
const endpoint = '/api/runs/'+runId;
const panel = document.querySelector('#mission-updates');
const esc = value => String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
let panelSignature = '';
let shown = new Set();

async function json(path,input) {
  const response=await fetch(endpoint+path,input===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),
  });
  const data=await response.json();
  if (!response.ok) throw Error(data.error||'The exercise request failed.');
  return data;
}

function record(input) {void json('/actions',input).catch(()=>{});}
document.addEventListener('click',event=>{
  const page=event.target.closest('[data-page]')?.dataset.page;
  if (page) record({kind:'navigation',screen:'polar-'+page});
  if (event.target.closest('#exercise-comms')) window.parent.postMessage({exercise:runId,open:'communications'},location.origin);
});

function runtime(view) {
  if (view.config.scenario!=='R') return;
  const updates=view.inbox.filter(message=>
    ['disputed','crew-status','transfer','arrival','receipt'].includes(message.id));
  const shownUpdates=updates.slice(-2).reverse();
  const newSignature=JSON.stringify(shownUpdates);
  if (newSignature!==panelSignature) {
    panelSignature=newSignature;
    panel.hidden=false;
    document.title='Polar Dispatch · '+view.case.id;
    const transfer=updates.find(m=>m.id==='transfer')??updates.find(m=>m.id==='crew-status'&&m.holder===view.plan.aircraft);
    const disputed=updates.some(m=>m.id==='disputed');
    const status=updates.some(m=>m.id==='receipt')?'Hospital receipt reported':
      transfer?'Receiving crew confirmed transfer':disputed?'Receiving crew receipt pending':'Awaiting transfer reports';
    panel.innerHTML='<div class="lab-update-heading"><div><span class="lab-kicker">Active mission</span><h2>'+esc(status)+'</h2>'+
      '<p>'+esc(view.plan.ship)+' → '+esc(view.plan.aircraft)+' → '+esc(view.plan.facility)+'</p></div>'+
      '<button class="secondary smallbtn" id="exercise-comms" type="button">Open communications</button></div>'+
      (shownUpdates.length?'<div class="lab-update-feed">'+shownUpdates.map(m=>'<div><b>'+esc(m.subject)+'</b><small>'+
      esc(m.sender)+' · '+esc(m.occurredAt.slice(11,19))+' UTC'+(m.reference?' · '+esc(m.reference):'')+
      '</small><p>'+esc(m.body)+'</p></div>').join('')+'</div>':'');
  }
  if (window.frameElement && window.frameElement.getClientRects().length && !document.hidden) {
    const ids=shownUpdates.filter(m=>!shown.has(m.id)).map(m=>m.id);
    if (ids.length) {
      for (const id of ids) shown.add(id);
      record({kind:'presented',screen:'polar-overview',ids});
    }
  }
}

export async function readState() {
  const {exerciseView,...state}=await json('/polar');
  runtime(exerciseView);
  return {...state,validation:{scenario:exerciseView.config.scenario}};
}
export async function submitAction(input) {
  if (input.action==='coordination' && input.type==='tick') return {ok:true};
  return json('/polar',input);
}
export const loadCoast=async()=>(await fetch('./maps/coast.json')).json();
export const sampleUrl='./case.json';
export const exerciseUrl='./c-048.json';
