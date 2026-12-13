// Operational projection of the source model. Traceability lives in TRACEABILITY.md.
export const initial = "PATIENT ONBOARD, ISOLATED FROM APPROPRIATE CARE";
export const target = "Clinically appropriate care from a licensed provider within the case-specific time window.";
export const defaultPath = "ice";
export const completeStatus = "Appropriate care received";
export const medicinesReceived = "Onboard · appropriate medicines received";
export const pathways = {
  direct: { name: "Direct evacuation", route: "Ship → aircraft → hospital", diagram: "ES-2" },
  ice: { name: "Icebreaker-assisted evacuation", route: "Ship → icebreaker → aircraft → hospital", diagram: "ES-3" },
  supply: { name: "Medical supply delivery", route: "Hospital → drone → icebreaker → ship", diagram: "ES-1" },
};

const info = (from, to, label) => ({from, to, label, kind: "info"});
const alert = (from, to, label) => ({from, to, label, kind: "alert"});
const beat = (seconds, text, effect = {}) => ({
  seconds: Math.max(seconds * 1.4, 3.1, text.split(/\s+/).length / 4.2 + .5),
  text,
  ...effect,
});
const stage = (label, title, beats) => ({label, title, beats});
const vessel = "Ship";
const medical = "Medical aviation";
const hospital = "Receiving hospital";
const breaker = "Nuclear icebreaker";
const idlePatient = {
  location: vessel, assessment: "Not started", care: "Not yet determined",
  access: "Isolated", record: "Not yet received", status: "Onboard",
};

const primary = {id: "hospital", name: "Hospital A"};
const alternate = {id: "hospitalB", name: "Hospital B"};
const receivingHospital = firstHospitalDeclines => firstHospitalDeclines ? alternate : primary;
const helicopter = {mesh: "heli", name: "Helicopter A"};
const airplane = {mesh: "cesna_airplane", name: "Airplane"};
const drone = {mesh: "drone_gltf", name: "Drone"};

export function aircraftFor(path, revised, destination) {
  if (path === "supply") return drone;
  return revised || destination === alternate.id ? airplane : helicopter;
}

function receivingCare(firstHospitalDeclines) {
  const choice = receivingHospital(firstHospitalDeclines);
  const request = facility => beat(1.3, `MRCC requests patient acceptance from ${facility.name}.`, {
    focus: facility.id, flows: [info("mrcc", facility.id, "Acceptance request")], previewDestination: facility.id,
    mission: {facility: `${facility.name} · requested`, candidate: facility.id, facilityDeclined: false},
  });
  return [
    request(primary),
    ...(firstHospitalDeclines ? [
      beat(1.3, "Hospital A declines. MRCC identifies the next suitable facility.", {
        focus: "mrcc", flows: [{...info(primary.id, "mrcc", "Facility declined"), kind: "decline"}],
        mission: {facility: "Hospital A · declined", facilityDeclined: true, primaryDeclined: true},
      }),
      request(alternate),
    ] : []),
    beat(1.4, `${choice.name} confirms it can receive the patient.`, {
      focus: "mrcc", flows: [info(choice.id, "mrcc", "Patient accepted")], previewDestination: choice.id,
      mission: {facility: `${choice.name} · accepted`, destination: choice.id, facilityDeclined: false},
    }),
  ];
}
const idleMission = {
  case: "Not initiated", strategy: "Pending", plan: "Not started",
  transport: "Unassigned", facility: "Pending", authorization: "Pending",
  readiness: "Pending", disruption: "None",
};

export const stages = [
  stage("Context", "Operational context",
    () => [beat(1, "")]),
  stage("Report", "Emergency report",
    () => [
      beat(1.05, "Medical emergency identified aboard the ship.", {
        focus: "patient", pulse: "medical", patient: {assessment: "Required", status: "In emergency"},
        mission: {case: "Alert pending"},
      }),
      beat(1.35, "The Shipmaster reports the emergency to MRCC.", {
        focus: "mrcc", flows: [alert("ship", "mrcc", "Medical alert")],
      }),
      beat(.8, "MRCC registers the case and starts assessment.", {
        focus: "mrcc", mission: {case: "Registered"},
        flows: [alert("ship", "mrcc", "Medical alert")], holdFlows: true,
      }),
    ]),
  stage("Assess", "Medical & situation assessment",
    () => [
      beat(1.6, "The ship sends clinical data and MRCC refers the case to TMAS.", {
        focus: "tmas", flows: [info("ship", "tmas", "Clinical data"), info("mrcc", "tmas", "Case data")],
        patient: {assessment: "In progress", status: "Remote assessment underway"}, mission: {case: "Assessing"},
      }),
      beat(1.6, "MRCC reviews positions, onboard capabilities, weather and resource status.", {
        focus: "mrcc", flows: [
          info("ship", "mrcc", "Ship status"),
          info("ice", "mrcc", "Icebreaker status"),
          info("weather", "mrcc", "Weather & ice"),
          info("aviation", "mrcc", "Transport options"),
          info("hospital", "mrcc", "Hospital status"),
        ],
      }),
      beat(1.9, "TMAS sends first-aid advice to the Ship doctor.", {
        focus: "ship", flows: [info("tmas", "ship", "Treatment advice")],
        patient: {record: "Case record started", access: "Interim care"},
      }),
      beat(.7, "TMAS recommends urgency and destination to MRCC.", {
        focus: "mrcc", flows: [info("tmas", "mrcc", "Urgency and destination")],
        patient: {assessment: "Complete", care: "Identified by TMAS", status: "Remotely assessed"},
        mission: {case: "Assessed"},
      }),
    ]),
  stage("Decide", "Response strategy",
    path => [
      beat(1.5, "Review strategy.", {
        focus: "mrcc", routes: "all",
      }),
      beat(1.4, "The MRCC operator selects the response strategy.", {
        focus: "mrcc", routes: "active",
      }),
      beat(.7, "The chosen strategy now drives planning.", {
        focus: "mrcc", pulse: "operational", routes: "active",
        patient: {care: path === "supply" ? "Onboard treatment" : "Receiving facility"},
        mission: {
          case: "Response selected", strategy: pathways[path].name,
          facility: path === "supply" ? "N/A" : "Candidate",
          authorization: "Pending",
        },
      }),
    ]),
  stage("Plan", "Mission planning",
    (path, revised, firstHospitalDeclines) => path === "supply" ? [
      beat(1.45, "MRCC asks the hospital to prepare the medical supplies.", {
        focus: "hospital", flows: [info("mrcc", "hospital", "Supply preparation request")],
        mission: {case: "Planning", plan: "Sourcing supplies"},
      }),
      beat(1.45, "MRCC requests a drone for the hospital-to-icebreaker leg.", {
        focus: "aviation", flows: [info("mrcc", "aviation", "Cargo flight request"), info("weather", "aviation", "Forecast briefing")],
        mission: {transport: "Requested"},
      }),
      beat(1.25, "MRCC asks the icebreaker to carry the cargo onward to the ship.", {
        focus: "ice", routes: "active", flows: [info("mrcc", "ice", "Supplies delivery request")],
        mission: {plan: "Supply route planned"},
      }),
    ] : [
      beat(1.55, "MRCC identifies a hospital that can provide the required care.", {
        focus: "mrcc",
        mission: {case: "Planning", plan: revised ? "Replanning" : "Evaluating candidates", transport: "Unassigned"},
      }),
      ...receivingCare(firstHospitalDeclines),
      beat(1.45, "MRCC requests transport for the accepted hospital. Aviation receives the weather briefing.", {
        focus: "aviation", flows: [info("mrcc", "aviation", "Mission tasking"), info("weather", "aviation", "Forecast briefing")],
        mission: {transport: "Requested"},
      }),
      beat(.8, `${aircraftFor(path,revised,receivingHospital(firstHospitalDeclines).id).name} confirmed for the accepted hospital.`, {
        routes: path === "ice" ? undefined : "active",
        compareDestinations: firstHospitalDeclines,
        focus: "mrcc",
        flows: [info("aviation", "mrcc", "Transport confirmed")],
        mission: {plan: path === "ice" ? "Transport confirmed" : revised ? "Revised plan confirmed" : "Plan confirmed",
          transportConfirmed: true, transport: `${aircraftFor(path,revised,receivingHospital(firstHospitalDeclines).id).name} confirmed`},
      }),
      ...(path === "ice" ? [
        beat(1.35, "Direct ship pickup is infeasible. MRCC requests an icebreaker rendezvous.", {
          focus: "ice", flows: [info("mrcc", "ice", "Meeting request")],
          mission: {plan: "Rendezvous requested"},
        }),
        beat(1.25, "The icebreaker confirms the rendezvous to MRCC.", {
          focus: "mrcc", routes: "active", flows: [info("ice", "mrcc", "Meeting confirmation")],
          mission: {plan: "Rendezvous confirmed"},
        }),
        beat(.9, "MRCC informs TMAS of the response decision.", {
          focus: "tmas", flows: [info("mrcc", "tmas", "Response decision")],
        }),
        beat(1.05, "TMAS sends the treatment plan to the icebreaker's doctor.", {
          focus: "ice", routes: "active", flows: [info("tmas", "ice", "Treatment plan")],
          mission: {plan: revised ? "Revised plan confirmed" : "Plan confirmed"},
        }),
      ] : []),
    ]),
  stage("Prepare", "Preparation & authorization",
    path => path === "supply" ? [
      beat(1.6, "The hospital prepares the supplies and reports that the cargo is ready.", {
        focus: "hospital", cargo: "hospital", flows: [info("hospital", "mrcc", "Cargo ready")],
        patient: {status: "Receiving onboard care"}, mission: {readiness: "Preparing", plan: "Cargo ready"},
      }),
      beat(1.3, "The icebreaker confirms it is ready to receive the cargo.", {
        focus: "ice", cargo: "hospital", flows: [info("ice", "mrcc", "Icebreaker ready")],
      }),
      beat(1.3, "Aviation confirms a drone is available for the cargo flight.", {
        focus: "aviation", routes: "active", cargo: "hospital", flows: [info("aviation", "mrcc", "Transport confirmed")],
        mission: {case: "Ready", plan: "Supply mission ready", transport: "Drone confirmed", transportConfirmed: true, readiness: "Operator confirmed"},
      }),
    ] : [
      beat(1.25, "The Ship doctor stabilizes the patient while the transport team prepares.", {
        focus: "ship", routes: "active", patient: {status: "Stabilization underway"}, mission: {readiness: "Preparing", plan: "Preparing for dispatch"},
      }),
      beat(1.15, "Aviation submits its flight plan to Rosaviation.", {
        focus: "clearance", routes: "active", flows: [info("aviation", "clearance", "Flight plan")],
        mission: {authorization: "Requested", plan: "Awaiting flight acceptance"},
      }),
      beat(1.15, "Rosaviation returns flight acceptance.", {
        focus: "aviation", routes: "active", flows: [info("clearance", "aviation", "Flight acceptance")],
        mission: {authorization: "Accepted", plan: "Flight accepted"},
      }),
      beat(1.15, "Aviation reports ETA to MRCC. The ship receives the evacuation notice.", {
        focus: "mrcc", routes: "active", flows: [info("aviation", "mrcc", "Flight ETA"), info("mrcc", "ship", "Evacuation notice")],
      }),
      beat(1.1, "The hospital is pre-alerted. The operator confirms the simulated readiness checks.", {
        focus: "hospital", routes: "active", flows: [info("mrcc", "hospital", "Hospital pre-alert")],
        patient: {status: "Stabilized"},
        mission: {case: "Ready", plan: "Ready for dispatch", readiness: "Operator confirmed"},
      }),
    ]),
  stage("Execute", "Mission execution",
    (path, revised, firstHospitalDeclines) => [
      beat(1.2, "MRCC monitors the launch conditions and the assigned resource.", {
        focus: "mrcc", routes: "active", cargo: path === "supply" ? "hospital" : undefined,
        mission: {case: "Executing", plan: "Execution underway"},
      }),
      ...(path === "supply" ? [
        beat(2.25, "The drone flies to the hospital to collect the supplies.", {
          motion: "cargoCollect", cargo: "hospital", focus: "aircraft",
        }),
        beat(1.65, "The hospital crew loads the medical cargo onto the drone.", {
          motion: "cargoLoad", focus: "hospital", evidence: 10,
        }),
        beat(2.9, "The drone carries the medical cargo to the icebreaker.", {
          motion: "cargoAir", focus: "aircraft", evidence: 10, mission: {transport: "Cargo in flight"},
        }),
        beat(1.8, "The icebreaker receives the medical cargo from the drone.", {
          motion: "cargoUnload", focus: "ice", mission: {transport: "Icebreaker loaded"},
        }),
        beat(2.9, "The icebreaker carries the medical cargo to the ship rendezvous.", {
          motion: "cargoSail", mission: {transport: "Cargo at sea"},
        }),
        beat(1.7, "The Ship doctor receives the medical supplies. The patient remains aboard.", {
          motion: "cargoTransfer",
        }),
        beat(.75, "The patient has received the required medicines on board.", {
          motion: "cargoReceived", patient: {access: "Supplies received", status: medicinesReceived, careReceived: true},
          mission: {case: "Supply mission complete", plan: "Medicines delivered", transport: "Delivery complete"},
          flows: [info("ship", "mrcc", "Delivery confirmed")],
        }),
      ] : [
        ...(path === "ice" ? [
          beat(2.25, "The vessels meet and transfer the patient to the icebreaker.", {
            motion: "iceTransfer", routes: "active", patient: {status: "In transport"},
          }),
          beat(1.45, "The icebreaker's doctor provides intermediate care.", {
            motion: "iceCare", pulse: "medical", focus: "patient",
            patient: {location: breaker, access: "Intermediate care", record: "Updated during care", status: "Stabilized"},
          }),
        ] : []),
        beat(2.2, `${aircraftFor(path,revised,receivingHospital(firstHospitalDeclines).id).name} flies to the ${path === "ice" ? "icebreaker" : "ship"} for pickup.`, {
          motion: "flyIn", routes: "active", focus: "aircraft", mission: {transport: "En route to pickup"},
        }),
        beat(1.4, "The patient embarks under the medical team's care.", {
          motion: "embark", focus: "patient", patient: {status: "In transport"},
        }),
        beat(2.45, "The escort continues care during transport to the receiving hospital.", {
          motion: "flyOut", focus: "aircraft",
          patient: {location: medical, access: "Medical escort", record: "Updated during care"},
          mission: {transport: "Escorting patient"},
          flows: [info("aircraft", "mrcc", "Progress update · simulated")],
        }),
        beat(.7, "Transport reaches receiving care. Clinical handover follows.", {
          motion: "arrived", focus: "hospital",
          patient: {location: medical + " · at facility"},
          mission: {case: "Awaiting handover", plan: "Awaiting handover", transport: "Arrived", facility: "Ready for handover"},
        }),
      ]),
    ],
  ),
  stage("Close", "Medical handover & closure",
    path => path === "supply" ? [
      beat(1.5, "Delivery is complete. The patient received the required medicines on board.", {motion: "cargoReceived"}),
    ] : [
      beat(1.8, "The escort hands over the patient and transfers the medical record.", {
        motion: "handover", focus: "hospital", flows: [info("aircraft", "hospital", "Medical record")],
      }),
      beat(1.25, "Receiving personnel take responsibility for the patient and the record.", {
        motion: "received", focus: "hospital",
        patient: {location: hospital, access: "Handed over to care", record: "Transferred", status: completeStatus, careReceived: true},
        mission: {facility: "Patient received"},
      }),
      beat(.8, "Patient and record handover completes the demonstrated evacuation.", {
        motion: "received", mission: {case: "Evacuation complete", plan: "Handover complete"},
        flows: [info("aircraft", "hospital", "Medical record")], holdFlows: true,
      }),
    ]),
];

export const contingency = {
  detected: "The planned transport is unavailable. MRCC flags the case for reassessment.",
  proposed: "An airplane is available for pickup. Review and reconfirm the plan.",
  blocked: "No feasible resource is available in this exercise. Maintain interim care and keep the case under review.",
};

export function missionFrame(index, path, time, revised = false, firstHospitalDeclines = false) {
  const patient = {...idlePatient};
  const mission = {...idleMission};
  let elapsed = 0;
  let current;
  let progress;
  for (let i = 0; i <= index; i++) {
    const beats = stages[i].beats(path, revised, firstHospitalDeclines);
    for (const [j, item] of beats.entries()) {
      Object.assign(patient, item.patient);
      Object.assign(mission, item.mission);
      if (i !== index) continue;
      if (time < elapsed + item.seconds || j === beats.length - 1) {
        current = item;
        progress = Math.min(1, (time - elapsed) / item.seconds);
        break;
      }
      elapsed += item.seconds;
    }
  }
  if (mission.destination === alternate.id && index > 4) {
    // Later beats use the shared hospital role. It resolves to the accepted destination.
    current = {...current,
      focus: current.focus === primary.id ? alternate.id : current.focus,
      flows: current.flows?.map(flow => ({...flow,
        from: flow.from === primary.id ? alternate.id : flow.from,
        to: flow.to === primary.id ? alternate.id : flow.to,
      })),
    };
  }
  if (revised) mission.disruption = "Revised option approved";
  if (current.motion === "iceTransfer") patient.location = "Transfer to icebreaker";
  if (current.motion === "embark") patient.location = "Embarking medical aviation";
  if (current.motion === "handover") patient.location = "Handover in progress";
  return {patient, mission, beat: current, progress};
}

export function stageDuration(index, path, revised = false, firstHospitalDeclines = false) {
  return stages[index].beats(path, revised, firstHospitalDeclines).reduce((sum, item) => sum + item.seconds, 0);
}

const evidenceEvents = {
  direct: [0, 1, 3, 8, 9, 15, 19, 20],
  ice: [0, 1, 3, 10, 8, 18, 19, 25],
  supply: [0, 1, 3, 8, 11, 11, 12, 12],
};

export function evidenceFor(index, path) {
  if (index === 0) return {view:"OCB"};
  if (index === 3) return {view:"MCB"};
  return {view:pathways[path].diagram, event:evidenceEvents[path][index]};
}
