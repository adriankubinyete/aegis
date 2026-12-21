// Easter egg: leonardo only knows the dark. Asking it for light glitches the screen and it refuses, loudly.
import { notify } from "./components/ui/sonner";

const LINES = [
  "leonardo não reconhece o modo claro.",
  "Modo claro? Nunca ouvi falar.",
  "Erro: luz demais.",
  "leonardo recusou o pedido.",
  "O modo escuro é o único modo.",
  "Tente de novo em outra vida.",
];

export function refuseLight() {
  const html = document.documentElement;
  html.classList.remove("glitch");
  void html.offsetWidth; // restart the animation on a second try
  html.classList.add("glitch");
  setTimeout(() => html.classList.remove("glitch"), 1800);
  // the toasts land after the melt
  for (const [i, t] of LINES.entries()) setTimeout(() => notify("error", t), 1500 + 150 * i);
}
