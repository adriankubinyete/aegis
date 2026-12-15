// "Send by email" and "copy link" for a person's account (activation, new password) and for an invitation.
import { BanIcon, LinkIcon, SendIcon } from "lucide-react";
import { askConfirm } from "@/components/confirm-host";
import { announceLink } from "@/components/link-host";
import type { RowAction } from "@/components/row-actions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { NO_MAIL, useMail } from "@/lib/mail";
import { client, unwrap } from "../api";
import { Field, useAct } from "../ui";

type How = "email" | "link";
export type Delivery = How | "none";
type Person = { id: string; email: string; status: string; kind?: string; activated: boolean };
type Invitation = { id: string; orgId: string; email: string; acceptedAt: string | null; revokedAt: string | null };

export const ACTIVATION_LINK = {
  title: "Link de ativação",
  text: "Envie à pessoa: ela abre, escolhe a senha e a conta fica ativa. Vale 7 dias e funciona uma vez.",
};
const RESET_LINK = {
  title: "Link de nova senha",
  text: "Quem abrir troca a senha desta conta: confirme antes quem está pedindo. Vale 24 horas e funciona uma vez.",
};
export const INVITE_LINK = {
  title: "Link do convite",
  text: "Envie à pessoa para ela entrar na organização. Vale 7 dias e funciona uma vez.",
};

/** The two link actions of a person: activation while there is no password, a new password after. None for suspended or service accounts. */
export function usePasswordLinks() {
  const act = useAct();
  const mail = useMail();
  const send = (u: Person, delivery: How) =>
    act.run(async () => {
      const r = await unwrap(client.POST("/admin/users/{id}/password-link", { params: { path: { id: u.id } }, body: { delivery } }));
      announceLink(r, u.email, { ...(r.kind === "activate" ? ACTIVATION_LINK : RESET_LINK), asked: delivery === "email" });
    });
  const actions = (u: Person): RowAction[] => {
    if (u.status !== "ACTIVE" || u.kind === "SERVICE") return [];
    const what = u.activated ? "nova senha" : "ativação";
    return [
      { label: `Enviar e-mail de ${what}`, icon: <SendIcon />, locked: mail ? undefined : NO_MAIL, onSelect: () => send(u, "email") },
      { label: `Copiar link de ${what}`, icon: <LinkIcon />, onSelect: () => send(u, "link") },
    ];
  };
  return { act, actions };
}

/** Send again, copy the link, cancel: for an invitation nobody accepted or canceled. */
export function useInviteActions(onDone: () => void) {
  const act = useAct();
  const mail = useMail();
  const send = (i: Invitation, delivery: How) =>
    act.run(async () => {
      const r = await unwrap(
        client.POST("/admin/orgs/{id}/invitations/{invitationId}/link", {
          params: { path: { id: i.orgId, invitationId: i.id } },
          body: { delivery },
        }),
      );
      announceLink(r, i.email, { ...INVITE_LINK, asked: delivery === "email" });
    }, onDone);
  const cancel = async (i: Invitation) => {
    const sure = await askConfirm(`Cancelar o convite de ${i.email}? Os links já enviados deixam de funcionar.`, {
      danger: true,
      actionLabel: "Cancelar convite",
    });
    if (!sure) return;
    act.run(
      () => unwrap(client.DELETE("/admin/orgs/{id}/invitations/{invitationId}", { params: { path: { id: i.orgId, invitationId: i.id } } })),
      () => (notify("success", "Convite cancelado."), onDone()),
    );
  };
  const actions = (i: Invitation): RowAction[] =>
    i.acceptedAt || i.revokedAt
      ? []
      : [
          { label: "Reenviar por e-mail", icon: <SendIcon />, locked: mail ? undefined : NO_MAIL, onSelect: () => send(i, "email") },
          { label: "Copiar link", icon: <LinkIcon />, onSelect: () => send(i, "link") },
          { label: "Cancelar convite", icon: <BanIcon />, danger: true, onSelect: () => void cancel(i) },
        ];
  return { act, actions };
}

/** What to do with the link right after creating: email it, show it, or (accounts only) leave it for later. */
export function DeliveryField({ value, onChange, later }: { value: Delivery; onChange: (d: Delivery) => void; later?: boolean }) {
  const mail = useMail();
  return (
    <Field label="Link de acesso" name="delivery">
      {(id) => (
        <>
          <Select value={value} onValueChange={(v) => onChange(v as Delivery)}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="email" disabled={!mail}>
                Enviar por e-mail
              </SelectItem>
              <SelectItem value="link">Copiar e enviar eu mesmo</SelectItem>
              {later && <SelectItem value="none">Agora não</SelectItem>}
            </SelectContent>
          </Select>
          {!mail && (
            <p className="text-xs text-muted-foreground">O envio por e-mail está bloqueado: o servidor não tem SMTP configurado.</p>
          )}
        </>
      )}
    </Field>
  );
}
