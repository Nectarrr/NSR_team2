import { worldReady } from "./world.js";
import { createStageRenderer } from "./stage.js";
import { contingency, defaultPath, evidenceFor, initial, missionFrame, pathways,
  stageDuration, stages, target } from "./mission.js";
import { overview } from "./overview.js";

const root = document.querySelector(".pilot-slide");
root.toggleAttribute("data-embedded", new URLSearchParams(location.search).has("embedded"));
const find = selector => root.querySelector(selector);
const control = action => find('[data-action="' + action + '"]');
const highlight = find("#beat");
const workspace = find("#workspace-status");
const flowLabels = find("#flow-labels");
const chooser = find("#pathways");
const disruption = find("#contingency");
const cues = find(".cues");
if (root.hasAttribute("data-embedded")) find(".scene-caption").prepend(cues);
const primaryHospital = find('[data-station="hospital"]');
const alternateHospital = find('[data-station="hospitalB"]');
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");

const patientLabels = {status:"Status"};
const missionLabels = {plan:"Plan", facility:"Receiving facility", transport:"Transport", strategy:"Strategy"};
const resting = new Set(["Not started","Pending","Unassigned","N/A"]);
const actorNames = {ship:"Ship", mrcc:"Coordination centre", tmas:"TMAS doctor", weather:"Roshydromet",
  aviation:"Transport resources", clearance:"Rosaviation", ice:"Icebreaker", aircraft:"Aircraft",
  hospital:"Hospital A", hospitalB:"Hospital B"};

function fields(list, definitions) {
  return Object.fromEntries(Object.entries(definitions).map(([id,label]) => {
    const group = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.dataset.field = id;
    group.append(term,definition);
    list.append(group);
    return [id,definition];
  }));
}
const patientValues = fields(find("#patient-state"), patientLabels);
const missionValues = fields(find("#mission-state"), missionLabels);

for (const [offset, stage] of [{label:"Overview",title:"Operational overview"},...stages].entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.stageJump = offset-1;
  button.textContent = stage.label;
  button.setAttribute("aria-label", stage.title);
  cues.append(button);
}
for (const [i,entry] of overview.entries()) {
  const item = document.createElement("li");
  if (entry.alert) item.dataset.kind = "alert";
  const number = document.createElement("span");
  number.textContent = i+1;
  number.setAttribute("aria-hidden","true");
  item.append(number,entry.label);
  find("#overview-operations").append(item);
}
for (const [id, path] of Object.entries(pathways)) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.path = id;
  button.append(path.name);
  const route = document.createElement("span");
  route.textContent = path.route;
  button.append(route);
  chooser.querySelector("div").append(button);
}
find("#operand-in").textContent = initial;
find("#operand-out").textContent = target;

const overviewIndex = -1;
let index = overviewIndex;
let path = defaultPath;
let time = 0;
let revised = false;
let hospitalDeclines = false;
let overlay = "";
let explore = false;
let reduced = motionPreference.matches;
let lastTimestamp;
let frame = 0;
let paused = false;
let manualPause = false;
let paintedBeatKey;
await Promise.all([worldReady, document.fonts.load('600 15px "IBM Plex Mono"')]);
const draw = createStageRenderer(root);

const planningIndex = stages.findIndex(stage => stage.label === "Plan");
const duration = () => index === overviewIndex ? 0 : stageDuration(index,path,revised,hospitalDeclines);
const isFinished = () => time >= duration();
const setText = (node,value) => { if (node.textContent !== value) node.textContent = value; };

function paintField(node,value,tone) {
  if (node.textContent === value && node.parentElement.dataset.tone === tone) return;
  const card = node.parentElement;
  card.dataset.tone = tone;
  node.textContent = value;
  if (!reduced && card.getAnimations) {
    for (const animation of card.getAnimations()) animation.cancel();
    card.animate([{outlineColor:"currentColor",outlineOffset:"2px"},{outlineColor:"transparent",outlineOffset:"0px"}],
      {duration:620,easing:"ease-out"});
  }
}

function render() {
  const isOverview = index === overviewIndex;
  const current = missionFrame(Math.max(0,index),path,time,revised,hospitalDeclines);
  const {patient, mission, beat: currentBeat} = current;
  if (overlay) {
    mission.case = overlay === "blocked" ? "Monitoring · unresolved" : "Reassessment";
    mission.plan = overlay === "proposed" ? "Alternative proposed" : "On hold";
    mission.transport = "Unavailable · simulated";
    mission.authorization = "Revalidate before flight";
    mission.readiness = "On hold";
    mission.disruption = overlay === "blocked" ? "No feasible option" : "Transport unavailable";
    patient.access = "Interim care";
    if (overlay === "blocked") patient.status = "Awaiting care";
  }
  root.dataset.stage = isOverview ? "overview" : "S"+index;
  root.dataset.path = path;
  root.dataset.custody = patient.location;
  root.dataset.settled = String(isFinished());
  root.dataset.time = time.toFixed(3);
  root.dataset.overlay = overlay;
  root.dataset.revised = String(revised);
  root.dataset.ready = "true";
  const evidence = evidenceFor(Math.max(0,index),path);
  root.dataset.evidence = evidence.view;
  root.dataset.event = currentBeat.evidence ?? evidence.event ?? "";
  find("#overview-key").hidden = !isOverview;
  find(".stage-details").hidden = isOverview;
  find("#two-way-key").hidden = !isOverview;
  find("#activity-key").hidden = !isOverview;
  highlight.hidden = isOverview || (!overlay && !currentBeat.text);
  setText(highlight,overlay ? contingency[overlay] : currentBeat.text);
  setText(workspace,overlay ? mission.disruption : mission.case);
  setText(find('[data-pin="patient"]'), patient.location === "Ship" ? "Patient · Ship" : "Patient");
  const patientProblem = index > 0 && !patient.careReceived;
  const supplyCompleted = path === "supply" && Boolean(patient.careReceived);
  const patientPin = find('[data-pin="patient"]');
  patientPin.dataset.medical = String(patientProblem);
  patientPin.dataset.supplyCompleted = String(supplyCompleted);
  patientValues.status.dataset.supplyCompleted = String(supplyCompleted);
  paintField(patientValues.status,patient.status,patientProblem ? "problem" : index === 0 ? "idle" : "active");
  for (const [key,node] of Object.entries(missionValues)) {
    const problem = (key === "facility" && mission.facilityDeclined) ||
      (overlay && (key === "transport" || (key === "plan" && overlay !== "proposed")));
    const value = key === "strategy" && mission.strategy === pathways.ice.name ? "Via icebreaker" : mission[key];
    paintField(node,value,problem ? "problem" : resting.has(value) ? "idle" : "active");
  }
  find("#operand").hidden = index !== 0;
  const showAlternate = path !== "supply" && hospitalDeclines && index >= planningIndex;
  setText(primaryHospital, showAlternate || mission.candidate ? "Hospital A" : "Hospital");
  primaryHospital.dataset.declined = String(Boolean(mission.primaryDeclined));
  alternateHospital.hidden = !showAlternate;
  root.dataset.destination = mission.destination ?? "";
  chooser.hidden = isOverview || Boolean(overlay) || (index !== 3 && !explore);
  for (const option of chooser.querySelectorAll("button")) option.setAttribute("aria-pressed", String(option.dataset.path === path));
  for (const button of cues.children) {
    button.dataset.complete = String(Number(button.dataset.stageJump) < index);
    button.setAttribute("aria-current", Number(button.dataset.stageJump) === index ? "step" : "false");
    button.disabled = Boolean(overlay) && Number(button.dataset.stageJump) >= index;
  }
  control("explore").setAttribute("aria-expanded", String(!chooser.hidden));
  control("explore").hidden = isOverview || Boolean(overlay) || index === 3;
  const choosingPlan = index === planningIndex && !overlay;
  control("disrupt").hidden = !choosingPlan || Boolean(mission.transportConfirmed);
  control("decline").hidden = !choosingPlan || path === "supply";
  control("decline").setAttribute("aria-pressed", String(hospitalDeclines));
  control("next").disabled = Boolean(overlay);
  control("replay").disabled = Boolean(overlay);
  control("replay").hidden = isOverview;
  control("reset").hidden = isOverview;
  control("pause").hidden = isOverview || (reduced && index !== planningIndex) || Boolean(overlay) || isFinished();
  setText(control("pause"),manualPause ? "Resume" : "Pause");
  setText(control("next"), isOverview ? "Start ConOps →" : index === 7 && isFinished() ? "Requirements →" : "Next →");
  control("motion").setAttribute("aria-pressed",String(reduced));
  disruption.hidden = !overlay;
  control("evaluate").hidden = overlay !== "detected" || path === "supply";
  control("approve").hidden = overlay !== "proposed";
  control("block").hidden = overlay === "blocked";
  control("retry").hidden = overlay !== "blocked";
  control("dismiss").hidden = overlay === "blocked";
  const beatKey = [index,path,overlay,currentBeat.text].join("/");
  if (beatKey !== paintedBeatKey) {
    const chips = (isOverview || overlay ? [] : currentBeat.flows || []).map(flow => {
      const chip = document.createElement("span");
      chip.className = flow.kind;
      chip.textContent = flow.label;
      chip.dataset.from = flow.from;
      chip.dataset.to = flow.to;
      chip.title = actorNames[flow.from]+" → "+actorNames[flow.to];
      chip.setAttribute("aria-label",chip.textContent+" · "+chip.title);
      return chip;
    });
    flowLabels.replaceChildren(...chips);
    flowLabels.hidden = !chips.length;
    paintedBeatKey = beatKey;
  }
  draw(current,path,revised,overlay,reduced,isOverview,showAlternate);
}

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastTimestamp = undefined;
}
function tick(now) {
  frame = 0;
  const elapsed = lastTimestamp === undefined ? 0 : (now - lastTimestamp) / 1000;
  lastTimestamp = now;
  time = Math.min(duration(),time + elapsed);
  render();
  run();
}
function run() {
  if (!frame && !paused && !manualPause && !overlay && !isFinished()) frame = requestAnimationFrame(tick);
}
function go(next, play) {
  stop();
  if (next < planningIndex) revised = false;
  index = next;
  overlay = "";
  manualPause = false;
  time = play && (!reduced || index === planningIndex) ? 0 : duration();
  render();
  run();
}
function boundary(direction) {
  root.dispatchEvent(new CustomEvent("conops-boundary",{bubbles:true,detail:direction}));
}
function step(direction) {
  if (direction > 0 && overlay) return;
  if (index === overviewIndex && direction < 0) { boundary(-1); return; }
  if (index === stages.length-1 && direction > 0) {
    if (isFinished()) boundary(1);
    else go(index,false);
    return;
  }
  go(index+direction,direction > 0);
}
function updateMotion(value) {
  reduced = value;
  if (reduced && !overlay && index !== planningIndex) go(index,false);
  else render();
}
function showOverlay(value, focus) {
  stop();
  overlay = value;
  render();
  control(focus).focus();
  run();
}
function reset() {
  path = defaultPath;
  hospitalDeclines = false;
  explore = false;
  go(overviewIndex,false);
}

root.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.stageJump !== undefined) go(Number(button.dataset.stageJump),!overlay);
  if (button.dataset.path && button.dataset.path !== path) {
    path = button.dataset.path;
    explore = false;
    go(3,true);
    chooser.querySelector('[data-path="'+path+'"]').focus();
  }
  switch (button.dataset.action) {
    case "previous": step(-1); break;
    case "next": step(1); break;
    case "replay": go(index,true); break;
    case "pause":
      manualPause = !manualPause;
      if (manualPause) stop();
      render();
      run();
      break;
    case "reset": reset(); break;
    case "explore": explore = !explore; render(); break;
    case "motion": updateMotion(!reduced); break;
    case "decline":
      hospitalDeclines = !hospitalDeclines;
      go(planningIndex,true);
      break;
    case "disrupt": showOverlay("detected",path === "supply" ? "block" : "evaluate"); break;
    case "evaluate": showOverlay("proposed","approve"); break;
    case "block": showOverlay("blocked","retry"); break;
    case "retry": showOverlay("detected",path === "supply" ? "block" : "evaluate"); break;
    case "dismiss": showOverlay("","next"); break;
    case "approve":
      revised = true;
      go(planningIndex,true);
      control("next").focus();
      break;
  }
});

document.addEventListener("keydown", event => {
  if (paused || event.ctrlKey || event.altKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === " " && event.target.closest?.("button")) return;
  if (!["arrowleft","arrowright","pageup","pagedown"," ","r","home"].includes(key)) return;
  event.preventDefault();
  if (key === "r" && !overlay) go(index,true);
  else if (key === "home") reset();
  else if (["arrowleft","pageup"].includes(key)) step(-1);
  else if (["arrowright","pagedown"," "].includes(key)) step(1);
});
motionPreference.addEventListener("change", event => updateMotion(event.matches));
window.addEventListener("resize",render);
root.addEventListener("conops-pause", () => { paused = true; stop(); });
root.addEventListener("conops-resume", () => { paused = false; run(); });
go(overviewIndex,false);
