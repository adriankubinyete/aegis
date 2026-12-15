import { useState } from "react";
import { ChipInput } from "@/components/chip-input";
import { Badge } from "@/components/ui/badge";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { isRedirectUri, redirectUriProblem } from "@/lib/chips";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import {
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  Loading,
  PageTitle,
  Secret,
  SwitchRow,
  TextField,
  URI_LIST_ITEMS,
  URI_MAX,
  useLoad,
} from "../ui";

export default function Apps() {
  const apps = useLoad(() => unwrap(client.GET("/admin/apps")), []);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [confidential, setConfidential] = useState(false);
  const [redirects, setRedirects] = useState<string[]>([]);
  const [logout, setLogout] = useState<string[]>([]);
  const [mfa, setMfa] = useState(false);
  const [secret, setSecret] = useState<string>();
  const paged = usePaged(apps.data);

  return (
    <>
      <div className="flex items-center justify-between">
        <PageTitle>Aplicativos</PageTitle>
        <FormDialog
          trigger="Novo aplicativo"
          title="Criar aplicativo"
          submitLabel="Criar"
          submit={async () => {
            const a = await unwrap(
              client.POST("/admin/apps", {
                body: { slug, name, confidential, redirectUris: redirects, postLogoutRedirectUris: logout, requireMfa: mfa },
              }),
            );
            setSecret(a.clientSecret ?? undefined);
          }}
          onDone={() => (setSlug(""), setName(""), setRedirects([]), setLogout([]), apps.reload())}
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
          <Field
            label="URIs de redirecionamento"
            name="redirectUris"
            help="Para onde o Aegis devolve a pessoa depois do login. Tem que ser idêntica à que o app envia, com http:// ou https://. Enter ou vírgula adiciona; dá para colar várias."
          >
            {(id, s) => (
              <ChipInput
                id={id}
                maxLength={URI_MAX}
                value={redirects}
                onChange={(v) => {
                  s.onEdit();
                  setRedirects(v);
                }}
                max={URI_LIST_ITEMS}
                validate={isRedirectUri}
                problem={redirectUriProblem}
                invalid={s.invalid}
                describedBy={s.describedBy}
                noun="URIs"
                placeholder="https://app.exemplo.com.br/callback"
              />
            )}
          </Field>
          <Field
            label="URIs pós-logout"
            name="postLogoutRedirectUris"
            help="Para onde o Aegis pode mandar a pessoa depois de sair. Mesmas regras das URIs de redirecionamento."
          >
            {(id, s) => (
              <ChipInput
                id={id}
                maxLength={URI_MAX}
                value={logout}
                onChange={(v) => {
                  s.onEdit();
                  setLogout(v);
                }}
                max={URI_LIST_ITEMS}
                validate={isRedirectUri}
                problem={redirectUriProblem}
                invalid={s.invalid}
                describedBy={s.describedBy}
                noun="URIs"
                placeholder="opcional"
              />
            )}
          </Field>
          <SwitchRow
            label="Cliente confidencial"
            help="Para apps com servidor, que guardam um secret com segurança. Desmarque para apps no navegador ou no celular (cliente público, só PKCE)."
            checked={confidential}
            onChange={setConfidential}
          />
          <SwitchRow
            label="Exigir segundo fator"
            help="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
            checked={mfa}
            onChange={setMfa}
          />
        </FormDialog>
      </div>
      {secret && <Secret label="Client secret." value={secret} onDismiss={() => setSecret(undefined)} />}
      <ErrorBanner error={apps.error} />
      {apps.loading ? (
        <Loading what="aplicativos" />
      ) : apps.data?.length === 0 ? (
        <Empty>Nenhum aplicativo.</Empty>
      ) : (
        <>
          <TableToolbar pager={<Pager paged={paged} noun="aplicativos" />} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Slug</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>
                  Client ID <HelpTip small text="O identificador público que o app usa no OIDC (client_id)." label="Ajuda: Client ID" />
                </TableHead>
                <TableHead>
                  Tipo{" "}
                  <HelpTip
                    small
                    text="Para apps com servidor, que guardam um secret com segurança. Desmarque para apps no navegador ou no celular (cliente público, só PKCE)."
                    label="Ajuda: Tipo"
                  />
                </TableHead>
                <TableHead>
                  Exigir segundo fator{" "}
                  <HelpTip
                    small
                    text="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
                    label="Ajuda: Exigir segundo fator"
                  />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <a className="text-link underline" href={href("apps", a.id)}>
                      {a.slug}
                    </a>
                  </TableCell>
                  <TableCell>{a.name}</TableCell>
                  <TableCell className="font-mono text-xs">{a.clientId}</TableCell>
                  <TableCell>
                    <Badge>{a.confidential ? "confidencial" : "público"}</Badge>
                  </TableCell>
                  <TableCell>{a.requireMfa ? "sim" : "não"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </>
  );
}
