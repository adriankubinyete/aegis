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

export interface RowAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** red, and listed after the others behind a separator */
  danger?: boolean;
  disabled?: boolean;
}

/**
 * The actions of one table row: a "⋯" icon button that opens a menu of icon + label items.
 * Text buttons in a row clutter the table; every table uses this instead. Dangerous actions go last, in red.
 */
export function RowActions({ label, actions, disabled }: { label: string; actions: RowAction[]; disabled?: boolean }) {
  const safe = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled || actions.length === 0}>
        <IconButton label={label}>
          <MoreHorizontalIcon />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {[safe, danger].map((group, i) =>
          group.length === 0 ? null : (
            <Fragment key={i === 0 ? "safe" : "danger"}>
              {i === 1 && safe.length > 0 && <DropdownMenuSeparator />}
              {group.map((a) => (
                <DropdownMenuItem key={a.label} variant={a.danger ? "destructive" : "default"} disabled={a.disabled} onSelect={a.onSelect}>
                  {a.icon}
                  {a.label}
                </DropdownMenuItem>
              ))}
            </Fragment>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
