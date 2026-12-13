import {openModal} from "../../assets/lab.js";

const sheetLinks = document.querySelectorAll(
  '[data-chapter^="team-interfaces-control-"] a[href*="/specifications/"]'
);

for (const link of sheetLinks) {
  link.setAttribute("aria-haspopup", "dialog");
  link.addEventListener("click", async event => {
    event.preventDefault();
    link.focus();
    openModal(link.textContent.trim(), "Interface Control Document", "",
      '<article class="icd-sheet icd-inspector" aria-live="polite">Loading interface specification…</article>');
    const panel = document.querySelector("#modalBody .icd-inspector");
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error("Specification unavailable");
      const source = new DOMParser().parseFromString(await response.text(), "text/html");
      const fields = source.querySelector("main dl");
      if (!fields) throw new Error("Missing interface specification");
      if (!panel.isConnected) return;
      document.querySelector("#modalTitle").textContent = source.title;
      panel.replaceChildren(fields);
    } catch {
      panel.textContent = "The interface specification could not be loaded.";
    }
  });
}
