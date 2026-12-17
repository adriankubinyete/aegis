// The tabbed detail page (user, organization): a header band with the name and actions, the tabs on its bottom line.
import type * as React from "react";
import { TabsList } from "@/components/ui/tabs";

/** A tab on the band: muted text, the active one gets a 2 px bar in the brand color. */
export const bandTab =
  "relative -mb-px inline-flex items-center gap-2 border-0 px-1 pt-1 pb-3 text-sm text-muted-foreground hover:text-foreground data-[state=active]:text-foreground data-[state=active]:font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent data-[state=active]:after:bg-primary dark:data-[state=active]:after:bg-link";

/** How many there are, next to a tab's name. */
export const TabCount = ({ n }: { n: number | undefined }) =>
  n === undefined ? null : (
    <span className="rounded-full bg-surface-2 px-1.5 py-px text-[11px] font-medium text-muted-foreground tabular-nums">{n}</span>
  );

/** The band: full width under the title bar, a line at the bottom; `header` on top, the tab triggers below it. */
export function PageBand({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="-mx-4 -mt-6 mb-6 border-b px-4 pt-6 md:-mx-7 md:px-7">
      {header}
      <TabsList className="mt-6 mb-0 gap-6 border-0">{children}</TabsList>
    </div>
  );
}
