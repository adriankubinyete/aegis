/** System version (root and every package share it; bumped by `bun run release`). */
import pkg from "../../package.json";

export const VERSION: string = pkg.version;
