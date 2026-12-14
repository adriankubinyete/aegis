import { useEffect, useState } from "react";

const get = () => location.hash.replace(/^#/, "") || "/orgs";

export function useHash(): string {
  const [h, setH] = useState(get);
  useEffect(() => {
    const f = () => setH(get());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}
