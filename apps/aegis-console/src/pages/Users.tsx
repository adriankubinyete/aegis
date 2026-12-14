import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, Loading, PageTitle, useAct, useLoad, when } from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
const KIND_LABEL: Record<string, string> = { HUMAN: "Pessoa", SERVICE: "Serviço" };

export default function Users() {
  const users = useLoad(() => unwrap(client.GET("/admin/users", {})), []);
  const act = useAct();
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
            {users.data?.map((u) => (
              <TableRow key={u.id}>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.name}</TableCell>
                <TableCell>{KIND_LABEL[u.kind] ?? u.kind}</TableCell>
                <TableCell>
                  <Badge variant={u.status === "ACTIVE" ? "outline" : "destructive"}>{STATUS_LABEL[u.status] ?? u.status}</Badge>
                </TableCell>
                <TableCell>{when(u.createdAt)}</TableCell>
                <TableCell>
                  <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => toggle(u.id, u.status === "SUSPENDED")}>
                    {u.status === "SUSPENDED" ? "Reativar" : "Suspender"}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => resetFactors(u.id, u.email)}>
                    Redefinir fatores
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
