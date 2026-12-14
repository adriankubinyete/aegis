import { Button } from "@/components/ui/button";
import { client, unwrap } from "./api";
import AppDetail from "./pages/AppDetail";
import Appearance from "./pages/Appearance";
import Apps from "./pages/Apps";
import Audit from "./pages/Audit";
import Health from "./pages/Health";
import OrgDetail from "./pages/OrgDetail";
import Orgs from "./pages/Orgs";
import Security from "./pages/Security";
import Users from "./pages/Users";
import { useHash } from "./router";
import { ErrorBanner, Loading, useAct, useLoad } from "./ui";

const NAV = [
  ["/orgs", "Organizações"],
  ["/apps", "Aplicativos"],
  ["/users", "Usuários"],
  ["/audit", "Auditoria"],
  ["/health", "Saúde"],
  ["/security", "Segurança"],
  ["/appearance", "Aparência"],
] as const;

function Route({ path }: { path: string }) {
  const [, section, id] = path.split("/");
  if (section === "orgs") return id ? <OrgDetail id={id} /> : <Orgs />;
  if (section === "apps") return id ? <AppDetail id={id} /> : <Apps />;
  if (section === "users") return <Users />;
  if (section === "audit") return <Audit />;
  if (section === "health") return <Health />;
  if (section === "security") return <Security />;
  if (section === "appearance") return <Appearance />;
  return <p>Página não encontrada.</p>;
}

export default function App() {
  const path = useHash();
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const out = useAct();
  const signOut = () =>
    out.run(
      () => unwrap(client.DELETE("/admin/session")),
      () => window.location.assign("/login"),
    );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b p-3 md:w-56 md:border-r md:border-b-0">
        <strong className="px-2">Console Aegis</strong>
        <nav aria-label="Principal" className="flex flex-wrap gap-1 md:flex-col">
          {NAV.map(([href, label]) => (
            <a
              key={href}
              href={`#${href}`}
              aria-current={path.startsWith(href) ? "page" : undefined}
              className="rounded-md px-2 py-1.5 hover:bg-hover hover:text-hover-foreground aria-[current=page]:bg-selected aria-[current=page]:text-selected-foreground aria-[current=page]:font-medium"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="grid gap-2 md:mt-auto">
          <span className="truncate px-2 text-xs text-muted-foreground">{session.data?.email}</span>
          <Button variant="ghost" onClick={signOut} disabled={out.busy}>
            Sair
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        <ErrorBanner error={out.error} />
        {session.loading ? <Loading what="sessão" /> : session.error ? <ErrorBanner error={session.error} /> : <Route path={path} />}
      </main>
    </div>
  );
}
