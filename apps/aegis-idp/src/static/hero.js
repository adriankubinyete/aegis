// The moving background of the Aegis half of /login (views/side.eta): ready-made components (vendor/NOTICE) in the
// Aegis colors, one after the other. Decoration only: without WebGL2 the CSS gradient behind them stays. The components
// stop in a hidden tab.
import { mount } from "./vendor/backgrounds.js";

const HOLD = 18_000;
const FADE = 2_500; // the same as .side .bg in views/layout.eta
const BACK = "#060a18";

const ascii = (shape) => ["GradientASCII", { shape, colors: ["#0b1536", "#2f5bea", "#22d3ee"], dpr: 1.5 }];
const orb = (props) => ["Orb", { backgroundColor: BACK, dpr: 1.5, ...props }];
const paper = (name, props) => [name, { colorBack: BACK, minPixelRatio: 1, maxPixelCount: 1_200_000, ...props }];

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const speed = (n) => (still ? 0 : n); // the other library reads the preference by itself

// [name in the picker, component, props]. Similar ones stay apart; the values of the last library are its presets (named beside each)
const scenes = [
  ["Orb", ...orb({ colors: ["#2f5bea", "#22d3ee", "#101499"] })],
  ["ASCII: horizonte", ...ascii("horizon")],
  ["Topografia", "Topography", { color: "#3b6cf0", dpr: 1.5 }],
  // "Circle"
  [
    "Círculo de luz",
    ...paper("PulsingBorder", {
      speed: speed(0.5),
      colors: ["#22d3ee", "#0b1536", "#2f5beacc"],
      aspectRatio: "square",
      scale: 0.6,
      roundness: 1,
      thickness: 0,
      softness: 0.75,
      intensity: 0.2,
      bloom: 0.45,
      spots: 3,
      spotSize: 0.4,
      pulse: 0.5,
      smoke: 1,
      smokeSize: 0,
    }),
  ],
  ["ASCII: faixa", ...ascii("pinch")],
  // "Glass"
  [
    "Vidro",
    ...paper("ColorPanels", {
      speed: speed(0.5),
      colors: ["#22d3ee", "#0b1536", "#5b8cff", "#1e3a8a"],
      colorBack: "#060a1800",
      scale: 1,
      rotation: 112,
      angle1: 0.3,
      angle2: 0.3,
      length: 1,
      edges: true,
      blur: 0.25,
      fadeIn: 0.85,
      fadeOut: 0.3,
      gradient: 0,
      density: 1.6,
    }),
  ],
  ["Orb líquido", ...orb({ colors: ["#1e3a8a", "#5b8cff", "#22d3ee"], wobble: 2.4, highlight: 1.6 })],
  ["ASCII: nascer", ...ascii("rise")],
  // "Northern lights"
  [
    "Aurora",
    ...paper("PulsingBorder", {
      speed: speed(0.09),
      colors: ["#2f5bea", "#5b8cff", "#1e3a8a", "#22d3ee", "#0b1536"],
      aspectRatio: "auto",
      scale: 1.1,
      roundness: 0,
      thickness: 1,
      softness: 1,
      intensity: 0.1,
      bloom: 0.2,
      spots: 4,
      spotSize: 0.25,
      pulse: 0,
      smoke: 0.32,
      smokeSize: 0.5,
    }),
  ],
  ["Anéis", "MagicRings", { color: "#2f5bea", colorTwo: "#22d3ee", maxDevicePixelRatio: 1.5 }],
  ["ASCII: eclipse", ...ascii("eclipse")],
  // "Line"
  [
    "Linha",
    ...paper("SmokeRing", {
      speed: speed(2),
      colors: ["#0b1536", "#22d3ee"],
      scale: 1,
      noiseScale: 1.1,
      noiseIterations: 2,
      radius: 0.38,
      thickness: 0.01,
      innerShape: 0.88,
    }),
  ],
];

/** Puts a scene over the ones on screen; returns what takes it away. */
function show(side, [, name, props]) {
  const box = Object.assign(document.createElement("div"), { className: "bg", ariaHidden: "true" });
  side.prepend(box);
  const unmount = mount(box, name, props);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("on")));
  return () => {
    box.classList.remove("on");
    setTimeout(() => {
      unmount();
      box.remove();
    }, FADE);
  };
}

const KEY = "aegis.login-background";
const AUTO = "Alternar";

/** The kept choice, only if it is still one of the scenes. */
function kept() {
  try {
    return scenes.findIndex(([name]) => name === localStorage.getItem(KEY));
  } catch {
    return -1; // storage blocked
  }
}

function start(side) {
  let fixed = kept();
  let k = fixed >= 0 ? fixed : Math.floor(Math.random() * scenes.length); // another one first at each visit
  let leave = show(side, scenes[k]);
  let timer;
  const go = (to) => {
    if (to === k) return;
    k = to;
    const old = leave;
    leave = show(side, scenes[k]);
    old();
  };
  const cycle = () => {
    clearInterval(timer);
    if (fixed >= 0 || still) return;
    timer = setInterval(() => {
      if (!document.hidden && side.clientWidth) go((k + 1) % scenes.length);
    }, HOLD);
  };
  cycle();

  let soon;
  picker(side, fixed, (to) => {
    fixed = to;
    try {
      if (to < 0) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, scenes[to][0]);
    } catch {} // storage blocked: the choice lasts until the page closes
    clearTimeout(soon); // arrow keys held down do not pile up scenes
    soon = setTimeout(() => {
      if (to >= 0) go(to);
      cycle();
    }, 150);
  });
}

/** The hidden button in the corner and its list; `pick(-1)` is "take turns". */
function picker(side, chosen, pick) {
  const list = Object.assign(document.createElement("div"), { id: "fundos", className: "bg-list", popover: "auto" });
  list.setAttribute("role", "radiogroup");
  list.setAttribute("aria-label", "Fundo da tela");
  [AUTO, ...scenes.map(([name]) => name)].forEach((name, n) => {
    const input = Object.assign(document.createElement("input"), { type: "radio", name: "fundo", checked: n - 1 === chosen });
    input.addEventListener("change", () => pick(n - 1));
    const label = document.createElement("label");
    label.append(input, name);
    list.append(label);
  });
  const button = Object.assign(document.createElement("button"), { type: "button", className: "bg-open", title: "Trocar o fundo" });
  button.setAttribute("aria-label", "Trocar o fundo");
  button.popoverTargetElement = list;
  button.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4-4L6 21"/></svg>';
  side.append(button, list);
}

// the panel only exists on wide screens (views/layout.eta)
const wide = matchMedia("(min-width: 900px)");
const side = document.querySelector("[data-hero]");
const begin = () => {
  if (wide.matches) start(side);
  else wide.addEventListener("change", begin, { once: true });
};
if (side && document.createElement("canvas").getContext("webgl2")) begin();
