import { Types } from "mongoose";

import type { ProjectRecord } from "@/lib/annotation/types";
import { connectToDatabase } from "@/lib/db";
import { ProjectModel } from "@/lib/models/Project";

const assertObjectId = (id: string, label = "id"): void => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ${label}`);
  }
};

const toRecord = (doc: {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}): ProjectRecord => ({
  _id: doc._id.toString(),
  userId: doc.userId.toString(),
  name: doc.name,
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

export const listProjectsForUser = async (userId: string): Promise<ProjectRecord[]> => {
  assertObjectId(userId, "user id");
  await connectToDatabase();

  const projects = await ProjectModel.find({ userId })
    .sort({ name: 1, createdAt: 1 })
    .lean();

  return projects.map((project) =>
    toRecord({
      _id: project._id,
      userId: project.userId,
      name: project.name,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    }),
  );
};

export const createProjectForUser = async (
  userId: string,
  input: { name: string },
): Promise<ProjectRecord> => {
  assertObjectId(userId, "user id");
  await connectToDatabase();

  const project = await ProjectModel.create({
    userId,
    name: input.name.trim(),
  });

  return toRecord({
    _id: project._id,
    userId: project.userId,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  });
};

export const projectOwnedByUser = async (userId: string, projectId: string): Promise<boolean> => {
  assertObjectId(userId, "user id");
  assertObjectId(projectId, "project id");
  await connectToDatabase();
  return Boolean(await ProjectModel.exists({ _id: projectId, userId }));
};
