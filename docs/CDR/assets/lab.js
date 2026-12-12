// Shared Continuum V7 inspector dialog shell.
export { openModal };

const $ = selector => document.querySelector(selector);
const dialog = $("#modal");
let closeCallback;
let previousFocus;
function openModal(title, sub, foot, body, source = null) {
  if (!dialog.open) settleClose();
  previousFocus = document.activeElement;
  $("#modalTitle").textContent = title;
  $("#modalSub").textContent = sub;
  $("#modalFoot").textContent = foot;
  $("#modalBody").innerHTML = body;
  $("#modalSource").hidden = !source;
  if (source) $("#modalSource").href = source;
  dialog.showModal();
  $("#modalClose").focus();
}
$("#modalClose").onclick = () => dialog.close();
function settleClose() {
  if (!previousFocus) return;
  $("#modalBody").replaceChildren();
  const focus = previousFocus;
  const callback = closeCallback;
  previousFocus = undefined;
  closeCallback = undefined;
  focus.focus();
  callback?.();
}
dialog.addEventListener("close", () => {
  // A queued close event can arrive after a new Inspector view has opened.
  if (!dialog.open) settleClose();
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
export function onInspectorClose(callback) {
  closeCallback = callback;
}

export const inspectorLayout = count => `<div class="explorer"><div class="diagramarea"><div class="toolrow"><button id="zout" aria-label="Zoom out">−</button><button id="zin" aria-label="Zoom in">+</button><button id="zfit">Fit</button><button id="zselect">Focus selection</button><span id="zoomRead">100%</span><span>Scroll to zoom · drag to pan · click shapes or links</span></div><div id="labviewport"></div></div><div class="inspectpanel"><header><label for="modelSearch">SEARCH MODEL ELEMENTS / ${count} DIAGRAM ELEMENTS</label><input id="modelSearch" placeholder="Name, ID, type…" autocomplete="off"></header><div id="modelList"></div><div id="modelDetail" class="modeldetail"></div></div></div>`;
