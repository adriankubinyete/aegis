// Not published. The typecheck fails here when `src/types.ts` and the generated contracts differ.
import type * as contracts from "@aegis/contracts";
import type * as sdk from "./src/types.js";

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

export const claims: Same<sdk.AccessTokenClaims, contracts.AccessTokenClaims> = true;
export const tokens: Same<sdk.TokenResponse, contracts.TokenResponse> = true;
