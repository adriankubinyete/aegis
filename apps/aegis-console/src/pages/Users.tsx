import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, Loading, PageTitle, useAct, useLoad, when } from "../ui";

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
        `Reset the second factors of ${email}? Their passkeys, authenticator app and recovery codes are deleted and they are signed out everywhere. Confirm who is asking first: whoever has the password enrolls the next factor.`,
      )
    )
      return;
    act.run(() => unwrap(client.POST("/admin/users/{id}/reset-factors", { params: { path: { id } } })));
  };

  return (
    <>
      <PageTitle>Users</PageTitle>
      <ErrorBanner error={users.error} />
      <ErrorBanner error={act.error} />
      {users.loading ? (
        <Loading what="users" />
      ) : users.data?.length === 0 ? (
        <Empty>No users.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.data?.map((u) => (
              <TableRow key={u.id}>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.name}</TableCell>
                <TableCell>{u.kind}</TableCell>
                <TableCell>
                  <Badge variant={u.status === "ACTIVE" ? "outline" : "destructive"}>{u.status}</Badge>
                </TableCell>
                <TableCell>{when(u.createdAt)}</TableCell>
                <TableCell>
                  <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => toggle(u.id, u.status === "SUSPENDED")}>
                    {u.status === "SUSPENDED" ? "Unsuspend" : "Suspend"}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => resetFactors(u.id, u.email)}>
                    Reset factors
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
