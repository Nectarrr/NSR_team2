export async function readState(){
 const r=await fetch('/api/dispatch',{cache:'no-store'});
 if(!r.ok)throw Error('Could not load the coordination database.');
 return r.json();
}
export async function submitAction(input){
 const r=await fetch('/api/dispatch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
 const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed.');return j;
}
export const loadCoast=async()=>(await fetch('/maps/coast.json')).json();
export const sampleUrl='/case.json';

export const exerciseUrl='/c-048.json';
