import crypto from "crypto";
import type { ClientSession } from "mongoose";
import { OrganizationModel } from "@/lib/db/models/organization.model";

export function slugifyOrganizationName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return base.length >= 2 ? base.slice(0, 48) : "org";
}

export async function generateUniqueOrganizationSlug(
  name: string,
  preferredSlug?: string,
  session?: ClientSession
): Promise<string> {
  const candidateBase = preferredSlug
    ? slugifyOrganizationName(preferredSlug)
    : slugifyOrganizationName(name);

  const existing = await OrganizationModel.findOne({ slug: candidateBase })
    .select("_id")
    .session(session ?? null)
    .lean();

  if (!existing) {
    return candidateBase;
  }

  for (let i = 0; i < 5; i += 1) {
    const suffix = crypto.randomBytes(3).toString("hex");
    const candidate = `${candidateBase}-${suffix}`.slice(0, 60);
    const conflict = await OrganizationModel.findOne({ slug: candidate })
      .select("_id")
      .session(session ?? null)
      .lean();
    if (!conflict) {
      return candidate;
    }
  }

  return `${candidateBase}-${Date.now().toString(36)}`.slice(0, 60);
}
