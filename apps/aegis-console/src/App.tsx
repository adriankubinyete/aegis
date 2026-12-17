import type * as React from "react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BackToTop } from "@/components/back-to-top";
import { ConfirmHost } from "@/components/confirm-host";
import { LinkHost } from "@/components/link-host";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { notify, Toaster } from "@/components/ui/sonner";
import { MailContext } from "@/lib/mail";
import { MeChanged } from "@/lib/me";
import { usePermissions } from "@/lib/perms";
import { ApiError, client, unwrap } from "./api";
import { takeSignedIn } from "./flash";
import { AppSidebar } from "./layout/AppSidebar";
import { CommandPalette, useCommandShortcut } from "./layout/CommandPalette";
import { canOpen, crumbs, parseRoute, type Route as R } from "./layout/nav";
import { type OrgOption, TitleBar } from "./layout/TitleBar";
import { setOrgScope, useOrgScope } from "./org-scope";
import AppDetail from "./pages/AppDetail";
import Appearance from "./pages/Appearance";
import Apps from "./pages/Apps";
import Audit from "./pages/Audit";
import Health from "./pages/Health";
import OrgDetail from "./pages/OrgDetail";
import Orgs from "./pages/Orgs";
import Overview from "./pages/Overview";
import Profile from "./pages/Profile";
import Security from "./pages/Security";
import UserDetail from "./pages/UserDetail";
import Users from "./pages/Users";
import { usePath } from "./router";
import { ErrorBanner, ErrorDetailsHost, Loading, NetworkRefused, NotFound, useAct, useLoad } from "./ui";

// staff-only gallery: kept out of the main bundle
const Components = lazy(() => import("./pages/Components"));

/** One page per section; detail pages take the id. */
const PAGES: Record<string, (id: string | undefined, staff: boolean) => React.ReactNode> = {
  overview: (_id, staff) => <Overview staff={staff} />,
  orgs: (id, staff) => (id ? <OrgDetail id={id} /> : <Orgs staff={staff} />),
  apps: (id) => (id ? <AppDetail id={id} /> : <Apps />),
  users: (id, staff) => (id ? <UserDetail id={id} /> : <Users staff={staff} />),
  audit: () => <Audit />,
  health: () => <Health />,
  profile: () => <Profile />,
  security: () => <Security />,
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
  return page(route.id, staff === true);
}

/**
 * Platform staff: the session has no flag for it, so ask a staff-only endpoint. 200 = staff (and the app list
 * feeds the breadcrumb), 403 = not staff. Any other failure leaves it unknown: staff-only pages stay hidden.
 */
async function probeStaff(): Promise<{ staff: boolean; apps: { id: string; name: string }[] }> {
  try {
    return { staff: true, apps: (await unwrap(client.GET("/admin/apps", { params: { query: { limit: 200 } } }))).items };
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return { staff: false, apps: [] };
    throw e;
  }
}

/** nothing to show yet; reading again something already on screen keeps the page */
const firstLoad = (l: { loading: boolean; data?: unknown }) => l.loading && !l.data;

export default function App() {
  const path = usePath();
  const route = parseRoute(path);
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const refusedIp = session.data?.refusedIp;
  const userId = refusedIp ? undefined : session.data?.userId; // refused here: nothing else is asked
  const probe = useLoad(() => (userId ? probeStaff() : Promise.resolve(undefined)), [userId]);
  // the "Ver como" choices: the first 200 orgs (by slug)
  const orgs = useLoad(
    () =>
      userId ? unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })).then((p) => p.items) : Promise.resolve(undefined),
    [userId],
  );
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

  const orgList: OrgOption[] | undefined = orgs.data?.map((o) => ({ id: o.id, name: o.name, iconUpdatedAt: o.iconUpdatedAt }));
  // the org chosen in the top bar filters every table (null = all, the staff view)
  const scope = useOrgScope();
  const perms = usePermissions(scope);
  const scopedOrg = orgList?.find((o) => o.id === scope);
  const viewedOrg = route.section === "orgs" && route.id ? orgList?.find((o) => o.id === route.id) : undefined;
  useEffect(() => {
    if (!orgList || staff === undefined) return;
    // the choice is the person's alone (opening an org's page does not change it); a stale choice (org gone) goes;
    // a member always has one chosen
    if (scope && !orgList.some((o) => o.id === scope)) setOrgScope(null);
    else if (!scope && staff === false && orgList[0]) setOrgScope(orgList[0].id);
  }, [orgList, staff, scope]);
  const app = route.section === "apps" && route.id ? probe.data?.apps.find((a) => a.id === route.id) : undefined;
  const viewedUserId = route.section === "users" && route.id && staff ? route.id : undefined;
  const viewedUser = useLoad(
    () => (viewedUserId ? unwrap(client.GET("/admin/users/{id}", { params: { path: { id: viewedUserId } } })) : Promise.resolve(undefined)),
    [viewedUserId],
  );
  const trail = crumbs(route, { org: viewedOrg?.name, app: app?.name, user: viewedUser.data?.name });

  // staff-only page: wait for the probe before answering "not found"
  // a page some people may open: wait for the probe and the permissions before answering "not found"
  const waiting =
    firstLoad(session) ||
    (!canOpen(route.section, staff, perms.can) && (probe.loading || !perms.loaded || (staff === undefined && !probe.error)));

  if (refusedIp) return <NetworkRefused ip={refusedIp} onSignOut={signOut} busy={out.busy} />;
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
          <ErrorBanner error={out.error} />
          {waiting ? (
            <Loading what="sessão" shape="page" />
          ) : session.error ? (
            <ErrorBanner error={session.error} onRetry={session.reload} />
          ) : (
            <div key={path} data-page className="contents">
              <MeChanged.Provider value={session.reload}>
                <MailContext.Provider value={session.data?.mailEnabled === true}>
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
