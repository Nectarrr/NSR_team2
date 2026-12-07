export const exchanges = {
  "1": [
    "Medical alert",
    "Ship → Marine rescue service MRCC",
    "Report medical emergency → Recive alert"
  ],
  "2": [
    "Case data",
    "Marine rescue service MRCC → Ambulance System",
    "Recive alert → Remote medical advice"
  ],
  "3": [
    "Clinical data",
    "Ship → Ambulance System",
    "Report medical emergency → Remote medical advice"
  ],
  "4": [
    "Assessment",
    "Ambulance System → Ambulance System",
    "Remote medical advice → Advise treatment and destination"
  ],
  "5": [
    "Treatment advice",
    "Ambulance System → Ship",
    "Advise treatment and destination → Give first aid under guidance"
  ],
  "6": [
    "Urgency class, destination",
    "Ambulance System → Marine rescue service MRCC",
    "Advise treatment and destination → Decide mode, task assets"
  ],
  "7": [
    "Weather forecast",
    "Roshydromet → Marine rescue service MRCC",
    "Provide weather and ice forecast → Decide mode, task assets"
  ],
  "8": [
    "Meeting request",
    "Marine rescue service MRCC → Nuclear icebreaker",
    "Decide mode, task assets → Meeting, take the patient on board"
  ],
  "9": [
    "Meeting conformation",
    "Nuclear icebreaker → Marine rescue service MRCC",
    "Meeting, take the patient on board → Decide mode, task assets"
  ],
  "10": [
    "Responce decision",
    "Marine rescue service MRCC → Ambulance System",
    "Decide mode, task assets → Advise treatment and destination"
  ],
  "11": [
    "Treatment plan",
    "Ambulance System → Nuclear icebreaker",
    "Advise treatment and destination → Treat on board the icebreaker"
  ],
  "12": [
    "Mission tasking",
    "Marine rescue service MRCC → Ambulance System",
    "Decide mode, task assets → Plan the flight"
  ],
  "13": [
    "Weather forecast briefing",
    "Roshydromet → Ambulance System",
    "Provide weather and ice forecast → Plan the flight"
  ],
  "14": [
    "Flight plan",
    "Ambulance System → Rosaviation",
    "Plan the flight → Clear the flight"
  ],
  "15": [
    "Flight acceptance",
    "Rosaviation → Ambulance System",
    "Clear the flight → Plan the flight"
  ],
  "16": [
    "Flight ETA",
    "Ambulance System → Marine rescue service MRCC",
    "Plan the flight → Decide mode, task assets"
  ],
  "17": [
    "Evacuation notice",
    "Marine rescue service MRCC → Ship",
    "Decide mode, task assets → Prepare patient for transfer"
  ],
  "18": [
    "Pre-alert",
    "Marine rescue service MRCC → Hospital",
    "Decide mode, task assets → Recieve and treat patient"
  ],
  "19": [
    "Patient",
    "Ship → Nuclear icebreaker",
    "Prepare patient for transfer → Meeting, take the patient on board"
  ],
  "20": [
    "Patient on board",
    "Nuclear icebreaker → Nuclear icebreaker",
    "Meeting, take the patient on board → Treat on board the icebreaker"
  ],
  "21": [
    "Flight order",
    "Ambulance System → Ambulance System",
    "Plan the flight → Fly to the ship or icebreaker"
  ],
  "22": [
    "Aircraft on scene",
    "Ambulance System → Ambulance System",
    "Fly to the ship or icebreaker → Embark patient"
  ],
  "23": [
    "Stabilized patient",
    "Nuclear icebreaker → Ambulance System",
    "Treat on board the icebreaker → Embark patient"
  ],
  "24": [
    "Embarked patient",
    "Ambulance System → Ambulance System",
    "Embark patient → Transport with medical escort"
  ],
  "25": [
    "Patient, medical record",
    "Ambulance System → Hospital",
    "Transport with medical escort → Recieve and treat patient"
  ]
};
