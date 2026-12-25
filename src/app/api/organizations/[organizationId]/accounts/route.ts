import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { AccountType } from "@/lib/db/types";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  createAccount,
  listAccounts,
} from "@/modules/accounting/chart-of-accounts";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get("type");
    const activeOnly = searchParams.get("activeOnly") === "true";

    const type =
      typeParam && typeParam in AccountType
        ? (typeParam as AccountType)
        : undefined;

    const accounts = await listAccounts(user.id, organizationId, {
      type,
      activeOnly,
    });
    return NextResponse.json({ accounts });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const body = await request.json();

    const account = await createAccount(user.id, organizationId, body);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
