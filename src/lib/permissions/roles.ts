import { OrganizationRole } from "@prisma/client";

export type Permission =
  | "organization:read"
  | "organization:update"
  | "organization:delete"
  | "members:read"
  | "members:invite"
  | "members:update_role"
  | "members:remove"
  | "subscription:read"
  | "subscription:manage"
  | "audit_logs:read"
  | "accounting:read"
  | "accounting:write"
  | "accounting:approve";

const ROLE_HIERARCHY: Record<OrganizationRole, number> = {
  OWNER: 5,
  ADMIN: 4,
  ACCOUNTANT: 3,
  STAFF: 2,
  VIEWER: 1,
};

const ROLE_PERMISSIONS: Record<OrganizationRole, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>([
    "organization:read",
    "organization:update",
    "organization:delete",
    "members:read",
    "members:invite",
    "members:update_role",
    "members:remove",
    "subscription:read",
    "subscription:manage",
    "audit_logs:read",
    "accounting:read",
    "accounting:write",
    "accounting:approve",
  ]),
  ADMIN: new Set<Permission>([
    "organization:read",
    "organization:update",
    "members:read",
    "members:invite",
    "members:update_role",
    "members:remove",
    "subscription:read",
    "audit_logs:read",
    "accounting:read",
    "accounting:write",
    "accounting:approve",
  ]),
  ACCOUNTANT: new Set<Permission>([
    "organization:read",
    "members:read",
    "subscription:read",
    "accounting:read",
    "accounting:write",
    "accounting:approve",
  ]),
  STAFF: new Set<Permission>([
    "organization:read",
    "members:read",
    "accounting:read",
    "accounting:write",
  ]),
  VIEWER: new Set<Permission>([
    "organization:read",
    "members:read",
    "accounting:read",
  ]),
};

/**
 * Checks whether an organization role grants a specific permission.
 */
export function hasPermission(
  role: OrganizationRole,
  permission: Permission
): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

/**
 * Checks whether `role` meets or exceeds `minimumRole` in hierarchy.
 */
export function isRoleAtLeast(
  role: OrganizationRole,
  minimumRole: OrganizationRole
): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[minimumRole];
}

/**
 * Platform-level Super Admin check (strictly separate from organization roles).
 */
export function isPlatformSuperAdmin(user: {
  isSuperAdmin?: boolean | null;
}): boolean {
  return user.isSuperAdmin === true;
}
