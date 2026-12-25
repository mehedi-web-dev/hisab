import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  deleteDraftJournalEntry,
  getJournalEntryById,
  updateDraftJournalEntry,
} from "@/modules/accounting/journal-entries";

interface RouteParams {
  params: Promise<{ organizationId: string; entryId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, entryId } = await params;
    const entry = await getJournalEntryById(user.id, organizationId, entryId);
    return NextResponse.json({ entry });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, entryId } = await params;
    const body = await request.json();

    const entry = await updateDraftJournalEntry(
      user.id,
      organizationId,
      entryId,
      body
    );
    return NextResponse.json({ entry });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, entryId } = await params;

    const result = await deleteDraftJournalEntry(
      user.id,
      organizationId,
      entryId
    );
    return NextResponse.json(result);
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
