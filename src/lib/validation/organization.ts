import { z } from "zod";
import { OrganizationRole } from "@/lib/db/types";

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "validation.slugMin")
  .max(60, "validation.slugMax")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "validation.slugFormat");

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "validation.orgNameMin")
    .max(100, "validation.orgNameMax"),
  slug: slugSchema.optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, "validation.currencyLength")
    .default("BDT"),
  fiscalYearStartMonth: z.number().int().min(1).max(12).default(7),
  timezone: z.string().trim().min(1).max(64).default("Asia/Dhaka"),
  locale: z.enum(["en", "bn"]).default("en"),
});

export const updateOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "validation.orgNameMin")
    .max(100, "validation.orgNameMax")
    .optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, "validation.currencyLength")
    .optional(),
  fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  locale: z.enum(["en", "bn"]).optional(),
});

export const switchOrganizationSchema = z.object({
  organizationId: z.string().uuid("validation.invalidOrganizationId"),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email("validation.emailInvalid").toLowerCase(),
  role: z.enum([
    OrganizationRole.ADMIN,
    OrganizationRole.ACCOUNTANT,
    OrganizationRole.STAFF,
    OrganizationRole.VIEWER,
  ]),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum([
    OrganizationRole.OWNER,
    OrganizationRole.ADMIN,
    OrganizationRole.ACCOUNTANT,
    OrganizationRole.STAFF,
    OrganizationRole.VIEWER,
  ]),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type SwitchOrganizationInput = z.infer<typeof switchOrganizationSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
