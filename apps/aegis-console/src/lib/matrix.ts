// Pure helpers of the role x permission matrix editor: grouping, resource boxes, and the draft diff.

export interface PermLike {
  id: string;
  resource: string;
  action: string;
}

/** Permissions by resource (sorted), each group's actions sorted. */
export function groupByResource<P extends PermLike>(perms: P[]): { resource: string; perms: P[] }[] {
  const m = new Map<string, P[]>();
  for (const p of perms) m.set(p.resource, [...(m.get(p.resource) ?? []), p]);
  return [...m]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([resource, ps]) => ({ resource, perms: ps.sort((a, b) => a.action.localeCompare(b.action)) }));
}

/** State of a resource box for one role: all, some or none of the resource's permissions. */
export function groupState(set: Set<string>, ids: string[]): "all" | "some" | "none" {
  const n = ids.filter((id) => set.has(id)).length;
  return n === 0 ? "none" : n === ids.length ? "all" : "some";
}

/** A copy of `set` with every id added (on) or removed. */
export function setMany(set: Set<string>, ids: string[], on: boolean): Set<string> {
  const n = new Set(set);
  for (const id of ids) on ? n.add(id) : n.delete(id);
  return n;
}

/** Roles whose draft differs from the server (with their full new set), and how many cells changed. */
export function changedRoles(server: Map<string, Set<string>>, draft: Map<string, Set<string>>) {
  const roles: { roleId: string; permissionIds: string[] }[] = [];
  let cells = 0;
  for (const [roleId, d] of draft) {
    const s = server.get(roleId) ?? new Set<string>();
    const diff = [...d].filter((x) => !s.has(x)).length + [...s].filter((x) => !d.has(x)).length;
    if (diff) {
      cells += diff;
      roles.push({ roleId, permissionIds: [...d].sort() });
    }
  }
  return { roles, cells };
}

export interface ResourceNode<P extends PermLike> {
  /** full resource, e.g. "panel.alerts" */
  path: string;
  /** last segment, e.g. "alerts" */
  label: string;
  depth: number;
  /** this resource's own permissions, actions sorted */
  perms: P[];
  /** every permission in the branch (own + sub-resources): what the resource box sets */
  ids: string[];
}

/** Segment-wise order: a parent comes right before its children ("panel" < "panel.alerts" < "panel-x"). */
const bySegments = (a: string, b: string) => {
  const x = a.split("."),
    y = b.split(".");
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = x[i]!.localeCompare(y[i]!);
    if (c) return c;
  }
  return x.length - y.length;
};

/** Resources as a tree in display order (each node, then its children); parents with no own permission included. */
export function resourceTree<P extends PermLike>(perms: P[]): ResourceNode<P>[] {
  const paths = new Set<string>();
  for (const p of perms) {
    const seg = p.resource.split(".");
    for (let i = 1; i <= seg.length; i++) paths.add(seg.slice(0, i).join("."));
  }
  return [...paths].sort(bySegments).map((path) => ({
    path,
    label: path.slice(path.lastIndexOf(".") + 1),
    depth: path.split(".").length - 1,
    perms: perms.filter((p) => p.resource === path).sort((a, b) => a.action.localeCompare(b.action)),
    ids: perms.filter((p) => p.resource === path || p.resource.startsWith(`${path}.`)).map((p) => p.id),
  }));
}
