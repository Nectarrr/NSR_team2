import c048 from '../Polar-Dispatch/C-048.json' with {type:'json'};
import nsr109 from '../Polar-Dispatch/NSR-109.json' with {type:'json'};
import {caseSeed, facilitySeed, fleetSeed, parseCase, plans} from '../Polar-Dispatch/lib/dispatch.mjs';

export const scenarios = {
  D: {
    name: 'Direct evacuation', versions: ['X', 'Y'], seconds: 240,
    setup: 'Start with a registered case and the clinician’s advice.',
    task: 'Check the vessel position, document the assessment and MRCC decision, and coordinate the earliest feasible evacuation. Send the readiness report with the receiving facility, aircraft, UTC ETA and both provider references.',
  },
  W: {
    name: 'Hospital withdrawal', versions: ['X', 'Y'], seconds: 240,
    setup: 'Take over a confirmed evacuation before departure.',
    task: 'Monitor the plan. If it becomes invalid, issue a hold, release affected commitments and coordinate the alternative. Send the revised report with the facility, aircraft, UTC ETA and both provider references.',
  },
  R: {
    name: 'Rendezvous transfer', versions: ['X', 'Y', 'Z'], seconds: 180,
    setup: 'Take over an evacuation after departure, before the sea-to-air transfer.',
    task: 'Keep the receiving hospital informed. If the transfer reports disagree, establish who has the patient and send the revised UTC ETA with the receiving crew’s reference. Record transfer, arrival and hospital receipt as each is confirmed.',
  },
};

export const procedures = {
  A: {name: 'A · Separate tools', instruction: 'Coordinate the operation through the incident log, vessel traffic, resources and communications. Work in parallel where appropriate.'},
  M: {name: 'M · Explicit follow-up', instruction: 'The MRCC owns each open transfer until both parties confirm it. Track what is outstanding, contact the responsible party when confirmation is missing and reconcile conflicting reports in the case record.'},
  P: {name: 'P · Polar Dispatch', instruction: 'Use the integrated workspace. The MRCC owns each open transfer until both parties confirm it. Track what is outstanding, contact the responsible party when confirmation is missing and reconcile conflicting reports in the case record.'},
};

export const directChecks = [
  {key:'PATIENT_ACCEPTANCE', name:'Patient acceptance', party:'Receiving desk'},
  {key:'MEDICAL_HANDOVER', name:'Handover arrangements', party:'Receiving desk'},
  {key:'TRANSPORT_ACCEPTANCE', name:'Transport acceptance', party:'Air operator'},
  {key:'EXTRACTION_FEASIBILITY', name:'Extraction feasibility', party:'Air operator'},
  {key:'MEDICAL_SUPPORT', name:'Medical team and equipment', party:'Medical operator'},
  {key:'VESSEL_COORDINATION', name:'Vessel coordination', party:'Vessel master'},
  {key:'LANDING_SITE', name:'Landing site availability', party:'Landing site'},
  {key:'OPERATOR_FLIGHT_PLAN', name:'Operator flight plan', party:'Air operator', dependent:true},
  {key:'AVIATION_COORDINATION', name:'Aviation coordination', party:'Aviation desk via air operator', dependent:true},
];

const facility = (id, changes = {}) => ({...facilitySeed.find(f => f.id === id), ...changes});
const asset = (id, changes = {}) => ({...fleetSeed.find(a => a.id === id), ...changes});
export const stamp = ms => new Date(ms).toISOString();
export const minute = iso => iso?.slice(11,16) ?? '';
const candidateETA = (departure, option) => stamp(Date.parse(departure) + option.eta * 60_000);

function cleanCase(c, start, id, vessel) {
  return {...c, id, vessel, time:stamp(start - 240_000), registeredAt:stamp(start - 180_000)};
}

function direct(version, start) {
  const x = version === 'X';
  const c = cleanCase(caseSeed.find(c => c.id === 'NSR-023'), start, 'NSR-023-' + version,
    x ? 'MV Polar Star' : 'MV Arctic Passage');
  if (!x) Object.assign(c, {lat:72.76, lon:125.58});
  const facilities = [facility('MED-013'), facility('MED-010')];
  const fleet = x ? [asset('POL-01'), asset('POL-02'), asset('HEL-03')] : [
    asset('POL-01', {base:'Cape staging point',lat:77.7,lon:104.25,range:1_000}),
    asset('POL-02', {base:'Tiksi exercise base',lat:71.7,lon:128.91,range:900}),
    asset('HEL-03'),
  ];
  const expected = {facilityId:'MED-013', aircraftId:x?'POL-01':'POL-02'};
  return {c, facilities, fleet, expected, assessment:'TMAS-D-' + version};
}

function withdrawal(version, start) {
  const x = version === 'X';
  const c = cleanCase(parseCase(c048), start, 'C-048-' + version, x ? 'MV Nord' : 'MV Lena Trader');
  if (!x) Object.assign(c, {lat:77.52,lon:104.48});
  const care = [{diagnosis:c.diagnosis,treatment:c.treatment}];
  const original = facility('MED-010', {id:x?'MED-010':'EX-W20', name:x?'Taymyr District Hospital No. 1':'Cape Medical Centre (exercise)',services:care});
  const alternate = facility('MED-013', {id:x?'MED-013':'EX-W21', name:x?'Bulun Central District Hospital':'East Basin Surgical Centre (exercise)',services:care});
  const initial = {facilityId:original.id,aircraftId:'POL-02'};
  const expected = {facilityId:alternate.id,aircraftId:'POL-02'};
  return {c, facilities:[original, alternate], fleet:[asset('POL-02')], initial, expected, assessment:'TMAS-W-' + version};
}

function rendezvous(version, start) {
  const index = 'XYZ'.indexOf(version);
  const c = cleanCase(parseCase(nsr109), start, 'NSR-109-' + version,
    ['MV Arctic Beacon','MV Polar Meridian','MV Tundra Spirit'][index]);
  const ship = asset('EX-SAR-01',{id:['EX-SAR-01','EX-SAR-12','EX-SAR-23'][index],
    model:['East Siberian rescue vessel','Rescue vessel Severnaya','Rescue vessel Bereg'][index] + ' (exercise)'});
  const aircraft = asset('HEL-04',{id:['HEL-04','HEL-14','HEL-24'][index]});
  const receiving = facility('EX-HUB-01',{id:['EX-HUB-01','EX-HUB-02','EX-HUB-03'][index],
    name:['East Siberian Specialist Hub','Cape Specialist Hub','Northeast Referral Centre'][index] + ' (exercise)'});
  const old = {aircraftId:'HEL-90',facilityId:'EX-HUB-90'};
  const fleet = [ship, aircraft, asset('HEL-04',{id:old.aircraftId,ready:false})];
  const facilities = [receiving, facility('EX-HUB-01',{id:old.facilityId,name:'Previous referral site (exercise)',available:false})];
  const initial = {facilityId:receiving.id, aircraftId:aircraft.id, shipId:ship.id};
  return {
    c, facilities, fleet, initial, old, expected:initial, assessment:'TMAS-R-' + version,
    holder:version==='Y'?aircraft.id:ship.id, crewReference:['RX17','RY42','RZ63'][index],
  };
}

export function exercise(code, version, start) {
  const setup = ({D:direct,W:withdrawal,R:rendezvous})[code](version, start);
  const {c, facilities, fleet, expected, initial} = setup;
  const departure = stamp(start + (code==='R' ? -95_000 : 600_000));
  const m = {
    revision:1,
    params:{
      mode:'planning', facility:'', transport:'', legs:[], care:c.treatment, env:{}, airspace:true,
      departureAt:departure, extractionMethod:code==='R'?'Rendezvous transfer':'Exercise hoist pickup',
    },
    checks:{}, audit:[], events:[], deviations:[],
  };
  if (code==='R') m.params.rendezvousVessel = initial.shipId;
  c.mission = m;

  const proposed = plans(c, facilities, fleet, []);
  const minimum = proposed.find(p => p.f.id===expected.facilityId && p.a?.id===expected.aircraftId);
  if (!minimum) throw new Error('The expected scenario itinerary is infeasible.');
  const targetETA = candidateETA(departure, minimum);
  const oldRoute = initial && proposed.find(p => p.f.id===initial.facilityId && p.a?.id===initial.aircraftId);
  if (initial && !oldRoute) throw new Error('The initial scenario itinerary is infeasible.');
  const initialETA = initial ? candidateETA(departure, oldRoute) : null;
  const revisedETA = code==='R' ? stamp(Date.parse(initialETA) + (version==='Z'?25:20)*60_000) : null;
  const options = proposed.map(p => ({
    facilityId:p.f.id, aircraftId:p.a?.id ?? null, km:Number.isFinite(p.total)?Math.round(p.total):null,
    eta:p.a?minute(candidateETA(departure,p)):null, minutes:p.a?Math.ceil(p.eta):null,
  }));
  return {...setup, departure, targetETA, initialETA, revisedETA, options};
}

export const schedule = [
  {practice:'A', R:['AX','MY','PZ'], rest:['ADX','PWY','PDY','AWX']},
  {practice:'P', R:['AX','PY','MZ'], rest:['PDX','AWY','ADY','PWX']},
  {practice:'P', R:['MX','AY','PZ'], rest:['AWX','PDY','PWY','ADX']},
  {practice:'A', R:['MX','PY','AZ'], rest:['PWX','ADY','AWY','PDX']},
  {practice:'A', R:['PX','AY','MZ'], rest:['ADY','PWX','PDX','AWY']},
  {practice:'P', R:['PX','MY','AZ'], rest:['PDY','AWX','ADX','PWY']},
];
