import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { JournalEntryStatus } from "@/lib/db/types";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  createDraftJournalEntry,
  listJournalEntries,
} from "@/modules/accounting/journal-entries";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const fromParam = searchParams.get("fromDate");
    const toParam = searchParams.get("toDate");

    const status =
      statusParam && statusParam in JournalEntryStatus
        ? (statusParam as JournalEntryStatus)
        : undefined;

    const entries = await listJournalEntries(user.id, organizationId, {
      status,
      fromDate: fromParam ? new Date(fromParam) : undefined,
      toDate: toParam ? new Date(toParam) : undefined,
    });

    return NextResponse.json({ entries });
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

    const entry = await createDraftJournalEntry(user.id, organizationId, body);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
