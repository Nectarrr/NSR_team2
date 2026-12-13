import {a0} from "./registers.js";

// Bounds are in the original SVG coordinate systems. The presentation view
// crops the export form around each sheet; the register can open the whole SVG.
export const sheets = {
  "A-0": {
    file:"01_A-0.svg", size:[1299,999], view:[0,114,1299,680], title:"Context",
    nodes:[["A0","Provide timely medical care of the right level to people on NSR ships",[435.49,298.55,557.71,252.91]]],
  },
  A0: {
    file:"02_A0.svg", size:[1299,999], view:[0,106,1299,688],
    title:"Mission functions",
    nodes:a0.map(([id,title],i)=>[id,title,[
      [85.31,207.76,129.70,97.28], [266.87,292.06,162.12,103.76],
      [480.87,395.81,136.18,84.30], [668.93,434.72,116.72,84.30],
      [856.98,512.54,136.18,97.27], [1070.98,596.84,123.21,90.79],
    ][i]]),
  },
  A1: {
    file:"03_A1.svg", size:[2256,1608], view:[24,287,2215,1222], title:a0[0][1],
    nodes:[
      ["A11","Detect the emergency",[265,463.5,322.5,123]],
      ["A12","Do preliminary medical assessment",[694.5,734.5,199,140.5]],
      ["A13","Contact a corresponding nuclear icebreaker for advanced help",[1042,1055.5,371.5,165.5]],
      ["A14","File the emergency report to MRCC",[1289,471.5,363.5,173.5]],
      ["A15","Confirm reception and register the case",[1785,718.5,297.5,214.5]],
    ],
  },
  A2: {
    file:"03_A2.svg", size:[1600,1199], view:[0,143,1600,877], title:a0[1][1],
    nodes:[
      ["A21","Receive and validate case data",[102.87,277.82,221.72,77.90]],
      ["A22","Assess route feasibility and extraction time window",[402.50,613.40,257.68,77.90]],
      ["A23","Assess clinical urgency and define evacuation medical conditions",[486.39,319.77,293.63,131.84]],
      ["A24","Develop and compare medical response and evacuation options",[935.83,649.35,239.70,107.86]],
      ["A25","Define receiving-facility requirements",[995.76,319.77,233.71,89.89]],
      ["A26","Select the evacuation plan, back-ups and specify mission requirements",[1229.46,745.23,281.65,113.86]],
    ],
  },
  A3: {
    file:"03_A3.svg", size:[1299,999], view:[0,114,1299,680], title:a0[2][1],
    nodes:[
      ["A31","Identify the assets needed and available",[98.28,220.73,149.15,84.31]],
      ["A32","Compare response options and select assets",[403.05,343.93,155.63,84.30]],
      ["A33","Agree the assets with their owner",[720.80,447.69,142.66,84.30]],
      ["A34","Issue mission tasking",[1045.04,564.41,116.72,84.30]],
    ],
  },
  A5: {
    file:"03_A5.svg", size:[1299,999], view:[0,117,1299,710], title:a0[4][1],
    nodes:[
      ["A51","Get to the ship",[190.69,195.55,116.73,82.68]],
      ["A52","Pick up the patient",[312.28,292.82,116.73,82.68]],
      ["A53","Hold the course and control the vehicle’s status, fuel level",[540.88,287.96,267.51,87.55]],
      ["A54","Control the patient’s condition",[545.74,453.33,194.55,97.28]],
      ["A55","Land or park nearby the hospital",[876.47,375.51,145.91,82.68]],
      ["A56","Carry the patient to the hospital",[1056.43,501.96,131.32,82.68]],
    ],
  },
  A6: {
    file:"03_A6.svg", size:[1299,999], view:[0,117,1299,710], title:a0[5][1],
    nodes:[
      ["A61","Use hospital’s available equipment and staff",[59.37,628.42,170.23,121.59]],
      ["A62","Determine needed and possible treatment",[151.78,424.14,175.10,97.28]],
      ["A63","Carry the patient to the designated room",[326.87,287.96,209.14,92.41]],
      ["A64","Treat the patient",[652.74,360.91,116.73,82.68]],
      ["A65","Write down the medical record",[667.33,531.15,116.73,82.68]],
    ],
  },
};

sheets.A4 = {
  ...sheets.A0, view:[435,276,574,396], title:"Detail from A0",
  nodes:sheets.A0.nodes.filter(([id])=>id==="A4"),
};

export const flows = [
  ["A1","A2","Case data"],
  ["A2","A3","Rescue plan"],
  ["A2","A4","Treatment advice and plan"],
  ["A3","A5","Mission tasking, destination and available resources"],
  ["A4","A5","Stabilized patient"],
  ["A5","A6","Patient, ETA and patient condition"],
  ["A11","A12","Information about the emergency with the patient"],
  ["A11","A14","Emergency conditions"],
  ["A12","A13","Assessed medical condition"],
  ["A12","A14","Preliminary medical report"],
  ["A13","A14","Availability of resources for the rescue"],
  ["A14","A15","Emergency alert"],
  ["A15","A21","Case data"],
  ["A21","A22","Validated vessel position, route and extraction-access data"],
  ["A21","A23","Validated clinical data"],
  ["A22","A24","Feasible extraction options and operational constraints"],
  ["A23","A24","Stabilization, monitoring and transportation requirements"],
  ["A23","A25","Urgency, required care level and latest acceptable handover time"],
  ["A23","A4","Treatment advice and plan"],
  ["A25","A24","Host facility capabilities and acceptance criteria"],
  ["A24","A26","Evaluated response options and associated risks"],
  ["A26","A31","Rescue plan"],
  ["A31","A32","Required capability and candidate assets"],
  ["A32","A33","Selected option and assets"],
  ["A33","A34","Agreed assets, crews and timings"],
  ["A33","A52","Available resources"],
  ["A34","A51","Mission tasking and destination"],
  ["A4","A52","Stabilized patient"],
  ["A51","A52","Emergency vehicle on position"],
  ["A52","A53","Emergency vehicle start"],
  ["A52","A54","Assigned paramedic"],
  ["A53","A55","Landing or parking"],
  ["A55","A56"],
  ["A54","A62","Patient condition"],
  ["A54","A65","Patient condition"],
  ["A56","A63","ETA and patient"],
  ["A61","A62","Available rooms and equipment"],
  ["A61","A63","Litter bearers"],
  ["A61","A64","Assigned doctor"],
  ["A62","A63","Designated room number"],
  ["A63","A64","Patient at the room"],
];
