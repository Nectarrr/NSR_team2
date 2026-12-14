import {signalSchema, feedExamples} from './signal-contract.mjs';

export const timeMs = value => Date.parse(value);
export const after = (value, ms) => new Date(timeMs(value) + ms).toISOString();
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const boundedNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

export function hasTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/i.test(value)) return false;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const localDate = new Date(value.slice(0, 10) + 'T00:00:00Z');
  return Number.isFinite(timeMs(value)) && localDate.getUTCFullYear() === year &&
    localDate.getUTCMonth() === month - 1 && localDate.getUTCDate() === day && Number(value.slice(11, 13)) <= 23;
}

// The standalone build needs no remote validator. Check the vocabulary used by the
// supplied schema and fail the build if a newer schema introduces unsupported keywords.
const vocabulary = new Set(['$schema','type','required','properties','minLength','minimum','enum','format','items','allOf','if','then','const']);
export function assertSchemaSupport(rule) {
  for (const key of Object.keys(rule)) {
    if (!vocabulary.has(key)) throw Error('Unsupported signal schema keyword: ' + key);
  }
  if (rule.format && rule.format !== 'date-time') throw Error('Unsupported signal format: ' + rule.format);
  for (const nested of [...Object.values(rule.properties ?? {}), ...(rule.allOf ?? []), rule.items, rule.if, rule.then].filter(Boolean)) assertSchemaSupport(nested);
}
assertSchemaSupport(signalSchema);

function conforms(value, rule) {
  const validators = {
    object: isRecord,
    string: v => typeof v === 'string',
    boolean: v => typeof v === 'boolean',
    integer: Number.isSafeInteger,
    array: Array.isArray,
    null: v => v === null,
  };
  if (rule.type && ![rule.type].flat().some(type => validators[type]?.(value))) return false;
  if (rule.enum && !rule.enum.includes(value)) return false;
  if (Object.hasOwn(rule, 'const') && value !== rule.const) return false;
  if (rule.minLength && (!nonempty(value) || value.length < rule.minLength)) return false;
  if (rule.minimum != null && value < rule.minimum) return false;
  if (rule.format && !hasTimestamp(value)) return false;
  if (rule.required && !rule.required.every(key => Object.hasOwn(value, key))) return false;
  if (rule.properties && !Object.entries(rule.properties).every(([key, spec]) => !Object.hasOwn(value, key) || conforms(value[key], spec))) return false;
  if (rule.items && !value.every(item => conforms(item, rule.items))) return false;
  if (rule.allOf && !rule.allOf.every(spec => conforms(value, spec))) return false;
  return !rule.if || !conforms(value, rule.if) || conforms(value, rule.then);
}

export const hasCoordinates = point => boundedNumber(point?.lat, -90, 90) && boundedNumber(point?.lon, -180, 180);
const advisoryList = list => Array.isArray(list) && list.length <= 100 && list.every(item => typeof item === 'string' ||
  (isRecord(item) && nonempty(item.code) && (item.blocking == null || typeof item.blocking === 'boolean')));
const availability = value => ['AVAILABLE','UNAVAILABLE','RESTRICTED'].includes(value);
const feedValidators = {
  WEATHER: p => boundedNumber(p.windSpeedMps, 0, 150) && boundedNumber(p.visibilityM, 0, 1000000),
  ICE: p => boundedNumber(p.concentrationPercent, 0, 100),
  VESSEL_POSITION: p => hasCoordinates({lat:p.latitude, lon:p.longitude}) && boundedNumber(p.speedKnots, 0, 100) &&
    (p.vesselId == null || nonempty(p.vesselId)),
  NAVIGATION_WARNING: p => advisoryList(p.warnings),
  AIRSPACE_RESTRICTIONS: p => advisoryList(p.restrictions),
  MEDICAL_AVAILABILITY: p => nonempty(p.facilityId) && Number.isSafeInteger(p.availableICUBeds) && p.availableICUBeds >= 0,
  TRANSPORT_AVAILABILITY: p => nonempty(p.resourceId) && availability(p.availability),
  INFRASTRUCTURE_AVAILABILITY: p => nonempty(p.siteId) && availability(p.availability),
};

export function validateSignal(message, now) {
  if (!conforms(message, signalSchema) || message.schemaVersion !== '1.0' ||
      message.messageId.length > 200 || message.sender.length > 200) return 'INVALID_SCHEMA';
  if (timeMs(message.issuedAt) > timeMs(now) + 5000) return 'FUTURE_MESSAGE';
  if (message.messageType === 'DATA_UPDATE') {
    const validate = Object.hasOwn(feedValidators, message.feedType) && feedValidators[message.feedType];
    if (!validate || !validate(message.payload) || !nonempty(message.coverage.areaId)) return 'INVALID_FEED';
    const bounds = message.coverage.bounds;
    if (bounds && (!Array.isArray(bounds) || bounds.length !== 4 ||
      !hasCoordinates({lat:bounds[1], lon:bounds[0]}) || !hasCoordinates({lat:bounds[3], lon:bounds[2]}) ||
      bounds[0] > bounds[2] || bounds[1] > bounds[3])) return 'INVALID_COVERAGE';
    if (timeMs(message.observedAt) > timeMs(message.issuedAt) ||
        timeMs(message.validUntil) <= timeMs(message.observedAt)) return 'INVALID_VALIDITY';
  } else if (message.messageType === 'CONFIRMATION_RESPONSE') {
    if (timeMs(message.validUntil) <= timeMs(message.issuedAt)) return 'INVALID_VALIDITY';
    if (message.decision === 'CONDITIONAL' &&
      (!message.conditions.length || !message.conditions.every(condition => nonempty(condition.code) || nonempty(condition.text)))) return 'INVALID_CONDITIONS';
    if (message.decision === 'APPROVED' && message.conditions.length) return 'INVALID_CONDITIONS';
    if (['WITHDRAWN','REJECTED'].includes(message.decision) && !nonempty(message.reasonCode)) return 'MISSING_REASON';
  } else if (!nonempty(message.payload.code)) return 'INVALID_ACKNOWLEDGEMENT';
  return '';
}

export function trustedSignal(message, channel, expectedSender, target) {
  // The trusted channel is provided by an adapter. It is never taken from the envelope.
  if (!channel || channel.principal !== message.sender || (target && channel.target !== target)) return false;
  if (channel.adapter === 'simulation') return message.simulation && message.sender === expectedSender;
  return channel.adapter === 'production' && channel.authenticated === true && !message.simulation &&
    channel.canonicalRole === expectedSender;
}

export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (isRecord(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}
export function fingerprint(value) {
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(canonical(value))) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  return hash.toString(16).padStart(16, '0');
}

export function covers(message, area) {
  if (message.coverage.areaId !== area.id) return false;
  const box = message.coverage.bounds;
  if (!box) return area.allowNamedArea === true;
  return area.points.every(p => p.lon >= box[0] && p.lon <= box[2] && p.lat >= box[1] && p.lat <= box[3]);
}

export const freshnessLimits = {
  WEATHER:30 * 60000, ICE:60 * 60000, VESSEL_POSITION:5 * 60000,
  NAVIGATION_WARNING:30 * 60000, AIRSPACE_RESTRICTIONS:30 * 60000,
  MEDICAL_AVAILABILITY:10 * 60000, TRANSPORT_AVAILABILITY:10 * 60000, INFRASTRUCTURE_AVAILABILITY:10 * 60000,
};
export function feedExpires(message) {
  return Math.min(timeMs(message.validUntil), timeMs(message.observedAt) + freshnessLimits[message.feedType]);
}
export function freshFeed(message, area, now, requiredThrough = now) {
  return !!message && covers(message, area) && feedExpires(message) > timeMs(now) &&
    timeMs(message.validUntil) >= timeMs(requiredThrough);
}

export function processSignal(q, message, channel, now) {
  const id = typeof message?.messageId === 'string' ? message.messageId.slice(0, 200) : null;
  const record = (disposition, reason, extra = {}) => {
    q.audit.push({at:now, disposition, reason, messageId:id, ...extra});
    return {disposition, reason};
  };
  const request = q.requests.find(r => r.requestId === message?.requestId);
  const relatedDecision = message?.messageType==='CONFIRMATION_RESPONSE' && request &&
    message.missionId===request.missionId && message.missionRevision===request.missionRevision &&
    q.phase==='active' && !request.supersededAt && !request.withdrawnAt && q.revision===request.missionRevision &&
    trustedSignal(message,channel,request.recipient,request.target);
  const invalid = reason => {
    if (relatedDecision && !request.decision) request.lastInvalidResponse={at:now,reason};
    return record('Quarantined',reason);
  };
  const error = validateSignal(message, now);
  if (error) return invalid(error);
  const type = message.messageType;
  const notification = q.notifications.find(n => n.requestId === message.requestId);
  const expected = type === 'DATA_UPDATE' ? feedExamples[message.feedType]?.sender :
    type === 'CONFIRMATION_RESPONSE' ? request?.recipient : 'DEMO-GATEWAY';
  const target = type === 'CONFIRMATION_RESPONSE' ? request?.target : null;
  if (!trustedSignal(message, channel, expected, target)) return record('Quarantined', 'UNAUTHORIZED_SENDER');
  const digest = canonical(message);
  const seen = q.seen.find(entry => entry.id === id);
  if (seen) return seen.content === digest ? {disposition:'Duplicate'} : record('Quarantined', 'CONFLICTING_REPLAY');

  if (type === 'DATA_UPDATE') {
    if ((message.missionId && message.missionId !== q.plan.missionId) ||
        (message.missionRevision != null && message.missionRevision !== q.revision) ||
        !covers(message, q.plan.area)) return record('Quarantined', 'UNCORRELATED_COVERAGE');
    const targetKey = {VESSEL_POSITION:'vesselId',MEDICAL_AVAILABILITY:'facilityId',
      TRANSPORT_AVAILABILITY:'resourceId',INFRASTRUCTURE_AVAILABILITY:'siteId'}[message.feedType];
    if (targetKey && q.plan.targets?.[message.feedType] && message.payload[targetKey] !== q.plan.targets[message.feedType]) {
      return record('Quarantined', 'UNCORRELATED_FEED_TARGET');
    }
    const previous = q.feeds[message.feedType];
    q.seen.push({id, content:digest});
    if (previous && timeMs(message.observedAt) <= timeMs(previous.observedAt)) return record('Ignored', 'OUT_OF_ORDER_FEED');
    q.feeds[message.feedType] = structuredClone(message);
    return record('Applied', 'DATA_UPDATED', {sender:message.sender, feedType:message.feedType});
  }

  const item = type === 'NOTIFICATION_ACK' ? notification : request;
  if (!item || message.missionId !== item.missionId) return record('Quarantined', 'UNKNOWN_CORRELATION');
  if (message.missionRevision !== item.missionRevision) {
    return record(message.missionRevision < q.revision ? 'Ignored' : 'Quarantined', 'REVISION_MISMATCH');
  }
  if (type === 'CONFIRMATION_RESPONSE' && (message.checkId !== item.checkId || message.scopeFingerprint !== item.scopeFingerprint)) {
    return invalid('SCOPE_MISMATCH');
  }
  // Old notifications can still be acknowledged; decisions from obsolete revisions are retained only as audit.
  q.seen.push({id, content:digest});
  if (type !== 'NOTIFICATION_ACK' && (q.phase !== 'active' || item.supersededAt || q.revision !== item.missionRevision)) {
    return record('Ignored', 'OBSOLETE_REVISION', {sender:message.sender, reference:message.evidenceReference, requestId:item.requestId});
  }
  if (type !== 'NOTIFICATION_ACK' && item.withdrawnAt) {
    return record('Ignored', 'APPROVAL_WITHDRAWN', {sender:message.sender, reference:message.evidenceReference, requestId:item.requestId});
  }
  if (type === 'CONFIRMATION_RESPONSE') {
    if (item.decision && (message.issuerSequence <= item.decision.issuerSequence ||
      timeMs(message.issuedAt)<timeMs(item.decision.issuedAt) ||
      (item.decision.decision==='WITHDRAWN' && message.decision==='APPROVED'))) {
      return record('Ignored', 'OUT_OF_ORDER_DECISION', {sender:message.sender, reference:message.evidenceReference});
    }
    if (item.filedAt && timeMs(message.issuedAt) < timeMs(item.filedAt)) return invalid('PREDATES_REQUEST');
    if (item.decision?.decision==='CONDITIONAL' && message.decision==='APPROVED' &&
      message.payload?.clarifies!==item.decision.evidenceReference) return invalid('CLARIFICATION_REFERENCE_REQUIRED');
    if (!item.decision && item.deadline && timeMs(message.issuedAt) > timeMs(item.deadline)) {
      return record('Ignored', 'AFTER_RESPONSE_DEADLINE', {sender:message.sender, reference:message.evidenceReference});
    }
    item.decision = structuredClone(message);
    delete item.lastInvalidResponse;
    item.decisionHistory ??= [];
    item.decisionHistory.push({at:now, ...message});
    return record('Applied', message.decision, {sender:message.sender, checkId:item.checkId,
      requestId:item.requestId, reference:message.evidenceReference});
  }
  if (type === 'COMMUNICATION_ERROR') {
    if (item.delivery.status !== 'DELIVERED') item.delivery.status = 'COMMUNICATION_ERROR';
    item.delivery.reason = message.payload.code;
  } else {
    item.delivery.status = 'DELIVERED';
    item.delivery.acknowledgedAt = now;
  }
  return record('Applied', type, {requestId:item.requestId, sender:message.sender});
}
