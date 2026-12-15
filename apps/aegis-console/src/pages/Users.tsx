import { PauseCircleIcon, PlayCircleIcon, ShieldOffIcon } from "lucide-react";
import { type RowAction, RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, Loading, PageTitle, useAct, useLoad, when } from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
const KIND_LABEL: Record<string, string> = { HUMAN: "Pessoa", SERVICE: "Serviço" };

/** The row menu of one user: suspend or reactivate, reset factors. */
function userActions(
  u: { id: string; email: string; status: string },
  toggle: (id: string, suspended: boolean) => void,
  resetFactors: (id: string, email: string) => void,
): RowAction[] {
  return [
    {
      label: u.status === "SUSPENDED" ? "Reativar" : "Suspender",
      icon: u.status === "SUSPENDED" ? <PlayCircleIcon /> : <PauseCircleIcon />,
      danger: u.status !== "SUSPENDED",
      onSelect: () => toggle(u.id, u.status === "SUSPENDED"),
    },
    {
      label: "Redefinir fatores",
      icon: <ShieldOffIcon />,
      danger: true,
      onSelect: () => resetFactors(u.id, u.email),
    },
  ];
}

export default function Users() {
  const users = useLoad(() => unwrap(client.GET("/admin/users", {})), []);
  const act = useAct();
  const paged = usePaged(users.data);
  const toggle = (id: string, suspended: boolean) =>
    act.run(
      () =>
        unwrap(
          suspended
            ? client.POST("/admin/users/{id}/unsuspend", { params: { path: { id } } })
            : client.POST("/admin/users/{id}/suspend", { params: { path: { id } } }),
        ),
      users.reload,
    );
  const resetFactors = (id: string, email: string) => {
    if (
      !confirm(
        `Redefinir os segundos fatores de ${email}? As chaves de acesso, o app autenticador e os códigos de recuperação dessa pessoa serão excluídos, e ela sairá de todas as sessões. Antes, confirme quem está pedindo: quem tiver a senha cadastra o próximo fator.`,
      )
    )
      return;
    act.run(() => unwrap(client.POST("/admin/users/{id}/reset-factors", { params: { path: { id } } })));
  };

  return (
    <>
      <PageTitle>Usuários</PageTitle>
      <ErrorBanner error={users.error} />
      <ErrorBanner error={act.error} />
      {users.loading ? (
        <Loading what="usuários" />
      ) : users.data?.length === 0 ? (
        <Empty>Nenhum usuário.</Empty>
      ) : (
        <>
          <TableToolbar pager={<Pager paged={paged} noun="usuários" />} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Criado em</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>{u.name}</TableCell>
                  <TableCell>{KIND_LABEL[u.kind] ?? u.kind}</TableCell>
                  <TableCell>
                    <Badge variant={u.status === "ACTIVE" ? "outline" : "destructive"}>{STATUS_LABEL[u.status] ?? u.status}</Badge>
                  </TableCell>
                  <TableCell>{when(u.createdAt)}</TableCell>
                  <TableCell>
                    <RowActions label={`Ações de ${u.email}`} disabled={act.busy} actions={userActions(u, toggle, resetFactors)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </>
  );
}
