// Gallery of every primitive, live, in the current style (modern or cgit). Only with access to Aegis (see layout/nav.ts).
// Sample data is fictional.
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  InboxIcon,
  InfoIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SmartphoneIcon,
  UserRoundKeyIcon,
} from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { notify, notifyPromise, type ToastTone } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { HelpTip, Tip } from "@/components/ui/tooltip";
import { initials } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { ApiError } from "../api";
import { ConfirmDialog } from "../components/confirm-dialog";
import { CopyButton } from "../components/copy-button";
import { FileDrop } from "../components/file-drop";
import { ImageSlot } from "../components/image-slot";
import { ErrorBanner, notifyError, PageHeader } from "../ui";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const Card = ({ title, hint, className, children }: { title?: string; hint?: string; className?: string; children: ReactNode }) => (
  <div className={cn("p-4", cardClass, className)}>
    {title && <h3 className="mb-1 text-[15px] font-semibold">{title}</h3>}
    {hint && <p className="mb-3.5 text-[13px] text-muted-foreground">{hint}</p>}
    {children}
  </div>
);
const Sect = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-7">
    <h2 className="mb-2.5 text-xs tracking-wider text-muted-foreground uppercase">{title}</h2>
    {children}
  </section>
);
const Row = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>
);
const Hint = ({ id, error, children }: { id?: string; error?: boolean; children: ReactNode }) => (
  <p id={id} className={cn("mt-1.25 text-xs", error ? "text-destructive" : "text-muted-foreground")}>
    {children}
  </p>
);

// ---------- settings ----------
/** What a row takes on its right: nothing (it opens), a button, a select, a switch. */
function Settings() {
  const [open, setOpen] = useState(true);
  const [role, setRole] = useState<string>("MEMBER");
  const [on, setOn] = useState(true);
  return (
    <div className="max-w-3xl">
      <SettingsGroup title="Título do grupo" description="Fica fora do cartão. Um cartão por assunto, uma linha por opção.">
        <SettingsRow
          icon={<UserRoundKeyIcon />}
          title="Linha que abre"
          tone="success"
          hint="Só ela tem hover: a linha inteira é um botão"
          open={open}
          onToggle={() => setOpen(!open)}
        />
        {open && (
          <SettingsRow
            sub
            title="Linha de dentro"
            hint="Recuada, sem ícone."
            action={
              <Button variant="outline" size="sm">
                Remover
              </Button>
            }
          />
        )}
        <SettingsRow
          icon={<SmartphoneIcon />}
          title="Linha com botão"
          tone="neutral"
          hint="Desligado"
          action={
            <Button variant="outline" size="sm">
              Configurar
            </Button>
          }
        />
        <SettingsRow
          title="Linha com seletor"
          hint="Sem ícone e sem bolinha."
          action={<RoleSelect label="Papel" value={role} onChange={setRole} />}
        />
        <SettingsRow
          title="Linha com interruptor"
          hint="A mudança vale na hora."
          action={<Switch aria-label="Linha com interruptor" checked={on} onCheckedChange={setOn} />}
        />
      </SettingsGroup>
    </div>
  );
}

// ---------- buttons ----------
function Buttons() {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await wait(1500);
    setBusy(false);
    notify("success", "Salvo.");
  };
  return (
    <Card>
      <Row>
        <Button variant="default">Salvar</Button>
        <Button variant="secondary">Secundário</Button>
        <Button variant="outline">Contorno</Button>
        <Button variant="ghost">Fantasma</Button>
        <Button variant="danger">Excluir</Button>
        <Button variant="destructive">Remover</Button>
        <Button variant="default" disabled>
          Desativado
        </Button>
        <Button variant="default" disabled={busy} onClick={save}>
          {busy && <Loader2Icon className="animate-spin" />}
          {busy ? "Salvando…" : "Clique para carregar"}
        </Button>
        <Tip text="Copia o client ID">
          <Button>
            <CopyIcon />
            Com dica
          </Button>
        </Tip>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>
              Dropdown <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Exportar</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => notify("info", "Exportação iniciada.", { description: "Arquivo CSV." })}>
              CSV
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => notify("info", "Exportação iniciada.", { description: "Arquivo JSON." })}>
              JSON
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive">Limpar filtros</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm">Pequeno</Button>
        <IconButton label="Editar">
          <PencilIcon />
        </IconButton>
      </Row>
    </Card>
  );
}

// ---------- fields ----------
const ROLES = [
  { id: "MEMBER", label: "Membro" },
  { id: "ADMIN", label: "Administrador" },
  { id: "OWNER", label: "Dono" },
] as const;

function RoleSelect({ id, label, value, onChange }: { id?: string; label?: string; value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Fields() {
  const id = useId();
  const [role, setRole] = useState("MEMBER");
  return (
    <div className="grid gap-3.5 md:grid-cols-2">
      <Card>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-name`}>Nome</Label>
          <Input id={`${id}-name`} maxLength={120} placeholder="Ex.: Acme Telecom" aria-describedby={`${id}-name-h`} />
          <Hint id={`${id}-name-h`}>Aparece no seletor de organização.</Hint>
        </div>
        <div className="mt-3.5 grid gap-1.5">
          <Label htmlFor={`${id}-slug`}>Slug</Label>
          <Input id={`${id}-slug`} maxLength={64} defaultValue="acme" aria-invalid aria-describedby={`${id}-slug-e`} />
          <Hint id={`${id}-slug-e`} error>
            Já existe uma organização com esse slug.
          </Hint>
        </div>
        <div className="mt-3.5 grid gap-1.5">
          <Label htmlFor={`${id}-cid`}>Client ID</Label>
          <Input id={`${id}-cid`} maxLength={64} defaultValue="app_f522106af7f6e04b5336050f" disabled />
        </div>
      </Card>
      <Card>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-role`}>Papel</Label>
          <RoleSelect id={`${id}-role`} value={role} onChange={setRole} />
        </div>
        <div className="mt-3.5 grid gap-1.5">
          <Label htmlFor={`${id}-uris`}>URIs de redirecionamento</Label>
          <Textarea
            id={`${id}-uris`}
            rows={3}
            maxLength={2000}
            defaultValue="https://app.example.com/callback"
            aria-describedby={`${id}-uris-h`}
          />
          <Hint id={`${id}-uris-h`}>Uma por linha, exatamente como o app envia.</Hint>
        </div>
        <div className="mt-3.5 grid gap-1.5">
          <Label htmlFor={`${id}-expires`}>Expira em</Label>
          <DatePicker id={`${id}-expires`} />
          <Hint>Calendário do shadcn, em português, com Hoje e Limpar.</Hint>
        </div>
      </Card>
    </div>
  );
}

// ---------- selection ----------
function Choices() {
  const id = useId();
  const [checks, setChecks] = useState({ delegable: true, public: false });
  const [factor, setFactor] = useState("passkey");
  const [sw, setSw] = useState({ mfa: true, suspended: false });
  const line = "flex items-center gap-2.5 py-0.75";
  return (
    <div className="grid gap-3.5 md:grid-cols-3">
      <Card title="Checkbox" hint="Várias opções.">
        {(
          [
            ["delegable", "Delegável"],
            ["public", "Cliente público"],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className={line}>
            <Checkbox id={`${id}-${k}`} checked={checks[k]} onCheckedChange={(v) => setChecks((c) => ({ ...c, [k]: v === true }))} />
            <Label htmlFor={`${id}-${k}`} className="text-sm font-normal text-foreground">
              {label}
            </Label>
          </div>
        ))}
        <div className={line}>
          <Checkbox id={`${id}-off`} disabled />
          <Label htmlFor={`${id}-off`} className="text-sm font-normal text-foreground">
            Desativado
          </Label>
        </div>
      </Card>
      <Card title="Radio" hint="Uma opção.">
        <RadioGroup value={factor} onValueChange={setFactor} aria-label="Segundo fator">
          {(
            [
              ["passkey", "Chave de acesso"],
              ["totp", "App autenticador"],
            ] as const
          ).map(([v, label]) => (
            <div key={v} className={line}>
              <RadioGroupItem id={`${id}-${v}`} value={v} />
              <Label htmlFor={`${id}-${v}`} className="text-sm font-normal text-foreground">
                {label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </Card>
      <Card title="Switch" hint="Liga e desliga na hora.">
        {(
          [
            ["mfa", "Exigir segundo fator"],
            ["suspended", "Suspensa"],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className={line}>
            <Switch id={`${id}-sw-${k}`} checked={sw[k]} onCheckedChange={(v) => setSw((s) => ({ ...s, [k]: v }))} />
            <Label htmlFor={`${id}-sw-${k}`} className="text-sm font-normal text-foreground">
              {label}
            </Label>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ---------- tooltips, toasts, banners ----------
function Tooltips() {
  return (
    <Card hint="Passe o mouse (ou navegue com Tab) nos itens abaixo.">
      <Row className="gap-3.5">
        <Tip text="Neutro: o que o botão faz">
          <Button>Neutro</Button>
        </Tip>
        <Tip text="O client ID é público: pode ir no código do app" tone="info">
          <Button>Informativo</Button>
        </Tip>
        <Tip text="Copiado para a área de transferência" tone="success">
          <Button>Sucesso</Button>
        </Tip>
        <Tip text="Este app não exige segundo fator" tone="warning">
          <Button>Aviso</Button>
        </Tip>
        <Tip text="O redirect URI precisa ser https" tone="error">
          <Button>Erro</Button>
        </Tip>
        <span className="mx-1.5 w-px self-stretch bg-border" />
        <HelpTip text="Papéis delegáveis podem ser dados por administradores da organização" />
        <Tip text="Verificado há 2 minutos" tone="success">
          <Badge tone="success" tabIndex={0}>
            Pronto
          </Badge>
        </Tip>
        <Tip text="Expira em 2 dias" tone="warning">
          <Badge tone="warning" tabIndex={0}>
            Pendente
          </Badge>
        </Tip>
        <Tip text="Falhou: conexão recusada (Redis)" tone="error">
          <Badge tone="error" tabIndex={0}>
            Falhando
          </Badge>
        </Tip>
      </Row>
    </Card>
  );
}

const TOASTS: { tone: ToastTone; label: string; run: () => void }[] = [
  {
    tone: "info",
    label: "Informativo",
    run: () => notify("info", "Exportação iniciada.", { description: "Você recebe o arquivo por e-mail quando terminar." }),
  },
  {
    tone: "success",
    label: "Sucesso",
    run: () => notify("success", "Convite enviado.", { description: "jane@demo.test tem 1 hora para aceitar." }),
  },
  {
    tone: "warning",
    label: "Aviso",
    run: () => notify("warning", "Redis indisponível.", { description: "O rate limit está só em memória até ele voltar." }),
  },
  {
    tone: "error",
    label: "Erro",
    run: () =>
      notifyError(
        new ApiError("Organization slug already exists", "conflict", 409, "3f9a12bc-70e4-46a3-8ea1-d2fdb4163fbf"),
        "Não foi possível salvar.",
      ),
  },
  {
    tone: "loading",
    label: "Carregando",
    run: () =>
      void notifyPromise(new Promise((ok) => setTimeout(() => ok(null), 2000)), {
        loading: "Gerando o relatório…",
        success: "Relatório pronto.",
        onError: (e, id) => notifyError(e, "Não foi possível gerar o relatório.", id),
      }),
  },
];

function Toasts() {
  return (
    <Card>
      <Row>
        {TOASTS.map((t) => (
          <Button key={t.tone} onClick={t.run}>
            {t.label}
          </Button>
        ))}
      </Row>
      <Hint>Somem sozinhos em 4 s (o de erro fica até fechar). Passar o mouse pausa.</Hint>
    </Card>
  );
}

const BROKEN = new ApiError("Internal Server Error", "internal", 500, "3f9a12bc-70e4-46a3-8ea1-d2fdb4163fbf");
const DOWN = new ApiError("HTTP 503", "unknown", 503);

/** Only for what did not load: a page or a section. A failed action is a toast; in a modal, a line above the buttons. */
function Banners() {
  const retry = () => notify("info", "Tentando de novo…");
  return (
    <div className="grid gap-3.5 md:grid-cols-2">
      <ErrorBanner error={BROKEN} onRetry={retry} />
      <ErrorBanner error={DOWN} onRetry={retry} />
    </div>
  );
}

// ---------- modals ----------
const SECRET = "sec_9f3K2mXqLw8vR1tYz7Bn4cHd0PaE6uJs";

function InviteDialog() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o && (setEmail(""), setRole("MEMBER")))}>
      <DialogTrigger asChild>
        <Button>Formulário</Button>
      </DialogTrigger>
      <DialogContent title="Convidar pessoa" description="A pessoa recebe um link que vale 1 hora.">
        <form
          className="contents"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await wait(800);
            setBusy(false);
            setOpen(false);
            notify("success", "Convite enviado.", { description: `${email} tem 1 hora para aceitar.` });
          }}
        >
          <DialogBody>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-email`}>E-mail</Label>
              <Input
                id={`${id}-email`}
                type="email"
                required
                maxLength={254}
                placeholder="pessoa@empresa.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-role`}>Papel</Label>
              <RoleSelect id={`${id}-role`} value={role} onChange={setRole} />
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant="default" disabled={busy}>
              {busy && <Loader2Icon className="animate-spin" />}
              Enviar convite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Modals() {
  return (
    <Card>
      <Row>
        <ConfirmDialog
          trigger={<Button variant="danger">Excluir aplicativo…</Button>}
          title="Excluir o aplicativo Demo A?"
          description="Os tokens emitidos param de funcionar e os papéis do app são apagados. Não dá para desfazer."
          confirmWord="demo-a"
          actionLabel="Excluir aplicativo"
          onConfirm={async () => {
            await wait(600);
            notify("success", "Aplicativo excluído.", { description: "Demo A não emite mais tokens." });
          }}
        />
        <Dialog>
          <DialogTrigger asChild>
            <Button>Informativo</Button>
          </DialogTrigger>
          <DialogContent
            title="Como funcionam os papéis delegáveis"
            description="Um papel delegável pode ser dado por administradores da organização, sem depender do dono. Papéis não delegáveis só a equipe da plataforma atribui."
            icon={<InfoIcon />}
            tone="info"
          >
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="default">Entendi</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger asChild>
            <Button>Mostrado uma vez só</Button>
          </DialogTrigger>
          <DialogContent
            title="Novo client secret gerado"
            description="Copie agora e guarde no cofre do app."
            icon={<CheckIcon />}
            tone="success"
            hideClose
          >
            <DialogBody>
              <div className="flex items-center gap-2 rounded-lg border bg-surface-2 py-1.25 pr-1.25 pl-3 font-mono text-[13px] break-all">
                <span>{SECRET}</span>
                <span className="ml-auto">
                  <CopyButton value={SECRET} done="Client secret copiado." label="Copiar o client secret" />
                </span>
              </div>
              <p className="rounded-lg bg-warn-bg px-2.5 py-2 text-[12.5px] text-warn">
                Esta é a única vez que ele aparece. O secret anterior já parou de funcionar.
              </p>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="default">Já guardei</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <InviteDialog />
      </Row>
    </Card>
  );
}

// ---------- tabs + table ----------
interface Member {
  id: string;
  name: string;
  email: string;
  role: (typeof ROLES)[number]["id"];
  active: boolean;
  factor: string | null;
  created: string;
}
const MEMBERS: Member[] = [
  { id: "1", name: "root", email: "root", role: "OWNER", active: true, factor: "Chave de acesso", created: "14/12/2026 15:42" },
  {
    id: "2",
    name: "Jane Demo",
    email: "jane@demo.test",
    role: "MEMBER",
    active: true,
    factor: "App autenticador",
    created: "14/12/2026 15:43",
  },
  { id: "3", name: "Adrian K.", email: "adrian@example.com", role: "ADMIN", active: false, factor: null, created: "10/12/2026 09:12" },
  ...sampleMembers(37),
];

/** Fictional people, enough rows for the pager to show 3 pages. Deterministic: same list on every render. */
function sampleMembers(n: number): Member[] {
  const first = [
    "Ana",
    "Bruno",
    "Carla",
    "Diego",
    "Elisa",
    "Felipe",
    "Gabriela",
    "Henrique",
    "Isabela",
    "João",
    "Larissa",
    "Marcos",
    "Natália",
  ];
  const last = ["Silva", "Souza", "Oliveira", "Santos", "Pereira", "Costa", "Almeida", "Ribeiro", "Carvalho", "Gomes", "Martins"];
  const factors = ["Chave de acesso", "App autenticador", null] as const;
  const plain = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  return Array.from({ length: n }, (_, i) => {
    const f = first[i % first.length] as string;
    const l = last[(i * 7) % last.length] as string;
    const day = String(1 + (i % 13)).padStart(2, "0");
    const min = String((i * 17) % 60).padStart(2, "0");
    return {
      id: String(i + 4),
      name: `${f} ${l}`,
      email: `${plain(f)}.${plain(l)}@demo.test`,
      role: i % 9 === 0 ? "ADMIN" : "MEMBER",
      active: i % 6 !== 5,
      factor: factors[i % factors.length] ?? null,
      created: `${day}/12/2026 ${String(8 + (i % 10)).padStart(2, "0")}:${min}`,
    };
  });
}
const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.id, r.label])) as Record<Member["role"], string>;
const STATUS_FILTERS = [
  { id: "all", label: "Qualquer status" },
  { id: "active", label: "Ativo" },
  { id: "suspended", label: "Suspenso" },
] as const;

function MembersTable() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const rows = MEMBERS.filter(
    (m) =>
      (role === "all" || m.role === role) &&
      (status === "all" || m.active === (status === "active")) &&
      `${m.name} ${m.email}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const paged = usePaged(rows);
  return (
    <>
      <TableToolbar pager={<Pager paged={paged} noun="membros" />}>
        <Input
          aria-label="Buscar membro"
          placeholder="Buscar membro…"
          className="max-w-65"
          maxLength={120}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger aria-label="Papel" className="w-auto min-w-42">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os papéis</SelectItem>
            {ROLES.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Status" className="w-auto min-w-38">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableToolbar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pessoa</TableHead>
            <TableHead>Papel</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Segundo fator</TableHead>
            <TableHead>Criado em</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.items.map((m) => (
            <TableRow key={m.id}>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <span className="grid size-7.5 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">
                    {initials(m.name)}
                  </span>
                  <div>
                    {m.name}
                    <small className="block text-xs text-muted-foreground">{m.email}</small>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge tone={m.role === "OWNER" ? "info" : "neutral"}>{ROLE_LABEL[m.role]}</Badge>
              </TableCell>
              <TableCell>
                <Badge tone={m.active ? "success" : "error"}>{m.active ? "Ativo" : "Suspenso"}</Badge>
              </TableCell>
              <TableCell>{m.factor ?? <span className="text-muted-foreground">Nenhum</span>}</TableCell>
              <TableCell>{m.created}</TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton label={`Ações de ${m.name}`}>
                      <MoreHorizontalIcon />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem>Mudar papel</DropdownMenuItem>
                    <DropdownMenuItem>Ver auditoria</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>{m.active ? "Suspender" : "Reativar"}</DropdownMenuItem>
                    <DropdownMenuItem variant="destructive">
                      {m.active ? "Redefinir segundo fator" : "Remover da organização"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length === 0 && <EmptyState text="Ninguém com esses filtros." />}
    </>
  );
}

function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-1.5 px-3 py-7 text-center text-muted-foreground">
      <InboxIcon className="size-7" />
      <div>{text}</div>
      {action}
    </div>
  );
}

const SAMPLE_APPS = [
  { name: "Demo A", kind: "Confidencial" },
  { name: "Painel PABX", kind: "Público" },
];

function AppsTable() {
  const paged = usePaged(SAMPLE_APPS);
  return (
    <>
      <TableToolbar pager={<Pager paged={paged} noun="aplicativos" />} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Aplicativo</TableHead>
            <TableHead>Tipo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.items.map((a) => (
            <TableRow key={a.name}>
              <TableCell>{a.name}</TableCell>
              <TableCell>
                <Badge>{a.kind}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

function TabsAndTable() {
  return (
    <Card>
      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Membros</TabsTrigger>
          <TabsTrigger value="apps">Aplicativos</TabsTrigger>
          <TabsTrigger value="invites">Convites</TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <MembersTable />
        </TabsContent>
        <TabsContent value="apps">
          <AppsTable />
        </TabsContent>
        <TabsContent value="invites">
          <EmptyState
            text="Nenhum convite."
            action={
              <Button className="mt-2.5">
                <PlusIcon />
                Convidar alguém
              </Button>
            }
          />
        </TabsContent>
      </Tabs>
    </Card>
  );
}

// ---------- files ----------
const fakeUpload = async (_f: File, progress: (p: number) => void) => {
  for (let p = 0; p < 100; ) {
    await wait(160);
    p = Math.min(100, p + 8 + Math.random() * 18);
    progress(p);
  }
};

export default function Components() {
  return (
    <>
      <PageHeader
        title="Componentes"
        description="Todos os primitivos do console, no estilo atual. Troque o estilo em Aparência ou pela busca (Ctrl K)."
      />
      <Sect title="Botões">
        <Buttons />
      </Sect>
      <Sect title="Campos de formulário">
        <Fields />
      </Sect>
      <Sect title="Seleção">
        <Choices />
      </Sect>
      <Sect title="Configurações em grupo">
        <Settings />
      </Sect>
      <Sect title="Badges, vazio e carregando">
        <div className="grid gap-3.5 md:grid-cols-3">
          <Card>
            <Row>
              <Badge tone="success">Ativo</Badge>
              <Badge tone="error">Suspenso</Badge>
              <Badge tone="warning">Pendente</Badge>
              <Badge tone="info">Dono</Badge>
              <Badge>Membro</Badge>
            </Row>
          </Card>
          <Card>
            <EmptyState text="Nenhum convite." action={<Button className="mt-2.5">Convidar alguém</Button>} />
          </Card>
          <Card>
            <div role="status" aria-label="Carregando" className="grid gap-2.5">
              <Skeleton className="w-3/5" />
              <Skeleton />
              <Skeleton className="w-4/5" />
            </div>
          </Card>
        </div>
      </Sect>
      <Sect title="Tooltips">
        <Tooltips />
      </Sect>
      <Sect title="Toasts">
        <Toasts />
      </Sect>
      <Sect title="Erros (banner)">
        <Banners />
      </Sect>
      <Sect title="Modais">
        <Modals />
      </Sect>
      <Sect title="Abas, tabela e menu de ações">
        <TabsAndTable />
      </Sect>
      <Sect title="Imagem e arquivos">
        <div className="grid gap-3.5 md:grid-cols-2">
          <Card title="Logo do aplicativo" hint="Aparece na tela de login. PNG, JPG ou WebP, até 1 MB.">
            <ImageSlot label="Logo do aplicativo" />
          </Card>
          <Card title="Importar usuários" hint="CSV ou JSON, até 5 MB cada, no máximo 5 arquivos.">
            <FileDrop upload={fakeUpload} />
          </Card>
        </div>
      </Sect>
    </>
  );
}
