const moduleBase = new URL(".", import.meta.url);
const exportBase = new URL("capella/", moduleBase);

export function makeExplorer(dialog) {
  const native = dialog.querySelector("iframe");
  const viewport = dialog.querySelector(".diagram-viewport");
  const image = viewport.querySelector("img");
  const sheet = viewport.querySelector(".diagram-sheet");
  const hotspots = viewport.querySelector(".hotspots");
  const status = dialog.querySelector(".evidence-status");
  const external = dialog.querySelector(".native-window");
  const tools = dialog.querySelector(".zoom-tools");
  const heading = dialog.querySelector("h2");
  let mapPromise;
  let zoom = 1;
  let current;
  let opener;
  let request = 0;
  let drag;
  let ownsFullscreen = false;

  function showNative(url) {
    viewport.hidden = true;
    native.hidden = false;
    tools.hidden = true;
    status.hidden = true;
    native.src = url;
  }

  native.addEventListener("load", () => {
    // Route the export's named sibling-frame links within the embedded viewer.
    // A sandboxed sidebar cannot always navigate that sibling directly.
    const viewer = native.contentDocument;
    const sidebar = viewer?.querySelector('frame[name="sideBar"]');
    const content = viewer?.querySelector('frame[name="content"]');
    if (!sidebar || !content || !sidebar.contentDocument) return;
    sidebar.contentDocument.addEventListener("click", event => {
      const link = event.target.closest('a[target="content"]');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const destination = new URL(link.href);
      if (!destination.href.startsWith(exportBase.href)) return;
      event.preventDefault();
      content.src = destination.href;
    }, { capture: true });
  });

  function fit() {
    const width = Math.min(image.naturalWidth, viewport.clientWidth - 24);
    sheet.style.width = Math.max(1, width * zoom) + "px";
    dialog.querySelector(".zoom-percent").textContent = Math.round(zoom * 100) + "%";
  }

  function renderHotspots() {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    hotspots.replaceChildren();
    for (const { label, coords, page } of current.diagram.hotspots) {
      if (coords.length !== 4) continue;
      const [x1, y1, x2, y2] = coords;
      const button = document.createElement("button");
      button.title = label;
      button.setAttribute("aria-label", label);
      Object.assign(button.style, {
        left: 100 * x1 / width + "%", top: 100 * y1 / height + "%",
        width: 100 * (x2 - x1) / width + "%", height: 100 * (y2 - y1) / height + "%"
      });
      button.addEventListener("click", () => {
        // Generated #id fragments do not resolve. Open the original element page.
        showNative(new URL("index.html?" + page.replace(/\.html$/, ""), current.base));
        dialog.querySelector('[data-evidence="original"]').focus();
      });
      hotspots.append(button);
    }
  }

  async function open(key, trigger) {
    const token = ++request;
    opener = trigger;
    current = null;
    native.hidden = true;
    viewport.hidden = true;
    tools.hidden = true;
    external.hidden = true;
    heading.textContent = "Capella model evidence";
    status.hidden = false;
    status.textContent = "Loading model evidence…";
    dialog.showModal();
    dialog.querySelector('[data-evidence="return"]').focus();
    try {
      mapPromise ??= fetch(new URL("evidence.json", moduleBase)).then(response => {
        if (!response.ok) throw new Error("Missing evidence index");
        return response.json();
      });
      const map = await mapPromise;
      if (token !== request) return;
      const diagram = map.diagrams[key];
      const base = new URL(map.folder + "/", exportBase);
      current = { diagram, base, original: new URL(diagram.viewer, base) };
      heading.textContent = diagram.title;
      external.href = current.original;
      external.hidden = false;
      showNative(current.original);
    } catch {
      mapPromise = undefined;
      if (token === request) status.textContent = "Model evidence is unavailable. Open the preview with the local launcher.";
    }
  }

  dialog.addEventListener("click", async event => {
    const action = event.target.closest("[data-evidence]")?.dataset.evidence;
    if (action === "return") dialog.close();
    if (action === "fullscreen") {
      try {
        if (ownsFullscreen && document.fullscreenElement) {
          await document.exitFullscreen();
          ownsFullscreen = false;
        } else if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
          ownsFullscreen = true;
        }
      } catch {
        status.hidden = false;
        status.textContent = "Fullscreen is unavailable in this browser window.";
      }
    }
    if (!current) return;
    if (action === "original") showNative(current.original);
    if (action === "zoom") {
      const token = request;
      viewport.hidden = false;
      native.hidden = true;
      tools.hidden = false;
      image.src = new URL(current.diagram.image, current.base);
      try {
        await image.decode();
        if (token !== request || viewport.hidden) return;
        zoom = 1;
        fit();
        renderHotspots();
        viewport.scrollTo(0, 0);
      } catch {
        if (token === request) {
          showNative(current.original);
          status.hidden = false;
          status.textContent = "The diagram image could not be loaded.";
        }
      }
    }
    if (["in", "out", "fit"].includes(action)) {
      zoom = action === "fit" ? 1 : Math.max(1, Math.min(4, zoom * (action === "in" ? 1.4 : 1 / 1.4)));
      fit();
    }
  });

  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest("button")) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", event => {
    if (drag) viewport.scrollTo(drag.left + drag.x - event.clientX, drag.top + drag.y - event.clientY);
  });
  viewport.addEventListener("lostpointercapture", () => { drag = undefined; });
  const resize = new ResizeObserver(() => {
    if (!viewport.hidden && image.naturalWidth) fit();
  });
  resize.observe(viewport);
  dialog.addEventListener("close", () => {
    ++request;
    if (ownsFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ownsFullscreen = false;
    native.removeAttribute("src");
    opener?.focus();
  });
  return {
    open,
    destroy() {
      ++request;
      resize.disconnect();
      dialog.remove();
    }
  };
}
