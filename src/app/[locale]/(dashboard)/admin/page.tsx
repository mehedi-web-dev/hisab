import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireSuperAdmin } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { OrganizationModel } from "@/lib/db/models/organization.model";
import { SubscriptionPlanModel } from "@/lib/db/models/subscription.model";
import { UserModel } from "@/lib/db/models/user.model";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function PlatformAdminPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  try {
    await requireSuperAdmin();
  } catch {
    redirect(`/${locale}/dashboard`);
  }

  const t = await getTranslations("admin");
  await connectToDatabase();
  const [userCount, orgCount, planCount] = await Promise.all([
    UserModel.countDocuments(),
    OrganizationModel.countDocuments(),
    SubscriptionPlanModel.countDocuments(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-medium uppercase text-slate-500">
              {t("totalUsers")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-[#0f2744]">{userCount}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-medium uppercase text-slate-500">
              {t("totalOrgs")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-[#0f2744]">{orgCount}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-medium uppercase text-slate-500">
              {t("totalPlans")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-[#0f2744]">{planCount}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
