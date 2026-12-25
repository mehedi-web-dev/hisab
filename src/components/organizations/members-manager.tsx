"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface MemberItem {
  id: string;
  role: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
}

export interface InvitationItem {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
}

interface MembersManagerProps {
  organizationId: string;
  organizationName: string;
  canInvite: boolean;
  members: MemberItem[];
  invitations: InvitationItem[];
}

export function MembersManager({
  organizationId,
  organizationName,
  canInvite,
  members,
  invitations,
}: MembersManagerProps) {
  const t = useTranslations("members");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "ACCOUNTANT" | "STAFF" | "VIEWER">(
    "ACCOUNTANT"
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dateFormatter = new Intl.DateTimeFormat(
    locale === "bn" ? "bn-BD" : "en-US",
    { dateStyle: "medium" }
  );

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, role }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? tCommon("errorGeneric"));
        return;
      }

      setEmail("");
      setFeedback(t("invitedSuccess"));
      router.refresh();
    } catch {
      setError(tCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("subtitle", { org: organizationName })}
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("memberListTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {member.user.name ?? member.user.email}
                    </p>
                    <p className="text-xs text-slate-500">{member.user.email}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400">
                      {t("joined")}:{" "}
                      {dateFormatter.format(new Date(member.createdAt))}
                    </span>
                    <Badge variant="secondary">
                      {tRoles(
                        member.role as
                          | "OWNER"
                          | "ADMIN"
                          | "ACCOUNTANT"
                          | "STAFF"
                          | "VIEWER"
                      )}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {canInvite && invitations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("pendingInvitesTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {invitations.map((invite) => (
                  <div
                    key={invite.id}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {invite.email}
                      </p>
                      <p className="text-xs text-slate-500">
                        {tRoles(
                          invite.role as
                            | "OWNER"
                            | "ADMIN"
                            | "ACCOUNTANT"
                            | "STAFF"
                            | "VIEWER"
                        )}
                      </p>
                    </div>
                    <Badge variant="outline">{invite.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {canInvite && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#0f2744]" />
                {t("inviteTitle")}
              </CardTitle>
              <CardDescription>{t("inviteNote")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">{t("emailLabel")}</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-role">{t("roleLabel")}</Label>
                  <select
                    id="invite-role"
                    value={role}
                    onChange={(e) =>
                      setRole(
                        e.target.value as
                          | "ADMIN"
                          | "ACCOUNTANT"
                          | "STAFF"
                          | "VIEWER"
                      )
                    }
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2744]"
                  >
                    <option value="ADMIN">{tRoles("ADMIN")}</option>
                    <option value="ACCOUNTANT">{tRoles("ACCOUNTANT")}</option>
                    <option value="STAFF">{tRoles("STAFF")}</option>
                    <option value="VIEWER">{tRoles("VIEWER")}</option>
                  </select>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {t("inviteButton")}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
