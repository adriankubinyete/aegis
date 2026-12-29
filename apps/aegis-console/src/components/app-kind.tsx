// The kind of an application (who decides what a person may do in it), and who enters an integrated one in an organization.

import { UsersIcon } from "lucide-react";
import { useId, useState } from "react";
import { askConfirm } from "@/components/confirm-host";
import { SettingsRow } from "@/components/settings";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { useCan } from "@/lib/perms";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { FormDialog, LockedTip, type useAct } from "../ui";

export type AppKind = Res<"/admin/apps/{id}", "get">["kind"];
type Choice<T extends string> = { value: T; label: string; help: string };

/** One of a few options, each with its sentence. */
function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Choice<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <span id={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </span>
      <RadioGroup aria-labelledby={id} value={value} onValueChange={(v) => onChange(v as T)}>
        {options.map((o) => (
          <label
            key={o.value}
            htmlFor={`${id}-${o.value}`}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-surface-2",
              value === o.value && "border-link/40 bg-link/5",
            )}
          >
            <RadioGroupItem id={`${id}-${o.value}`} value={o.value} aria-describedby={`${id}-${o.value}-help`} className="mt-px" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{o.label}</span>
              <span id={`${id}-${o.value}-help`} className="block text-xs text-muted-foreground">
                {o.help}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}

const KINDS: Choice<AppKind>[] = [
  { value: "CONTROLLED", label: "Controlado pelo Aegis", help: "O Aegis decide quem entra e o que cada pessoa pode fazer." },
  { value: "INTEGRATED", label: "Integrado ao Aegis", help: "O Aegis só faz o login, e o aplicativo cuida das próprias permissões." },
];
export const kindLabel = (k: AppKind) => KINDS.find((x) => x.value === k)!.label;
export const KindField = ({ value, onChange }: { value: AppKind; onChange: (k: AppKind) => void }) => (
  <Choices label="Quem controla as permissões" options={KINDS} value={value} onChange={onChange} />
);

type Who = "all" | "chosen";
const WHO: Choice<Who>[] = [
  { value: "all", label: "Todos os membros", help: "Quem está na organização entra, e quem chegar depois também." },
  { value: "chosen", label: "Só quem eu escolher", help: "Você dá o acesso a cada pessoa ou a um grupo." },
];
const setEveryone = (id: string, appId: string, everyone: boolean) =>
  unwrap(client.PUT("/admin/orgs/{id}/apps/{appId}/everyone", { params: { path: { id, appId } }, body: { everyone } }));

/** Releasing an integrated app to an organization: it asks who enters. */
export function ReleaseDialog({
  orgId,
  app,
  open,
  onOpenChange,
  reload,
}: {
  orgId: string;
  app: { id: string; name: string };
  open: boolean;
  onOpenChange: (o: boolean) => void;
  reload: () => void;
}) {
  const [who, setWho] = useState<Who>("all");
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => (onOpenChange(o), setWho("all"))}
      icon={<UsersIcon />}
      title={`Liberar ${app.name}`}
      submitLabel="Liberar"
      submit={async () => {
        await unwrap(client.PUT("/admin/orgs/{id}/apps/{appId}", { params: { path: { id: orgId, appId: app.id } } }));
        // released and not open yet lets nobody in: trying again after an error here is safe
        if (who === "all") await setEveryone(orgId, app.id, true);
      }}
      onDone={() => (notify("success", `${app.name} liberado.`), reload())}
    >
      <Choices label="Quem pode entrar" options={WHO} value={who} onChange={setWho} />
    </FormDialog>
  );
}

/** Under a released integrated app: every member enters, or only who was chosen. */
export function EveryoneRow({
  orgId,
  app: a,
  act,
  reload,
}: {
  orgId: string;
  app: { id: string; name: string; everyone: boolean; managed: boolean };
  act: ReturnType<typeof useAct>;
  reload: () => void;
}) {
  const can = useCan()("orgs.entitlements:manage");
  const id = `everyone-${orgId}-${a.id}`;
  const toggle = async (on: boolean) => {
    const question = on
      ? `Abrir ${a.name} a todos os membros? Quem está na organização passa a entrar, e quem chegar depois também.`
      : `Restringir ${a.name} a quem for escolhido? Quem já entra continua entrando, e os próximos membros só entram se alguém der o acesso.`;
    if (!(await askConfirm(question, { actionLabel: on ? "Abrir" : "Restringir", icon: <UsersIcon /> }))) return;
    act.run(
      () => setEveryone(orgId, a.id, on),
      () => (notify("success", on ? `${a.name} aberto a todos os membros.` : `${a.name} restrito a quem for escolhido.`), reload()),
    );
  };
  return (
    <SettingsRow
      sub
      icon={<UsersIcon />}
      title="Todos os membros entram"
      labelFor={can && !a.managed ? id : undefined}
      hint={a.everyone ? "Quem chegar depois também entra." : "Só entra quem recebeu acesso."}
      action={
        can ? (
          <span className="inline-flex items-center gap-1.5">
            <Switch
              id={id}
              checked={a.everyone}
              disabled={act.busy || a.managed}
              aria-label={`Todos os membros entram em ${a.name}`}
              onCheckedChange={toggle}
            />
            {a.managed && <LockedTip reason="Este aplicativo gerencia os membros daqui, então ele decide quem entra." />}
          </span>
        ) : (
          <span className="text-sm">{a.everyone ? "Sim" : "Não"}</span>
        )
      }
    />
  );
}
