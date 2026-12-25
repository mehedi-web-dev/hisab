import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import {
  listOrganizationInvitations,
  listOrganizationMembers,
} from "@/modules/memberships/service";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { MembersManager } from "@/components/organizations/members-manager";

export default async function MembersPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canInvite = hasPermission(context.role, "members:invite");

  const [members, invitations] = await Promise.all([
    listOrganizationMembers(user.id, context.organization.id),
    canInvite
      ? listOrganizationInvitations(user.id, context.organization.id)
      : Promise.resolve([]),
  ]);

  return (
    <MembersManager
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      canInvite={canInvite}
      members={members.map((m) => ({
        id: m.id,
        role: m.role,
        createdAt: m.createdAt.toISOString(),
        user: m.user,
      }))}
      invitations={invitations.map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role,
        status: inv.status,
        expiresAt: inv.expiresAt.toISOString(),
      }))}
    />
  );
}
