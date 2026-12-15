import { describe, expect, test } from "bun:test";
import { type Command, canOpen, capKind, crumbs, filterCommands, parseRoute, visibleNav } from "./nav";

describe("staff-only page (Componentes)", () => {
  test("only platform staff may open it", () => {
    expect(canOpen("componentes", true)).toBe(true);
    expect(canOpen("componentes", false)).toBe(false);
    expect(canOpen("componentes", undefined)).toBe(false); // not known yet: hidden
  });
  test("other pages stay open to everyone", () => {
    for (const s of ["orgs", "profile", "security", "appearance"]) expect(canOpen(s, false)).toBe(true);
  });
  test("apps, users, audit and health are staff only (the API refuses them to everyone else)", () => {
    for (const s of ["apps", "users", "audit", "health"]) {
      expect(canOpen(s, false)).toBe(false);
      expect(canOpen(s, true)).toBe(true);
      expect(visibleNav(false).some((n) => n.section === s)).toBe(false);
    }
    expect(canOpen("nope", false)).toBe(true); // the router answers "Página não encontrada."
  });
  test("audit and users open to whoever holds the permission in the chosen org (an org owner), never apps or health", () => {
    const owner = (p: string) => p === "audit:read" || p === "users:read";
    expect(canOpen("audit", false, owner)).toBe(true);
    expect(canOpen("users", false, owner)).toBe(true);
    expect(canOpen("apps", false, owner)).toBe(false);
    expect(visibleNav(false, owner).map((n) => n.section)).toEqual(expect.arrayContaining(["audit", "users"]));
    expect(visibleNav(false, owner).some((n) => n.section === "health")).toBe(false);
  });
  test("the menu shows it only to staff", () => {
    expect(visibleNav(true).some((n) => n.section === "componentes")).toBe(true);
    expect(visibleNav(false).some((n) => n.section === "componentes")).toBe(false);
    expect(visibleNav(undefined).some((n) => n.section === "componentes")).toBe(false);
  });
});

describe("routes and breadcrumb", () => {
  test("parses section and id", () => {
    expect(parseRoute("/orgs")).toEqual({ section: "orgs" });
    expect(parseRoute("/orgs/a%20b")).toEqual({ section: "orgs", id: "a b" });
    expect(parseRoute("/orgs/%E0")).toEqual({ section: "orgs", id: "%E0" });
  });
  test("section, then the item name", () => {
    expect(crumbs({ section: "orgs" }, {})).toEqual([{ label: "Organizações" }]);
    expect(crumbs({ section: "users", id: "u1" }, { user: "Adrian" })).toEqual([
      { label: "Usuários", href: "/console/users" },
      { label: "Adrian" },
    ]);
    expect(crumbs({ section: "orgs", id: "1" }, { org: "Falevox" })).toEqual([
      { label: "Organizações", href: "/console/orgs" },
      { label: "Falevox" },
    ]);
    expect(crumbs({ section: "apps", id: "1" }, {})[1]).toEqual({ label: "…" });
    expect(crumbs({ section: "nope" }, {})).toEqual([]);
  });
});

describe("command palette filter", () => {
  const items: Command[] = [
    { id: "orgs", label: "Organizações", kind: "Página" },
    { id: "apps", label: "Aplicativos", kind: "Página" },
    { id: "new-org", label: "Nova organização", kind: "Ação", keywords: "criar" },
    { id: "cgit", label: "Usar o estilo cgit", kind: "Aparência" },
  ];
  const ids = (q: string) => filterCommands(items, q).map((i) => i.id);

  test("empty query lists everything in order", () => expect(ids("  ")).toEqual(["orgs", "apps", "new-org", "cgit"]));
  test("ignores case and accents", () => expect(ids("ORGANIZACOES")).toEqual(["orgs"]));
  test("matches parts of words", () => expect(ids("orga")).toEqual(["orgs", "new-org"]));
  test("every word must match, label or keywords", () => {
    expect(ids("criar org")).toEqual(["new-org"]);
    expect(ids("nova app")).toEqual([]);
  });
  test("no match", () => expect(ids("xyz")).toEqual([]));
  test("caps one kind, keeps the others", () => {
    const orgs: Command[] = [1, 2, 3].map((n) => ({ id: `o${n}`, label: `Org ${n}`, kind: "Organização" }));
    expect(capKind([...orgs, ...items], "Organização", 2).map((i) => i.id)).toEqual(["o1", "o2", "orgs", "apps", "new-org", "cgit"]);
  });
});
