"use client";

import { useState } from "react";
import { Building2, Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export interface SwitcherOrganization {
  id: string;
  name: string;
  slug: string;
  role: string;
}

interface OrganizationSwitcherProps {
  organizations: SwitcherOrganization[];
  activeOrganizationId: string;
}

export function OrganizationSwitcher({
  organizations,
  activeOrganizationId,
}: OrganizationSwitcherProps) {
  const router = useRouter();
  const t = useTranslations("roles");
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const activeOrg =
    organizations.find((o) => o.id === activeOrganizationId) ??
    organizations[0];

  async function handleSelect(organizationId: string) {
    if (organizationId === activeOrganizationId || switching) {
      setOpen(false);
      return;
    }

    setSwitching(true);
    try {
      const res = await fetch("/api/organizations/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={switching}
        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-2xs hover:bg-slate-50 cursor-pointer"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <Building2 className="h-4 w-4 text-[#0f2744]" />
        <span className="max-w-[160px] truncate">{activeOrg?.name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div
          className="absolute left-0 z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
          role="listbox"
        >
          {organizations.map((org) => {
            const isSelected = org.id === activeOrganizationId;
            return (
              <button
                key={org.id}
                type="button"
                onClick={() => handleSelect(org.id)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-slate-100 font-medium text-[#0f2744]"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
                role="option"
                aria-selected={isSelected}
              >
                <div className="min-w-0">
                  <p className="truncate">{org.name}</p>
                  <p className="text-xs text-slate-400">
                    {t(org.role as "OWNER" | "ADMIN" | "ACCOUNTANT" | "STAFF" | "VIEWER")}
                  </p>
                </div>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-[#0f2744]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
