// Cues 1–24 follow the native ES-3 exchange register. Cue 0 is scenario context.
// Positions and aircraft artwork belong to the presentation, not the physical model.
export const actors = {
  ship: ["Ship", "ship.webp", 23, 55],
  ice: ["Nuclear icebreaker", "icebreaker.webp", 51, 45],
  air: ["Medical aviation", "aviation.webp", 75, 38],
  mrcc: ["MRCC", "coordination.webp", 22, 84],
  hospital: ["Hospital", "hospital.webp", 78, 80],
  tmas: ["Telemedical service", "doctor.webp", 47, 82],
  weather: ["Roshydromet", null, 18, 19],
  clearance: ["Rosaviation", null, 77, 14]
};

const cue = (number, phase, title, detail, from, to, patient = "ship", kind = "info") =>
  ({ number, phase, title, detail, from, to, patient, kind });

export const missions = {
  icebreaker: [
    cue(0, 0, "Medical emergency at sea", "A person aboard a ship on the Northern Sea Route needs urgent medical help.", "ship", "ship", "ship", "alert"),
    cue(1, 0, "The Shipmaster alerts MRCC", "The Shipmaster reports the medical emergency to the maritime rescue coordination centre (MRCC).", "ship", "mrcc", "ship", "alert"),
    cue(2, 0, "Refer the case", "MRCC forwards the case data to the Ambulance System’s telemedical service.", "mrcc", "tmas"),
    cue(3, 0, "Send clinical data", "The ship sends information about the patient to the telemedical service.", "ship", "tmas"),
    cue(4, 1, "Assess the patient remotely", "The telemedical service assesses the patient and uses the assessment to prepare medical advice.", "tmas", "tmas"),
    cue(5, 1, "Guide first aid aboard Ship", "The telemedical doctor sends treatment advice so the ship’s medical staff can care for the patient aboard.", "tmas", "ship"),
    cue(6, 1, "Recommend urgency and destination", "The telemedical service sends the urgency class and recommended destination to MRCC.", "tmas", "mrcc"),
    cue(7, 1, "Consider weather and ice", "Roshydromet provides forecast information to MRCC for the response decision.", "weather", "mrcc"),
    cue(8, 2, "Request a rendezvous", "MRCC asks the nuclear icebreaker to meet the ship and receive the patient.", "mrcc", "ice"),
    cue(9, 2, "The icebreaker confirms", "The icebreaker confirms that it can meet the ship.", "ice", "mrcc"),
    cue(10, 2, "MRCC confirms the response", "MRCC communicates the response decision to the medical service.", "mrcc", "tmas"),
    cue(11, 2, "The plan reaches the icebreaker first", "The icebreaker’s doctor receives the treatment plan. The patient is still aboard Ship.", "tmas", "ice"),
    cue(12, 2, "Task aviation", "MRCC tasks the Ambulance System to plan the flight.", "mrcc", "air"),
    cue(13, 3, "Brief the flight planner", "Roshydromet sends the forecast briefing to the Ambulance System.", "weather", "air"),
    cue(14, 3, "Submit the flight plan", "The flight planner sends the proposed flight plan to Rosaviation.", "air", "clearance"),
    cue(15, 3, "Rosaviation accepts the flight", "Flight acceptance returns to the planner. The patient remains aboard Ship.", "clearance", "air"),
    cue(16, 3, "Report the flight ETA", "The flight planner reports the estimated arrival time to MRCC.", "air", "mrcc"),
    cue(17, 3, "Notify the ship", "MRCC sends the evacuation notice so the ship can prepare the patient.", "mrcc", "ship"),
    cue(18, 4, "Transfer the patient to the icebreaker", "The ship hands the patient to the nuclear icebreaker.", "ship", "ice", "ice", "patient"),
    cue(19, 4, "Provide care aboard the icebreaker", "The icebreaker’s doctor receives the patient aboard and provides care.", "ice", "ice", "ice"),
    cue(20, 4, "Issue the flight order", "The Ambulance System issues the flight order and aviation flies toward the pickup point.", "air", "ice", "ice", "flight"),
    cue(21, 4, "Aircraft on scene", "Aviation reaches the icebreaker and prepares to embark the patient.", "air", "air", "ice"),
    cue(22, 4, "Embark the stabilized patient", "The icebreaker’s doctor transfers the stabilized patient to aviation for escorted transport.", "ice", "air", "air", "patient"),
    cue(23, 5, "Continue care in flight", "The medical escort cares for the patient during transport to the receiving hospital.", "air", "air", "air"),
    cue(24, 5, "Hospital receives and treats the patient", "Aviation hands over the patient and medical record. The receiving hospital takes over treatment.", "air", "hospital", "hospital", "patient")
  ],
  direct: [
    cue(15, 0, "Hospital receives a pre-alert", "In the direct-pickup sequence, MRCC pre-alerts Hospital.", "mrcc", "hospital"),
    cue(16, 0, "Issue the direct flight order", "Aviation sets out for the ship after the cleared flight is ordered.", "air", "ship", "ship", "flight"),
    cue(17, 0, "Aircraft on scene", "Aviation reaches the ship. The patient is still aboard Ship.", "air", "air"),
    cue(18, 0, "Patient ready for transfer", "The ship confirms readiness for pickup. This message does not itself move the patient.", "ship", "air"),
    cue(19, 0, "Embark directly from Ship", "The patient passes from Ship to aviation, ready for escorted transport.", "ship", "air", "air", "patient"),
    cue(20, 0, "Hospital receives and treats the patient", "Aviation hands over the patient and medical record. The receiving hospital takes over treatment.", "air", "hospital", "hospital", "patient")
  ]
};

export const phaseNames = ["Report emergency", "Assess patient", "Agree rendezvous", "Clear flight", "Transfer patient", "Hospital care"];
