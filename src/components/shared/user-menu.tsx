"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { LogOut, User } from "lucide-react";

interface UserMenuProps {
  name: string | null;
  email: string;
  role: string;
}

export function UserMenu({ name, email, role }: UserMenuProps) {
  const tNav = useTranslations("nav");
  const tRoles = useTranslations("roles");
  const locale = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
        aria-expanded={open}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f2744] text-xs font-semibold text-white">
          {(name?.[0] ?? email[0] ?? "U").toUpperCase()}
        </span>
        <span className="hidden max-w-[120px] truncate font-medium sm:inline">
          {name ?? email}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="border-b border-slate-100 px-2.5 py-2">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-slate-400" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {name ?? email}
                </p>
                <p className="truncate text-xs text-slate-500">{email}</p>
              </div>
            </div>
            <p className="mt-1.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {tRoles(role as "OWNER" | "ADMIN" | "ACCOUNTANT" | "STAFF" | "VIEWER")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: `/${locale}/login` })}
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>{tNav("signOut")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
