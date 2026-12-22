import { MoreHorizontalIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface RowAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** red, and listed after the others behind a separator */
  danger?: boolean;
  disabled?: boolean;
  /** why it cannot be used: the item is off and says so on a second line */
  locked?: string;
}

export const ActionLabel = ({ label, locked }: Pick<RowAction, "label" | "locked">) =>
  locked ? (
    <span className="grid">
      {label}
      <span className="text-xs">{locked}</span>
    </span>
  ) : (
    label
  );

/**
 * The actions of one table row: a "⋯" icon button that opens a menu of icon + label items.
 * Text buttons in a row clutter the table; every table uses this instead. Dangerous actions go last, in red.
 */
export function RowActions({
  label,
  actions,
  disabled,
  className,
}: {
  label: string;
  actions: RowAction[];
  disabled?: boolean;
  /** extra classes for the "⋯" button (e.g. the height of a page header's buttons) */
  className?: string;
}) {
  const safe = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);
  return (
    <DropdownMenu>
      {/* a button with a faint fill and no border, like the outline variant, with a neutral "Mais ações" tooltip; aria-label keeps the full name */}
      <Tip text="Mais ações">
        <DropdownMenuTrigger asChild disabled={disabled || actions.length === 0}>
          <IconButton
            label={label}
            title=""
            className={cn(
              // the size of a small button (h-8), so it lines up with "Ver" and the like in a row
              "size-8 rounded-lg bg-foreground/6 text-foreground/80 hover:bg-foreground/11 hover:text-foreground data-[state=open]:bg-foreground/11 data-[state=open]:text-foreground",
              className,
            )}
          >
            <MoreHorizontalIcon />
          </IconButton>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end">
        {[safe, danger].map((group, i) =>
          group.length === 0 ? null : (
            <Fragment key={i === 0 ? "safe" : "danger"}>
              {i === 1 && safe.length > 0 && <DropdownMenuSeparator />}
              {group.map((a) => (
                <DropdownMenuItem
                  key={a.label}
                  variant={a.danger ? "destructive" : "default"}
                  disabled={a.disabled || !!a.locked}
                  onSelect={a.onSelect}
                >
                  {a.icon}
                  <ActionLabel {...a} />
                </DropdownMenuItem>
              ))}
            </Fragment>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
