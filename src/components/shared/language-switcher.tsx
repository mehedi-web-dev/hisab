"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

interface LanguageSwitcherProps {
  persistToAccount?: boolean;
}

export function LanguageSwitcher({
  persistToAccount = false,
}: LanguageSwitcherProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  function handleChange(nextLocale: AppLocale) {
    if (nextLocale === locale) return;

    startTransition(async () => {
      if (persistToAccount) {
        try {
          await fetch("/api/users/locale", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ locale: nextLocale }),
          });
        } catch {
          // Cookie/URL locale switch still succeeds even if network call fails
        }
      }

      router.replace(pathname, { locale: nextLocale });
    });
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs"
      aria-label={t("language")}
    >
      <Globe className="ml-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleChange("en")}
        className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
          locale === "en"
            ? "bg-[#0f2744] text-white"
            : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        {t("english")}
      </button>
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleChange("bn")}
        className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
          locale === "bn"
            ? "bg-[#0f2744] text-white"
            : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        {t("bangla")}
      </button>
    </div>
  );
}
