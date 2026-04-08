import { Types } from "mongoose";

import { connectToDatabase } from "@/lib/db";
import { UserModel } from "@/lib/models/User";

export interface UserAccount {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

const toAccount = (doc: {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  createdAt: Date;
}): UserAccount => ({
  id: doc._id.toString(),
  email: doc.email,
  passwordHash: doc.passwordHash,
  createdAt: doc.createdAt.toISOString(),
});

export const findUserByEmail = async (email: string): Promise<UserAccount | null> => {
  await connectToDatabase();

  const user = await UserModel.findOne({ email: email.toLowerCase().trim() }).lean();
  if (!user) {
    return null;
  }

  return toAccount({
    _id: user._id,
    email: user.email,
    passwordHash: user.passwordHash,
    createdAt: user.createdAt,
  });
};

export const createUser = async (input: {
  email: string;
  passwordHash: string;
}): Promise<UserAccount> => {
  await connectToDatabase();

  const user = await UserModel.create({
    email: input.email.toLowerCase().trim(),
    passwordHash: input.passwordHash,
  });

  return toAccount({
    _id: user._id,
    email: user.email,
    passwordHash: user.passwordHash,
    createdAt: user.createdAt,
  });
};
