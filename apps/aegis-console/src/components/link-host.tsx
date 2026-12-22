import { CheckIcon, CopyIcon, KeyRoundIcon, LinkIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { CopyField } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, WIDE_MODAL } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";

/** `what`: the word for it ("link" unless it is something else, like a secret); `clientId`: shows the app's credentials (ID and secret) */
type Shown = { title: string; text: string; link: string; what?: string; clientId?: string };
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
  if (!s) return null;
  return s.clientId ? <CredentialsDialog key={s.link} {...s} clientId={s.clientId} /> : <LinkDialog key={s.link} {...s} />;
}

/** An app's client ID and its new secret: each value copies itself; ".env" copies both. */
function CredentialsDialog({ title, text, link: secret, clientId }: Shown & { clientId: string }) {
  const env = `AEGIS_CLIENT_ID=${clientId}\nAEGIS_CLIENT_SECRET=${secret}\n`;
  const row = "grid gap-1 py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-3";
  return (
    <Dialog open onOpenChange={(o) => !o && set(null)}>
      <DialogContent title={title} description={text} icon={<KeyRoundIcon />} className={WIDE_MODAL}>
        <DialogBody>
          <dl className="divide-y">
            <div className={row}>
              <dt className="text-sm text-muted-foreground">Client ID</dt>
              <dd className="min-w-0">
                <CopyField value={clientId} done="Client ID copiado." label="Copiar o client ID" wrap />
              </dd>
            </div>
            <div className={row}>
              <dt className="text-sm text-muted-foreground">Client secret</dt>
              <dd className="min-w-0">
                <CopyField value={secret} done="Secret copiado." label="Copiar o secret" wrap />
              </dd>
            </div>
          </dl>
        </DialogBody>
        <DialogFooter>
          <CopyEnv env={env} />
          <Button variant="default" autoFocus onClick={() => set(null)}>
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyEnv({ env }: { env: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(env).then(
      () => (setCopied(true), notify("success", "Copiado como .env.")),
      () => notify("warning", "Não foi possível copiar.", { description: "Copie o client ID e o secret um por um." }),
    );
  return (
    <Button onClick={copy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      Copiar como .env
    </Button>
  );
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
