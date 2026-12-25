import { connectToDatabase } from "@/lib/db/mongodb";
import { UserModel } from "@/lib/db/models/user.model";
import { NotFoundError } from "@/lib/security/errors";

export async function getSafeUserProfile(userId: string) {
  await connectToDatabase();

  const user = await UserModel.findById(userId)
    .select(
      "_id name email image isSuperAdmin preferredLocale activeOrganizationId createdAt"
    )
    .lean();

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    image: user.image,
    isSuperAdmin: user.isSuperAdmin,
    preferredLocale: user.preferredLocale,
    activeOrganizationId: user.activeOrganizationId,
    createdAt: user.createdAt,
  };
}

export async function updateUserPreferredLocale(
  userId: string,
  locale: "en" | "bn"
) {
  await connectToDatabase();

  const updated = await UserModel.findByIdAndUpdate(
    userId,
    { $set: { preferredLocale: locale } },
    { new: true }
  )
    .select("_id preferredLocale")
    .lean();

  return {
    id: updated?._id ?? userId,
    preferredLocale: updated?.preferredLocale ?? locale,
  };
}
