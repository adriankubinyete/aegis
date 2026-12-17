import { Button } from "@/components/ui/button";

/**
 * Staged edits (matrix, member access): changes stay local until "Aplicar", which saves them all at once
 * (one request, one audit event). Hidden while nothing changed.
 */
export function PendingBar({
  count,
  busy,
  onApply,
  onDiscard,
  applyLabel = "Aplicar",
}: {
  count: number;
  busy: boolean;
  onApply: () => void;
  onDiscard: () => void;
  applyLabel?: string;
}) {
  if (count === 0) return null;
  return (
    <div
      data-slot="pending-bar"
      role="status"
      className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-warn/40 bg-warn-bg px-3 py-2 text-sm"
    >
      <span className="text-warn">
        {count} {count === 1 ? "alteração não aplicada" : "alterações não aplicadas"}
      </span>
      <span className="ml-auto flex gap-2">
        <Button size="sm" variant="ghost" onClick={onDiscard} disabled={busy}>
          Descartar
        </Button>
        <Button size="sm" onClick={onApply} disabled={busy}>
          {applyLabel}
        </Button>
      </span>
    </div>
  );
}
