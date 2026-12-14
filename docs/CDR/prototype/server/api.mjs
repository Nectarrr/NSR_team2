import {facilitySeed,fleetSeed,caseSeed,withExerciseReferralResources} from '../lib/dispatch.mjs';
import {changeFor,InputError,fail} from '../lib/changes.mjs';
const initializations = new WeakMap();
async function initialize(db) {
 const exists=await db.prepare('SELECT id FROM facilities LIMIT 1').first();
 if(exists)return;
 const statements=[];
 for(const [table,rows] of [['facilities',facilitySeed],['aircraft',fleetSeed],['cases',caseSeed]]) {
   for(const row of rows)statements.push(db.prepare('INSERT OR IGNORE INTO '+table+'(id,data) VALUES (?,?)').bind(row.id,JSON.stringify(row)));
 }
 await db.batch(statements);
}
async function snapshot(db) {
 const [facilities,fleet,cases,requests]=await db.batch(['facilities','aircraft','cases','requests'].map(t=>db.prepare('SELECT * FROM '+t)));
 const records=x=>x.results.map(row=>JSON.parse(row.data));
 return withExerciseReferralResources({facilities:records(facilities),fleet:records(fleet),cases:records(cases),requests:requests.results.map(r=>({...r,history:JSON.parse(r.history||'[]')}))});
}
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function dispatchAPI(request,db) {
 try{
   if(!initializations.has(db))initializations.set(db,initialize(db).catch(error=>{initializations.delete(db);throw error}));
   await initializations.get(db);
   if(request.method==='GET')return response(await snapshot(db));
   if(request.method!=='POST')return response({error:'Method unavailable.'},405);
   const origin=request.headers.get('origin');
   if(origin && new URL(origin).host!==new URL(request.url).host)fail('Origin mismatch.',403);
   if(!request.headers.get('content-type')?.includes('application/json'))fail('Expected a JSON document.',415);
   const body=await request.text(); if(body.length>131072)fail('File exceeds the 128 KB limit.',413);
   let input;try{input=JSON.parse(body)}catch{fail('Invalid JSON. Check the file syntax.')}
   const now=new Date().toISOString();
   const {table,row,previous,unchanged,clearCases,clearCase}=changeFor(await snapshot(db),input,now);
   if(clearCases){
     const where=clearCase?' WHERE id=? AND data=?':'';
     const values=clearCase?[clearCase.id,JSON.stringify(clearCase)]:[];
     const prepare=sql=>values.length?db.prepare(sql).bind(...values):db.prepare(sql);
     const deleteRequests=clearCase?'DELETE FROM requests WHERE caseId IN (SELECT id FROM cases'+where+')':'DELETE FROM requests';
     const [summary]=await db.batch([
       prepare('SELECT count(*) AS count FROM cases'+where),
       prepare(deleteRequests),
       prepare('DELETE FROM cases'+where),
     ]);
     const count=summary.results[0].count;
     if(clearCase&&!count)fail('This case changed. Reopen it before deleting it.',409);
     return response({count});
   }
   if(unchanged)return response({id:row.id,status:row.status});
   let write;
   if(table==='cases'&&previous){
     const next=JSON.stringify(row);
     // Keep the reservation check in the same SQL statement as the compare-and-swap.
     // A second mission cannot claim the resource between evaluation and commit.
     write=db.prepare(`UPDATE cases SET data=? WHERE id=? AND data=?
       AND NOT EXISTS (
         SELECT 1 FROM json_each(?, '$.mission.coordination.claims') AS claim
         JOIN cases AS owner ON owner.id<>cases.id
         JOIN json_each(owner.data, '$.mission.coordination.claims') AS held
         ON json_extract(claim.value,'$.kind')=json_extract(held.value,'$.kind')
         AND json_extract(claim.value,'$.resource')=json_extract(held.value,'$.resource')
         WHERE (json_extract(held.value,'$.held')=1 OR json_extract(held.value,'$.validUntil')>?)
           AND json_type(owner.data,'$.closed') IS NULL
           AND NOT EXISTS (SELECT 1 FROM json_each(owner.data,'$.mission.events') e
             WHERE json_extract(e.value,'$.stage')='handover' AND json_extract(e.value,'$.accepted')=1)
       )
       AND NOT EXISTS (
         SELECT 1 FROM json_each(?, '$.mission.coordination.claims') AS claim
         JOIN requests AS held ON held.kind=json_extract(claim.value,'$.kind')
           AND held.resource=json_extract(claim.value,'$.resource')
         JOIN cases AS owner ON owner.id=held.caseId
         WHERE held.caseId<>cases.id AND held.status='Accepted'
           AND json_type(owner.data,'$.mission.coordination') IS NULL
           AND json_type(owner.data,'$.closed') IS NULL
           AND NOT EXISTS (SELECT 1 FROM json_each(owner.data,'$.mission.events') e
             WHERE json_extract(e.value,'$.stage')='handover' AND json_extract(e.value,'$.accepted')=1)
       )`).bind(next,row.id,JSON.stringify(previous),next,now,next);
   }else if(table==='cases'){
     write=db.prepare('INSERT OR IGNORE INTO cases(id,data) VALUES (?,?)').bind(row.id,JSON.stringify(row));
   }else if(!previous){
     write=db.prepare('INSERT OR IGNORE INTO requests(id,caseId,kind,resource,destination,status,created,updated,history) VALUES (?,?,?,?,?,?,?,?,?)').bind(row.id,row.caseId,row.kind,row.resource,row.destination,row.status,row.created,row.updated,JSON.stringify(row.history));
   }else{
     write=db.prepare(`UPDATE requests SET status=?,created=?,updated=?,history=? WHERE id=? AND status=? AND updated=?
       AND (? <> 'Accepted' OR (
         NOT EXISTS (SELECT 1 FROM requests x WHERE x.status='Accepted' AND x.caseId=requests.caseId AND x.destination<>requests.destination)
         AND NOT EXISTS (SELECT 1 FROM cases owner WHERE owner.id=requests.caseId AND
           (json_type(owner.data,'$.mission.coordination') IS NOT NULL OR json_type(owner.data,'$.closed') IS NOT NULL))
         AND NOT EXISTS (
           SELECT 1 FROM cases owner JOIN json_each(owner.data,'$.mission.coordination.claims') AS held
           WHERE owner.id<>requests.caseId AND json_extract(held.value,'$.kind')=requests.kind
             AND json_extract(held.value,'$.resource')=requests.resource
             AND (json_extract(held.value,'$.held')=1 OR json_extract(held.value,'$.validUntil')>?)
             AND json_type(owner.data,'$.closed') IS NULL
             AND NOT EXISTS (SELECT 1 FROM json_each(owner.data,'$.mission.events') e
               WHERE json_extract(e.value,'$.stage')='handover' AND json_extract(e.value,'$.accepted')=1)
         )
       ))`).bind(row.status,row.created,row.updated,JSON.stringify(row.history),row.id,previous.status,previous.updated,row.status,now);
   }
   const result=await write.run();
   if(!result.meta.changes)fail('A concurrent change was recorded. Check the latest case or request.',409);
   return response({id:row.id,status:row.status},input.action==='request'||input.action==='import'?201:200);

 }catch(e){
   if(e instanceof InputError)return response({error:e.message},e.status);
   if(/unique constraint/i.test(String(e)))return response({error:'This resource or case already has a confirmed assignment.'},409);
   console.error('Dispatch API',String(e));return response({error:'Database temporarily unavailable. Retry the operation.'},503);
 }
}
