export function groupOptions(options){
 const groups=new Map();
 for(const o of options){
  if(!groups.has(o.f.id))groups.set(o.f.id,{facility:o.f,first:o,aircraft:[]});
  if(o.a)groups.get(o.f.id).aircraft.push(o);
 }
 return [...groups.values()];
}
export function chosenGroup(groups,requested){return groups.find(g=>g.facility.id===requested)||groups[0]||null}
export function rerouteAdvice(group){
 if(!group||group.aircraft.some(o=>o.transportAvailable))return '';
 if(!group.first.available)return 'The selected facility is unavailable. Review another destination and coordinate a vessel route change with the master if needed for timely evacuation.';
 const rendezvous=group.first.rendezvous;
 if(rendezvous&&!rendezvous.point)return 'Choose a rendezvous vessel with a known position to calculate the aircraft options.';
 if(rendezvous)return 'No feasible aircraft from this rendezvous to '+group.facility.name+'. Review the rendezvous point and available resources.';
 return 'No feasible aircraft for '+group.facility.name+'. Coordinate a vessel route change with the master to reach an evacuation rendezvous in time.';
}
