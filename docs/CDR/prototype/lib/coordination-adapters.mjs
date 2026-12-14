import {feedExamples} from './signal-contract.mjs';
import {after, timeMs} from './signals.mjs';

export const responseDelay = 5000;
export const simulatedWithdrawalDelay = 8000;
export const acknowledgementDelay = 350;
export const retryLimit = 3;
export const replyDeadline = 18000;
export const retryDelay = attempt => 1600 * 2 ** (attempt - 1);

function envelope(type, id, issuer, now, details, target) {
  return {
    message:{schemaVersion:'1.0',simulation:true,messageType:type,messageId:id,sender:issuer,issuedAt:now,...details},
    channel:{adapter:'simulation',principal:issuer,target},
  };
}
const gateway = 'DEMO-GATEWAY';
const correlation = item => ({requestId:item.requestId,missionId:item.missionId,missionRevision:item.missionRevision});

export const simulationAdapter = {
  kind:'simulation',
  feed(type, plan, now, limits = {}) {
    const example = feedExamples[type];
    const payload = {...example.payload};
    if (type === 'VESSEL_POSITION') Object.assign(payload, {latitude:plan.position.lat, longitude:plan.position.lon, vesselId:plan.missionId});
    if (type === 'MEDICAL_AVAILABILITY') payload.facilityId = plan.destination;
    if (type === 'TRANSPORT_AVAILABILITY') payload.resourceId = plan.resource?.id;
    if (type === 'INFRASTRUCTURE_AVAILABILITY') payload.siteId = plan.targets[type];
    Object.assign(payload, limits[type]);
    const lons = plan.area.points.map(p=>p.lon), lats = plan.area.points.map(p=>p.lat);
    const bounds = [Math.max(-180,Math.min(...lons)-1),Math.max(-90,Math.min(...lats)-1),
      Math.min(180,Math.max(...lons)+1),Math.min(90,Math.max(...lats)+1)];
    return envelope('DATA_UPDATE',crypto.randomUUID(),example.sender,now,{
      missionId:plan.missionId, feedType:type, observedAt:now, validUntil:after(now,12*3600000),
      coverage:{areaId:plan.area.id,bounds},payload,
    });
  },
  signals(item, now, profile) {
    const ms = timeMs(now);
    const attempt = item.delivery.attempts;
    if (!attempt) return [];
    const elapsed = ms - timeMs(item.delivery.lastSentAt);
    const at = item.delivery.lastSentAt;
    const matched = item.checkId==='PATIENT_ACCEPTANCE' && item.target===profile.target;
    const mode = matched ? profile.name : 'standard';
    const signals = [];
    if (mode === 'error') {
      if (elapsed >= acknowledgementDelay && item.delivery.status === 'SENT') {
        signals.push(envelope('COMMUNICATION_ERROR', item.requestId+'-error-'+attempt,gateway,
          after(at,acknowledgementDelay),{...correlation(item),payload:{code:'SIMULATED_NETWORK_TIMEOUT'}}));
      }
      return signals;
    }
    if (item.delivery.status === 'SENT' && elapsed >= acknowledgementDelay) {
      signals.push(envelope('DELIVERY_ACK',item.requestId+'-ack-'+attempt,gateway,
        after(at,acknowledgementDelay),{...correlation(item),payload:{code:'RECEIVED'}}));
    }
    if (mode==='timeout' || elapsed < responseDelay || timeMs(after(at,responseDelay)) > timeMs(item.deadline)) return signals;
    const withdrawal = mode==='withdrawal' && item.decision?.decision==='APPROVED' &&
      ms-timeMs(item.decision.issuedAt)>=simulatedWithdrawalDelay;
    if (item.decision && !withdrawal) return signals;
    const decision = withdrawal?'WITHDRAWN':mode==='refusal'?'REJECTED':mode==='conditional'?'CONDITIONAL':'APPROVED';
    const conditions = decision==='CONDITIONAL' ? [{code:'ARRIVAL_WINDOW',requiredEvidence:'FACILITY_RECONFIRMATION'}] : [];
    const reasonCode = withdrawal?'ACCEPTANCE_WITHDRAWN':decision==='REJECTED'?'NO_ICU_CAPACITY':null;
    const sequence = withdrawal?2:1, issued = withdrawal?now:after(at,responseDelay);
    signals.push(envelope('CONFIRMATION_RESPONSE',item.requestId+'-decision-'+sequence,item.recipient,issued,{
      ...correlation(item), checkId:item.checkId, scopeFingerprint:item.scopeFingerprint, issuerSequence:sequence,
      decision, conditions, reasonCode, validUntil:after(issued,12*3600000),
      evidenceReference:'EXERCISE-'+item.requestId.slice(0,12)+'-'+sequence,
    },item.target));
    return signals;
  },
  notification(item, now) {
    return envelope('NOTIFICATION_ACK',item.requestId+'-receipt',gateway,now,{...correlation(item),payload:{code:'RECEIVED'}});
  },
};

// Wire a separately authenticated transport at the backend boundary. The bundled
// controller only uses simulationAdapter and never looks up an external endpoint.
export function productionAdapter(config) {
  if (!config || !['sendRequest','requestFeed','sendNotification','authenticate','authorize'].every(key => typeof config[key] === 'function')) {
    throw Error('Production coordination is disabled. Configure authenticated transport and source authority mappings.');
  }
  return Object.freeze({
    kind:'production',
    sendRequest:request=>config.sendRequest(request),
    requestFeed:request=>config.requestFeed(request),
    sendNotification:notice=>config.sendNotification(notice),
    authenticate:async delivery=>{
      const identity=await config.authenticate(delivery);
      if (identity?.authenticated !== true || !identity.principal) throw Error('External source authentication failed.');
      const authority=await config.authorize(identity,delivery);
      if (!authority?.canonicalRole) throw Error('External source authority could not be established.');
      return {adapter:'production',authenticated:true,principal:identity.principal,
        target:authority.target,canonicalRole:authority.canonicalRole};
    },
  });
}
