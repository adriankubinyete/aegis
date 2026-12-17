// What the signed-in person may do (the API's /admin/me/permissions): the console shows only that. The API checks
// every call again; hiding a button is for the person, not the defense.
import { createContext, useContext } from "react";
import { client, unwrap } from "../api";
import { useLoad } from "../ui";

export type Can = (permission: string) => boolean;

/** `orgId`: what they may do in that org; null: at platform scope. `can` is false until the answer arrives. */
export function usePermissions(orgId: string | null) {
  const r = useLoad(() => unwrap(client.GET("/admin/me/permissions", { params: { query: { orgId: orgId ?? undefined } } })), [orgId]);
  const set = new Set(r.data?.permissions);
  const can: Can = (p) => set.has(`aegis:${p}`);
  // an error counts as loaded (with nothing held): a page waiting on it must not wait forever
  return { can, loaded: !r.loading };
}

/** The org page's answer, read by its parts (header, members, invitations, apps). */
export const CanContext = createContext<Can>(() => false);
export const useCan = () => useContext(CanContext);
