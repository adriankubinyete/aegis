/** A recovery code as it is written down, `XXXX-XXXX-XXXX`, from whatever was typed or pasted. */
export function formatRecoveryCode(value: string): string;
/** Nothing more to type: it can be sent. */
export function isWholeRecoveryCode(value: string): boolean;
