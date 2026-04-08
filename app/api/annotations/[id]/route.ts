import { NextResponse } from "next/server";
import { z } from "zod";

import type { AnnotationInput } from "@/lib/annotation/types";
import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { deleteAnnotation, updateAnnotation } from "@/lib/repositories/annotations";

const patchSchema = z
  .object({
    anchor: z.object({}).passthrough().optional(),
    content: z.object({}).passthrough().optional(),
    color: z.string().optional(),
    metadata: z.object({}).passthrough().optional(),
  })
  .refine(
    (value) => Boolean(value.anchor || value.content || value.color || value.metadata),
    "At least one field is required",
  );

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const annotation = await updateAnnotation(
      session.userId,
      id,
      parsed as Partial<Pick<AnnotationInput, "anchor" | "content" | "color" | "metadata">>,
    );

    if (!annotation) {
      return NextResponse.json({ error: "Annotation not found" }, { status: 404 });
    }

    return NextResponse.json({ annotation });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid patch" }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Failed to update annotation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const removed = await deleteAnnotation(session.userId, id);

    if (!removed) {
      return NextResponse.json({ error: "Annotation not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to delete annotation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
