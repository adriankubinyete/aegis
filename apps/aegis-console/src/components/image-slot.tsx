import { ImageIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IMAGE_TYPES, imageError, size } from "./file-rules";

const HINT = "Ou arraste uma imagem para o quadrado. Quadrada, de preferência 256×256.";

/**
 * Image picker with a preview (object URL, revoked when replaced or removed). PNG, JPG or WebP up to 1 MB:
 * the check here is for the user; the API must check the bytes again.
 */
export function ImageSlot({ label, onChange }: { label: string; onChange?: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState<string>();
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!file) return setUrl(undefined);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    const err = imageError(f);
    setError(err ?? undefined);
    if (err) return;
    setFile(f);
    onChange?.(f);
  };
  const clear = () => (setFile(null), setError(undefined), onChange?.(null));

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        aria-label={file ? `Trocar ${label.toLowerCase()}` : `Escolher ${label.toLowerCase()}`}
        aria-describedby={hintId}
        onClick={() => input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), setOver(false), pick(e.dataTransfer.files[0]))}
        className={cn(
          "grid size-22 shrink-0 place-items-center overflow-hidden rounded-[14px] border-[1.5px] border-dashed border-input bg-surface-2 text-muted-foreground hover:border-primary hover:bg-selected hover:text-selected-foreground",
          over && "border-primary bg-selected text-selected-foreground",
          file && "border-solid",
        )}
      >
        {url ? <img src={url} alt={label} className="size-full object-cover" /> : <ImageIcon className="size-6" />}
      </button>
      <div className="min-w-0">
        <div className="flex gap-2">
          <Button onClick={() => input.current?.click()}>Escolher imagem</Button>
          {file && (
            <Button variant="ghost" onClick={clear}>
              Remover
            </Button>
          )}
        </div>
        <p id={hintId} className={cn("mt-1.5 text-xs", error ? "text-destructive" : "text-muted-foreground")}>
          {error ?? (file ? `${file.name} · ${size(file.size)}` : HINT)}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={IMAGE_TYPES.join(",")}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
