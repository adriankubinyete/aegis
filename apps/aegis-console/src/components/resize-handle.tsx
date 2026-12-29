import { useRef } from "react";
import { clampWidth, PANEL } from "@/lib/panel-width";

/**
 * The left edge of a panel on the right, to drag: put it inside the panel. Arrows move it too, and a double click goes
 * back to the starting width. `onDone` runs once, when the drag ends (the moment to save).
 */
export function ResizeHandle({ width, onWidth, onDone }: { width: number; onWidth: (w: number) => void; onDone: (w: number) => void }) {
  // where in the handle the pointer took it, so the edge does not jump on the first move
  const grab = useRef<number | null>(null);
  const last = useRef(width);
  const to = (w: number) => {
    last.current = clampWidth(w, window.innerWidth);
    onWidth(last.current);
  };
  const set = (w: number) => {
    to(w);
    onDone(last.current);
  };
  const end = () => {
    if (grab.current === null) return;
    grab.current = null;
    onDone(last.current);
  };
  const box = (e: React.PointerEvent) => (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a separator that moves is a control, which <hr> is not
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Largura do painel"
      aria-valuemin={PANEL.min}
      aria-valuemax={PANEL.max}
      aria-valuenow={width}
      tabIndex={0}
      title="Arraste para mudar a largura"
      className="absolute inset-y-0 -left-1.5 hidden w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1 after:w-0.5 after:bg-ring after:opacity-0 after:transition-opacity after:duration-150 hover:after:opacity-100 focus-visible:after:opacity-100 active:after:opacity-100 sm:block"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault(); // no text selection while dragging
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = box(e).width;
        grab.current = e.clientX - box(e).left;
      }}
      onPointerMove={(e) => grab.current !== null && to(box(e).right - e.clientX + grab.current)}
      onPointerUp={end}
      onLostPointerCapture={end}
      onDoubleClick={() => set(PANEL.start)}
      onKeyDown={(e) => {
        const next = { ArrowLeft: width + 32, ArrowRight: width - 32, Home: PANEL.min, End: PANEL.max }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        set(next);
      }}
    />
  );
}
