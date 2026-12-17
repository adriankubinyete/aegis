// `bun dev`: every dev process in one terminal, one labeled color per process (like concurrently, no dependency).
// Ctrl+C stops all; if one process dies, the others are stopped too.
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const PROCS = [
  { name: "backend:api", color: 36, cwd: "apps/aegis-idp", cmd: [process.execPath, "--watch", "src/server.ts"] },
  { name: "frontend:console", color: 35, cwd: "apps/aegis-console", cmd: [process.execPath, "x", "vite"] },
];
const width = Math.max(...PROCS.map((p) => p.name.length));

async function pipe(stream: ReadableStream<Uint8Array>, label: string) {
  let rest = "";
  for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() ?? "";
    for (const l of lines) if (l.trim()) console.log(`${label} ${l}`);
  }
  if (rest.trim()) console.log(`${label} ${rest}`);
}

const children = PROCS.map((p) => {
  const label = `\x1b[${p.color}m${p.name.padEnd(width)} │\x1b[0m`;
  const child = Bun.spawn(p.cmd, { cwd: root + p.cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, FORCE_COLOR: "1" } });
  void pipe(child.stdout, label);
  void pipe(child.stderr, label);
  return { ...p, label, child };
});

let stopping = false;
const stopAll = (code: number) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.child.kill();
  setTimeout(() => process.exit(code), 300);
};
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
for (const c of children)
  c.child.exited.then((code) => {
    if (!stopping) console.log(`${c.label} exited with code ${code}: stopping the others`);
    stopAll(code ?? 1);
  });
