import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, FormDialog, Loading, PageTitle, TextField, useLoad } from "../ui";

export default function Orgs() {
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs")), []);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");

  return (
    <>
      <div className="flex items-center justify-between">
        <PageTitle>Organizations</PageTitle>
        <FormDialog
          trigger="New organization"
          title="Create organization (platform staff only)"
          submitLabel="Create"
          submit={() => unwrap(client.POST("/admin/orgs", { body: { slug, name } }))}
          onDone={() => (setSlug(""), setName(""), orgs.reload())}
        >
          <TextField
            label="Slug"
            required
            maxLength={64}
            pattern="[a-z][a-z0-9_\-]*"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <TextField label="Name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </FormDialog>
      </div>
      <ErrorBanner error={orgs.error} />
      {orgs.loading ? (
        <Loading what="organizations" />
      ) : orgs.data?.length === 0 ? (
        <Empty>No organizations.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Slug</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Require MFA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgs.data?.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <a className="text-link underline" href={`#/orgs/${o.id}`}>
                    {o.slug}
                  </a>
                </TableCell>
                <TableCell>{o.name}</TableCell>
                <TableCell>{o.kind}</TableCell>
                <TableCell>
                  <Badge variant={o.status === "ACTIVE" ? "outline" : "destructive"}>{o.status}</Badge>
                </TableCell>
                <TableCell>{o.requireMfa ? "yes" : "no"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
