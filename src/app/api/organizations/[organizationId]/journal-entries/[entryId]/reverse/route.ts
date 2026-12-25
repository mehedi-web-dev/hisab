import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { reverseJournalEntry } from "@/modules/accounting/journal-entries";

interface RouteParams {
  params: Promise<{ organizationId: string; entryId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, entryId } = await params;
    const body = await request.json();

    const result = await reverseJournalEntry(
      user.id,
      organizationId,
      entryId,
      body
    );
    return NextResponse.json({ reversal: result }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
