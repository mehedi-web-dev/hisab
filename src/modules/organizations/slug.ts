import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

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
  db: DbClient,
  name: string,
  preferredSlug?: string
): Promise<string> {
  const candidateBase = preferredSlug
    ? slugifyOrganizationName(preferredSlug)
    : slugifyOrganizationName(name);

  const existing = await db.organization.findUnique({
    where: { slug: candidateBase },
    select: { id: true },
  });

  if (!existing) {
    return candidateBase;
  }

  for (let i = 0; i < 5; i += 1) {
    const suffix = crypto.randomBytes(3).toString("hex");
    const candidate = `${candidateBase}-${suffix}`.slice(0, 60);
    const conflict = await db.organization.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!conflict) {
      return candidate;
    }
  }

  return `${candidateBase}-${Date.now().toString(36)}`.slice(0, 60);
}
