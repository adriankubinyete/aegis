// Architecture rules for apps/aegis-idp/src (see README "Architecture rules"). Run: bun run lint:deps
const MOD = "^apps/aegis-idp/src/([^/]+)/";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "No runtime import cycles. Type-only cycles are erased at compile time and are allowed (interfaces may refer to each other).",
      from: { path: "^apps/aegis-idp/src" },
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
    {
      name: "module-public-surface",
      severity: "error",
      comment: "A module imports another module only through its index.ts (common/ is shared, not a module).",
      from: { path: MOD },
      to: {
        path: "^apps/aegis-idp/src/([^/]+)/",
        pathNot: ["^apps/aegis-idp/src/$1/", "^apps/aegis-idp/src/common/", "^apps/aegis-idp/src/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "common-is-a-leaf",
      severity: "error",
      comment: "common/ holds cross-cutting helpers; it must not reach into feature modules (only their index.ts).",
      from: { path: "^apps/aegis-idp/src/common/" },
      to: { path: "^apps/aegis-idp/src/(?!common/)[^/]+/", pathNot: "^apps/aegis-idp/src/[^/]+/index\\.ts$" },
    },
    {
      name: "index-exports-contracts-only",
      severity: "error",
      comment: "A module's index.ts exposes its contract (interfaces, types, constants) and its plugin, never the implementation.",
      from: { path: "^apps/aegis-idp/src/([^/]+)/index\\.ts$" },
      to: { path: "^apps/aegis-idp/src/$1/service\\.ts$" },
    },
    {
      name: "implementations-only-in-composition-root",
      severity: "error",
      comment: "Only src/app.ts instantiates implementations (Prisma*Service, RulesPolicyService). Everything else receives interfaces.",
      from: { path: "^apps/aegis-idp/src/[^/]+\\.ts$", pathNot: "^apps/aegis-idp/src/app\\.ts$" },
      to: { path: "^apps/aegis-idp/src/[^/]+/(service|policy)\\.ts$" },
    },
    {
      name: "contracts-are-abstract",
      severity: "error",
      comment: "A contract.ts declares interfaces and types; it must not depend on any implementation.",
      from: { path: "^apps/aegis-idp/src/[^/]+/contract\\.ts$" },
      to: { path: "^apps/aegis-idp/src/[^/]+/service\\.ts$" },
    },
    {
      name: "depend-on-abstractions",
      severity: "error",
      comment: "Dependency inversion: services and contracts use other modules only through their interfaces (type-only imports).",
      from: { path: "^apps/aegis-idp/src/([^/]+)/(service|contract)\\.ts$" },
      to: { path: "^apps/aegis-idp/src/[^/]+/index\\.ts$", pathNot: "^apps/aegis-idp/src/$1/", dependencyTypesNot: ["type-only"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["node_modules", "/generated/", "/dist/"] },
    tsConfig: { fileName: "apps/aegis-idp/tsconfig.json" },
    tsPreCompilationDeps: true,
    parser: "swc", // dependency-cruiser cannot use the TypeScript 7.0 API
  },
};
