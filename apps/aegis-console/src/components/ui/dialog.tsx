import { XIcon } from "lucide-react";
import { AlertDialog as AD, Dialog as D } from "radix-ui";
import type * as React from "react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export type ModalTone = "info" | "danger" | "success";
const ICON_TONE: Record<ModalTone, string> = {
  info: "bg-info-tint text-link",
  danger: "bg-destructive-bg text-destructive",
  success: "bg-ok-bg text-ok",
};

/** the one width of the form dialogs (FormDialog uses it by default) */
export const WIDE_MODAL = "w-[min(46rem,calc(100vw-2rem))] max-w-none sm:max-w-none";

export const overlayClass =
  "fixed inset-0 z-50 bg-(--overlay) backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";
export const modalClass =
  "fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-xl border bg-card text-card-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95";

/**
 * Radix closes a modal on pointerdown outside. We close only when the press starts AND ends on the overlay
 * (selecting text inside and releasing outside must not close it), so the pointerdown is ignored here and the
 * overlay's own click closes it. A press on a toast (or focus moving to one) never closes the modal under it.
 */
export function keepOpenOnPointerDown(e: { preventDefault: () => void }) {
  e.preventDefault();
}

/**
 * While a select or menu is open inside the modal, Radix turns the modal's pointer events off but leaves the backdrop's
 * on: a second click on the trigger goes through the modal and lands on the backdrop. So a click on the backdrop closes
 * the modal only when its press was really outside the box and no menu was open (then it just closes the menu).
 */
function useBackdropPress() {
  const outside = useRef(false);
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const menuOpen = document.querySelector("[data-radix-popper-content-wrapper] > [data-state=open]") !== null;
      // the backdrop and its box are siblings in the portal; with stacked modals this is the right pair
      const box = e.currentTarget.nextElementSibling?.getBoundingClientRect();
      const inBox = !!box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      outside.current = !menuOpen && !inBox;
    },
    /** true once per press: the click may close the modal */
    take: () => {
      const ok = outside.current;
      outside.current = false;
      return ok;
    },
  };
}

interface HeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ModalTone;
  /** one short line under the title, beside the icon (an e-mail); cut with … when long */
  subtitle?: string;
}

/** Icon + title on the first row, description below at full width, optional ✕ on the right. */
export function ModalHeader({
  title,
  description,
  icon,
  tone = "info",
  subtitle,
  close,
  Title,
  Description,
}: HeaderProps & {
  close?: React.ReactNode;
  Title: React.ElementType;
  Description: React.ElementType;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2.5 px-5 pt-5 pb-4">
      {icon && (
        <div className={cn("col-start-1 row-start-1 grid size-9 place-items-center rounded-[10px] [&_svg]:size-4.5", ICON_TONE[tone])}>
          {icon}
        </div>
      )}
      <div className={cn("row-start-1 min-w-0", icon ? "col-start-2" : "col-span-2 col-start-1")}>
        <Title className="truncate text-base font-semibold">{title}</Title>
        {subtitle && (
          <p className="truncate text-sm text-muted-foreground" title={subtitle}>
            {subtitle}
          </p>
        )}
      </div>
      {close && <div className="col-start-3 row-start-1">{close}</div>}
      {description && <Description className="col-span-3 row-start-2 text-sm text-muted-foreground">{description}</Description>}
    </div>
  );
}

export const DialogBody = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div data-slot="dialog-body" className={cn("grid grid-cols-[minmax(0,1fr)] gap-3 px-5 pb-4.5", className)} {...p} />
);
export const DialogFooter = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div data-slot="dialog-footer" className={cn("mt-auto flex justify-end gap-2 border-t px-5 py-3", className)} {...p} />
);

export function DialogContent({
  title,
  description,
  icon,
  tone,
  subtitle,
  hideClose,
  className,
  children,
  ...p
}: Omit<React.ComponentProps<typeof D.Content>, "title"> & HeaderProps & { title: React.ReactNode; hideClose?: boolean }) {
  const press = useBackdropPress();
  return (
    <D.Portal>
      <D.Close asChild onPointerDown={press.onPointerDown} onClick={(e) => !press.take() && e.preventDefault()}>
        <D.Overlay data-slot="dialog-overlay" className={overlayClass} />
      </D.Close>
      <D.Content
        data-slot="dialog-content"
        {...(description ? {} : { "aria-describedby": undefined })}
        onInteractOutside={keepOpenOnPointerDown}
        className={cn(modalClass, className)}
        {...p}
      >
        <ModalHeader
          title={title}
          description={description}
          icon={icon}
          tone={tone}
          subtitle={subtitle}
          Title={D.Title}
          Description={D.Description}
          close={
            hideClose ? undefined : (
              <D.Close asChild>
                <IconButton label="Fechar">
                  <XIcon />
                </IconButton>
              </D.Close>
            )
          }
        />
        {children}
      </D.Content>
    </D.Portal>
  );
}

// ---- AlertDialog: a confirmation (destructive actions). Same layout; Esc and a click outside cancel it.
// AlertDialog.Cancel only works inside the content, so the overlay click goes through `onCancel` (the owner closes it).
export const AlertDialog = AD.Root;
export const AlertDialogTrigger = AD.Trigger;
export const AlertDialogCancel = AD.Cancel;
export const AlertDialogAction = AD.Action;

export function AlertDialogContent({
  title,
  description,
  icon,
  tone = "danger",
  onCancel,
  className,
  children,
  ...p
}: Omit<React.ComponentProps<typeof AD.Content>, "title"> & HeaderProps & { title: string; onCancel: () => void }) {
  const press = useBackdropPress();
  return (
    <AD.Portal>
      <AD.Overlay
        data-slot="alert-dialog-overlay"
        className={overlayClass}
        onPointerDown={press.onPointerDown}
        onClick={() => press.take() && onCancel()}
      />
      {/* centered: big icon on top, title and text in the middle, the two buttons share the width */}
      <AD.Content
        data-slot="alert-dialog-content"
        className={cn(
          modalClass,
          "w-[min(92vw,420px)] [&_[data-slot=dialog-body]]:px-8 [&_[data-slot=dialog-body]]:pb-2 [&_[data-slot=dialog-footer]]:grid [&_[data-slot=dialog-footer]]:grid-cols-2 [&_[data-slot=dialog-footer]]:gap-2.5 [&_[data-slot=dialog-footer]]:border-0 [&_[data-slot=dialog-footer]]:px-8 [&_[data-slot=dialog-footer]]:pt-5 [&_[data-slot=dialog-footer]]:pb-7 [&_[data-slot=dialog-footer]_button]:h-10",
          className,
        )}
        {...p}
      >
        <AD.Cancel asChild>
          <IconButton label="Fechar" className="absolute top-3.5 right-3.5">
            <XIcon />
          </IconButton>
        </AD.Cancel>
        <div className="flex flex-col items-center px-8 pt-7 pb-3 text-center">
          {icon && <div className={cn("grid size-14 place-items-center rounded-2xl [&_svg]:size-6.5", ICON_TONE[tone])}>{icon}</div>}
          <AD.Title className={cn("text-lg font-semibold text-balance", icon && "mt-3.5")}>{title}</AD.Title>
          {description && <AD.Description className="mt-2.5 text-sm/[1.6] text-pretty text-muted-foreground">{description}</AD.Description>}
        </div>
        {children}
      </AD.Content>
    </AD.Portal>
  );
}
