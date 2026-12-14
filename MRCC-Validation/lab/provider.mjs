import {after} from '../Polar-Dispatch/lib/signals.mjs';
import {simulationAdapter, acknowledgementDelay} from '../Polar-Dispatch/lib/coordination-adapters.mjs';

const prefixes = {
  PATIENT_ACCEPTANCE:'PAT', MEDICAL_HANDOVER:'HDO', TRANSPORT_ACCEPTANCE:'AIR',
  EXTRACTION_FEASIBILITY:'EXT', MEDICAL_SUPPORT:'MED', VESSEL_COORDINATION:'VES',
  LANDING_SITE:'LND', OPERATOR_FLIGHT_PLAN:'FPL', AVIATION_COORDINATION:'ATS',
  PATIENT_TRANSFER:'XFR', MARITIME_COORDINATION:'SEA',
};

function envelope(request, type, sender, issuedAt, fields) {
  const message = {
    schemaVersion:'1.0', simulation:true, messageType:type, sender, issuedAt,
    requestId:request.requestId, missionId:request.missionId, missionRevision:request.missionRevision,
    ...fields,
  };
  return {message,channel:{adapter:'simulation',principal:sender,target:request.target}};
}

export function providerDecision(request, at, decision='APPROVED', issuerSequence=1) {
  const head = prefixes[request.checkId] || request.checkId;
  const side = request.key.match(/:(\d+):(\d+)$/)?.slice(1).join('') || '';
  const reference = head + side + '-' + request.missionRevision + '-' + issuerSequence;
  return envelope(request,'CONFIRMATION_RESPONSE',request.recipient,at,{
    messageId:request.requestId + '-decision-' + issuerSequence,
    checkId:request.checkId, scopeFingerprint:request.scopeFingerprint, issuerSequence,
    decision, conditions:[], reasonCode:decision==='WITHDRAWN'?'ACCEPTANCE_WITHDRAWN':null,
    evidenceReference:reference, validUntil:after(at, 12*3_600_000),
  });
}

export function providerAdapter(delayMs, mayFile, eligible) {
  return {
    kind:'simulation', responseDelay:delayMs, mayFile, eligible,
    feed:simulationAdapter.feed, notification:simulationAdapter.notification,
    signals(request, now) {
      const {status, lastSentAt, attempts} = request.delivery;
      if (!attempts) return [];
      const elapsed = Date.parse(now) - Date.parse(lastSentAt);
      const replies = [];
      if (status==='SENT' && elapsed >= acknowledgementDelay) {
        replies.push(envelope(request,'DELIVERY_ACK','DEMO-GATEWAY',after(lastSentAt,acknowledgementDelay),{
          messageId:request.requestId+'-ack-'+attempts,payload:{code:'RECEIVED'},
        }));
      }
      if (!request.decision && elapsed>=delayMs && after(lastSentAt,delayMs)<=request.deadline) {
        replies.push(providerDecision(request,after(lastSentAt,delayMs)));
      }
      return replies;
    },
  };
}
