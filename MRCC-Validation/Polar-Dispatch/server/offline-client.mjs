// In the portable edition, IndexedDB serialises concurrent write transactions across tabs.
let databasePromise;
function openWorkspace(){
 if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open('polar-dispatch-workbook-v1',1);
  request.onupgradeneeded=()=>{
   const store=request.result.createObjectStore('workspace');
   store.add({facilities:facilitySeed,fleet:fleetSeed,cases:caseSeed,requests:[]},'state');
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 }).catch(e=>{databasePromise=null;throw e});
 return databasePromise;
}
async function workspaceOperation(input){
 const database=await openWorkspace();
 return new Promise((resolve,reject)=>{
  const tx=database.transaction('workspace',input?'readwrite':'readonly');
  const store=tx.objectStore('workspace'),get=store.get('state');
  let result,problem;
  get.onsuccess=()=>{
  const state=withExerciseReferralResources(get.result);
   if(!input){result=state;return}
   try{
    const {table,row,unchanged,clearCases,clearCase}=changeFor(state,input);
    if(clearCases){
     const cases=clearCase?state.cases.filter(c=>c.id!==clearCase.id):[];
     const requests=clearCase?state.requests.filter(r=>r.caseId!==clearCase.id):[];
     store.put({...state,cases,requests},'state');
     result={count:state.cases.length-cases.length};
     return;
    }
    if(unchanged){result={id:row.id,status:row.status};return}
    const index=state[table].findIndex(item=>item.id===row.id);
    if(index<0)state[table].push(row);else state[table][index]=row;
    store.put(state,'state');result={id:row.id,status:row.status};
   }catch(e){problem=e;tx.abort()}
  };
  tx.onabort=()=>reject(problem||tx.error||Error('Database transaction interrupted.'));
  tx.onerror=()=>reject(problem||tx.error);
  tx.oncomplete=()=>resolve(result);
 });
}
const readState=()=>workspaceOperation();
const submitAction=input=>workspaceOperation(input);
const sampleUrl=URL.createObjectURL(new Blob([JSON.stringify(example,null,2)],{type:'application/json'}));

const exerciseUrl=URL.createObjectURL(new Blob([JSON.stringify(c048Example,null,2)],{type:'application/json'}));
