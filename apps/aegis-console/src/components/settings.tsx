// A settings group: the title outside the box, one box per subject, one row per setting (after Linear's settings).
import { ChevronRightIcon, PencilIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Tone } from "@/components/ui/badge";
import { cardClass } from "@/components/ui/card";
import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PageHeader } from "../ui";

const DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  info: "bg-link",
  success: "bg-ok",
  warning: "bg-warn",
  error: "bg-destructive",
};

/** The pages of "Conta" (profile, security, appearance): one centered column, the same width on all of them. */
export const accountColumn = "mx-auto w-full max-w-400 lg:w-2/3";

/** A page of settings only, in that column. */
export const SettingsPage = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <div className={accountColumn}>
    <div className="mb-10 px-4 [&>div]:mb-0">
      <PageHeader title={title} description={description} />
    </div>
    <div>{children}</div>
  </div>
);

export const SettingsGroup = ({
  title,
  description,
  action,
  kv,
  children,
}: {
  title: string;
  description?: string;
  /** a button on the right of the title, such as Adicionar */
  action?: ReactNode;
  /** label/value rows (KvRow) in a `<dl>`, in place of SettingsRow items */
  kv?: boolean;
  children: ReactNode;
}) => (
  // the rhythm: 16px from a title to its box, 40px between subjects and under the page title
  <section className="mt-10 first:mt-0">
    <div className={cn("mb-4 flex items-end justify-between gap-3 pl-4", !action && "pr-4")}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-pretty text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {kv ? (
      <dl
        className={cn(
          cardClass,
          // a line between rows that stops short of the edges, like the SettingsRow ones (.settings-row)
          "grid grid-cols-1 overflow-hidden [&>*+*]:relative [&>*+*]:before:pointer-events-none [&>*+*]:before:absolute [&>*+*]:before:inset-x-4 [&>*+*]:before:top-0 [&>*+*]:before:border-t [&>*+*]:before:content-['']",
        )}
      >
        {children}
      </dl>
    ) : (
      <ul className={cn(cardClass, "overflow-hidden")}>{children}</ul>
    )}
  </section>
);

/** A value in a box like a field, with a pencil on hover: a click opens its form (after Linear's settings). */
export function EditBox({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(fieldClass, "group flex h-9 w-64 min-w-0 cursor-pointer items-center gap-2 text-left sm:w-80", className)}
    >
      <span className="min-w-0 truncate">{children}</span>
      <PencilIcon
        aria-hidden
        className="ml-auto size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  );
}

/**
 * One setting. With `onToggle` the whole row is a button that opens the rows after it, and only then it has a hover:
 * a block from edge to edge, with no line above or below (`.settings-row` in styles.css). `sub` is a row inside an
 * open one.
 */
export function SettingsRow({
  icon,
  avatar,
  title,
  labelFor,
  hint,
  tone,
  action,
  sub,
  open = false,
  onToggle,
}: {
  icon?: ReactNode;
  /** a picture of a person or org in place of the icon: no box behind it */
  avatar?: ReactNode;
  /** text, or a field that edits it in place (a name) */
  title: ReactNode;
  /** the id of the control in `action`: the title is its label */
  labelFor?: string;
  hint?: ReactNode;
  /** the dot before the hint; without it, no dot */
  tone?: Tone;
  action?: ReactNode;
  sub?: boolean;
  open?: boolean;
  onToggle?: () => void;
}) {
  // a person's name and e-mail are cut with …; other text wraps
  const fit = avatar ? "truncate" : "wrap-anywhere";
  const body = (
    <>
      {avatar && <span className="shrink-0">{avatar}</span>}
      {icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-foreground/9 text-muted-foreground [&_svg]:size-4.5">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        {labelFor ? (
          <label htmlFor={labelFor} className="block font-medium wrap-anywhere">
            {title}
          </label>
        ) : (
          <span className={cn("block font-medium", fit)} title={avatar ? String(title) : undefined}>
            {title}
          </span>
        )}
        {hint && (
          <span className="mt-0.5 flex items-baseline gap-2 text-[13px] text-muted-foreground">
            {tone && <span aria-hidden className={cn("size-1.5 shrink-0 -translate-y-0.5 rounded-full", DOT[tone])} />}
            <span className={cn("min-w-0", fit)}>{hint}</span>
          </span>
        )}
      </span>
    </>
  );
  const box = "flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm";
  return (
    <li className={cn("settings-row", sub && "animate-enter")} data-sub={sub || undefined}>
      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cn(
            box,
            "group/row cursor-pointer transition-colors duration-100 hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          )}
        >
          {body}
          {/* with onToggle, only something to read: the whole row is already the button */}
          {action && <span className="hidden shrink-0 sm:block">{action}</span>}
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-[rotate,color] duration-100 group-hover/row:text-foreground",
              open && "rotate-90",
            )}
          />
        </button>
      ) : (
        <div className={cn(box, sub && "sm:pl-16")}>
          {body}
          {action && <span className="shrink-0">{action}</span>}
        </div>
      )}
    </li>
  );
}
