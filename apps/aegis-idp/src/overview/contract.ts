export type AccessDay = { day: string; count: number; people: number };

/** The numbers of the console's home. A part is null when the person may not read it. */
export type OverviewData = {
  /** null without an org: memberships of every org are not a useful number */
  members: number | null;
  users: number | null;
  /** accounts in no organization; null with an org */
  noOrg: number | null;
  orgs: number | null;
  apps: number | null;
  invites: { pending: number; expired: number } | null;
  /** active people, and how many of them have no second factor */
  factors: { active: number; without: number } | null;
  /** active members with no application */
  noApp: number | null;
  access: { total: number; people: number; days: AccessDay[] } | null;
};

export interface OverviewService {
  /** `orgId`: that org's numbers; null: the whole platform. Each part needs its own Aegis permission there. */
  read(userId: string, orgId: string | null): Promise<OverviewData>;
}
