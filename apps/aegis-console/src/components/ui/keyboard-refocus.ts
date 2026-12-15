import { useRef } from "react";

type Handlers = {
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownOutside?: (e: never) => void;
  onEscapeKeyDown?: (e: KeyboardEvent) => void;
  onCloseAutoFocus?: (e: Event) => void;
};

/**
 * Menus, selects and popovers closed with the mouse (click outside or on an item) do not give focus back to their
 * trigger: otherwise its focus ring (and a tooltip that opens on focus) lights up after a plain click. Closed with Esc
 * or the keyboard, focus does return, so keyboard users keep their place. The caller's own handlers still run.
 */
export function useKeyboardRefocus<P extends Handlers>(p: P): P {
  const byPointer = useRef(false);
  return {
    ...p,
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      byPointer.current = true;
      p.onPointerDown?.(e);
    },
    onPointerDownOutside: (e: never) => {
      byPointer.current = true;
      p.onPointerDownOutside?.(e);
    },
    onEscapeKeyDown: (e: KeyboardEvent) => {
      byPointer.current = false;
      p.onEscapeKeyDown?.(e);
    },
    onCloseAutoFocus: (e: Event) => {
      p.onCloseAutoFocus?.(e);
      if (byPointer.current) e.preventDefault();
      byPointer.current = false;
    },
  };
}
