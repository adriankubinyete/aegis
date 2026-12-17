import { CheckIcon, CopyIcon, LinkIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";

/** `what`: the word for it ("link" unless it is something else, like a secret) */
type Shown = { title: string; text: string; link: string; what?: string };
let current: Shown | null = null;
const listeners = new Set<() => void>();
const set = (s: Shown | null) => {
  current = s;
  for (const l of listeners) l();
};

/** Shows a link that the server gives only once. A dialog, not a toast: losing it would mean making another. */
export const showLink = (s: Shown) => set(s);

/** What was just asked for: emailed (a toast) or a link to hand over (the dialog). `asked`: the person wanted an email. */
export function announceLink(r: { emailed: boolean; link: string | null }, to: string, o: { title: string; text: string; asked: boolean }) {
  if (r.emailed) notify("success", "E-mail enviado.", { description: `Para ${to}.` });
  else if (r.link)
    showLink({
      title: o.title,
      link: r.link,
      text: o.asked ? `O e-mail não pôde ser enviado: entregue o link você mesmo. ${o.text}` : o.text,
    });
}

/** Mounted once (App). */
export function LinkHost() {
  const s = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  );
  return s && <LinkDialog key={s.link} {...s} />;
}

function LinkDialog({ title, text, link, what = "link" }: Shown) {
  const What = what[0]?.toUpperCase() + what.slice(1);
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => (setCopied(true), notify("success", `${What} copiado.`)),
      () => notify("warning", "Não foi possível copiar.", { description: `Selecione o ${what} e copie com Ctrl C.` }),
    );
  return (
    <Dialog open onOpenChange={(o) => !o && set(null)}>
      <DialogContent title={title} description={text} icon={<LinkIcon />}>
        <DialogBody>
          <Input readOnly aria-label={What} value={link} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
          <p className="text-xs text-muted-foreground">O {what} aparece só agora. Se perder, gere outro.</p>
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => set(null)}>Fechar</Button>
          <Button variant="default" autoFocus onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copiado" : `Copiar ${what}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
