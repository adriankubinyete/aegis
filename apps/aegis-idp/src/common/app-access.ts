// Who may use an application in an organization: someone given it directly, or through an access group. One place for the
// condition, so no list, count or rule forgets the groups.

/** a membership with access to `applicationId` (any application without it) */
export const opensApp = (applicationId?: string) => {
  const some = applicationId ? { applicationId } : {};
  return { OR: [{ access: { some } }, { groups: { some: { group: { apps: { some } } } } }] };
};
