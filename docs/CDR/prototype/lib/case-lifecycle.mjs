// Older workspaces can already contain accepted handovers recorded before the queue had an archive.
export function caseClosure(record){
  if(record?.closed)return record.closed;
  const handover=record?.mission?.events?.findLast(event=>event.stage==='handover'&&event.accepted);
  return handover?{reason:'completed',at:handover.occurred_at,recordedAt:handover.recorded_at}:null;
}

export const activeCase = record => !!record && !caseClosure(record);
