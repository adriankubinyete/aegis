import { ArrowUpIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SHOW_AFTER = 600;

/**
 * "Voltar ao topo": a quiet button at the bottom right that shows after the page scrolled a screen or so (long lists
 * that keep loading as they scroll). Smooth, unless the person asked the system for less motion.
 */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > SHOW_AFTER);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const up = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={up}
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      className={cn(
        "fixed right-6 bottom-6 z-40 rounded-full bg-card shadow-lg transition-[opacity,translate] duration-200",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
      )}
    >
      <ArrowUpIcon />
      Voltar ao topo
    </Button>
  );
}
