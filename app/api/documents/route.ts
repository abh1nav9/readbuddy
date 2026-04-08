import { NextResponse } from "next/server";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { listDocumentsForUser } from "@/lib/repositories/documents";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const documents = await listDocumentsForUser(session.userId);
    return NextResponse.json({ documents });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to list documents";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
