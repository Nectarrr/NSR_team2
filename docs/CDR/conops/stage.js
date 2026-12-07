import { missions } from "./mission.js";
import { coastCam, sceneFixed, parked } from "./world.js";

// The CDR uses the final model. The reviewed standalone entry retains its original scenario.
export const finalModel = new URLSearchParams(location.search).has("final-model");
const starts = [0, 7, 15, 22, 30, 38, 46, 53, 60, 67, 73, 79, 87, 94, 100, 106, 112, 117, 121, 128, 135, 145, 151, 158, 163];
const preAlertStart = starts[18];
const preAlertDuration = finalModel ? 5 : 0;
export const duration = 170 + preAlertDuration;
export const hospitalComplete = 167 + preAlertDuration;
export const cues = missions.icebreaker.map((cue, index) => {
  const offset = index >= 18 && finalModel ? 1 : 0;
  return { ...cue, number: cue.number + offset, baseNumber: cue.number, start: starts[index] + offset * preAlertDuration };
});
if (finalModel) cues.splice(18, 0, {
  number: 18, phase: 3, start: preAlertStart, title: "Send a pre-alert to Hospital",
  detail: "MRCC alerts the receiving hospital before the patient leaves the ship.",
  from: "mrcc", to: "hospital", patient: "ship", kind: "info"
});
export const phaseStarts = [0, 4, 8, 13, 18, 23].map(number => cues.find(cue => cue.baseNumber === number).number);

export const worldWidth = 1000;
// Match the Scene03-style right viewport inside the html-ppt layout.
export const worldHeight = 1000 * (1080 - 76 - 105) / (1920 * .69);
const transfer = [.11, .66, 6.55, -4, 4, 1.5];
const pickup = [.16, .69, 6.45, 0, 12, 4.2];

export const scene = [
  ...Object.entries(sceneFixed).filter(([id]) => id !== "satellite"),
  ...Object.entries(parked).filter(([id]) => id !== "heli")
];

const shipCare = [-19, 29, 5.2];
const iceCare = [9, 48, 6.4];
const aircraftAtPickup = [13, 39, 18, 1, 1];
const hullLabels = { ship: [-28, 36, 0], ice: [22, 56, 1] };
const frame = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const u = frame(value);
  return u * u * (3 - 2 * u);
};
const blend = (from, to, u) => from.map((value, i) => value + (to[i] - value) * u);

function aircraftPose(time) {
  const u = ease((time - 135) / 10);
  const pose = blend(parked.heli, aircraftAtPickup, u);
  pose[2] += 3.2 * Math.sin(Math.PI * u);
  return blend(pose, [54, -29, 13, .72, 1], ease((time - 158) / 5));
}

export function project(point, camera) {
  const [a, b, scale, ox, oy, oz] = camera;
  const x = point[0] - ox;
  const y = point[1] - oy;
  const z = point[2] - oz;
  const rotX = x * Math.cos(a) - y * Math.sin(a);
  const rotY = x * Math.sin(a) + y * Math.cos(a);
  return [worldWidth * .5 + rotX * scale, worldHeight * .52 + (rotY * Math.sin(b) - z * Math.cos(b)) * scale];
}

export function sampleStage(time) {
  const cue = cues.findLast(event => event.start <= time);
  // Pause the registered geometry while the added information exchange runs.
  if (finalModel && time >= preAlertStart) {
    time = time < preAlertStart + preAlertDuration ? preAlertStart - .001 : time - preAlertDuration;
  }
  const atSea = blend(coastCam, transfer, ease((time - 121) / 4.4));
  const pickupView = blend(atSea, pickup, ease((time - 135) / 9));
  const camera = blend(pickupView, [.035, .72, 6.7, 26, -8, 2], ease((time - 158) / 9));
  const aircraft = aircraftPose(time);
  const shipTransfer = ease((time - 121) / 4.4);
  const airTransfer = ease((time - 151) / 4.6);
  const hospitalTransfer = ease((time - 163) / 4);
  const flightCare = [aircraft[0] - 2, aircraft[1], aircraft[2] - 1.6];
  const hospital = [61, -39, 5];
  const endpoints = time < 135 ? [shipCare, iceCare] : time < 158 ? [iceCare, flightCare] : [flightCare, hospital];
  const progress = time < 135 ? shipTransfer : time < 158 ? airTransfer : hospitalTransfer;
  const custody = time < 121 ? "Ship" : shipTransfer < 1 ? "In transfer to icebreaker"
    : time < 151 ? "Nuclear icebreaker" : airTransfer < 1 ? "In transfer to aviation"
    : time < 163 ? "Medical aviation" : hospitalTransfer < 1 ? "In transfer to Hospital" : "Hospital";
  return {
    cue, camera, aircraft, showAircraft: time >= 135, patient: blend(...endpoints, progress),
    transfer: progress > 0 && progress < 1 ? endpoints : null, custody, hullLabels
  };
}
