import { afterAll, beforeAll, expect, test } from "bun:test";
import { type Ctx, setup } from "./helpers";

let c: Ctx;
beforeAll(async () => {
  c = await setup();
});
afterAll(async () => {
  await c.app.close();
});

const fails = async (p: Promise<unknown>, re: RegExp) => {
  try {
    await p;
  } catch (e) {
    expect(String(e)).toMatch(re);
    return;
  }
  throw new Error("expected failure");
};

async function fixture() {
  const { db } = c.services;
  const sfx = Math.random().toString(36).slice(2, 8);
  const org = await db.organization.create({ data: { slug: `o-${sfx}`, name: "O" } });
  const user = await db.user.create({ data: { email: `${sfx}@x.test`, name: "U" } });
  const member = await db.orgMember.create({ data: { orgId: org.id, userId: user.id } });
  const app = await db.application.create({ data: { slug: `a-${sfx}`, name: "A", clientId: `cid-${sfx}`, redirectUris: [] } });
  const app2 = await db.application.create({ data: { slug: `b-${sfx}`, name: "B", clientId: `cid2-${sfx}`, redirectUris: [] } });
  return { db, org, member, app, app2, user };
}

test("AppAccess for an app the org is not entitled to is rejected by the DB", async () => {
  const { db, org, member, app } = await fixture();
  await fails(db.appAccess.create({ data: { orgMemberId: member.id, orgId: org.id, applicationId: app.id } }), /foreign key|Foreign key/i);
  await db.orgApplication.create({ data: { orgId: org.id, applicationId: app.id } });
  await db.appAccess.create({ data: { orgMemberId: member.id, orgId: org.id, applicationId: app.id } }); // now fine
});

test("AppAccess cannot pair a member with another org", async () => {
  const { db, member, app } = await fixture();
  const other = await db.organization.create({ data: { slug: `x-${Math.random().toString(36).slice(2, 8)}`, name: "X" } });
  await db.orgApplication.create({ data: { orgId: other.id, applicationId: app.id } });
  await fails(db.appAccess.create({ data: { orgMemberId: member.id, orgId: other.id, applicationId: app.id } }), /foreign key/i);
});

test("a role can only hold permissions and be granted within its own app", async () => {
  const { db, org, member, app, app2 } = await fixture();
  const role = await db.role.create({ data: { applicationId: app.id, name: "r" } });
  const perm2 = await db.permission.create({ data: { applicationId: app2.id, resource: "users", action: "read" } });
  await fails(db.rolePermission.create({ data: { roleId: role.id, permissionId: perm2.id, applicationId: app.id } }), /foreign key/i);
  await fails(db.rolePermission.create({ data: { roleId: role.id, permissionId: perm2.id, applicationId: app2.id } }), /foreign key/i);
  await db.orgApplication.create({ data: { orgId: org.id, applicationId: app.id } });
  const acc = await db.appAccess.create({ data: { orgMemberId: member.id, orgId: org.id, applicationId: app.id } });
  const role2 = await db.role.create({ data: { applicationId: app2.id, name: "r2" } });
  await fails(db.appAccessRole.create({ data: { appAccessId: acc.id, roleId: role2.id, applicationId: app.id } }), /foreign key/i);
});

test("a group opens only released applications, with their own roles, for people of its own organization", async () => {
  const { db, org, app, member } = await fixture();
  const other = await fixture();
  const g = await db.orgGroup.create({ data: { orgId: org.id, name: "Suporte" } });
  const open = (applicationId: string) => db.orgGroupApp.create({ data: { groupId: g.id, orgId: org.id, applicationId } });
  await fails(open(app.id), /foreign key/i); // not released
  await db.orgApplication.create({ data: { orgId: org.id, applicationId: app.id } });
  await open(app.id);
  const foreign = await db.role.create({ data: { applicationId: other.app.id, name: "boss" } });
  await fails(db.orgGroupRole.create({ data: { groupId: g.id, roleId: foreign.id, applicationId: app.id } }), /foreign key/i);
  const join = (orgMemberId: string) => db.orgGroupMember.create({ data: { groupId: g.id, orgMemberId, orgId: org.id } });
  await fails(join(other.member.id), /foreign key/i);
  await join(member.id);
});

test("Application.slug is immutable (DB trigger)", async () => {
  const { db, app } = await fixture();
  await fails(db.application.update({ where: { id: app.id }, data: { slug: "changed" } }), /immutable/i);
  await db.application.update({ where: { id: app.id }, data: { name: "renamed" } });
});

test("only one active signing key", async () => {
  const { db } = c.services;
  await fails(db.signingKey.create({ data: { kid: "dup", publicJwk: {}, privateJwkEnc: "x" } }), /unique|Unique/i);
});
