import {showSpatialChapter} from "./spatial.js";
import {setIntroductionChapter,stepIntroduction} from "./intro.js";
import {stepIdef} from "./idef.js";
const chapters = [...document.querySelectorAll(".deck > .cdr-slide")];
const select = document.querySelector("#chapters");
const slideNumber = document.querySelector("#slide-number");
const back = document.querySelector("#back");
const forward = document.querySelector("#forward");
const mission = document.querySelector("#mission");
const frame = mission.querySelector("iframe");
const modal = document.querySelector("#modal");
const fullscreen = document.querySelector("#fullscreen");
const preview = new URLSearchParams(location.search).has("preview");
let active = -1;
let openingScenario = false;

for (const [index, chapter] of chapters.entries()) {
  select.add(new Option(chapter.dataset.title, index));
}
function go(index) {
  if (chapters[index]) location.hash = "#/" + (index + 1);
}
function signalMission(state) {
  frame.contentDocument?.querySelector(".pilot-slide")?.dispatchEvent(new Event("conops-" + state));
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.()?.catch(() => {});
}
function syncChapter() {
  const index = chapters.findIndex(chapter => chapter.classList.contains("is-active"));
  if (index < 0 || index === active) return;
  const wasMission = !mission.hidden;
  active = index;
  setIntroductionChapter(chapters[index]);
  showSpatialChapter(chapters[index].querySelector(".spatial-host:not([hidden])"));
  select.value = String(index);
  slideNumber.value = String(index+1).padStart(2,"0")+" / "+chapters.length;
  back.disabled = index === 0;
  forward.disabled = index === chapters.length-1;
  const isMission = chapters[index].dataset.chapter === "conops" && !preview;
  const backLabel = isMission ? "Objective" : "Previous";
  const nextLabel = isMission ? "Requirements" : "Next";
  back.querySelector(".cdr-control-label").textContent = backLabel;
  back.setAttribute("aria-label",backLabel);
  back.title = backLabel;
  forward.querySelector(".cdr-control-label").textContent = nextLabel;
  forward.setAttribute("aria-label",nextLabel);
  forward.title = nextLabel;
  if (wasMission && !isMission) signalMission("pause");
  mission.hidden = !isMission;
  if (isMission) {
    if (!frame.hasAttribute("src")) frame.src = new URL("../conops/index.html?embedded=1", import.meta.url);
    else {
      if (!modal.open) signalMission("resume");
      frame.contentWindow.focus();
    }
  }
}
const observer = new MutationObserver(syncChapter);
for (const chapter of chapters) observer.observe(chapter,{attributes:true,attributeFilter:["class"]});
syncChapter();
select.onchange = () => go(Number(select.value));
back.onclick = () => { if (!stepIntroduction(-1) && !stepIdef(-1)) go(active-1); };
forward.onclick = () => { if (!stepIntroduction(1) && !stepIdef(1)) go(active+1); };
fullscreen.onclick = toggleFullscreen;
const oabToggle = document.querySelector("[data-toggle-oab]");
oabToggle.onclick = () => {
  const section = oabToggle.closest("section");
  const diagram = section.querySelector(".diagram-host");
  const spatial = section.querySelector(".spatial-host");
  const show = spatial.hidden;
  diagram.hidden = show;
  spatial.hidden = !show;
  oabToggle.setAttribute("aria-pressed", String(show));
  oabToggle.textContent = show ? "Simplified diagram" : "Spatial view";
  showSpatialChapter(show ? spatial : null);
};
document.querySelector(".deck").addEventListener("click", async event => {
  const button = event.target.closest("[data-lab], [data-capella], [data-register]");
  if (!button || modal.open) return;
  if (button.hasAttribute("data-register")) {
    const {showRegister} = await import("./register-view.js");
    if (!modal.open) await showRegister(button.dataset.register,button.dataset.filter);
    return;
  }
  try {
    const { inspectCapella } = await import("./capella-explorer.js");
    if (!modal.open) await inspectCapella(button.dataset.capella || "LAB", {name:button.dataset.lab});
  } catch (error) {
    await showCapellaError(error);
  }
});
async function showCapellaError(error) {
  console.error(error);
  const {openModal}=await import("./lab.js");
  if (!modal.open) openModal("Capella evidence", "The final snapshot could not be opened.", "",
    '<p class="register-empty">Check that the packaged Capella SVG and model index are available.</p>');
}
modal.addEventListener("keydown", event => {
  // Prevent the parent presentation from consuming inspector navigation keys.
  event.stopPropagation();
});

document.addEventListener("keydown", event => {
  if (mission.hidden || modal.open || frame.inert || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest?.("input, select, textarea, [contenteditable]")) return;
  if (!["ArrowLeft","ArrowRight","PageUp","PageDown"].includes(event.key)) return;
  if (document.querySelector(".overview.open, .notes-overlay.open")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  frame.contentDocument.dispatchEvent(new KeyboardEvent("keydown",{key:event.key}));
}, {capture:true});

frame.addEventListener("load", () => {
  const child = frame.contentWindow;
  const doc = frame.contentDocument;
  const root = doc.querySelector(".deck > .pilot-slide");
  if (!root) return;
  function showReady() {
    if (!root.dataset.camera) return;
    ready.disconnect();
    document.querySelector("#mission-loading").hidden = true;
    frame.inert = false;
    if (!mission.hidden) child.focus();
    else signalMission("pause");
  }
  const ready = new MutationObserver(showReady);
  ready.observe(root,{attributes:true,attributeFilter:["data-camera"]});
  showReady();
  child.addEventListener("keydown", event => {
    if (mission.hidden || modal.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleFullscreen();
    }
  }, {capture:true});
  doc.addEventListener("conops-boundary", event => {
    if (mission.hidden || modal.open) return;
    go(active + event.detail);
    (event.detail < 0 ? back : forward).focus();
  });
  child.addEventListener("click", async event => {
    const trigger = event.target.closest("[data-action=evidence]");
    const fullscreenButton = event.target.closest("[data-action=fullscreen]");
    if (fullscreenButton) {
      event.stopImmediatePropagation();
      toggleFullscreen();
      return;
    }
    if (!trigger || openingScenario || modal.open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openingScenario = true;
    signalMission("pause");
    const resume = () => {
      if (mission.hidden) return;
      trigger.focus();
      signalMission("resume");
    };
    try {
      const [{inspectCapella},{onInspectorClose}] = await Promise.all([
        import("./capella-explorer.js"), import("./lab.js")
      ]);
      await inspectCapella(root.dataset.evidence, {
        event: root.dataset.event ? Number(root.dataset.event) : undefined,
        collection: ["OCB","OAB","OAIB","MCB","SAB","LAB","ES-1","ES-2","ES-3"],
      });
      onInspectorClose(resume);
    } catch (error) {
      await showCapellaError(error);
      modal.addEventListener("close",resume,{once:true});
    } finally {
      openingScenario = false;
    }
  }, {capture:true});
});
