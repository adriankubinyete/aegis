/** System version, the same in every package (bumped by `bun run release`). A named import: the bundle gets only this field. */
import { version } from "../package.json";

/** the local Vite build says so, so a dev screen is never taken for a released version */
export const VERSION: string = import.meta.env.DEV ? `${version}-dev` : version;
