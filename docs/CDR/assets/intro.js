import {openModal} from "./lab.js";

const steppedSlides = new Map([
  ["project-overview", 5],
  ["project-objective", 5],
  ["requirements", 7],
]);
const activeSteppedSlide = ".cdr-intro.is-active, .requirements-slide.is-active";
const forwardKeys = ["ArrowRight", "PageDown", " ", "Enter"];
const reverseKeys = ["ArrowLeft", "PageUp", "Backspace"];
const world = document.querySelector("#intro-world");
const deck = world.closest(".deck");
const mapLayers = [...world.querySelectorAll("[data-map-from]")];

function showLayer(layer, visible) {
  layer.dataset.visible = visible;
  layer.setAttribute("aria-hidden", String(!visible));
}

function showMapStep(step) {
  world.dataset.step = step;
  for (const layer of mapLayers) {
    showLayer(layer, step >= Number(layer.dataset.mapFrom) && step <= Number(layer.dataset.mapTo ?? Infinity));
  }
}

function showStep(slide, step) {
  slide.dataset.step = step;
  for (const layer of slide.querySelectorAll("[data-from]")) {
    showLayer(layer, step >= Number(layer.dataset.from) && step <= Number(layer.dataset.to ?? Infinity));
  }
  if (slide.classList.contains("overview-slide")) showMapStep(step);
}

for (const slide of document.querySelectorAll(".cdr-intro")) showStep(slide, 1);

export function setIntroductionChapter(slide) {
  let view = "";
  if (slide.classList.contains("cdr-cover")) view = "cover";
  if (slide.classList.contains("overview-slide")) view = "map";
  if (slide.classList.contains("objective-slide")) view = "objective";
  if (view === "map") showMapStep(Number(slide.dataset.step));
  deck.dataset.introView = view;
  world.setAttribute("aria-hidden", String(view !== "map" && view !== "cover"));
}

export function stepIntroduction(direction) {
  const slide = document.querySelector(activeSteppedSlide);
  if (!slide) return false;
  const step = Number(slide.dataset.step) + direction;
  if (step < 1 || step > steppedSlides.get(slide.dataset.chapter)) return false;
  showStep(slide, step);
  return true;
}

document.addEventListener("keydown", event => {
  if (!document.querySelector(activeSteppedSlide) || event.defaultPrevented ||
      event.altKey || event.ctrlKey || event.metaKey ||
      document.querySelector("dialog[open], .overview.open, .notes-overlay.open")) return;
  if (!forwardKeys.includes(event.key) && !reverseKeys.includes(event.key)) return;
  if (event.target.closest?.("input, select, textarea, [contenteditable], [role=combobox]") ||
      (["Enter", " "].includes(event.key) && event.target.closest?.("button, a"))) {
    event.stopImmediatePropagation();
    return;
  }
  if (stepIntroduction(forwardKeys.includes(event.key) ? 1 : -1)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, {capture: true});

document.querySelector("[data-intro-sources]").onclick = () => openModal(
  "Data sources & assumptions",
  "Project Overview",
  "",
  `<div class="intro-source-notes">
    <dl>
      <div><dt>Map and route</dt><dd>1:10m land and lakes in Lambert conformal conic projection. The solid line shows the Kara Gate–Bering Strait section of the published NGA route. Dashes continue along the same geometry west through the Barents Sea. Another western approach passes Cape Zhelaniya north of Novaya Zemlya. The cover icons and their links are schematic. <a href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/" target="_blank" rel="noopener">Natural Earth</a> · <a href="https://services1.arcgis.com/cc7nIINtrZ67dyVJ/ArcGIS/rest/services/Shipping_and_Hydrography/FeatureServer/0" target="_blank" rel="noopener">NGA Arctic Sea Routes</a> · <a href="https://www.oxfordenergy.org/wpcms/wp-content/uploads/2021/11/Insight-105-The-Northern-Sea-Route.pdf#page=3" target="_blank" rel="noopener">NSR boundaries</a></dd></div>
      <div><dt>≈5,600 km · NSR extent</dt><dd>Published approximate length from the Kara Gate to the southern opening of the Bering Strait. <a href="https://www.uarctic.org/media/857300/arctic_eng.pdf#page=68" target="_blank" rel="noopener">Heininen, Sergunin and Yarovoy, Northern Sea Route, 2014</a></dd></div>
      <div><dt>175 transit voyages · 2026</dt><dd>Full transits in the 2026 season, as counted from AIS records. <a href="https://chnl.no/news/key-results-of-nsr-transit-navigation-in-2026/" target="_blank" rel="noopener">CHNL 2026 transit report, figure 1</a></dd></div>
      <div><dt>≈560 km · Sabetta–Salekhard</dt><dd>Rounded airport-to-airport direct distance between SBT and SLY. <a href="https://www.airmilescalculator.com/distance/sbt-to-sly/" target="_blank" rel="noopener">Published distance of 560.2 km</a> · <a href="https://www.flightradar24.com/data/airports/7591/sabetta-international-airport" target="_blank" rel="noopener">Flightradar24 airport comparison</a></dd></div>
      <div><dt>Mapped care facilities</dt><dd>Public directories and records confirm the categories shown. Symbols represent selected facilities at each location. <a href="https://www.polarmed.ru/dlya-naseleniya/medicinskie-organizacii-mo/" target="_blank" rel="noopener">Murmansk</a> · <a href="https://aokb.ru/index.php/kontakty" target="_blank" rel="noopener">Arkhangelsk</a> · <a href="https://uslugi.adm-nao.ru/pgu/department/info.htm?id=15889%40egOrganization" target="_blank" rel="noopener">Naryan-Mar</a> · <a href="https://b2b.pm.groupmmc.ru/upload/iblock/ada/3qpzchw0g2uayj2p5lzguydqvln8b3p0.pdf#page=4" target="_blank" rel="noopener">Sabetta</a> · <a href="https://www.kraszdrav.ru/department/45" target="_blank" rel="noopener">Dudinka</a> · <a href="https://kraszdrav.ru/department/56" target="_blank" rel="noopener">Khatanga</a> · <a href="https://sakhaoms.ru/?PAGEN_1=24&amp;special_version=Y" target="_blank" rel="noopener">Tiksi</a> · <a href="https://www.chaunskaya.ru/" target="_blank" rel="noopener">Pevek</a> · <a href="https://www.blood.ru/regions/karta-profilnykh-meditsinskikh-organizatsiy/yamalo-nenetskiy-avtonomnyy-okrug/" target="_blank" rel="noopener">Salekhard</a></dd></div>
      <div><dt>TMAS doctor artwork</dt><dd>Monochrome V7 render of the posed model, framed for Project Objective. <a href="https://sketchfab.com/3d-models/doctor-sketchfab-weekly-13-mar23-9c89a438a5e940e59a0f9a07c22d6ade" target="_blank" rel="noopener">Doctor – Sketchfab Weekly – 13 Mar’23 by BrushDip</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></dd></div>
    </dl>
  </div>`,
);
