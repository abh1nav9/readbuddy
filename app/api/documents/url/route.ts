import { NextResponse } from "next/server";
import { z } from "zod";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { createUrlDocument } from "@/lib/repositories/documents";
import { normalizePublicUrl } from "@/lib/security/url";
import { fetchAndCleanArticle } from "@/lib/web/readability";

const bodySchema = z.object({
  url: z.string().trim().url(),
  title: z.string().trim().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
});

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const body = await request.json();
    const parsed = bodySchema.parse(body);

    const normalizedUrl = normalizePublicUrl(parsed.url).toString();
    const article = await fetchAndCleanArticle(normalizedUrl);
    const title = parsed.title && parsed.title.length > 0 ? parsed.title : article.title;

    const document = await createUrlDocument(session.userId, {
      sourceUrl: normalizedUrl,
      title,
      html: article.contentHtml,
      projectId: parsed.projectId ?? null,
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Failed to import URL";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
