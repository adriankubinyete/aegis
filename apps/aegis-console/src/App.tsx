import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { notify, Toaster } from "@/components/ui/sonner";
import { ApiError, client, unwrap } from "./api";
import { takeSignedIn } from "./flash";
import { AppSidebar } from "./layout/AppSidebar";
import { CommandPalette, useCommandShortcut } from "./layout/CommandPalette";
import { canOpen, crumbs, parseRoute, type Route as R } from "./layout/nav";
import { type OrgOption, TitleBar } from "./layout/TitleBar";
import AppDetail from "./pages/AppDetail";
import Appearance from "./pages/Appearance";
import Apps from "./pages/Apps";
import Audit from "./pages/Audit";
import Health from "./pages/Health";
import OrgDetail from "./pages/OrgDetail";
import Orgs from "./pages/Orgs";
import Security from "./pages/Security";
import Users from "./pages/Users";
import { usePath } from "./router";
import { ErrorBanner, ErrorDetailsHost, Loading, useAct, useLoad } from "./ui";

// staff-only gallery: kept out of the main bundle
const Components = lazy(() => import("./pages/Components"));

function Route({ route, staff }: { route: R; staff: boolean | undefined }) {
  const { section, id } = route;
  if (!canOpen(section, staff)) return <p>Página não encontrada.</p>;
  if (section === "orgs") return id ? <OrgDetail id={id} /> : <Orgs />;
  if (section === "apps") return id ? <AppDetail id={id} /> : <Apps />;
  if (section === "users") return <Users />;
  if (section === "audit") return <Audit />;
  if (section === "health") return <Health />;
  if (section === "security") return <Security />;
  if (section === "appearance") return <Appearance />;
  if (section === "componentes")
    return (
      <Suspense fallback={<Loading what="componentes" />}>
        <Components />
      </Suspense>
    );
  return <p>Página não encontrada.</p>;
}

/**
 * Platform staff: the session has no flag for it, so ask a staff-only endpoint. 200 = staff (and the app list
 * feeds the breadcrumb), 403 = not staff. Any other failure leaves it unknown: staff-only pages stay hidden.
 */
async function probeStaff(): Promise<{ staff: boolean; apps: { id: string; name: string }[] }> {
  try {
    return { staff: true, apps: await unwrap(client.GET("/admin/apps")) };
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return { staff: false, apps: [] };
    throw e;
  }
}

export default function App() {
  const path = usePath();
  const route = parseRoute(path);
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const userId = session.data?.userId;
  const probe = useLoad(() => (userId ? probeStaff() : Promise.resolve(undefined)), [userId]);
  const orgs = useLoad(() => (userId ? unwrap(client.GET("/admin/orgs")) : Promise.resolve(undefined)), [userId]);
  const staff = probe.data?.staff;
  // just signed in on the IdP pages: greet once (the note is read and removed)
  useEffect(() => {
    if (!userId) return;
    const m = takeSignedIn();
    if (m) notify("success", m.title, m.description ? { description: m.description } : {});
  }, [userId]);

  const out = useAct();
  const signOut = useCallback(
    () =>
      out.run(
        () => unwrap(client.DELETE("/admin/session")),
        () => window.location.assign("/login"),
      ),
    [out.run],
  );
  const [palette, setPalette] = useState(false);
  useCommandShortcut(useCallback(() => setPalette(true), []));

  const orgList: OrgOption[] | undefined = orgs.data?.map((o) => ({ id: o.id, name: o.name }));
  const currentOrg = route.section === "orgs" && route.id ? orgList?.find((o) => o.id === route.id) : undefined;
  const app = route.section === "apps" && route.id ? probe.data?.apps.find((a) => a.id === route.id) : undefined;
  const trail = crumbs(route, { org: currentOrg?.name, app: app?.name });

  // staff-only page: wait for the probe before answering "not found"
  const waiting = session.loading || (!canOpen(route.section, staff) && (probe.loading || (staff === undefined && !probe.error)));

  return (
    <SidebarProvider>
      <AppSidebar
        section={route.section}
        staff={staff}
        user={session.data}
        onSearch={() => setPalette(true)}
        onSignOut={signOut}
        signingOut={out.busy}
      />
      <SidebarInset className="min-w-0">
        <TitleBar orgs={orgList} currentOrg={currentOrg} canCreateOrg={staff === true} trail={trail} />
        <div className="w-full px-4 pt-6 pb-20 md:px-7">
          <ErrorBanner error={out.error} />
          {waiting ? (
            <Loading what="sessão" />
          ) : session.error ? (
            <ErrorBanner error={session.error} onRetry={session.reload} />
          ) : (
            <Route route={route} staff={staff} />
          )}
        </div>
      </SidebarInset>
      <CommandPalette open={palette} onOpenChange={setPalette} staff={staff} orgs={orgList} onSignOut={signOut} />
      <Toaster />
      <ErrorDetailsHost />
    </SidebarProvider>
  );
}
