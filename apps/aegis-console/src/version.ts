/** System version, the same in every package (bumped by `bun run release`). A named import: the bundle gets only this field. */
import { version } from "../package.json";

export const VERSION: string = version;
