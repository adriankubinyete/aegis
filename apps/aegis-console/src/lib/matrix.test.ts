import { expect, test } from "bun:test";
import { changedRoles, groupByResource, groupState, setMany } from "./matrix";

const P = (id: string, resource: string, action: string) => ({ id, resource, action });

test("permissions are grouped by resource, both sorted", () => {
  const g = groupByResource([P("3", "panel", "view"), P("1", "file", "upload"), P("2", "file", "download")]);
  expect(g.map((x) => [x.resource, x.perms.map((p) => p.action)])).toEqual([
    ["file", ["download", "upload"]],
    ["panel", ["view"]],
  ]);
});

test("a resource box is all, some or none of its actions", () => {
  expect(groupState(new Set(["a", "b"]), ["a", "b"])).toBe("all");
  expect(groupState(new Set(["a"]), ["a", "b"])).toBe("some");
  expect(groupState(new Set(), ["a", "b"])).toBe("none");
});

test("setting a whole resource adds or removes all of its actions, keeping the others", () => {
  expect([...setMany(new Set(["x"]), ["a", "b"], true)].sort()).toEqual(["a", "b", "x"]);
  expect([...setMany(new Set(["a", "b", "x"]), ["a", "b"], false)]).toEqual(["x"]);
});

test("only roles whose set differs from the server are sent, with the full new set; the count is per cell", () => {
  const server = new Map([
    ["r1", new Set(["a"])],
    ["r2", new Set(["b"])],
  ]);
  const draft = new Map([
    ["r1", new Set(["a"])],
    ["r2", new Set(["c"])],
  ]);
  expect(changedRoles(server, draft)).toEqual({ roles: [{ roleId: "r2", permissionIds: ["c"] }], cells: 2 });
  expect(changedRoles(server, server)).toEqual({ roles: [], cells: 0 });
});

test("resources form a tree: parents before children, a parent covers its whole branch", async () => {
  const { resourceTree } = await import("./matrix");
  const t = resourceTree([
    P("4", "panel.rotator", "operate"),
    P("1", "files", "upload"),
    P("3", "panel.alerts", "configure"),
    P("2", "panel", "view"),
    P("5", "panel-x", "view"),
  ]);
  expect(t.map((n) => [n.path, n.depth, n.label, n.perms.map((p) => p.id), [...n.ids].sort()])).toEqual([
    ["files", 0, "files", ["1"], ["1"]],
    ["panel", 0, "panel", ["2"], ["2", "3", "4"]],
    ["panel.alerts", 1, "alerts", ["3"], ["3"]],
    ["panel.rotator", 1, "rotator", ["4"], ["4"]],
    ["panel-x", 0, "panel-x", ["5"], ["5"]],
  ]);
  // a parent with no permission of its own still gets a row (its box covers the branch)
  expect(resourceTree([P("9", "a.b", "x")]).map((n) => [n.path, n.perms.length, [...n.ids]])).toEqual([
    ["a", 0, ["9"]],
    ["a.b", 1, ["9"]],
  ]);
});
