import { NextResponse } from "next/server";
import { z } from "zod";

import type { AnnotationInput } from "@/lib/annotation/types";
import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { createAnnotation, listAnnotationsForDocument } from "@/lib/repositories/annotations";

const createSchema = z.object({
  type: z.enum(["highlight", "drawing", "note"]),
  color: z.string().optional(),
  anchor: z.object({}).passthrough(),
  content: z.object({}).passthrough().default({}),
  metadata: z.object({}).passthrough().optional(),
});

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const annotations = await listAnnotationsForDocument(session.userId, id);
    return NextResponse.json({ annotations });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to fetch annotations";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const annotation = await createAnnotation(session.userId, id, parsed as unknown as AnnotationInput);
    return NextResponse.json({ annotation }, { status: 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid annotation" }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Failed to create annotation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
