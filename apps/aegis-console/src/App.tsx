import { Loader2Icon } from "lucide-react";
import type * as React from "react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BackToTop } from "@/components/back-to-top";
import { ConfirmHost } from "@/components/confirm-host";
import { LinkHost } from "@/components/link-host";
import { accountColumn } from "@/components/settings";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { notify, Toaster } from "@/components/ui/sonner";
import { MailContext } from "@/lib/mail";
import { MeChanged } from "@/lib/me";
import { usePermissions } from "@/lib/perms";
import { cn } from "@/lib/utils";
import { client, unwrap } from "./api";
import { authUrl } from "./config";
import { takeSignedIn } from "./flash";
import { AppSidebar } from "./layout/AppSidebar";
import { CommandPalette, useCommandShortcut } from "./layout/CommandPalette";
import { canOpen, crumbs, parseRoute, type Route as R } from "./layout/nav";
import { type OrgOption, TitleBar } from "./layout/TitleBar";
import { setOrgScope, useOrgScope } from "./org-scope";
import Aegis from "./pages/Aegis";
import AppDetail from "./pages/AppDetail";
import Appearance from "./pages/Appearance";
import Apps from "./pages/Apps";
import Audit from "./pages/Audit";
import Health from "./pages/Health";
import Logs from "./pages/Logs";
import OrgDetail from "./pages/OrgDetail";
import Orgs from "./pages/Orgs";
import Overview from "./pages/Overview";
import Profile from "./pages/Profile";
import UserDetail from "./pages/UserDetail";
import Users from "./pages/Users";
import { usePath } from "./router";
import { ActionError, ErrorDetailsHost, Loading, NetworkRefused, NotFound, PageError, useAct, useLoad } from "./ui";

// gallery for who works on Aegis: kept out of the main bundle
const Components = lazy(() => import("./pages/Components"));

/** sections shown in the centered column (components/settings.tsx) */
const CENTERED = new Set(["orgs", "users", "apps", "audit", "aegis"]);
const pageClass = (section: string) => (CENTERED.has(section) ? cn(accountColumn, "block") : "contents");

/** One page per section; detail pages take the id. */
const PAGES: Record<string, (id: string | undefined) => React.ReactNode> = {
  overview: () => <Overview />,
  orgs: (id) => (id ? <OrgDetail id={id} /> : <Orgs />),
  apps: (id) => (id ? <AppDetail id={id} /> : <Apps />),
  users: (id) => (id ? <UserDetail id={id} /> : <Users />),
  audit: () => <Audit />,
  logs: () => <Logs />,
  aegis: () => <Aegis />,
  health: () => <Health />,
  profile: () => <Profile />,
  // the old address (bookmarks, and the sign-in pages until they are deployed): its content is on the profile now
  security: () => <Profile />,
  appearance: () => <Appearance />,
  componentes: () => (
    <Suspense fallback={<Loading what="componentes" shape="page" />}>
      <Components />
    </Suspense>
  ),
};

function Route({ route, staff, can }: { route: R; staff: boolean | undefined; can: (p: string) => boolean }) {
  const page = PAGES[route.section];
  if (!page || !canOpen(route.section, staff, can)) return <NotFound />;
  return page(route.id);
}

/** Nobody is known to be signed in yet: nothing of the console shows. */
function Opening({ session }: { session: { error: unknown; reload: () => void } }) {
  return (
    <main className="grid min-h-svh place-items-center p-4">
      {session.error ? (
        <PageError error={session.error} onRetry={session.reload} />
      ) : (
        <div role="status" className="animate-enter-late">
          <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
          <span className="sr-only">Carregando…</span>
        </div>
      )}
      <Toaster />
      <ErrorDetailsHost />
    </main>
  );
}

export default function App() {
  const path = usePath();
  const route = parseRoute(path);
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const refusedIp = session.data?.refusedIp;
  const userId = refusedIp ? undefined : session.data?.userId; // refused here: nothing else is asked
  // access to Aegis = holding any permission outside a company; a group may give only part of them
  const inAegis = usePermissions(null, !!userId);
  const appNames = useLoad(
    () =>
      userId && inAegis.can("catalog:read")
        ? unwrap(client.GET("/admin/apps", { params: { query: { limit: 200 } } })).then((p) => p.items)
        : Promise.resolve(undefined),
    [userId, inAegis.can("catalog:read")],
  );
  // the "Ver como" choices: the first 200 orgs (by slug)
  const orgs = useLoad(
    () =>
      userId ? unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })).then((p) => p.items) : Promise.resolve(undefined),
    [userId],
  );
  const staff = inAegis.any;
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
        () => window.location.assign(authUrl("/login?reason=out")),
      ),
    [out.run],
  );
  const [palette, setPalette] = useState(false);
  useCommandShortcut(useCallback(() => setPalette(true), []));

  const orgList: OrgOption[] | undefined = orgs.data?.map((o) => ({ id: o.id, name: o.name, iconUpdatedAt: o.iconUpdatedAt }));
  // the org chosen in the top bar filters every table (null = all, for who has access to Aegis)
  const scope = useOrgScope();
  const perms = usePermissions(scope, !!userId);
  const scopedOrg = orgList?.find((o) => o.id === scope);
  const viewedOrg = route.section === "orgs" && route.id ? orgList?.find((o) => o.id === route.id) : undefined;
  useEffect(() => {
    if (!orgList || staff === undefined) return;
    // the choice is the person's alone (opening an org's page does not change it); a stale choice (org gone) goes;
    // a member always has one chosen
    if (scope && !orgList.some((o) => o.id === scope)) setOrgScope(null);
    else if (!scope && staff === false && orgList[0]) setOrgScope(orgList[0].id);
  }, [orgList, staff, scope]);
  const app = route.section === "apps" && route.id ? appNames.data?.find((a) => a.id === route.id) : undefined;
  const viewedUserId = route.section === "users" && route.id && inAegis.can("users:read") ? route.id : undefined;
  const viewedUser = useLoad(
    () => (viewedUserId ? unwrap(client.GET("/admin/users/{id}", { params: { path: { id: viewedUserId } } })) : Promise.resolve(undefined)),
    [viewedUserId],
  );
  const trail = crumbs(route, { org: viewedOrg?.name, app: app?.name, user: viewedUser.data?.name });

  // a page some people may open: wait for the permissions before answering "not found"
  const waiting = !canOpen(route.section, staff, perms.can) && (!inAegis.loaded || !perms.loaded);

  if (refusedIp)
    return (
      <NetworkRefused
        ip={refusedIp}
        onRetry={session.reload}
        checking={session.loading}
        onSignOut={signOut}
        signingOut={out.busy}
        error={session.error ?? out.error}
      />
    );
  if (!session.data) return <Opening session={session} />;
  return (
    <SidebarProvider>
      <AppSidebar
        can={perms.can}
        section={route.section}
        staff={staff}
        user={session.data}
        onSearch={() => setPalette(true)}
        onSignOut={signOut}
        signingOut={out.busy}
      />
      <SidebarInset className="min-w-0">
        <TitleBar orgs={orgList} currentOrg={scopedOrg} staff={staff === true} trail={trail} />
        <div className="w-full px-4 pt-6 pb-20 md:px-7">
          <ActionError error={out.error} />
          {waiting ? (
            <Loading what="sessão" shape="page" />
          ) : session.error ? (
            <PageError error={session.error} onRetry={session.reload} />
          ) : (
            // a trial: these lists in the same centered column as the account pages
            <div key={path} data-page className={pageClass(route.section)}>
              <MeChanged.Provider value={session.reload}>
                <MailContext.Provider value={session.data.mailEnabled === true}>
                  <Route route={route} staff={staff} can={perms.can} />
                </MailContext.Provider>
              </MeChanged.Provider>
            </div>
          )}
        </div>
      </SidebarInset>
      <CommandPalette open={palette} onOpenChange={setPalette} staff={staff} can={perms.can} orgs={orgList} onSignOut={signOut} />
      <Toaster />
      <ConfirmHost />
      <LinkHost />
      <BackToTop />
      <ErrorDetailsHost />
    </SidebarProvider>
  );
}
