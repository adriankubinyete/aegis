import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { readyz } from "../api";
import { ErrorBanner, Loading, PageTitle, useLoad } from "../ui";

export default function Health() {
  const h = useLoad(readyz, []);
  const { reload } = h;
  const paged = usePaged(h.data ? Object.entries(h.data.checks ?? {}) : undefined);
  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <>
      <PageTitle>Saúde</PageTitle>
      <ErrorBanner error={h.error} />
      {h.loading && !h.data ? <Loading what="status" /> : null}
      {h.data && (
        <>
          <p aria-live="polite" className="mb-3">
            Geral:{" "}
            <Badge variant={h.data.status === "ok" || h.data.status === "ready" ? "solid" : "destructive"}>
              {h.data.status === "ready" ? "Pronto" : h.data.status === "not_ready" ? "Indisponível" : h.data.status}
            </Badge>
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
      <p className="mt-3 text-xs text-muted-foreground">Atualiza a cada 10 segundos.</p>
    </>
  );
}
