import mongoose from "mongoose";

import { assertServerEnv, env } from "@/lib/env";

interface MongooseCache {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = global.mongooseCache ?? {
  connection: null,
  promise: null,
};

global.mongooseCache = cache;

export const connectToDatabase = async (): Promise<typeof mongoose> => {
  if (cache.connection) {
    return cache.connection;
  }

  assertServerEnv();

  if (!cache.promise) {
    cache.promise = mongoose.connect(env.mongodbUri, {
      dbName: process.env.MONGODB_DB,
      maxPoolSize: 10,
    });
  }

  cache.connection = await cache.promise;
  return cache.connection;
};
