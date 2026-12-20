// What the signed-in person may do (the API's /admin/me/permissions): the console shows only that. The API checks
// every call again; hiding a button is for the person, not the defense.
import { createContext, useContext } from "react";
import { client, unwrap } from "../api";
import { useLoad } from "../ui";

export type Can = (permission: string) => boolean;

/** `orgId`: what they may do in that org; null: in Aegis. `can` is false until the answer arrives; `any` is unknown. */
export function usePermissions(orgId: string | null, on = true) {
  const r = useLoad(
    () =>
      on ? unwrap(client.GET("/admin/me/permissions", { params: { query: { orgId: orgId ?? undefined } } })) : Promise.resolve(undefined),
    [orgId, on],
  );
  const set = new Set(r.data?.permissions);
  const can: Can = (p) => set.has(`aegis:${p}`);
  // an error counts as loaded (with nothing held): a page waiting on it must not wait forever
  /** holds something there; undefined while not known */
  const any = r.data ? set.size > 0 : undefined;
  return { can, any, loaded: !r.loading };
}

/** The org page's answer, read by its parts (header, members, invitations, apps). */
export const CanContext = createContext<Can>(() => false);
export const useCan = () => useContext(CanContext);
