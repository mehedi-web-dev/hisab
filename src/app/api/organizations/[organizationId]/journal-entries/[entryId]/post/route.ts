import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { postJournalEntry } from "@/modules/accounting/journal-entries";

interface RouteParams {
  params: Promise<{ organizationId: string; entryId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, entryId } = await params;

    const entry = await postJournalEntry(user.id, organizationId, entryId);
    return NextResponse.json({ entry });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
