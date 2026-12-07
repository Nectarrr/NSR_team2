import {showSpatialChapter} from "./spatial.js";
const chapters = [...document.querySelectorAll(".deck > .cdr-slide")];
const select = document.querySelector("#chapters");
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
function playButton() {
  return frame.contentDocument?.querySelector(".deck > .pilot-slide [data-action=play]");
}
function pauseMission() {
  const button = playButton();
  if (button?.textContent.trim() !== "Pause") return false;
  button.click();
  return true;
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
  showSpatialChapter(chapters[index].querySelector(".spatial-host:not([hidden])"));
  select.value = String(index);
  back.disabled = index === 0;
  forward.disabled = index === chapters.length-1;
  const isMission = chapters[index].dataset.chapter === "conops" && !preview;
  forward.textContent = isMission ? "Requirements →" : "Next →";
  if (wasMission && !isMission) pauseMission();
  mission.hidden = !isMission;
  document.body.classList.toggle("show-mission",isMission);
  if (isMission) {
    if (!frame.hasAttribute("src")) frame.src = "conops/index.html?final-model=1";
    else frame.contentWindow.focus();
  }
}
const observer = new MutationObserver(syncChapter);
for (const chapter of chapters) observer.observe(chapter,{attributes:true,attributeFilter:["class"]});
syncChapter();
select.onchange = () => go(Number(select.value));
back.onclick = () => go(active-1);
forward.onclick = () => go(active+1);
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
  }
  const ready = new MutationObserver(showReady);
  ready.observe(root,{attributes:true,attributeFilter:["data-camera"]});
  showReady();
  child.addEventListener("keydown", event => {
    if (mission.hidden || modal.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (doc.querySelector("dialog[open], .overview.open, .notes-overlay.open")) return;
    if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleFullscreen();
      return;
    }
    const atStart = root.dataset.view === "overview";
    const atEnd = root.dataset.finished === "true";
    if ((atStart && event.key === "ArrowLeft") || (atEnd && event.key === "ArrowRight")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      go(active+(atStart ? -1 : 1));
      (atStart ? back : forward).focus();
    }
  }, {capture:true});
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
    const resume = pauseMission();
    try {
      const [{inspectCapella},{onInspectorClose}] = await Promise.all([
        import("./capella-explorer.js"), import("./lab.js")
      ]);
      await inspectCapella("ES-3",{event:Number(root.dataset.message)});
      onInspectorClose(() => {
        if (mission.hidden) return;
        trigger.focus();
        if (resume) playButton()?.click();
      });
    } catch (error) {
      await showCapellaError(error);
      modal.addEventListener("close",()=> {
        if (mission.hidden) return;
        trigger.focus();
        if (resume) playButton()?.click();
      },{once:true});
    } finally {
      openingScenario = false;
    }
  }, {capture:true});
});
