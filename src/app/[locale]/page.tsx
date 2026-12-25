import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";

export default async function LocaleRootPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await auth();

  if (session?.user?.id) {
    redirect(`/${locale}/dashboard`);
  }

  redirect(`/${locale}/login`);
}
