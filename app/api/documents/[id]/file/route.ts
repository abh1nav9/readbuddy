import { NextResponse } from "next/server";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { getPdfBinary } from "@/lib/repositories/documents";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const file = await getPdfBinary(session.userId, id);

    if (!file) {
      return NextResponse.json({ error: "PDF not found" }, { status: 404 });
    }

    const bytes = new Uint8Array(file.pdfData);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "content-type": file.mimeType ?? "application/pdf",
        "content-disposition": `inline; filename="${file.fileName ?? "document.pdf"}"`,
        "cache-control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to fetch PDF";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
