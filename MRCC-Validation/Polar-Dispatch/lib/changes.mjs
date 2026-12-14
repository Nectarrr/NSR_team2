import {activeCase,caseClosure} from './case-lifecycle.mjs';
import {assertPlanEditable,coordinationAction,coordinationEdited,coordinationView,coordinationWorkspace,finishCase,withdrawApprovals} from './coordination.mjs';
import {c048Case,c048Example} from './exercises.mjs';
import {parseCase,plans} from './dispatch.mjs';
import {editMission} from './mission.mjs';

export class InputError extends Error {constructor(message,status=400){super(message);this.status=status}}
export const fail=(message,status)=>{throw new InputError(message,status)};
function replyHistory(previous,status,at){
 const prior=previous?.history?.length?previous.history:previous?[{status:previous.status,at:previous.updated,simulated:true}]:[];
 return [...prior,{status,at,simulated:true}];
}
function requestedCase(state,input){
 const c=state.cases.find(record=>record.id===input.caseId);
 if(!c)fail('Case not found.',404);
 if(Object.hasOwn(input,'registeredAt')&&input.registeredAt!==(c.registeredAt??null)){
  fail('This case was replaced. Reopen it and try again.',409);
 }
 return c;
}
export function changeFor(state,input,now=new Date().toISOString(),adapter) {
 if(!input||typeof input!=='object')fail('Expected a JSON object.');
 if(input.action==='clear-queue'||input.action==='clear-case'){
  if(input.permanent!==true)fail('Confirm permanent deletion before clearing cases.');
  if(input.action==='clear-queue')return {clearCases:true};
  return {clearCases:true,clearCase:requestedCase(state,input)};
 }
 if(input.action==='mission'||input.action==='coordination'){
  const previous=requestedCase(state,input);
  if(input.version!=null&&input.version!==(previous.editVersion??0))fail('This case changed. Reopen the action using the latest case.',409);
  if(!activeCase(previous))fail('This case is already archived.',409);
  const workspace=coordinationWorkspace(state,now);
  let row;
  try {
   if(input.action==='coordination'){
    row=input.type==='withdraw'?withdrawApprovals(previous,workspace,input.target,now,adapter):
      coordinationAction(previous,workspace,input.type,now,adapter);
   }else {
    if(input.type==='check'&&previous.mission?.coordination)fail('Coordination decisions come from validated external responses.',409);
    const ready=input.type==='event'&&input.stage==='depart'?coordinationView(previous,workspace,now).ready:undefined;
    const edited=editMission(previous,workspace,input,now,ready);
    assertPlanEditable(previous,edited,workspace,now);
    const closure=caseClosure(edited);
    row=closure?finishCase(edited,closure,now):coordinationEdited(edited,previous,workspace,input,now,adapter);
   }
  } catch(e) {if(e instanceof InputError)throw e;fail(e.message)}
  if(row===previous)return {table:'cases',previous,row,unchanged:true};
  const background=input.action==='coordination'&&input.type==='tick'&&row.mission.revision===previous.mission?.revision;
  return {table:'cases',previous,row:{...row,editVersion:(previous.editVersion??0)+(background?0:1)}};
 }
 if(input.action==='import'||input.action==='demo'){
  // Preserve older API exercise callers while the visible workflow uses the imported JSON.
  const raw=input.action==='demo'?{...c048Example,timestamp:new Date(Date.parse(now)-3600000).toISOString()}:input.case;
  let row;
  try {
   row=c048Case(raw,state,now)??{...parseCase(raw),registeredAt:now};
  } catch(e) { fail(e.message) }
  if(row.drill && state.cases.some(c=>c.id===row.id&&!activeCase(c))){
   if(state.cases.some(c=>activeCase(c)&&(c.exerciseSourceId??c.id)===row.exerciseSourceId))fail('The C-048 exercise is already in the queue.',409);
   let run=2;
   while(state.cases.some(c=>c.id===row.exerciseSourceId+'-'+run))run++;
   row.id=row.exerciseSourceId+'-'+run;
  }
  if(state.cases.some(c=>c.id===row.id))fail('Mission '+row.id+' is already registered.',409);
  return {table:'cases',row};
 }
 if(input.action==='request'){
  const {caseId,kind,resource,destination}=input,c=state.cases.find(c=>c.id===caseId);
  if(!c||!activeCase(c)||!['facility','transport'].includes(kind))fail('Invalid request target.');
  if(c.mission?.coordination)fail('Initiate or revise mission coordination to request external decisions.',409);
  const options=plans(c,state.facilities,state.fleet,coordinationWorkspace(state,now).requests);
  if(!options.some(o=>o.available&&o.f.id===destination&&(kind==='facility'?o.f.id===resource:(o.transportAvailable&&o.a?.id===resource))))fail('This resource is currently unavailable.',409);
  if(state.requests.some(r=>r.caseId===caseId&&r.status==='Accepted'&&(r.destination!==destination||(r.kind===kind&&r.resource!==resource))))fail('Release the conflicting confirmed request first.',409);
  const id=JSON.stringify([caseId,kind,resource,destination]);
  const previous=state.requests.find(r=>r.id===id);
  if(previous&&previous.status!=='Released')fail('This request already exists.',409);
  return {table:'requests',row:{id,caseId,kind,resource,destination,status:'Pending',created:now,updated:now,history:replyHistory(previous,'Pending',now)},previous};
 }
 if(input.action==='reply'||input.action==='release'){
  const r=state.requests.find(r=>r.id===input.id);if(!r)fail('Request not found.',404);
  const release=input.action==='release',status=release?'Released':input.status;
  if(!release&&!['Accepted','Declined'].includes(status))fail('Choose accept or decline.');
  if(release?r.status==='Released':r.status!=='Pending')fail('This request has already changed.',409);
  if(status==='Accepted'){
   const c=state.cases.find(c=>c.id===r.caseId);
   if(!activeCase(c)||c.mission?.coordination)fail('This historical request cannot decide an active coordination case.',409);
   const feasible=plans(c,state.facilities,state.fleet,coordinationWorkspace(state,now).requests).some(o=>o.available&&o.f.id===r.destination&&(r.kind==='facility'||(o.transportAvailable&&o.a?.id===r.resource)));
   if(!feasible)fail('Resource already committed or unavailable.',409);
   if(state.requests.some(x=>x.status==='Accepted'&&x.caseId===r.caseId&&(x.destination!==r.destination||x.kind===r.kind)))fail('Release the conflicting confirmed request first.',409);
  }
  return {table:'requests',row:{...r,status,updated:now,history:replyHistory(r,status,now)},previous:r};
 }
 fail('Unknown operation.');
}
