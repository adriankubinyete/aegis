// Easter egg: leonardo only knows the dark. Asking it for light glitches the screen and it refuses, loudly.
import { notify } from "./components/ui/sonner";

const LINES = [
  "leonardo não reconhece o modo claro.",
  "Modo claro? Nunca ouvi falar.",
  "Erro: luz demais.",
  "leonardo recusou o pedido.",
  "O modo escuro é o único modo.",
  "Aqui só tem escuridão.",
];

export function refuseLight() {
  const html = document.documentElement;
  html.classList.remove("glitch");
  void html.offsetWidth; // restart the animation on a second try
  html.classList.add("glitch");
  setTimeout(() => html.classList.remove("glitch"), 800);
  const lines = [...LINES].sort(() => Math.random() - 0.5).slice(0, 3);
  for (const [i, t] of lines.entries()) setTimeout(() => notify("error", corrupt(t)), 600 + 150 * i);
}

const NOISE = "0123456789abcdef";
const pick = (from: string) => from.charAt(Math.floor(Math.random() * from.length));
/** a hex error code, and some letters censored with blocks */
const corrupt = (t: string) => {
  const c = [...t].map((ch) => (/[\p{L}\d]/u.test(ch) && Math.random() < 0.2 ? "█" : ch));
  const code = Array.from({ length: 4 }, () => pick(NOISE)).join("");
  return `0x${code.toUpperCase()} · ${c.join("")}`;
};

/** the mode would show light: "light", or "system" on a light system */
export const wantsLight = (mode: string) => mode === "light" || (mode === "system" && !matchMedia("(prefers-color-scheme: dark)").matches);
