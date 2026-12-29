import type { Application } from "../database";
import type { InviteLink } from "../invitations";

export type AppOrg = {
  id: string;
  slug: string;
  name: string;
  external_ref: string | null;
  /** false: the application closed the org for itself */
  active: boolean;
  /** suspended in Aegis: nobody signs in, whatever the application says */
  blocked: boolean;
  created_by_app: boolean;
};
export type AppMember = {
  user_id: string;
  email: string;
  name: string;
  /** opens without a session; null: none */
  picture: string | null;
  roles: string[];
  /** false: the application suspended this person for itself */
  active: boolean;
  /** the account or the membership is suspended in Aegis */
  blocked: boolean;
  /** false: the person has not chosen a password yet */
  activated: boolean;
};
export type Page<T> = { items: T[]; next_cursor: string | null; total: number };
export type PageArgs = { limit: number; cursor?: string; offset?: number; q?: string };

/** `created`: a new account, the caller makes its activation link. `invited`: `link` is null when the invitation was already there. */
export type AddResult =
  | { status: "created"; member: AppMember; memberId: string }
  | { status: "member"; member: AppMember; memberId: string; changed: boolean }
  | { status: "invited"; invitationId: string; email: string; orgName: string; link: InviteLink | null };

/** What an application may do to the organizations it manages and the people in them. Every method stays inside that: anything else is a 404. */
export interface ProvisioningService {
  /** Access and roles are separate: a person may enter with none. An INTEGRATED app has no roles here: what it sends is
   *  ignored, what is stored waits for a switch back, and every answer says none, like its tokens. */
  roles(app: Application): Promise<{ name: string; permissions: string[] }[]>;
  /** The person an application acts for must have access to it: 422 otherwise. */
  assertOnBehalf(app: Application, userId: string): Promise<void>;
  listOrgs(app: Application, page: PageArgs & { external_ref?: string }): Promise<Page<AppOrg>>;
  getOrg(app: Application, orgId: string): Promise<AppOrg>;
  /** The same `external_ref` gives the existing org back (`created: false`). */
  createOrg(app: Application, i: { name: string; slug?: string; external_ref: string }): Promise<{ org: AppOrg; created: boolean }>;
  /** `name`: only an org the application created (403). */
  updateOrg(app: Application, orgId: string, i: { name?: string; active?: boolean }): Promise<AppOrg>;
  listMembers(app: Application, orgId: string, page: PageArgs): Promise<Page<AppMember>>;
  addMember(app: Application, orgId: string, i: { email: string; name: string; roles: string[] }): Promise<AddResult>;
  updateMember(
    app: Application,
    orgId: string,
    userId: string,
    i: { roles?: string[]; active?: boolean },
  ): Promise<{ member: AppMember; memberId: string; added: string[]; removed: string[] }>;
  /** Ends the access to this application; the membership too when nothing else holds it. */
  removeMember(app: Application, orgId: string, userId: string): Promise<{ memberId: string; email: string; leftOrg: boolean }>;
  /** 409 unless the application made the account, nobody activated it and it is only in orgs the application put it in. */
  assertMayActivate(app: Application, orgId: string, userId: string): Promise<{ email: string }>;
}
