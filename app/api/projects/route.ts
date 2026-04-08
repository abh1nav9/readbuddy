import { NextResponse } from "next/server";
import { z } from "zod";

import { UnauthorizedError, requireSession } from "@/lib/auth/server";
import { createProjectForUser, listProjectsForUser } from "@/lib/repositories/projects";

const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const projects = await listProjectsForUser(session.userId);
    return NextResponse.json({ projects });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "Failed to list projects";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const body = await request.json();
    const parsed = createProjectSchema.parse(body);
    const project = await createProjectForUser(session.userId, { name: parsed.name });
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Failed to create project";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
