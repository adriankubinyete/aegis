// `bun run demo`: registers the Ramal demo in the development database and runs it on http://localhost:4100.
// Aegis itself must be running too (`bun dev` in another terminal).
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const io = { stdout: "inherit", stderr: "inherit" } as const;
const setup = Bun.spawnSync([process.execPath, "scripts/demo-ramal.ts"], { cwd: `${root}apps/aegis-idp`, ...io });
if (setup.exitCode !== 0) process.exit(1);
const demo = Bun.spawn([process.execPath, "server.ts"], { cwd: `${root}examples/demo-ramal`, ...io });
process.exit(await demo.exited);
