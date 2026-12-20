import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { ErrorBanner, Loading, PageHeader, useLoad } from "../ui";

export default function Health() {
  // health:read: the checks with their error text (the public /readyz hides it)
  const h = useLoad(() => unwrap(client.GET("/admin/health")), []);
  const { reload } = h;
  const paged = usePaged(h.data ? Object.entries(h.data.checks ?? {}) : undefined);
  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <>
      <PageHeader
        title="Saúde"
        description="O estado do IdP e do que ele usa (banco, migrações, chave de assinatura). Atualiza a cada 10 segundos."
      />
      <ErrorBanner error={h.error} />
      {h.loading && !h.data ? <Loading what="status" /> : null}
      {h.data && (
        <>
          <p aria-live="polite" className="mb-3">
            Geral: <Badge variant={h.data.ok ? "solid" : "destructive"}>{h.data.ok ? "Pronto" : "Indisponível"}</Badge>
          </p>
          <TableToolbar pager={<Pager paged={paged} noun="verificações" />} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Verificação</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Latência</TableHead>
                <TableHead>Erro</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.items.map(([k, c]) => (
                <TableRow key={k}>
                  <TableCell>{k}</TableCell>
                  <TableCell>
                    <Badge variant={c.ok ? "outline" : "destructive"}>{c.ok ? "ok" : "falhando"}</Badge>
                  </TableCell>
                  <TableCell>{c.ms} ms</TableCell>
                  <TableCell className="text-destructive">{c.error}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </>
  );
}
