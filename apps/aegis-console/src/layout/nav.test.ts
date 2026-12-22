import { describe, expect, test } from "bun:test";
import { type Command, canOpen, capKind, crumbs, filterCommands, parseRoute, visibleNav } from "./nav";

const all = () => true;
describe("who sees each page", () => {
  test("the gallery (Componentes) only with access to Aegis; not known yet: hidden", () => {
    expect(canOpen("componentes", true)).toBe(true);
    expect(canOpen("componentes", false)).toBe(false);
    expect(canOpen("componentes", undefined)).toBe(false);
    expect(visibleNav(undefined).some((n) => n.section === "componentes")).toBe(false);
  });
  test("pages about the person stay open to everyone", () => {
    for (const s of ["orgs", "profile", "security", "appearance"]) expect(canOpen(s, false)).toBe(true);
  });
  test("the others by their permission, also with access to Aegis (a group may give only part of it)", () => {
    const perm = {
      apps: "catalog:read",
      users: "users:read",
      audit: "audit:read",
      health: "health:read",
      logs: "logs:read",
      aegis: "permissions:manage",
    };
    for (const [s, p] of Object.entries(perm)) {
      expect(canOpen(s, true)).toBe(false);
      expect(canOpen(s, true, (x) => x === p)).toBe(true);
      expect(visibleNav(true).some((n) => n.section === s)).toBe(false);
    }
    expect(visibleNav(true, all).map((n) => n.section)).toEqual(expect.arrayContaining(Object.keys(perm)));
    expect(canOpen("nope", false)).toBe(true); // the router answers "Página não encontrada."
  });
  test("an org owner, with the permissions of their org: audit and users, never apps, health or Aegis", () => {
    const owner = (p: string) => p === "audit:read" || p === "users:read";
    const seen = visibleNav(false, owner).map((n) => n.section);
    expect(seen).toEqual(expect.arrayContaining(["audit", "users"]));
    for (const s of ["apps", "health", "aegis"]) expect(seen).not.toContain(s);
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
    expect(crumbs({ section: "orgs", id: "1" }, { org: "Acme" })).toEqual([
      { label: "Organizações", href: "/console/orgs" },
      { label: "Acme" },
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
