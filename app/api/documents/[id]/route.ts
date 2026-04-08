import { NextResponse } from "next/server";
import { z } from "zod";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { deleteDocumentById, getDocumentById, updateDocumentProject } from "@/lib/repositories/documents";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const patchBodySchema = z.object({
  projectId: z.string().trim().min(1).nullable(),
});

export async function GET(_: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const document = await getDocumentById(session.userId, id, { touch: true });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({ document });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to load document";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const removed = await deleteDocumentById(session.userId, id);

    if (!removed) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to delete document";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchBodySchema.parse(body);

    const document = await updateDocumentProject(session.userId, id, parsed.projectId);
    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({ document });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Failed to update document";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
