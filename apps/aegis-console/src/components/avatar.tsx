import { CameraIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { askConfirm } from "@/components/confirm-host";
import { notify } from "@/components/ui/sonner";
import { avatarColor, initials } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { useAct } from "../ui";

/** Max side of a stored image: the browser crops and resizes before upload (smaller file, no photo metadata). */
const SIDE = 256;
const ACCEPT = "image/png,image/jpeg,image/webp";

/**
 * The image of an app, org or person; without one (or if it fails to load), the initials of the name on a color
 * fixed by `seed` (the id), so the same thing always looks the same. People are round, apps and orgs square.
 */
export function Avatar({
  url,
  name,
  seed,
  size = 28,
  round,
  className,
}: {
  url: string | null | undefined;
  name: string;
  seed: string;
  size?: number;
  round?: boolean;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new url is a new image to try
  useEffect(() => setBroken(false), [url]);
  // the corner grows with the size, so an org icon looks the same at 20 px (title bar) and at 44 px (its page)
  const shape = round ? "rounded-full" : "";
  const style = { width: size, height: size, ...(round ? {} : { borderRadius: Math.round(size * 0.24) }) };
  if (url && !broken)
    return <img src={url} alt="" style={style} onError={() => setBroken(true)} className={cn("shrink-0 object-cover", shape, className)} />;
  const text = initials(name);
  return (
    <span
      aria-hidden
      style={{ ...style, background: avatarColor(seed), fontSize: size * (text.length > 2 ? 0.32 : 0.4) }}
      className={cn("grid shrink-0 place-items-center font-semibold leading-none text-white select-none", shape, className)}
    >
      {text}
    </span>
  );
}

/** Square crop from the center, resized to SIDE, as base64 (WebP where the browser can encode it, else PNG). */
export async function toImageBase64(file: File) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(SIDE, s);
  canvas.getContext("2d")?.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
  if (!blob) throw new Error("Não foi possível ler a imagem.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** The avatar as a button to upload a new image, and a trash can to remove it. The API checks the image again. */
export function AvatarEditor({
  url,
  name,
  seed,
  round,
  size = 44,
  upload,
  remove,
  onDone,
}: {
  url: string | null | undefined;
  name: string;
  seed: string;
  round?: boolean;
  size?: number;
  upload: (base64: string) => Promise<unknown>;
  remove: () => Promise<unknown>;
  onDone: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const act = useAct();
  const pick = (file: File) => {
    if (!ACCEPT.split(",").includes(file.type)) return notify("error", "Use uma imagem PNG, JPEG ou WebP.");
    if (file.size > 10 * 1024 * 1024) return notify("error", "Imagem muito grande (máximo 10 MB antes de reduzir).");
    act.run(
      async () => upload(await toImageBase64(file)),
      () => (notify("success", "Imagem atualizada."), onDone()),
    );
  };
  const label = url ? "Trocar imagem" : "Enviar imagem";
  // the same corner as the picture (see Avatar), so the hover layer covers it exactly
  const radius = round ? "9999px" : `${Math.round(size * 0.24)}px`;
  const drop = async () => {
    if (!(await askConfirm("Remover a imagem? Volta a aparecer o círculo com as iniciais.", { actionLabel: "Remover" }))) return;
    act.run(remove, () => (notify("success", "Imagem removida."), onDone()));
  };
  return (
    <div className="group/avatar relative inline-flex shrink-0">
      <button
        type="button"
        className="relative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        style={{ borderRadius: radius }}
        onClick={() => input.current?.click()}
        disabled={act.busy}
        aria-label={label}
        title={label}
      >
        <Avatar url={url} name={name} seed={seed} size={size} round={round} />
        {/* on hover: a camera over the picture says "click to change" */}
        <span
          style={{ borderRadius: radius }}
          className={cn(
            "absolute inset-0 grid place-items-center bg-black/55 text-white opacity-0 transition-opacity duration-150 group-hover/avatar:opacity-100",
            act.busy && "opacity-100",
          )}
        >
          <CameraIcon style={{ width: Math.max(14, size * 0.3), height: Math.max(14, size * 0.3) }} />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) pick(file);
        }}
      />
      {/* remove: a small round button on the corner, only on hover or keyboard focus; it asks first */}
      {url && (
        <button
          type="button"
          aria-label="Remover imagem"
          title="Remover imagem"
          disabled={act.busy}
          onClick={drop}
          className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full border bg-card text-muted-foreground opacity-0 shadow-sm transition-[opacity,color] duration-150 group-hover/avatar:opacity-100 hover:text-destructive focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <XIcon className="size-3" />
        </button>
      )}
    </div>
  );
}
