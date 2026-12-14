// Exercise the exact embedded client and its event controller without a network listener.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {caseSeed,facilitySeed,fleetSeed,parseCase,plans} from '../lib/dispatch.mjs';
import {c048Example} from '../lib/exercises.mjs';
import {responseDelay} from '../lib/coordination-adapters.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {dispatchAPI} from '../server/api.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
function portableHarness(cases=caseSeed){
 let saved={facilities:facilitySeed,fleet:fleetSeed,cases,requests:[]};
 let scrollCalls=0,redrawShift=0;
 const viewport={
  scrollX:0,scrollY:700,
  scrollTo({left=this.scrollX,top=this.scrollY}){
   this.scrollX=left;
   this.scrollY=top;
   scrollCalls++;
  }
 };
 const mapBody={
  getBoundingClientRect:()=>({bottom:-1}),
  scrollIntoView(){scrollCalls++}
 };
 const nodes=new Map();
 const node=id=>{
  if(!nodes.has(id)){
   let html='';
   nodes.set(id,{id,textContent:'',dataset:{},open:false,
    get innerHTML(){return html},
    set innerHTML(value){
     html=value;
     if(id==='#app'&&redrawShift){viewport.scrollY+=redrawShift;redrawShift=0}
    },
    classList:{toggle(){},add(){},remove(){}},setAttribute(){},removeAttribute(){},addEventListener(){},focus(){},
    close(){this.open=false},showModal(){this.open=true},
    querySelector(selector){return id==='#app'&&selector==='.mapbody'?mapBody:null},querySelectorAll(){return []}});
  }
  return nodes.get(id);
 };
 const document={querySelector:node,querySelectorAll:()=>[],addEventListener(){}};
 const db={transaction(){
   const tx={abort(){queueMicrotask(()=>tx.onabort())},objectStore(){return {
    get(){const get={};queueMicrotask(()=>{get.result=structuredClone(saved);get.onsuccess();queueMicrotask(()=>tx.oncomplete())});return get},
    put(value){saved=structuredClone(value)}
   }}};
   return tx;
 }};
 const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}};
 let wallClock=Date.parse('2026-12-03T10:05:00Z');
 class TestDate extends Date {
  constructor(...args){super(...(args.length?args:[wallClock]));}
  static now(){return wallClock}
 }
 let outbound=0;
 let fields={};
 const formData=()=>Object.entries(fields);
 const context=vm.createContext({structuredClone,console,URL,crypto,Intl,Date:TestDate,Blob,TextEncoder,indexedDB,document,FormData:class {constructor(){return formData()}},window:viewport,fetch(){outbound++;throw Error('Offline test attempted network access.')},queueMicrotask,clearTimeout(){},setTimeout(){},setInterval(){}});
 const source=read('Polar-Dispatch.html').match(/<script type="module">([\s\S]*?)<\/script>/)[1];
 new vm.Script(source,{filename:'Polar-Dispatch.html'}).runInContext(context);
 const run=code=>vm.runInContext(code,context);
 const click=(act,values={})=>run('act({dataset:'+JSON.stringify({act,...values})+'})');
 return {node,read:()=>saved,outbound:()=>outbound,scrollCalls:()=>scrollCalls,viewport,shiftOnRedraw:offset=>{redrawShift=offset},
  advance:ms=>{wallClock+=ms;return run('refresh(false,true)')},click,
  importCase:json=>run('importFile({size:'+Buffer.byteLength(json)+',text:async()=>'+JSON.stringify(json)+'})'),
  post:input=>run('submitAction('+JSON.stringify(input)+')'),
  submitForm:(action,values)=>{fields=values;return click(action)},clock:()=>new TestDate().toISOString()};
}
test('generated dashboard coordinates cases offline and can delete and reimport them',async()=>{
 const h=portableHarness();await new Promise(resolve=>setImmediate(resolve));
 const app=h.node('#app'),modal=h.node('#modal');
 const html=read('Polar-Dispatch.html');
 assert.match(html,/<title>MRCC Ultimate Service<\/title>/);
 assert.doesNotMatch(html,/Load C-048 exercise|Exercise workspace|C-048 simulation\. Surgery/);
 assert.match(app.innerHTML,/Compliance &amp; operational clearance/);assert.match(app.innerHTML,/data-zone="4"/);
 assert.ok(app.innerHTML.indexOf('<h2>Operation timeline</h2>')<app.innerHTML.indexOf('<h2>Response plan</h2>'));
 assert.match(app.innerHTML,/class="primary" data-act="mission-event"[^>]*>Record event/);
 await h.click('pick',{id:'NSR-023'});
 assert.match(app.innerHTML,/data-act="plan-facility" data-id="MED-013"[^>]*aria-pressed="false"[^>]*>Select<\/button>/);
 await h.click('plan-facility',{id:'MED-013'});
 assert.equal(h.scrollCalls(),0,'Selecting a facility keeps the viewport in place');
 assert.match(app.innerHTML,/<div class="optionrow selected">[\s\S]*?data-act="plan-facility" data-id="MED-013"[^>]*aria-pressed="true"/);
 assert.match(app.innerHTML,/Aircraft for Bulun Central District Hospital/);
 assert.match(app.innerHTML,/data-act="plan-transport" data-id="POL-01"/);assert.match(app.innerHTML,/data-act="plan-transport" data-id="POL-02"/);
 const positionBeforeSelection=h.viewport.scrollY;
 h.shiftOnRedraw(32.5);
 await h.click('plan-transport',{dest:'MED-013',id:'POL-02'});assert.match(app.innerHTML,/mapfocus[^<]*>[\s\S]*?POL-02 · Mi-8MTV/);
 assert.equal(h.viewport.scrollY,positionBeforeSelection,'Selecting an aircraft keeps the viewport in place during redraw');
 assert.match(app.innerHTML,/<tr class="selected [^"]*">[\s\S]*?data-act="plan-transport" data-id="POL-02"[^>]*aria-pressed="true"/);
 await h.advance(61000);
 await h.click('mission-params');
 assert.match(modal.innerHTML,/<dt>Incident vessel<\/dt><dd>MV Polar Star<\/dd>/);
 assert.match(modal.innerHTML,/<dt>Receiving facility<\/dt><dd>Bulun Central District Hospital<\/dd>/);
 assert.match(modal.innerHTML,/<dt>Aircraft<\/dt><dd>Mi-8MTV · POL-02<\/dd>/);
 assert.match(modal.innerHTML,/<dt>Estimated flight time<\/dt><dd>(?:\d+h \d+m|\d+ min)<\/dd>/);
 const eta=modal.innerHTML.match(/<dt>ETA at facility<\/dt><dd>\d{4}-\d{2}-\d{2} (\d{2}:\d{2}) UTC<\/dd>/);
 assert.ok(eta);assert.ok(app.innerHTML.includes(eta[1]+' UTC'));
 await h.click('close');
 await h.click('plan-facility',{id:'MED-010'});assert.match(h.node('#toast').textContent,/vessel route change/);
 await h.click('import');
 assert.match(modal.innerHTML,/download="C-048.json"/);
 const fixture=read('public/c-048.json');
 assert.deepEqual(JSON.parse(fixture),c048Example);
 await h.importCase(fixture);
 assert.match(app.innerHTML,/C-048/);
 await h.click('mission-params');
 assert.deepEqual([...modal.innerHTML.matchAll(/<(?:select|textarea) name="([^"]+)"/g)].map(m=>m[1]),['rendezvousVessel','operatorNote']);
 await h.submitForm('mission-saveparams',{rendezvousVessel:'SAR-01',operatorNote:'Call the vessel master.'});
 const exercise=()=>h.read().cases.find(c=>c.id==='C-048');
 assert.equal(exercise().mission.params.rendezvousVessel,'SAR-01');
 assert.equal(exercise().mission.params.operatorNote,'Call the vessel master.');
 await h.click('mission-params');
 await h.submitForm('mission-saveparams',{rendezvousVessel:'',operatorNote:'Call the vessel master.'});
 const panel=()=>app.innerHTML.slice(app.innerHTML.indexOf('id="clearance"'));
 assert.equal((panel().match(/class="coord-row"/g)||[]).length,5);
 assert.doesNotMatch(panel(),/Maritime Coordination|Approve|Record response|type="checkbox"|class="meter"/);
 await h.click('coord-initiate');
 assert.match(panel(),/Awaiting confirmation/);assert.doesNotMatch(app.innerHTML,/<polyline class="confirmed-route"/);
 await h.advance(responseDelay-250);
 assert.match(app.innerHTML,/>Pending<\/span>/);assert.doesNotMatch(app.innerHTML,/<polyline class="confirmed-route"/);
 await h.advance(250);
 assert.match(app.innerHTML,/<polyline class="confirmed-route" points="[^"]+ [^"]+ [^"]+"/);
 assert.match(app.innerHTML,/aria-label="Withdraw facility acceptance"/);
 assert.match(app.innerHTML,/aria-label="Withdraw transport acceptance"/);
 await h.advance(responseDelay);
 assert.match(panel(),/Ready for authorized execution/);
 await h.click('coord-detail',{id:'AVIATION'});
 assert.match(modal.innerHTML,/ATS participant via responsible operator/);
 assert.match(modal.innerHTML,/Evidence EXERCISE/);
 assert.match(modal.innerHTML,/aria-label="Withdraw Aviation coordination"/);
 await h.click('coord-prepare-withdraw',{id:'AVIATION',label:'Aviation'});
 assert.match(modal.innerHTML,/Withdraw Aviation/);
 await h.click('coord-withdraw');
 assert.match(panel(),/Resume coordination/);assert.doesNotMatch(panel(),/Ready for authorized execution/);
 assert.match(app.innerHTML,/<polyline class="confirmed-route"/);
 await h.click('coord-initiate');
 await h.advance(responseDelay);
 assert.match(panel(),/Ready for authorized execution/);
 for(const stage of ['depart','delivery','handover']){
  await h.click('mission-event');
  assert.doesNotMatch(modal.innerHTML,/Event \/ authority reference|name="reference"/);
  assert.match(modal.innerHTML,/Notes \(optional\)<textarea name="notes"[^>]*><\/textarea>/);
  assert.doesNotMatch(modal.innerHTML,/<textarea[^>]* required/);
  const notes=stage==='depart'?'Pickup complete <deck>\nCrew confirmed.':'';
  await h.submitForm('mission-saveevent',{stage,at:h.clock(),result:'yes',actor:'Exercise coordinator',notes});
 }
 assert.equal(exercise().closed.reason,'completed');
 assert.equal(exercise().mission.events.find(e=>e.stage==='depart').notes,'Pickup complete <deck>\nCrew confirmed.');
 assert.equal(exercise().mission.events.find(e=>e.stage==='handover').notes,undefined);
 assert.equal(exercise().mission.coordination.claims.length,0);
 assert.doesNotMatch(app.innerHTML,/data-act="pick" data-id="C-048"/);
 assert.match(app.innerHTML,/Recently processed cases[\s\S]*data-act="history-case" data-id="C-048"/);
 await h.click('history-case',{id:'C-048'});
 assert.match(modal.innerHTML,/step done"><b>Hospital handover/);
 assert.match(modal.innerHTML,/<p class="event-notes">Pickup complete &lt;deck&gt;\nCrew confirmed\.<\/p>/);
 assert.match(modal.innerHTML,/data-act="prepare-clear-case" data-id="C-048">Clear case/);
 assert.doesNotMatch(modal.innerHTML,/data-act="mission-event"/);
 await h.click('close');

 const exampleFile=read('public/case.json');
 const example=parseCase(JSON.parse(exampleFile));
 await h.importCase(exampleFile);
 const option=plans(example,facilitySeed,fleetSeed,[]).find(o=>o.transportAvailable);
 const request=await h.post({action:'request',kind:'transport',caseId:example.id,resource:option.a.id,destination:option.f.id});
 await h.post({action:'reply',id:request.id,status:'Accepted'});
 await h.click('prepare-clear-case',{id:example.id});
 assert.ok(modal.innerHTML.includes('Clear case '+example.id));
 await h.click('clear-case');
 assert.deepEqual(h.read().cases.map(c=>c.id),[...caseSeed.map(c=>c.id),'C-048']);
 assert.deepEqual(h.read().requests,[]);
 await h.importCase(exampleFile);
 assert.ok(h.read().cases.some(c=>c.id===example.id));
 await h.click('prepare-clear');
 assert.match(modal.innerHTML,/Permanently delete all active and archived cases/);
 await h.click('close');
 assert.equal(h.read().cases.length,caseSeed.length+2);
 await h.click('prepare-clear');
 await h.click('clear-queue');
 assert.deepEqual(h.read().cases,[]);
 assert.deepEqual(h.read().requests,[]);
 assert.deepEqual(h.read().facilities,facilitySeed);
 assert.deepEqual(h.read().fleet,fleetSeed);
 assert.doesNotMatch(app.innerHTML,/data-act="(?:pick|history-case)"/);
 await h.importCase(fixture);
 await h.importCase(exampleFile);
 assert.deepEqual(h.read().cases.map(c=>c.id),['C-048',example.id]);
 assert.equal(exercise().mission.coordination,undefined);
 assert.deepEqual(h.read().requests,[]);
 assert.equal(h.outbound(),0);
});
test('one archived case can be cleared before deleting the rest of the queue',async()=>{
 const [record,keep]=caseSeed;
 const h=portableHarness([
  {...record,closed:{reason:'cleared',at:record.time}},
  {...keep,closed:{reason:'completed',at:keep.time}}
 ]);
 await new Promise(resolve=>setImmediate(resolve));
 await h.click('history-case',{id:record.id});
 await h.click('prepare-clear-case',{id:record.id});
 await h.click('clear-case');
 assert.deepEqual(h.read().cases.map(c=>c.id),[keep.id]);
 assert.match(h.node('#app').innerHTML,/data-act="prepare-clear" >Clear queue/);
 await h.click('prepare-clear');
 await h.click('clear-queue');
 assert.deepEqual(h.read().cases,[]);
});
test('SQLite and Worker reject stale revisions and can permanently clear older archives',async()=>{
 const db=openDatabase(':memory:');
 const call=async body=>{
  const r=await dispatchAPI(new Request('https://exercise.invalid/api/dispatch',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),db);
  return [r.status,await r.json()];
 };
 try{
  const base={action:'mission',caseId:'NSR-023',type:'params',patch:{facility:'MED-013',transport:'POL-01'}};
  assert.equal((await call({...base,version:0}))[0],200);
  assert.equal((await call({...base,version:0}))[0],409);
  const after=(await call())[1].cases.find(c=>c.id===base.caseId);assert.equal(after.mission.params.facility,'MED-013');assert.ok(after.mission.audit.length);
  const worker=(await import('../dist/server/index.js')).default;
  for(const asset of ['/mission.mjs','/planner.mjs','/mission-ui.mjs','/','/c-048.json','/api/dispatch'])assert.equal((await worker.fetch(new Request('https://exercise.invalid'+asset),{DB:db})).status,200);
  const [prior]=caseSeed;
  const archived={...prior,closed:{reason:'cleared',at:prior.time}};
  db.prepare('UPDATE cases SET data=? WHERE id=?').bind(JSON.stringify(archived),archived.id).run();
  const cases=(await call())[1].cases;
  assert.equal((await call({action:'clear-queue',caseIds:cases.map(c=>c.id)}))[0],400);
  assert.deepEqual((await call())[1].cases,cases);
  const [clearStatus,cleared]=await call({action:'clear-queue',permanent:true});
  assert.equal(clearStatus,200);assert.equal(cleared.count,cases.length);
  assert.deepEqual((await call())[1].cases,[]);
  assert.equal((await call({...base,version:undefined}))[0],404);
  assert.deepEqual((await call({action:'clear-queue',permanent:true}))[1],{count:0});
  assert.equal((await call({action:'import',case:c048Example}))[0],201);
 }finally{db.close()}
});
