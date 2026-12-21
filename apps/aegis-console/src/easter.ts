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
  setTimeout(() => html.classList.remove("glitch"), 450);
  const lines = [...LINES].sort(() => Math.random() - 0.5).slice(0, 3);
  for (const [i, t] of lines.entries()) setTimeout(() => notify("error", corrupt(t)), 300 + 150 * i);
}

const NOISE = "0123456789abcdef#%&$@▓▒░";
/** a quarter of the letters become noise: the message arrives broken */
const corrupt = (t: string) =>
  [...t].map((c) => (c !== " " && Math.random() < 0.25 ? NOISE[Math.floor(Math.random() * NOISE.length)] : c)).join("");
