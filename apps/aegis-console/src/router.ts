import { useEffect, useState } from "react";

export function useHash(): string {
  const get = () => location.hash.replace(/^#/, "") || "/orgs";
  const [h, setH] = useState(get);
  useEffect(() => {
    const f = () => setH(get());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}
