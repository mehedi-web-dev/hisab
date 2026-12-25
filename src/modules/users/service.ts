import { prisma } from "@/lib/db/prisma";
import { NotFoundError } from "@/lib/security/errors";

export async function getSafeUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      isSuperAdmin: true,
      preferredLocale: true,
      activeOrganizationId: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return user;
}

export async function updateUserPreferredLocale(
  userId: string,
  locale: "en" | "bn"
) {
  return prisma.user.update({
    where: { id: userId },
    data: { preferredLocale: locale },
    select: {
      id: true,
      preferredLocale: true,
    },
  });
}
