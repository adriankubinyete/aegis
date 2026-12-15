import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { Empty, ErrorBanner, FormDialog, Loading, PageTitle, TextField, useLoad } from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };
const KIND_LABEL: Record<string, string> = { PLATFORM: "Plataforma", CLIENT: "Cliente" };

export default function Orgs() {
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs")), []);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const paged = usePaged(orgs.data);

  return (
    <>
      <div className="flex items-center justify-between">
        <PageTitle>Organizações</PageTitle>
        <FormDialog
          trigger="Nova organização"
          title="Criar organização (somente equipe da plataforma)"
          submitLabel="Criar"
          submit={() => unwrap(client.POST("/admin/orgs", { body: { slug, name } }))}
          onDone={() => (setSlug(""), setName(""), orgs.reload())}
        >
          <TextField
            label="Slug"
            name="slug"
            help="Identificador curto e fixo: letras minúsculas, números, - e _, começando por uma letra. Não muda depois."
            required
            maxLength={64}
            pattern="[a-z][a-z0-9_\-]*"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </FormDialog>
      </div>
      <ErrorBanner error={orgs.error} />
      {orgs.loading ? (
        <Loading what="organizações" />
      ) : orgs.data?.length === 0 ? (
        <Empty>Nenhuma organização.</Empty>
      ) : (
        <>
          <TableToolbar pager={<Pager paged={paged} noun="organizações" />} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Slug</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  Exigir segundo fator{" "}
                  <HelpTip
                    small
                    text="Todo membro precisa entrar com uma chave de acesso em qualquer aplicativo desta organização."
                    label="Ajuda: Exigir segundo fator"
                  />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <a className="text-link underline" href={href("orgs", o.id)}>
                      {o.slug}
                    </a>
                  </TableCell>
                  <TableCell>{o.name}</TableCell>
                  <TableCell>{KIND_LABEL[o.kind] ?? o.kind}</TableCell>
                  <TableCell>
                    <Badge variant={o.status === "ACTIVE" ? "outline" : "destructive"}>{STATUS_LABEL[o.status] ?? o.status}</Badge>
                  </TableCell>
                  <TableCell>{o.requireMfa ? "Sim" : "Não"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </>
  );
}
