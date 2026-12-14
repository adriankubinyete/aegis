import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readyz } from "../api";
import { ErrorBanner, Loading, PageTitle, useLoad } from "../ui";

export default function Health() {
  const h = useLoad(readyz, []);
  const { reload } = h;
  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <>
      <PageTitle>Health</PageTitle>
      <ErrorBanner error={h.error} />
      {h.loading && !h.data ? <Loading what="health" /> : null}
      {h.data && (
        <>
          <p aria-live="polite" className="mb-3">
            Overall: <Badge variant={h.data.status === "ok" || h.data.status === "ready" ? "solid" : "destructive"}>{h.data.status}</Badge>
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Check</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Latency</TableHead>
                <TableHead>Error</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(h.data.checks ?? {}).map(([k, c]) => (
                <TableRow key={k}>
                  <TableCell>{k}</TableCell>
                  <TableCell>
                    <Badge variant={c.ok ? "outline" : "destructive"}>{c.ok ? "ok" : "failing"}</Badge>
                  </TableCell>
                  <TableCell>{c.ms} ms</TableCell>
                  <TableCell className="text-destructive">{c.error}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Refreshes every 10 seconds.</p>
    </>
  );
}
