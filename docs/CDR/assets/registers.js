import {exchanges} from "./capella/es3.js";

export const risks = [
  ["R1","Emergency report issues",3,4,"MRCC, ship master","Confirm receipt and exchange updated case details.","Control + Accept"],
  ["R2","Misinterpretation of the case",5,2,"TMAS, nurse, ship doctor","Exchange updated case details, use clinician-reviewed scenarios and analyse disagreements.","Control + Delegate"],
  ["R3","Medical rescue crew unavailable",5,1,"Medical rescue staff providers","Audit qualifications and mobilise a backup crew.","Control + Delegate"],
  ["R4","Evacuation transport unavailable",5,3,"Transport operator, transport coordinator","Review availability records and exercise simultaneous demand.","Control"],
  ["R5","First-aid equipment unavailable",3,2,"Ship master, medical crew","Audit before departure, rehearse replenishment and base TMAS advice on the actual inventory.","Control + Delegate"],
  ["R6","Patient deterioration on board",3,3,"Ship master, ship doctor, nurse","Exercise delayed rescue and verify equipment endurance.","Control + Delegate"],
  ["R7","Patient deterioration during flight",3,2,"Flight operator, medical rescue crew","Simulate deterioration and rehearse power or oxygen interruption.","Control"],
  ["R8","Vessel or medical hub unreachable",5,2,"Flight operator, ship master, response centre","Assess route coverage and extraction. Use an icebreaker rendezvous or divert the vessel.","Avoid + Control"],
  ["R9","Suitable medical facility unavailable",5,2,"Medical network coordinator","Verify capability and acceptance during the exercise. Choose an alternate before committing transport where practicable.","Control + Delegate"],
  ["R10","Regulatory non-compliance",4,1,"Compliance lead, authorised operators","Verify applicable approvals for the configuration.","Avoid"],
  ["R11","Vessel–MRCC miscommunication",5,4,"MRCC, ship master","Exercise wrong coordinates, lost links and language barriers. Confirm position and switch channels under an agreed procedure.","Control"]
];
export const a0 = [
  ["A1","Report the emergency","Patient data","Case data to A2"],
  ["A2","Assess the situation and determine a rescue plan","Case data","Rescue plan to A3; treatment advice and plan to A4"],
  ["A3","Allocate rescue resources for the mission","Rescue plan","Mission tasking and destination; available resources"],
  ["A4","Stabilise and prepare patient for evacuation","Patient; treatment advice and plan","Stabilized patient to A5"],
  ["A5","Evacuate the patient to the hospital","Stabilized patient; tasking and available resources","Patient, ETA and patient condition to A6"],
  ["A6","Receive the patient and start definitive care","Patient; ETA and patient condition","Patient with medical record receiving the appropriate level of care"]
];
export const a2 = [
  ["A21","Receive and validate case data"],
  ["A22","Assess route feasibility and extraction time window"],
  ["A23","Assess clinical urgency and define medical conditions for evacuation"],
  ["A24","Develop and compare medical response and evacuation options"],
  ["A25","Define receiving facility requirements"],
  ["A26","Select evacuation plan, backups and mission requirements"]
];
export const stakeholderGroups = [
  ["Patients & crews","S1, S2, S6","Timely access to physician help and appropriate care"],
  ["Medical providers","S12, S13, S14","Continuity of care and timely handover"],
  ["Rescue operators","S9, S10, S11","Safe and feasible execution and transport management"],
  ["MRCC","S8","Timely case registration and allocation of tasks"],
  ["Authorities","S19–S24","Lawful operation and clear accountability"]
];
const table = (title,source,columns,rows) => ({title,source,columns,rows});
const dsmNames=[
  "Ship / onboard care", "MRCC", "Telemedicine centre", "Flight operations",
  "Patient air transport", "Medical cargo delivery", "Icebreaker", "Receiving hospital"
];
const dsmEntries=[
  [[2,3,5],[6]], [[1,3],[]], [[1,2,7],[4,8]], [[5,6],[3]],
  [[1,3,8],[]], [[3],[1]], [[2],[]], [[4],[2]]
];
const dsmRows=dsmNames.map((name,i)=>[
  (i+1)+" "+name,
  ...dsmNames.map((_,j)=>i===j ? "—" : dsmEntries[i][0].includes(j+1) ? "●"
    : dsmEntries[i][1].includes(j+1) ? "?" : "")
]);
export const tables = {
  baseline: table("Ambulance System Baseline","Ambulance System PDR · pp. 3, 5–6",["Topic","Baseline"],[
    ["Objective","Handover from an NSR vessel to a clinically capable facility within a case-specific acceptable time window, using authorised resources under safety and regulatory constraints."],
    ["Functional scope","Emergency reporting, case assessment and planning, resource allocation, stabilisation, evacuation and transfer to definitive care."],
    ["Representative paths","ES-1 treatment aboard ship; ES-2 direct evacuation to hospital; ES-3 evacuation via the nuclear icebreaker."],
    ["Logical architecture","Telemedicine centre, flight operations centre, patient air transport and medical cargo air delivery."]]),
  idefA0: table("IDEF0 A0 · Ambulance System","Ambulance System PDR · p. 55 · selected inputs and outputs",["Node","Function","Selected inputs","Selected outputs"],a0),
  idef: table("IDEF0 A2 · Assess situation and determine rescue plan","IDEF0_A2 Diagram · 26 Oct 2026 working draft",["Node","Function"],a2),
  icom: table("IDEF0 A2 · Inputs, controls, outputs and mechanisms","IDEF0_A2 Diagram · 26 Oct 2026 working draft",["ICOM","Items"],[
    ["Inputs","Case data"],
    ["Controls","Weather and ice conditions; laws and rules; medical protocols and standards"],
    ["Outputs","Rescue plan to A3; treatment advice and plan to A4"],
    ["Mechanisms","Ship crew, shipmaster and ship doctor; MRCC; Ambulance System (TMAS, doctors, helicopters)"]]),
  oa: table("Operational exchanges and actors","Gate 2 traceability matrix · OAB and representative scenarios",["From","To","Exchange or transfer","Context"],[
    ["Shipmaster","MRCC","Medical alert","Shared opening"],
    ["Shipmaster","TMAS doctor","Clinical data","Shared opening"],
    ["MRCC","TMAS doctor","Case data","Shared opening"],
    ["TMAS doctor","Ship doctor","Treatment advice","Shared assessment"],
    ["TMAS doctor","MRCC","Urgency class, destination","Shared assessment"],
    ["MRCC","Nuclear icebreaker","Meeting request","Icebreaker mission"],
    ["Nuclear icebreaker","MRCC","Meeting confirmation","Icebreaker mission"],
    ["TMAS doctor","Icebreaker doctor","Treatment plan","Icebreaker mission"],
    ["MRCC","Hospital","Pre-alert","Final ES-3, before the transfer"],
    ["Ship","Nuclear icebreaker","Patient","Icebreaker mission"],
    ["Nuclear icebreaker","EMERCOM aviation","Stabilized patient","Icebreaker mission"],
    ["EMERCOM aviation","Hospital","Patient, medical record","Evacuation handover"]]),
  dsm: table("Design Structure Matrix","Ambulance System PDR · p. 24 · ● interface · ? possible interface",
    ["Participant",...dsmNames.map((name,i)=>(i+1)+" "+name)],dsmRows),
  interfaces: table("ES-3 exchange register","Capella NSR_Evacuation · final ES-3 sending order",["Event","Exchange","Direction","Sending → receiving function"],
    Object.entries(exchanges).map(([id,row])=>[id,...row])),
  risk: table("Risk register","CDR risk matrix and treatment register",["ID","Risk","Impact","Probability","Operational owner","Control","Treatment"],risks),
  actions: table("Open CDR evidence","PDR Feedback and CDR Action Plan · pp. 18–20; Gate 7 review",["Area","Evidence to confirm"],[
    ["Configuration","Controlled manifest, version compatibility and change-control example"],
    ["Mission feasibility","Nominal and contingency budget; constraints and assumptions"],
    ["Interfaces","Interface register and approval status"],
    ["Risks","Owners, triggers, controls, residual rating and evidence"],
    ["V&V","Run results, criterion, test conditions and coverage"]]),
  verification: table("Verification criteria and planned evidence","Ambulance System PDR · p. 63 · planned evidence",["Requirement","Criterion","Method","Planned evidence"],[
    ["SyR-02","Physician assigned within 10 min for each referral","Test","20 simulated referrals"],
    ["SyR-09","Urgency class and destination within 60 min for ≥90% of cases","Test + Analysis","Exercises and 12-month registry analysis"],
    ["SyR-17","Remote consultation available for ≥99.5% of annual hours","Analysis + Test","Reliability analysis and 30-day availability test"],
    ["SyR-2 (PDR label)","Medical cargo maintained at +2 to +25 °C","Test","Temperature log at −45 °C ambient"],
    ["SyR-36","Flight possible by day, by night and in polar night","Demonstration + Test","Night-flight test during polar night"],
    ["SyR-45","Transport over 1,000 km within 5 h of embarkation","Test + Analysis","Flight test and mission-duration analysis"],
    ["SyR-47","Complete medical record accompanies handover","Inspection","Hospital handover-record inspection"],
    ["SyR-49","Every patient-data exchange meets the documented protections","Inspection","Clinical data, case data, treatment plan and handover audit"]]),
  configuration: table("Configuration baseline","Ambulance System PDR · pp. 42–44; current CDR browser review",["Item","Recorded practice or snapshot"],[
    ["Capella","Team tool baseline 7.1.0; the inspector shows the fingerprint of the final NSR_Evacuation snapshot"],
    ["Model changes","Git branches, pull requests and explicit commit descriptions"],
    ["Approved baseline","PDR places ready-for-release material on main; current CDR release manifest requires confirmation"],
    ["ConOps","Gate 6 approved ES-3 implementation and separate Capella evidence"]]),
  delivery: table("Delivery and ownership","Ambulance System PDR · pp. 46, 48 · PDR assignment baseline",["Owner","Post-PDR responsibility"],[
    ["Ivan Kubyshkin","Capella model, SA/LA maturity, PA and traceability"],
    ["Evgeniya Nekhorina","ConOps, WBS, schedule and CDR action register"],
    ["Ilya Niafiodau","Scope and goals, risk and mitigation, document configuration"],
    ["Sergey Nikolaev","Interface register, prototype, verification evidence"],
    ["Whole team","Integrate requirements, model and verification evidence; cross-review"]])
};
