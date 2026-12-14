import {controllerRouting, decisionIssuers, feedExamples} from './signal-contract.mjs';
import {facilityCapability,plans,planRendezvous} from './dispatch.mjs';
import {after, canonical, feedExpires, fingerprint, freshFeed, hasCoordinates, hasTimestamp, timeMs} from './signals.mjs';

export const coordinationInputs = {
  extractionMethod:'Extraction method', routeDeviation:'Proposed vessel deviation (if any)', departureAt:'Departure (ISO UTC)',
  eta:'Arrival override (ISO UTC)', landingSite:'Landing site ID', refuelingSite:'Refueling site ID',
  fuelRequirements:'Fuel requirements', transferPoint:'Ground transfer point', transferDetails:'Transfer arrangements',
  handoverLocation:'Receiving handover point', maritimeRestrictions:'Maritime restrictions assessment',
};
export const coordinationProfiles = {
  standard:'Standard responses', refusal:'Receiving facility refuses', conditional:'Conditional facility acceptance',
  withdrawal:'Receiving facility withdraws', timeout:'Receiving facility does not respond', error:'Facility communications fail',
};
const aviationTypes = ['Helicopter','Fixed-wing'];
const marineTypes = ['Icebreaker','Rescue vessel','Rescue boat'];
const decisionNames = {
  PATIENT_ACCEPTANCE:'Patient acceptance', TRANSPORT_ACCEPTANCE:'Transport acceptance', VESSEL_COORDINATION:'Extraction arrangement',
  AVIATION_COORDINATION:'Aviation coordination', LANDING_SITE:'Landing site', REFUELING:'Refueling',
  EXTRACTION_FEASIBILITY:'Extraction feasibility', ICEBREAKER_ASSISTANCE:'Icebreaker assistance',
  MARITIME_COORDINATION:'Maritime coordination', GROUND_AMBULANCE:'Ground ambulance',
  PATIENT_TRANSFER:'Patient transfer', MEDICAL_HANDOVER:'Handover arrangements',
  OPERATOR_FLIGHT_PLAN:'Operator flight plan', MEDICAL_SUPPORT:'Medical team and equipment', AVIATION_SAR:'Aviation SAR coordination',
  PORT_ACCESS:'Port authorization', RESTRICTED_ACCESS:'Restricted-area authorization', BORDER_COORDINATION:'Border coordination',
  CUSTOMS_COORDINATION:'Customs coordination', INTERNATIONAL_SAR:'International SAR coordination',
};
const participantNames = {
  FACILITY:'Receiving facility', TRANSPORT_OPERATOR:'Transport operator', VESSEL_MASTER:'Vessel master',
  ATS_PARTICIPANT:'ATS participant via responsible operator', SITE_OPERATOR:'Landing site operator', FUEL_OPERATOR:'Fuel operator',
  ICEBREAKER_OPERATOR:'Icebreaker operator', MARITIME_PARTICIPANT:'Maritime coordination participant',
  AMBULANCE_OPERATOR:'Ground ambulance operator', TRANSFER_PARTICIPANT:'Transfer participant', MEDICAL_OPERATOR:'Medical operator',
  ARCC:'Aviation SAR coordination centre', PORT_CAPTAIN:'Port captain', AREA_AUTHORITY:'Designated restricted-area authority',
  BORDER_AUTHORITY:'Border authority', CUSTOMS_AUTHORITY:'Customs authority', SAR_PARTNER:'SAR coordination partner',
  'DEMO-WEATHER':'Weather data provider', 'DEMO-ICE':'Ice data provider',
};
export const issuerName = code => participantNames[code] || code || 'Awaiting source';

export function verifyRouting(config, extraIds = []) {
  const ids = config.requestRules.map(r => r.checkId);
  if (new Set(ids).size !== ids.length) throw Error('Duplicate coordination rule.');
  const grouped = config.groups.flatMap(group => group.decisionTypes);
  if (new Set(grouped).size !== grouped.length || grouped.length !== ids.length || grouped.some(id => !ids.includes(id)) ||
      config.groups.flatMap(group => group.feedTypes).some(id => !Object.hasOwn(feedExamples, id))) {
    throw Error('Invalid coordination display mapping.');
  }
  const done = new Set(extraIds), visiting = new Set();
  function visit(id) {
    if (visiting.has(id)) throw Error('Coordination dependency cycle: ' + id);
    if (done.has(id)) return;
    const rule = config.requestRules.find(r => r.checkId === id);
    if (!rule) throw Error('Missing coordination dependency: ' + id);
    if (!decisionIssuers[id] || !rule.recipientRole || !rule.requiredFields.length) throw Error('Incomplete rule: ' + id);
    visiting.add(id);
    rule.prerequisiteDecisions.forEach(visit);
    visiting.delete(id);
    done.add(id);
  }
  ids.forEach(visit);
}
verifyRouting(controllerRouting);
export const coordinationGroups = controllerRouting.groups;

const flagState = value => value == null ? 'unknown' : value ? 'yes' : 'no';
const reusableNodes = new Set(['PATIENT_ACCEPTANCE','TRANSPORT_ACCEPTANCE','VESSEL_COORDINATION','MEDICAL_HANDOVER',
  'LANDING_SITE','MEDICAL_SUPPORT','GROUND_AMBULANCE','PATIENT_TRANSFER']);
const stateOf = value => value ? 'yes' : 'no';
const present = value => value != null && value !== '' && (!Array.isArray(value) || value.length);
const pointOf = item => hasCoordinates(item) ? {lat:item.lat, lon:item.lon} : null;
const missionArea = (c, points) => ({id:'EXERCISE-AREA:' + c.id, points:points.filter(Boolean)});
const seedPoint = (c, q) => q?.feeds.VESSEL_POSITION?.payload?.vesselId === c.id ?
  {lat:q.feeds.VESSEL_POSITION.payload.latitude, lon:q.feeds.VESSEL_POSITION.payload.longitude} : pointOf(c);

export function planForCoordination(c, m, state, anchor, now) {
  const p = m.params, q = m.coordination;
  const facility = state.facilities.find(f => f.id === p.facility);
  const aircraft = state.fleet.find(a => a.id === p.transport && aviationTypes.includes(a.type));
  const marine = state.fleet.find(a => a.id === (p.rendezvousVessel ?? p.marineAsset) && !aviationTypes.includes(a.type));
  const missionCase={...c,mission:m};
  const capability=facilityCapability(missionCase,facility);
  const legs = p.mode === 'onboard' ? [] : [...p.legs];
  if(p.mode!=='onboard'&&p.rendezvousVessel&&marine&&!legs.some(type=>marineTypes.includes(type))){
    legs.unshift(marine.type.toLowerCase().includes('icebreaker')?'Icebreaker':'Rescue vessel');
  }
  const air = legs.some(t => aviationTypes.includes(t)), sea = legs.some(t => marineTypes.includes(t));
  const ground = legs.includes('Ground ambulance'), known = p.mode === 'onboard' || legs.length > 0;
  const moving = p.mode !== 'onboard';
  const positionFeed = q?.feeds.VESSEL_POSITION;
  const candidatePosition = seedPoint(c, q);
  const coverage = missionArea(c, [candidatePosition, pointOf(facility), pointOf(aircraft), pointOf(marine)]);
  const position = freshFeed(positionFeed, coverage, now) ? candidatePosition : pointOf(c);
  const area = missionArea(c, [position, pointOf(facility), pointOf(aircraft), pointOf(marine)]);
  const rendezvous=planRendezvous(missionCase,state.fleet,position);
  const pickupPoint=rendezvous ? rendezvous.point : position;
  const resource = air ? aircraft : marine;
  // Preserve the planner's distance, payload, range and readiness checks. Coordination
  // evidence is evaluated separately from the geometry of an already proposed option.
  const geometry = facility && aircraft && plans(missionCase, [facility], [aircraft],
    state.requests.filter(r => r.caseId !== c.id), {origin:position,rendezvous}).find(o => o.a?.id === aircraft.id);
  const depart = hasTimestamp(p.departureAt) ? new Date(p.departureAt).toISOString() : anchor;
  const overrideEta = hasTimestamp(p.eta) ? new Date(p.eta).toISOString() : null;
  const calculatedEta = geometry ? after(depart, geometry.eta * 60000) : null;
  const eta = overrideEta??(air&&(rendezvous||(!sea&&!ground&&legs.length===1))?calculatedEta:null);
  const deadline = hasTimestamp(p.deadline) ? new Date(p.deadline).toISOString() : null;
  const schedule = eta && timeMs(eta) > timeMs(depart) ? {departure:depart, arrival:eta} : null;
  const assessment = [...m.events].reverse().find(e => e.stage === 'assessment' && e.accepted);
  const medicalScope = {care:p.care ?? c.treatment, constraints:p.constraints ?? ''};
  const authorized = !!assessment && (assessment.medicalScope ?
    canonical(assessment.medicalScope) === canonical(medicalScope) :
    (medicalScope.care === c.treatment && !medicalScope.constraints));
  const method = p.extractionMethod || (rendezvous?'Exercise transfer at rendezvous':aircraft?'Exercise pickup at vessel':'');
  const landingSite = p.landingSite || (air ? p.facility : '');
  const siteIds = [landingSite, p.refuelingSite, p.transferPoint].filter(Boolean);
  const destination = facility?.id;
  const effective = name => {
    const message = q?.feeds[name];
    const expected = {MEDICAL_AVAILABILITY:destination,TRANSPORT_AVAILABILITY:resource?.id,
      INFRASTRUCTURE_AVAILABILITY:siteIds[0],VESSEL_POSITION:c.id}[name];
    const actualKey = {MEDICAL_AVAILABILITY:'facilityId',TRANSPORT_AVAILABILITY:'resourceId',
      INFRASTRUCTURE_AVAILABILITY:'siteId',VESSEL_POSITION:'vesselId'}[name];
    return freshFeed(message,area,now) && (!actualKey || expected && message.payload[actualKey] === expected) ? message : null;
  };
  const relevantFeeds = moving ? ['WEATHER','ICE','VESSEL_POSITION','NAVIGATION_WARNING',
    ...(air ? ['AIRSPACE_RESTRICTIONS'] : []), ...(destination ? ['MEDICAL_AVAILABILITY'] : []),
    ...(resource ? ['TRANSPORT_AVAILABILITY'] : []), ...(siteIds.length ? ['INFRASTRUCTURE_AVAILABILITY'] : [])] : [];
  const feeds = Object.fromEntries(relevantFeeds.map(name => [name, effective(name)]));
  const weather = feeds.WEATHER, ice = feeds.ICE;
  const environment = weather && ice ? {weather:weather.payload, ice:ice.payload} : null;
  const navigation = feeds.NAVIGATION_WARNING?.payload.warnings, airspace = feeds.AIRSPACE_RESTRICTIONS?.payload.restrictions;
  const advisoryBlock = [...(navigation ?? []), ...(airspace ?? [])].find(advisory => advisory.blocking === true);
  const handoverLocation = p.handoverLocation || destination;
  const maritimeRoute = sea ? p.route || (rendezvous&&marine?'Exercise rendezvous with '+marine.model:'') : '';
  const maritimeRestrictions=p.maritimeRestrictions||(rendezvous?'Exercise review of navigation advisories':'');
  const airspaceRequired=Object.hasOwn(p,'airspace') ? p.airspace : (air&&aircraft?true:null);
  const routeScope = [pointOf(aircraft),pickupPoint,pointOf(facility)].filter(Boolean);
  const payload = {
    facilityId:destination, medicalRequirements:authorized && medicalScope.care ? {
      reference:assessment.reference||assessment.id, care:medicalScope.care, priority:c.level,
      ...(capability?.reference?{capabilityReference:capability.reference}:{})
    } : null, eta,
    resourceId:resource?.id, patientTransportRequirements:{stretcher:c.stretcher,payloadKg:c.payload}, extractionPoint:moving ? pickupPoint : null, destination,
    vesselId:c.id, extractionArrangement:moving ? (method && {method,point:pickupPoint,...(rendezvous?{rendezvousVessel:rendezvous.id}:{}),...(p.routeDeviation ? {proposedDeviation:p.routeDeviation} : {})}) : {method:'On-board care'},
    aircraftId:aircraft?.id, flightRoute:geometry && {waypoints:routeScope, description:p.route || (rendezvous?'Exercise rendezvous flight':'Direct exercise route')},
    schedule, aircraftType:aircraft?.type, landingSite, refuelingSite:p.refuelingSite,
    fuelRequirements:p.fuelRequirements, extractionMethod:method, environment,
    icebreakerLeg:sea && marine && maritimeRoute && {resource:marine.id, route:maritimeRoute},
    maritimeRoute, restrictions:navigation && maritimeRestrictions ? {assessment:maritimeRestrictions,warnings:navigation} : null,
    groundLeg:ground && {destination}, transferPoint:p.transferPoint, transferDetails:p.transferDetails||(rendezvous&&marine?'Exercise transfer via '+marine.model:''),
    consecutiveLegs:legs, handoverLocation, transportConfiguration:resource && {resource:resource.id,legs},
  };
  const reserved=(kind,id)=>state.requests.some(r=>r.caseId!==c.id&&r.kind===kind&&r.resource===id&&r.status==='Accepted');
  const hard = [];
  if(moving&&!capability&&!state.facilities.some(f=>facilityCapability(missionCase,f))){
    hard.push({group:'MEDICAL',reason:'Record a receiving facility with confirmed capability for the required care.',hard:true,code:'NO_CAPABLE_FACILITY'});
  }else if(moving&&facility&&!capability){
    hard.push({group:'MEDICAL',reason:'The selected facility has no confirmed capability for the required care.',hard:true,code:'FACILITY_CAPABILITY_UNCONFIRMED',resourceId:destination});
  }
  if(moving&&rendezvous&&rendezvous.seaMinutes===null){
    hard.push({group:'TRANSPORT',reason:'Choose a rendezvous vessel with a known position.',hard:true,code:'RENDEZVOUS_POSITION_REQUIRED'});
  }else if(moving&&rendezvous&&!aircraft){
    hard.push({group:'TRANSPORT',reason:'Select an aircraft for the rendezvous-to-facility leg.',hard:true,code:'RENDEZVOUS_AIRCRAFT_REQUIRED'});
  }
  if (moving && (!facility || !known)) hard.push({group:!facility?'MEDICAL':'TRANSPORT',reason:'Select a receiving facility and transport itinerary.'});
  if (!authorized) hard.push({group:moving?'MEDICAL':'VESSEL',reason:'Record a current authorized medical assessment.'});
  if (moving && !schedule) hard.push({group:'TRANSPORT',reason:'Provide a departure and arrival estimate for the selected itinerary.'});
  if (!m.events.some(e => e.stage==='decision' && e.accepted)) hard.push({group:'VESSEL',reason:'Record the MRCC response decision.'});
  if (air && !geometry && aircraft && facility && pickupPoint && capability) hard.push({group:'TRANSPORT',reason:'The selected aircraft cannot serve this route under the exercise planner constraints.',hard:true,code:'AIRCRAFT_ROUTE_INFEASIBLE',resourceId:aircraft.id});
  if (air && geometry && eta && timeMs(eta)<timeMs(calculatedEta)) hard.push({group:'TRANSPORT',reason:'The selected arrival precedes the estimated itinerary time.',hard:true,code:'ARRIVAL_BEFORE_MINIMUM',resourceId:aircraft.id});
  if (moving && p.deadline && !deadline) hard.push({group:'MEDICAL',reason:'Enter the latest handover time in ISO format with a time zone.'});
  if (deadline && eta && timeMs(eta)>timeMs(deadline)) hard.push({group:'MEDICAL',reason:'Estimated arrival exceeds the latest handover time.',hard:true,code:'HANDOVER_DEADLINE',resourceId:destination});
  if (moving && eta && !m.events.some(e=>e.stage==='depart'&&e.accepted) && timeMs(eta)<=timeMs(now)) hard.push({group:'TRANSPORT',reason:'The proposed arrival has passed. Update the schedule.'});
  if (moving && facility && reserved('facility',facility.id)) {
    hard.push({group:'MEDICAL',reason:'The receiving facility is committed to another case.',hard:true,code:'RESOURCE_RESERVED',resourceId:facility.id});
  }
  if (sea && marine && reserved('transport',marine.id)) {
    hard.push({group:'TRANSPORT',reason:'The selected maritime resource is committed to another case.',hard:true,code:'RESOURCE_RESERVED',resourceId:marine.id});
  }
  if (sea && !marine) hard.push({group:'MARITIME',reason:'Select a maritime resource.'});
  if (feeds.MEDICAL_AVAILABILITY?.payload.availableICUBeds === 0 && /intensive|\bicu\b/i.test(medicalScope.care)) hard.push({group:'MEDICAL',reason:'The facility reports no ICU capacity.',hard:true,code:'NO_ICU_CAPACITY',resourceId:destination});
  if (feeds.TRANSPORT_AVAILABILITY?.payload.availability === 'UNAVAILABLE') hard.push({group:'TRANSPORT',reason:'The transport feed reports this resource unavailable.',hard:true,code:'TRANSPORT_UNAVAILABLE',resourceId:resource?.id});
  if (feeds.INFRASTRUCTURE_AVAILABILITY?.payload.availability === 'UNAVAILABLE') hard.push({group:'TRANSPORT',reason:'The infrastructure feed reports the site unavailable.',hard:true,code:'SITE_UNAVAILABLE',resourceId:siteIds[0]});
  if (advisoryBlock) hard.push({group:airspace?.includes(advisoryBlock)?'AVIATION':sea?'MARITIME':'TRANSPORT',reason:'A current route restriction is blocking execution.',hard:true,code:advisoryBlock.code});
  if (moving) {
    for (const [type,label,group] of [
      ['VESSEL_POSITION','Vessel position','VESSEL'],['NAVIGATION_WARNING','Navigation warning coverage','TRANSPORT'],
      ['AIRSPACE_RESTRICTIONS','Airspace restriction coverage','AVIATION'],['MEDICAL_AVAILABILITY','Facility availability','MEDICAL'],
      ['TRANSPORT_AVAILABILITY','Transport availability','TRANSPORT'],['INFRASTRUCTURE_AVAILABILITY','Infrastructure availability','TRANSPORT'],
    ]) {
      if (relevantFeeds.includes(type) && !feeds[type]) hard.push({group,reason:label+' needs a current update.'});
    }
  }
  // Conditions from the existing accepted exercise plan govern applicability.
  
  const applicability = {
    PATIENT_ACCEPTANCE: stateOf(moving), TRANSPORT_ACCEPTANCE: moving ? known ? 'yes':'unknown' : 'no',
    VESSEL_COORDINATION:'yes', AVIATION_COORDINATION: moving && !known ? 'unknown' : air ? flagState(airspaceRequired)==='unknown'?'unknown':'yes' : 'no',
    LANDING_SITE: moving && !known ? 'unknown':stateOf(air), REFUELING: air ? stateOf(!!(p.refuelingSite || p.fuelRequirements)) : 'no',
    EXTRACTION_FEASIBILITY:stateOf(moving), ICEBREAKER_ASSISTANCE:stateOf(sea && (p.iceSupport || legs.includes('Icebreaker'))),
    MARITIME_COORDINATION:moving && !known ? 'unknown':stateOf(sea), GROUND_AMBULANCE:stateOf(ground),
    PATIENT_TRANSFER:stateOf(legs.length > 1), MEDICAL_HANDOVER:stateOf(moving),
    OPERATOR_FLIGHT_PLAN:air?'yes':moving&&!known?'unknown':'no', MEDICAL_SUPPORT:stateOf(moving), AVIATION_SAR:air ? stateOf(!!p.airSAR) : 'no',
    PORT_ACCESS:stateOf(moving && !!p.port), RESTRICTED_ACCESS:stateOf(moving && !!p.restricted),
    BORDER_COORDINATION:stateOf(moving && !!p.border), CUSTOMS_COORDINATION:stateOf(moving && !!p.customs),
    INTERNATIONAL_SAR:stateOf(moving && !!p.international),
  };
  const targets = {
    VESSEL_POSITION:c.id, MEDICAL_AVAILABILITY:destination, TRANSPORT_AVAILABILITY:resource?.id,
    INFRASTRUCTURE_AVAILABILITY:siteIds[0],
  };
  return {missionId:c.id, moving, air, sea, ground, legs, known, destination, aircraft, marine, resource,
    position, area, targets, applicability, payload, hard, schedule, eta, rendezvous, flightMinutes:air&&geometry?geometry.flightMinutes:null,
    relevantFeeds, feeds, requiredThrough:eta ?? now,
    departure:depart, params:p, airspaceRequired, authorized, hydro: moving ? ['WEATHER','ICE'] : []};
}

const additions = [
  ['MEDICAL_SUPPORT','TRANSPORT','MEDICAL_OPERATOR',['patientTransportRequirements','destination'],[]],
  ['OPERATOR_FLIGHT_PLAN','TRANSPORT','TRANSPORT_OPERATOR',['aircraftId','flightRoute','schedule'],['TRANSPORT_ACCEPTANCE']],
  ['AVIATION_SAR','AVIATION','ARCC',['aircraftId','flightRoute','schedule'],['TRANSPORT_ACCEPTANCE']],
  ['PORT_ACCESS','MARITIME','PORT_CAPTAIN',['maritimeRoute','transferPoint'],[]],
  ['RESTRICTED_ACCESS','MARITIME','AREA_AUTHORITY',['routeReference'],[]],
  ['BORDER_COORDINATION','MARITIME','BORDER_AUTHORITY',['routeReference'],[]],
  ['CUSTOMS_COORDINATION','MARITIME','CUSTOMS_AUTHORITY',['routeReference'],[]],
  ['INTERNATIONAL_SAR','MARITIME','SAR_PARTNER',['routeReference'],[]],
].map(([checkId,group,recipient,requiredFields,prerequisiteDecisions])=>({checkId,group,recipient,requiredFields,prerequisiteDecisions}));
const ruleList = [...controllerRouting.requestRules.map(rule => ({
  ...rule, recipient:decisionIssuers[rule.checkId], group:coordinationGroups.find(g => g.decisionTypes.includes(rule.checkId)).id,
})), ...additions];

export function coordinationGraph(plan) {
  const p = plan.params;
  const values = {
    ...plan.payload, routeReference:p.route,
    handoverLocation:plan.payload.handoverLocation && {site:plan.payload.handoverLocation, facility:plan.destination},
  };
  const targets = {
    PATIENT_ACCEPTANCE:plan.destination, MEDICAL_HANDOVER:plan.destination, TRANSPORT_ACCEPTANCE:plan.resource?.id,
    VESSEL_COORDINATION:plan.missionId, AVIATION_COORDINATION:plan.aircraft?.id, LANDING_SITE:values.landingSite,
    REFUELING:values.refuelingSite, EXTRACTION_FEASIBILITY:plan.resource?.id, ICEBREAKER_ASSISTANCE:plan.marine?.id,
    MARITIME_COORDINATION:plan.marine?.id, GROUND_AMBULANCE:values.transferPoint, MEDICAL_SUPPORT:plan.resource?.id,OPERATOR_FLIGHT_PLAN:plan.aircraft?.id,
    AVIATION_SAR:plan.aircraft?.id, PORT_ACCESS:values.transferPoint,
  };
  const scopeExtra = {
    PATIENT_ACCEPTANCE:{deadline:p.deadline ?? null},
    TRANSPORT_ACCEPTANCE:{mode:p.mode,legs:plan.legs,marineAsset:plan.marine?.id ?? null,
      route:p.route || null, window:p.window || null},
    VESSEL_COORDINATION:{window:p.window || null, route:p.route || null},
    AVIATION_COORDINATION:{airspaceClearanceRequired:plan.airspaceRequired,restrictions:plan.feeds.AIRSPACE_RESTRICTIONS?.payload.restrictions ?? null},
    GROUND_AMBULANCE:{patientTransportRequirements:values.patientTransportRequirements},
    MEDICAL_SUPPORT:{careReference:values.medicalRequirements?.reference ?? null},
    EXTRACTION_FEASIBILITY:{route:p.route || null,window:p.window || null,point:plan.position},
    ICEBREAKER_ASSISTANCE:{position:plan.position,restrictions:values.restrictions ?? null},
    MARITIME_COORDINATION:{position:plan.position,ice:plan.feeds.ICE?.payload ?? null},
  };
  const makeNode = (rule, key, target, payload, label = decisionNames[rule.checkId]) => {
    const applicability = plan.applicability[rule.checkId];
    const missing = rule.requiredFields.filter(f => !present(payload[f]));
    if (rule.checkId==='PATIENT_TRANSFER'&&!target) missing.push('transfer participant');
    if (rule.checkId==='MEDICAL_SUPPORT' && !values.medicalRequirements) missing.push('medicalRequirements');
    const scope = {...payload, ...scopeExtra[rule.checkId], target, recipient:rule.recipient};
    return {key, checkId:rule.checkId, label, group:rule.group, recipient:rule.recipient, target:target || rule.recipient,
      payload:{...payload,...scopeExtra[rule.checkId]}, scope, scopeFingerprint:fingerprint(scope), missing, applicability,
      prerequisites:rule.prerequisiteDecisions, blocking:true, reusable:reusableNodes.has(rule.checkId), validThrough:plan.requiredThrough};
  };
  return ruleList.flatMap(rule => {
    const payload = Object.fromEntries(rule.requiredFields.map(key => [key, values[key] ?? null]));
    if (rule.checkId !== 'PATIENT_TRANSFER' || plan.legs.length < 2) return [makeNode(rule,rule.checkId,targets[rule.checkId],payload)];
    return plan.legs.slice(1).flatMap((to, i) => {
      const pair = [plan.legs[i],to];
      const resourceFor = leg => aviationTypes.includes(leg)?plan.aircraft?.id:marineTypes.includes(leg)?plan.marine?.id:values.transferPoint;
      return pair.map((leg, side) => makeNode(rule,'PATIENT_TRANSFER:' + i + ':' + side,
        resourceFor(leg), {...payload,consecutiveLegs:pair,transferRole:side?'receiving':'outgoing'},
        'Transfer · ' + (side?'receiving ':'outgoing ') + leg));
    });
  });
}

export function hydroState(plan, q, now) {
  if (!plan.hydro.length) return null;
  if (plan.hydro.every(type => freshFeed(plan.feeds[type], plan.area, now,plan.requiredThrough))) return 'UPDATED';
  return plan.hydro.some(type => q?.feeds[type]) ? 'STALE' : 'UNAVAILABLE';
}
