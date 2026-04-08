import { NextResponse } from "next/server";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { env } from "@/lib/env";
import { createPdfDocument } from "@/lib/repositories/documents";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const formData = await request.formData();
    const file = formData.get("file");
    const titleInput = formData.get("title");
    const projectIdInput = formData.get("projectId");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing PDF file" }, { status: 400 });
    }

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Only PDF files are allowed" }, { status: 400 });
    }

    const maxBytes = env.maxUploadMb * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File is too large. Maximum is ${env.maxUploadMb}MB` },
        { status: 413 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const title =
      typeof titleInput === "string" && titleInput.trim()
        ? titleInput.trim()
        : file.name.replace(/\.pdf$/i, "");
    const projectId =
      typeof projectIdInput === "string" && projectIdInput.trim().length > 0
        ? projectIdInput.trim()
        : null;

    const document = await createPdfDocument(session.userId, {
      title,
      fileName: file.name,
      mimeType: file.type || "application/pdf",
      fileSize: file.size,
      pdfData: Buffer.from(arrayBuffer),
      projectId,
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to upload PDF";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
