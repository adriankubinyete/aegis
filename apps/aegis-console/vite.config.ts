import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const idp = "http://localhost:3000";
const proxied = [
  "/admin",
  "/readyz",
  "/healthz",
  "/login",
  "/me",
  "/auth",
  "/forgot",
  "/password",
  "/invite",
  "/invitations",
  "/static",
  "/apps",
  "/orgs",
  "/users",
];

export default defineConfig({
  base: "/console/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173, proxy: Object.fromEntries(proxied.map((p) => [p, idp])) },
});
