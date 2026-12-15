import { CopyIcon } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";

/** Copies `value` and confirms with a toast (`done`), or warns when the browser refuses. */
export function CopyButton({ value, done = "Copiado.", label = "Copiar" }: { value: string; done?: string; label?: string }) {
  return (
    <IconButton
      label={label}
      onClick={() =>
        navigator.clipboard.writeText(value).then(
          () => notify("success", done),
          () => notify("warning", "Não foi possível copiar.", { description: "Selecione o texto e copie com Ctrl C." }),
        )
      }
    >
      <CopyIcon />
    </IconButton>
  );
}
