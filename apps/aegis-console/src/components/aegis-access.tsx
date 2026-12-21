// What one person may do in Aegis: full access, or the sum of their groups. The same editor on the Aegis screen and on
// the person's page.
import type { paths } from "@aegis/contracts";
import { CheckIcon, MinusIcon, PlusIcon, ShieldCheckIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { GROUP_NAME_MAX, Pill, SmallTitle } from "@/components/access-parts";
import { PendingBar } from "@/components/pending-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { ALL_KEYS, AREAS, changes, flip, MODELS, sumOf } from "@/lib/aegis-perms";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { useLeaveGuard } from "../router";
import { ActionError, FormErrorLine, useAct, useLoad } from "../ui";

export type AegisPerson = Res<"/admin/aegis/people", "get">[number];
export type AegisGroup = Res<"/admin/aegis/groups", "get">[number];
/** the keys as the API takes them (they come from AREAS, which a test keeps equal to the API's list) */
type Keys = paths["/admin/aegis/groups"]["post"]["requestBody"]["content"]["application/json"]["permissions"];
export const asKeys = (perms: string[]) => perms as Keys;

/** the people and the groups of Aegis, read together */
export function useAegis(on = true) {
  return useLoad(async () => {
    if (!on) return undefined;
    const [people, groups] = await Promise.all([unwrap(client.GET("/admin/aegis/people")), unwrap(client.GET("/admin/aegis/groups"))]);
    return { people, groups };
  }, [on]);
}

/** Every permission in plain words, by area. */
export function PermEditor({
  value,
  onChange,
  only = ALL_KEYS,
  disabled,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  only?: string[];
  disabled?: boolean;
}) {
  const areas = AREAS.map((a) => ({ ...a, perms: a.perms.filter((p) => only.includes(p.key)) })).filter((a) => a.perms.length > 0);
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {areas.map((a) => {
        const keys = a.perms.map((p) => p.key);
        const n = keys.filter((k) => value.includes(k)).length;
        return (
          <section key={a.name} className="self-start overflow-hidden rounded-lg border">
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is the control */}
            <label className="flex cursor-pointer items-center gap-2.5 border-b bg-surface-2/50 px-3 py-2">
              <Checkbox
                aria-label={`Tudo em ${a.name}`}
                disabled={disabled}
                checked={n === keys.length ? true : n ? "indeterminate" : false}
                onCheckedChange={(on) => onChange(on === true ? [...new Set([...value, ...keys])] : value.filter((k) => !keys.includes(k)))}
              />
              <span className="text-sm font-semibold">{a.name}</span>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {n} de {keys.length}
              </span>
            </label>
            <ul>
              {a.perms.map((p) => (
                <li key={p.key}>
                  {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is the control */}
                  <label className="group/perm flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-hover hover:text-hover-foreground">
                    <Checkbox
                      aria-label={p.label}
                      disabled={disabled}
                      checked={value.includes(p.key)}
                      onCheckedChange={() => onChange(flip(value, p.key))}
                    />
                    <span className={cn(!value.includes(p.key) && "text-muted-foreground group-hover/perm:text-hover-foreground/75")}>
                      {p.label}
                    </span>
                    {p.sensitive && (
                      <Badge tone="warning" dot={false} className="ml-auto">
                        sensível
                      </Badge>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** What the person ends up with, read only, saying which group gives each permission. */
function Summary({ admin, groups }: { admin: boolean; groups: AegisGroup[] }) {
  const by = sumOf(groups);
  if (!admin && by.size === 0)
    return (
      <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
        Nada no Aegis. Só entra nos aplicativos das organizações em que está.
      </p>
    );
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {AREAS.map((a) => (
        <div key={a.name}>
          <div className="mb-1 text-[13px] font-semibold">{a.name}</div>
          <ul className="grid gap-0.5">
            {a.perms.map((p) => {
              const from = by.get(p.key);
              const has = admin || !!from;
              return (
                <li key={p.key} className={cn("flex items-start gap-1.5 text-[13px]", !has && "text-muted-foreground opacity-60")}>
                  {has ? (
                    <CheckIcon aria-label="pode" className="mt-0.75 size-3.5 shrink-0 text-ok" />
                  ) : (
                    <MinusIcon aria-label="não pode" className="mt-0.75 size-3.5 shrink-0" />
                  )}
                  <span>
                    {p.label}
                    {!admin && from && <span className="text-muted-foreground"> · {from.join(" + ")}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A new group of Aegis: a starting point, its name and what it allows. */
export function NewAegisGroup({
  groups,
  trigger,
  onSaved,
}: {
  groups: AegisGroup[];
  trigger: (open: () => void) => React.ReactNode;
  onSaved: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [perms, setPerms] = useState<string[]>([]);
  const act = useAct();
  const bases = [
    ...MODELS.map((m) => ({ label: `Modelo ${m.name}`, name: m.name, perms: m.perms })),
    ...groups.map((g) => ({ label: `Cópia de ${g.name}`, name: "", perms: g.permissions })),
  ];
  const save = () =>
    act.run(async () => {
      const g = await unwrap(client.POST("/admin/aegis/groups", { body: { name: name.trim(), permissions: asKeys(perms) } }));
      setOpen(false);
      notify("success", `Grupo ${g.name} criado.`);
      onSaved(g.id);
    });
  return (
    <>
      {trigger(() => {
        setName("");
        setPerms([]);
        setOpen(true);
      })}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Novo grupo de acesso"
          description="Escolha um ponto de partida, ajuste e dê um nome."
          className="w-[min(46rem,calc(100vw-2rem))] max-w-none sm:max-w-none"
        >
          <DialogBody>
            <div className="mb-4 flex flex-wrap gap-1.5">
              {bases.map((b) => (
                <Button
                  key={b.label}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPerms(b.perms);
                    if (!name) setName(b.name);
                  }}
                >
                  {b.label}
                </Button>
              ))}
            </div>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the Input inside is the control */}
            <label className="mb-4 grid gap-1.5 text-sm font-medium">
              Nome
              <Input value={name} maxLength={GROUP_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Suporte" />
            </label>
            <PermEditor value={perms} onChange={setPerms} />
            <FormErrorLine error={act.error} />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button variant="default" onClick={save} disabled={act.busy || !name.trim() || perms.length === 0}>
              Criar grupo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Full access or groups, as a draft applied at once; below, what that gives. */
export function AegisAccess({
  userId,
  name,
  person,
  groups,
  onSaved,
}: {
  userId: string;
  name: string;
  /** undefined: no access yet */
  person?: AegisPerson;
  groups: AegisGroup[];
  onSaved: () => void;
}) {
  const was = { admin: !!person?.admin, ids: person?.groupIds ?? [] };
  const [admin, setAdmin] = useState(was.admin);
  const [sel, setSel] = useState(was.ids);
  // a new server state (after saving or reloading) resets the draft; keyed on the content, not the array
  const key = `${was.admin}.${[...was.ids].sort().join()}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => (setAdmin(was.admin), setSel(was.ids)), [key]);
  const act = useAct();
  const pending = changes(sel, was.ids) + (admin === was.admin ? 0 : 1);
  useLeaveGuard(pending > 0);
  const apply = () =>
    act.run(
      () => unwrap(client.PUT("/admin/aegis/people/{id}", { params: { path: { id: userId } }, body: { admin, groupIds: sel } })),
      () => (notify("success", `Acesso de ${name} aplicado.`), onSaved()),
    );
  return (
    <div className="grid gap-5">
      <ActionError error={act.error} />
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is the control */}
      <label className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", admin && "border-link/60 bg-link/8")}>
        <ShieldCheckIcon className={cn("size-5 shrink-0", admin ? "text-link" : "text-muted-foreground")} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Administrador total</span>
          <span className="block text-xs text-muted-foreground">
            {person?.fixed
              ? "A primeira conta não perde este acesso."
              : "Pode tudo, em todas as organizações, inclusive dar acesso a outras pessoas."}
          </span>
        </span>
        <Switch
          checked={admin}
          disabled={act.busy || (person?.fixed && was.admin)}
          onCheckedChange={setAdmin}
          aria-label={`Administrador total: ${name}`}
        />
      </label>
      {!admin && (
        <div className="grid gap-2">
          <SmallTitle>Grupos de acesso</SmallTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            {groups.map((g) => (
              <Pill
                key={g.id}
                on={sel.includes(g.id)}
                changed={sel.includes(g.id) !== was.ids.includes(g.id)}
                disabled={act.busy}
                onClick={() => setSel(flip(sel, g.id))}
              >
                {g.name}
              </Pill>
            ))}
            <NewAegisGroup
              groups={groups}
              onSaved={(id) => (setSel((s) => [...s, id]), onSaved())}
              trigger={(open) => (
                <Button size="sm" variant="ghost" onClick={open}>
                  <PlusIcon />
                  Novo grupo
                </Button>
              )}
            />
          </div>
        </div>
      )}
      <PendingBar count={pending} busy={act.busy} onApply={apply} onDiscard={() => (setSel(was.ids), setAdmin(was.admin))} />
      <div className="grid gap-3">
        <SmallTitle>{pending ? `O que ${name} vai poder fazer` : `O que ${name} pode fazer`}</SmallTitle>
        <Summary admin={admin} groups={groups.filter((g) => sel.includes(g.id))} />
      </div>
    </div>
  );
}

/** short text for lists */
export const levelOf = (p: AegisPerson, groups: AegisGroup[]) =>
  p.admin
    ? "Administrador total"
    : groups
        .filter((g) => p.groupIds.includes(g.id))
        .map((g) => g.name)
        .join(", ");
