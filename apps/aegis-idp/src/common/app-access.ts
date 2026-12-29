// Who may use an application in an organization: someone given it directly, through an access group, or any member when the
// org opened it to everyone. One place for the condition, so no list, count or rule forgets a way in.
import type { Db } from "../database";

type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

/** a membership given access to `applicationId` by name: directly or by a group */
const chosenFor = (some: { applicationId?: string }) => [{ access: { some } }, { groups: { some: { group: { apps: { some } } } } }];

/** a membership with access to `applicationId` (any application without it) */
export const opensApp = (applicationId?: string) => {
  const some = applicationId ? { applicationId } : {};
  return { OR: [...chosenFor(some), { org: { apps: { some: { ...some, everyone: true } } } }] };
};

/**
 * Ends "every member enters" for the application, in one org or in all of them, and puts nobody out: whoever came in only
 * that way gets the access directly. People of a group stay with the group's, so it still ends when they leave the group.
 */
export async function closeEveryone(tx: Tx, applicationId: string, orgId?: string) {
  const links = await tx.orgApplication.findMany({
    where: { applicationId, everyone: true, ...(orgId ? { orgId } : {}) },
    select: { orgId: true },
  });
  if (!links.length) return;
  const orgIds = links.map((l) => l.orgId);
  // the flag first: the row lock makes a second call wait and find nothing to do
  await tx.orgApplication.updateMany({ where: { applicationId, orgId: { in: orgIds } }, data: { everyone: false } });
  const members = await tx.orgMember.findMany({
    where: { orgId: { in: orgIds }, NOT: { OR: chosenFor({ applicationId }) } },
    select: { id: true, orgId: true },
  });
  await tx.appAccess.createMany({
    data: members.map((m) => ({ orgMemberId: m.id, orgId: m.orgId, applicationId })),
    skipDuplicates: true,
  });
}
