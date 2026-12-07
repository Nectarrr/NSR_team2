import { renderNPR, worldReady } from "./world.js";
import { cues, duration, finalModel, hospitalComplete, phaseStarts, project, sampleStage, scene, worldWidth, worldHeight } from "./stage.js";
import { exchanges as reviewedExchanges } from "./exchanges.js";
import { makeExplorer } from "./evidence.js";

const exchanges = finalModel ? (await import("../assets/capella/es3.js")).exchanges : reviewedExchanges;

export function mountTransferPilot(root, dialog) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const find = selector => root.querySelector(selector);
  const control = action => find('[data-action="' + action + '"]');
  const canvas = find("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  const explorer = makeExplorer(dialog);
  const labels = {
    ship: find("#ship-tag"), ice: find("#ice-tag"),
    air: find("#air-tag"), patient: find("#patient-tag")
  };
  const exchange = find("#exchange-detail");
  const title = find("#cue-title");
  const detail = find("#cue-detail");
  const kicker = find("#scene-kicker");
  const phaseButtons = [...root.querySelectorAll("[data-cue]")];
  phaseButtons.forEach((button,index) => { button.dataset.cue = phaseStarts[index]; });
  const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = prefersReduced.matches;
  let time = 0;
  let overview = true;
  let entering = false;
  let stopAt = duration;
  const points = {ship: [-25,29,6], ice: [18,48,8], mrcc: [0,-40,15], hospital: [61,-39,8],
    air: [-40,-28,6], tmas: [27,-42,15], weather: [-46,-42,13], clearance: [-23,-42,13]};
  const roles = {tmas: "TMAS", weather: "Roshydromet", clearance: "Rosaviation"};
  const services = Object.entries(roles).map(([id,name]) => {
    const node = document.createElement("span");
    node.textContent = name;
    node.className = "service-label";
    find("#service-labels").append(node);
    return [id,node];
  });
  for (const [label, participants, functions] of Object.values(exchanges)) {
    const li = document.createElement("li");
    li.textContent = label;
    li.title = participants + "\n" + functions;
    find("#exchange-index").append(li);
  }
  root.dataset.view = "overview";
  async function begin() {
    if (!overview || entering) return;
    entering = true;
    const sceneBox = find(".operational-scene").getBoundingClientRect();
    const homes = {transport: [-62,-41,6], aviation: points.air, mrcc: points.mrcc, hospital: points.hospital};
    const animations = [];
    if (!reduced) for (const item of root.querySelectorAll("[data-home]")) {
      const box = item.getBoundingClientRect();
      const [x,y] = project(homes[item.dataset.home], sampleStage(0).camera);
      const dx = (sceneBox.left + sceneBox.width*x/worldWidth - box.left - box.width/2) * root.offsetWidth/root.getBoundingClientRect().width;
      const dy = (sceneBox.top + sceneBox.height*y/worldHeight - box.top - box.height/2) * root.offsetWidth/root.getBoundingClientRect().width;
      animations.push(item.animate([{transform:"none",opacity:1},{transform:"translate("+dx+"px,"+dy+"px) scale(.08)",opacity:0}],{duration:900,easing:"ease-in-out",fill:"forwards"}));
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
    animations.forEach(animation => animation.cancel());
    entering = false;
    overview = false;
    root.dataset.view = "mission";
    find("#overview-index").hidden = true;
    find(".scene-caption").hidden = false;
    draw();
    control("next").focus();
  }
  function showOverview() {
    pause({paint:false});
    time = 0;
    overview = true;
    root.dataset.view = "overview";
    find("#overview-index").hidden = false;
    find(".scene-caption").hidden = true;
    draw();
    control("begin").focus();
  }
  let playing = false;
  let frame = 0;
  let lastFrame;
  let lastCue;
  let resumeAfterEvidence = null;
  let image;
  let cacheKey;
  const waveSeeds = [];
  for (let y = -20; y < 110; y += 4.5) {
    for (let x = -125; x < 125; x += 9) {
      const phase = Math.sin(x * .71 + y * 1.1);
      waveSeeds.push([x, y, phase, 3 + phase * 1.2]);
    }
  }

  function drawWaves(camera) {
    context.lineWidth = .55;
    context.strokeStyle = "#d5dbdc";
    context.beginPath();
    const waterTime = reduced ? 0 : time;
    for (const [x, y, phase, length] of waveSeeds) {
      const drift = .35 * Math.sin(waterTime * .5 + phase * 2);
      for (let i = 0; i < 7; i++) {
        const [px, py] = project(
          [x + i * length / 6 + drift, y + .24 * Math.sin(i * .85 + waterTime * .6 + phase * 3), -.05],
          camera
        );
        if (i) context.lineTo(px, py);
        else context.moveTo(px, py);
      }
    }
    context.stroke();
  }

  function place(label, point, camera, offset) {
    const [x, y] = project(point, camera);
    label.style.left = 100 * x / worldWidth + "%";
    label.style.top = 100 * y / worldHeight + "%";
    label.dataset.position = offset;
    label.hidden = false;
  }

  function updateCaption(state) {
    const cueNumber = state.cue.number;
    if (lastCue === cueNumber) return;
    lastCue = cueNumber;
    kicker.textContent = cueNumber ? "ES-3 / EVENT " + cueNumber : "MEDICAL EMERGENCY";
    title.textContent = state.cue.title;
    detail.textContent = state.cue.detail;
    const trace = exchanges[cueNumber];
    exchange.hidden = !trace;
    if (trace) find("#exchange-content").textContent = trace.join("\n");

    for (const button of phaseButtons) {
      button.setAttribute("aria-current", Number(button.dataset.cue) === phaseStarts[state.cue.phase] ? "step" : "false");
    }
  }

  function draw() {
    const viewTime = reduced ? settledTime(cues.indexOf(sampleStage(time).cue)) : time;
    const state = sampleStage(viewTime);
    const scale = canvas.width / worldWidth;
    // Keep raster sampling constant across camera moves and pauses.
    const quality = 1.6;
    const key = JSON.stringify([state.camera, state.aircraft]);
    if (key !== cacheKey) {
      image = renderNPR([...scene, ["heli", state.aircraft]], state.camera, worldWidth, worldHeight, quality);
      cacheKey = key;
    }
    context.setTransform(scale, 0, 0, canvas.height / worldHeight, 0, 0);
    context.fillStyle = "#fafbf9";
    context.fillRect(0, 0, worldWidth, worldHeight);
    drawWaves(state.camera);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, worldWidth, worldHeight);

    const {from, to, kind} = state.cue;
    const local = {4:["tmas",true],19:["ice",true],20:["air",false],21:["air",false],23:["air",true]};
    const groups = new Map();
    for (const link of cues.slice(1)) {
      if (!points[link.from] || !points[link.to]) continue;
      const kind = link.kind === "patient" || link.kind === "alert" ? link.kind : "info";
      const key = local[link.baseNumber] ? "local/" + local[link.baseNumber].join("/")
        : [kind,...[link.from,link.to].sort()].join("/");
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(link);
    }
    const routeLabels = [];
    const occupied = [];
    const anchor = (id, patient) => id !== "air" ? points[id]
      : overview ? (patient ? [13,39,18] : points.air) : state.aircraft;

    function pulse(point,color,elapsed,radius=0) {
      const [x,y] = project(point,state.camera);
      const phase = overview || reduced ? .55 : (Math.max(0,elapsed)%1.4)/1.4;
      context.save();
      context.strokeStyle = color;
      context.lineWidth = 2;
      for (const [r,alpha] of [[3+radius,1],[8+radius+phase*21,1-phase*.75]]) {
        context.globalAlpha = alpha;
        context.beginPath();
        context.arc(x,y,r,0,Math.PI*2);
        context.stroke();
      }
      context.restore();
      return [x,y];
    }

    for (const links of groups.values()) {
      const first = links[0];
      const active = overview ? first : links.find(link => link.number === state.cue.number);
      if (!active) continue;
      const elapsed = time - active.start;
      const text = links.map(link => link.number).join("·");
      if (local[active.baseNumber]) {
        const [id,medical] = local[active.baseNumber];
        const color = medical ? "#b32424" : "#1647cf";
        const [x,y] = pulse(anchor(id),color,elapsed,overview && id === "air" && medical ? 10 : 0);
        if (overview) {
          const labelAt = id === "air" && !medical ? u=>[x-5-u*22,y+35]
            : u=>[x-(22+u*19),y-23];
          routeLabels.push({color,text,at:labelAt});
        }
        continue;
      }
      const isPatient = first.kind === "patient";
      const color = first.kind === "alert" ? "#b32424" : isPatient ? "#252b30" : "#1647cf";
      const [[a,b],[x,y]] = [anchor(first.from,isPatient),anchor(first.to,isPatient)].map(p=>project(p,state.camera));
      const distance = Math.hypot(x-a,y-b) || 1;
      const bend = 24+(first.number%4)*15;
      const cx = (a+x)/2-(y-b)/distance*bend;
      const cy = (b+y)/2+(x-a)/distance*bend;
      const at = u=>[(1-u)**2*a+2*u*(1-u)*cx+u*u*x,(1-u)**2*b+2*u*(1-u)*cy+u*u*y];
      const reverse = active.from !== first.from;
      const otherDirection = links.some(link=>link.from===active.to && (overview || link.number<active.number));
      const progress = overview || reduced ? 1 : Math.max(0,Math.min(1,elapsed/1.15));
      const start = reverse ? 1 : 0;
      const end = reverse ? 1-progress : progress;
      context.save();
      context.strokeStyle = color;
      context.setLineDash(isPatient ? [] : [5,4]);
      context.lineWidth = overview ? 1.15 : 1.65;
      context.beginPath();
      context.moveTo(...at(otherDirection ? 0 : start));
      for(let i=1;i<=28;i++) context.lineTo(...at(otherDirection ? i/28 : start+(end-start)*i/28));
      context.stroke();
      context.setLineDash([]);
      function arrow(u,direction) {
        const [c,d] = at(u);
        const [px,py] = at(u-direction*.01);
        const angle = Math.atan2(d-py,c-px);
        context.beginPath();
        for(const sign of [-1,1]) {
          context.moveTo(c,d);
          context.lineTo(c-8*Math.cos(angle+sign*.45),d-8*Math.sin(angle+sign*.45));
        }
        context.stroke();
      }
      if (!overview && otherDirection && progress > .015 && progress < 1) {
        context.lineWidth = 2.5;
        context.beginPath();
        context.moveTo(...at(start));
        for (let i=1;i<=28;i++) context.lineTo(...at(start+(end-start)*i/28));
        context.stroke();
        context.lineWidth = 1.65;
      }
      if (otherDirection) arrow(start,reverse?1:-1);
      if (progress>.015) arrow(end,reverse?-1:1);
      context.restore();
      if (overview) routeLabels.push({color,text,at});
    }
    if (!overview && state.cue === cues.at(-1) && state.custody === "Hospital") {
      pulse(points.hospital,"#b32424",viewTime-hospitalComplete);
    }
    for (const {color,text,at} of routeLabels) {
      context.font = "bold 12px Courier New";
      const w=context.measureText(text).width+8;
      let [x,y]=at(.53);
      for (const t of [.53,.36,.69,.24,.8]) {
        [x,y]=at(t);
        if (!occupied.some(([a,b,d])=>Math.abs(x-a)<(w+d)/2+5 && Math.abs(y-b)<18)) break;
      }
      occupied.push([x,y,w]);
      context.fillStyle="#fafbf9";context.fillRect(x-w/2,y-9,w,17);
      context.strokeStyle=color;context.strokeRect(x-w/2,y-9,w,17);
      context.fillStyle=color;context.textAlign="center";context.textBaseline="middle";
      context.fillText(text,x,y);
    }
    for (const [id,label] of services) {
      place(label,points[id],state.camera,"above");
      label.hidden = !overview && id !== from && id !== to;
    }
    place(labels.ship, state.hullLabels.ship, state.camera, "below");
    place(labels.ice, state.hullLabels.ice, state.camera, "below");
    if (state.showAircraft) {
      const [x, y, z] = state.aircraft;
      place(labels.air, [x, y, z + 4.7], state.camera, "above");
    }
    else labels.air.hidden = true;
    place(labels.patient, state.patient, state.camera, "below");
    labels.patient.textContent = state.custody === "Hospital" ? "Patient + medical record" : state.custody === "Medical aviation" ? "Patient · with medical escort" : "Patient";
    root.dataset.message = state.cue.number;
    root.dataset.custody = state.custody;
    root.dataset.time = time.toFixed(3);
    root.dataset.camera = state.camera.map(value => value.toFixed(3)).join(",");
    root.dataset.aircraft = state.aircraft.map(value => value.toFixed(3)).join(",");
    root.dataset.aircraftPhase = state.showAircraft ? "called" : "parked";
    root.dataset.motion = reduced ? "off" : "on";
    updateCaption(state);
    control("previous").disabled = time === 0;
    const complete = state.cue === cues.at(-1) && time >= hospitalComplete;
    root.dataset.finished = String(complete);
    control("next").disabled = complete;
  }

  function syncPlay() {
    control("play").textContent = playing ? "Pause" : time >= duration ? "Replay mission" : "Play mission";
  }

  function pause({ paint = true } = {}) {
    cancelAnimationFrame(frame);
    playing = false;
    lastFrame = undefined;
    syncPlay();
    if (paint) draw();
  }

  function animate(now) {
    const delta = lastFrame === undefined ? 0 : (now - lastFrame) / 1000;
    lastFrame = now;
    time = Math.min(stopAt, time + delta);
    if (time >= stopAt) {
      pause();
      return;
    }
    if (reduced) {
      const active = cues.findLast(event => event.start <= time);
      if (active.number !== lastCue) draw();
    } else draw();
    frame = requestAnimationFrame(animate);
  }

  function play(until = duration) {
    if (overview) { begin(); return; }
    stopAt = until;
    if (playing) return;
    if (time >= duration) {
      time = 0;
      draw();
    }
    playing = true;
    lastFrame = undefined;
    syncPlay();
    frame = requestAnimationFrame(animate);
  }

  function settledTime(index) {
    return cues[index].start + ({18: 4.5, 20: 9.99, 22: 4.7, 23: 4.99, 24: 4.1}[cues[index].baseNumber] || 0);
  }

  function seek(index) {
    pause({ paint: false });
    time = settledTime(Math.max(0, Math.min(cues.length - 1, index)));
    draw();
  }

  function step(direction) {
    const cursor = cues.findIndex(cue => String(cue.number) === root.dataset.message);
    if (overview) { if (direction > 0) begin(); return; }
    const index = Math.max(0,Math.min(cues.length-1,cursor+direction));
    if (direction < 0 || reduced || index === cursor) { seek(index); return; }
    pause({paint:false});
    time = cues[index].start;
    play(Math.max(time + 1.2, settledTime(index)));

  }

  function toggleMotion() {
    pause({ paint: false });
    reduced = !reduced;
    control("motion").setAttribute("aria-pressed", String(reduced));
    if (reduced) seek(cues.indexOf(sampleStage(time).cue));
    else draw();
  }

  function evidence() {
    resumeAfterEvidence = playing ? stopAt : null;
    pause();
    explorer.open("icebreaker", control("evidence"));
  }

  dialog.addEventListener("close", () => {
    if (resumeAfterEvidence !== null) play(resumeAfterEvidence);
    resumeAfterEvidence = null;
  }, { signal });

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.cue !== undefined) seek(cues.findIndex(cue => cue.number === Number(button.dataset.cue)));
    switch (button.dataset.action) {
      case "overview": showOverview(); break;
      case "begin": begin(); break;
      case "previous": step(-1); break;
      case "next": step(1); break;
      case "play": if (playing) pause({ paint: !reduced }); else play(); break;
      case "replay": seek(0); play(); break;
      case "motion": toggleMotion(); break;
      case "evidence": evidence(); break;
      case "fullscreen":
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
        break;
    }
  }, { signal });

  document.addEventListener("keydown", event => {
    if (!root.classList.contains("is-active") || event.ctrlKey || event.altKey || event.metaKey) return;
    if (dialog.open) { event.stopImmediatePropagation(); return; }
    if (document.querySelector(".overview.open, .notes-overlay.open")) return;
    const onControl = Boolean(event.target.closest?.("button, a"));
    if (onControl && [" ", "Enter"].includes(event.key)) { event.stopImmediatePropagation(); return; }
    if (!["ArrowLeft", "ArrowRight", " ", "PageUp", "PageDown", "r", "R"].includes(event.key)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.key === " ") {
      if (playing) pause({ paint: !reduced });
      else play();
    } else if (event.key.toLowerCase() === "r") {
      seek(0);
      play();
    } else step(event.key === "ArrowLeft" || event.key === "PageUp" ? -1 : 1);
  }, { capture: true, signal });

  prefersReduced.addEventListener("change", event => {
    if (event.matches !== reduced) toggleMotion();
  }, { signal });
  control("motion").setAttribute("aria-pressed", String(reduced));
  draw();
  return {
    destroy() {
      pause({ paint: false });
      lifecycle.abort();
      explorer.destroy();
    }
  };
}

await worldReady;
mountTransferPilot(document.querySelector(".deck > .pilot-slide"), document.querySelector(".evidence-dialog"));
