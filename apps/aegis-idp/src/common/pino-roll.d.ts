// pino-roll ships no types. Only the options src/common/logger.ts uses.
declare module "pino-roll" {
  import type { DestinationStream } from "pino";

  export default function pinoRoll(options: {
    file: string;
    extension?: string;
    frequency?: "daily" | "hourly" | number;
    dateFormat?: string;
    size?: string;
    limit?: { count?: number; removeOtherLogFiles?: boolean };
    mkdir?: boolean;
  }): Promise<DestinationStream>;
}
