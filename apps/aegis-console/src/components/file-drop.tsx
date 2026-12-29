import { UploadIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { size, UPLOAD_COUNT, uploadError } from "./file-rules";

export interface DroppedFile {
  key: string;
  file: File;
  error?: string;
  /** 0..100; undefined while not uploading */
  progress?: number;
}

let seq = 0;
const LIST_MAX = UPLOAD_COUNT * 2;

/**
 * Drop zone (drag or pick) for CSV/JSON, up to 5 MB each, at most 5 files, with an error per file.
 * `upload` reports progress; the gallery passes a fake one. Without it, files are only listed.
 */
export function FileDrop({ upload }: { upload?: (file: File, progress: (p: number) => void) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<DroppedFile[]>([]);
  const [over, setOver] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true; // StrictMode runs effects twice: mount, unmount, mount
    return () => {
      live.current = false;
    };
  }, []);

  const set = (key: string, patch: Partial<DroppedFile>) =>
    live.current && setFiles((l) => l.map((f) => (f.key === key ? { ...f, ...patch } : f)));

  const start = (file: File, accepted: number): DroppedFile => {
    const key = `f${++seq}`;
    const error = uploadError(file, accepted) ?? undefined;
    if (error || !upload) return { key, file, error };
    upload(file, (p) => set(key, { progress: p })).catch(() =>
      set(key, { error: "Falhou ao enviar. Tente de novo.", progress: undefined }),
    );
    return { key, file, progress: 0 };
  };

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= LIST_MAX) break; // errored files count too: the list stays short
      next.push(start(file, next.filter((f) => !f.error).length));
    }
    setFiles(next);
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), setOver(false), add(e.dataTransfer.files))}
        className={cn(
          "grid w-full place-items-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-input p-5.5 text-center text-muted-foreground hover:border-primary hover:bg-selected hover:text-selected-foreground",
          over && "border-primary bg-selected text-selected-foreground",
        )}
      >
        <UploadIcon className="size-6.5" />
        <span>
          Arraste arquivos aqui ou <b className="text-link">escolha no computador</b>
        </span>
        <span className="text-xs">CSV ou JSON, até 5 MB cada, no máximo {UPLOAD_COUNT} arquivos.</span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept=".csv,.json,text/csv,application/json"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      {files.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {files.map((f) => (
            <FileRow key={f.key} f={f} onRemove={() => setFiles((l) => l.filter((x) => x.key !== f.key))} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FileRow({ f, onRemove }: { f: DroppedFile; onRemove: () => void }) {
  const done = f.progress === 100;
  const state = f.progress === undefined ? "" : done ? " · enviado" : " · enviando…";
  return (
    <li
      title={f.file.name}
      className={cn(
        "grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1 rounded-[9px] border px-2.5 py-2.25",
        f.error && "border-destructive/40",
      )}
    >
      <span className="row-span-2 grid size-7.5 place-items-center rounded-md bg-surface-2 font-mono text-[10px] font-semibold text-muted-foreground">
        {(f.file.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}
      </span>
      <span className="truncate font-medium">{f.file.name}</span>
      <IconButton label={`Remover ${f.file.name}`} className="row-span-2" onClick={onRemove}>
        <XIcon />
      </IconButton>
      <span className={cn("col-start-2 text-xs", f.error ? "text-destructive" : "text-muted-foreground")}>
        {f.error ?? `${size(f.file.size)}${state}`}
      </span>
      {f.progress !== undefined && !f.error && (
        <span
          role="progressbar"
          aria-label={`Envio de ${f.file.name}`}
          aria-valuenow={Math.round(f.progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="col-start-2 h-1 overflow-hidden rounded-full bg-surface-2"
        >
          <i className={cn("block h-full transition-[width]", done ? "bg-ok" : "bg-primary")} style={{ width: `${f.progress}%` }} />
        </span>
      )}
    </li>
  );
}
