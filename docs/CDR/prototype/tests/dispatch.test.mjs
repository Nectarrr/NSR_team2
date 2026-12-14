import test from 'node:test';
import assert from 'node:assert/strict';
import {example,parseCase,caseSeed,facilitySeed,fleetSeed,plans,queue,distance} from '../lib/dispatch.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {dispatchAPI} from '../server/api.mjs';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('attached schema and emergency ranking',()=>{
 const c=parseCase(JSON.parse(readFileSync(new URL('../public/case.json',import.meta.url))));
 assert.equal(c.treatment,'Take abdominal pills');assert.equal(c.lat,76.45);assert.equal(c.stretcher,true);
 assert.equal(c.assumed,true);
 assert.throws(()=>parseCase({...example,vessel:{...example.vessel,latitude:91}}));
 assert.throws(()=>parseCase({...example,evacuation:{...example.evacuation,clinical_urgency:'unclear'}}));
 const missing={...c,id:'NO-MATCH',diagnosis:'Unlisted condition'};
 const rows=queue({cases:[...caseSeed,missing],facilities:facilitySeed,fleet:fleetSeed,requests:[]});
 assert.equal(rows[0].c.id,'NO-MATCH');assert.equal(rows[0].options.length,0);
});
test('transport feasibility, all three distances, and facility capacity',()=>{
 const c=parseCase(example), rows=plans(c,facilitySeed,fleetSeed,[]),best=rows[0];
 assert.ok(best.a);assert.ok(rows.length>=2);assert.ok(best.total<=best.a.range);
 assert.equal(best.total,best.leg+best.pickup);assert.equal(best.direct,distance(best.a,best.f));
 assert.ok(!rows.some(o=>o.a?.type==='Fixed-wing'));assert.ok(rows.some(o=>!o.a));
 for(const a of [{...best.a,ready:false},{...best.a,payload:1},{...best.a,range:best.total-1},{...best.a,stretcher:false}])assert.equal(plans(c,[best.f],[a],[])[0].a,null);
 for(const f of [{...best.f,available:false},{...best.f,staff:[]},{...best.f,medicines:{}}])assert.equal(plans(c,[f],[best.a],[])[0].available,false);
});
test('import, reservations and permanent reset survive a restart',async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'polar-test-')),path=join(tmp,'test.sqlite');let db=openDatabase(path);
 async function call(body){
   const req=new Request('http://localhost/api/dispatch',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
   const r=await dispatchAPI(req,db);return [r.status,await r.json()];
 }
 try {
   assert.equal((await call())[1].facilities.length,facilitySeed.length);
   assert.equal((await call({action:'import',case:example}))[0],201);
   assert.equal((await call({action:'import',case:example}))[0],409);
   assert.equal((await call({action:'import',case:{}}))[0],400);
   const c=parseCase(example),o=plans(c,facilitySeed,fleetSeed,[])[0];
   async function file(caseId,kind){return call({action:'request',caseId,kind,resource:kind==='facility'?o.f.id:o.a.id,destination:o.f.id})}
   const other={...example,mission_id:'SECOND'};await call({action:'import',case:other});
   const [s,f]=await file(c.id,'facility'),[t,a]=await file(c.id,'transport'),[,otherAir]=await file(other.mission_id,'transport');
   assert.equal(s,201);assert.equal(t,201);assert.equal((await file(c.id,'transport'))[0],409);
   assert.equal((await call({action:'reply',id:a.id,status:'Accepted'}))[0],200);
   assert.equal((await call({action:'reply',id:f.id,status:'Declined'}))[0],200);
   assert.equal((await call({action:'reply',id:otherAir.id,status:'Accepted'}))[0],409);
   db.close();db=openDatabase(path);
   const state=(await call())[1];
   assert.equal(state.requests.find(r=>r.id===a.id).status,'Accepted');
   assert.equal(state.requests.find(r=>r.id===f.id).status,'Declined');
   assert.equal((await call({action:'release',id:a.id}))[0],200);
   assert.equal((await call({action:'reply',id:otherAir.id,status:'Accepted'}))[0],200);

   const remove={action:'clear-case',caseId:other.mission_id,permanent:true};
   assert.equal((await call({...remove,registeredAt:null}))[0],409);
   const [singleStatus,single]=await call(remove);
   assert.equal(singleStatus,200);
   assert.deepEqual(single,{count:1});
   const remaining=(await call())[1];
   assert.ok(remaining.cases.some(record=>record.id===c.id));
   assert.ok(!remaining.cases.some(record=>record.id===other.mission_id));
   assert.deepEqual(remaining.requests.map(r=>r.id).sort(),[a.id,f.id].sort());
   assert.equal((await call({action:'import',case:other}))[1].id,other.mission_id);
   const [otherStatus,otherNew]=await file(other.mission_id,'transport');
   assert.equal(otherStatus,201);
   assert.equal(otherNew.id,otherAir.id);
   assert.equal((await call({action:'reply',id:otherNew.id,status:'Accepted'}))[0],200);

   const [clearStatus,cleared]=await call({action:'clear-queue',permanent:true});
   assert.equal(clearStatus,200);
   assert.equal(cleared.count,caseSeed.length+2);
   db.close();db=openDatabase(path);
   const empty=(await call())[1];
   assert.deepEqual(empty.cases,[]);
   assert.deepEqual(empty.requests,[]);
   assert.deepEqual(empty.facilities,facilitySeed);
   assert.deepEqual(empty.fleet,fleetSeed);
   assert.equal((await call({action:'import',case:example}))[0],201);
   const [refileStatus,recreated]=await file(c.id,'transport');
   assert.equal(refileStatus,201);
   assert.equal(recreated.id,a.id);
   assert.equal((await call({action:'reply',id:recreated.id,status:'Accepted'}))[0],200);
 }finally{db.close();rmSync(tmp,{recursive:true,force:true})}
});
