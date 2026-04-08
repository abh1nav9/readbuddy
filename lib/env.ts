const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  mongodbUri: process.env.MONGODB_URI ?? "",
  authSecret: process.env.AUTH_SECRET ?? "",
  sessionDays: toNumber(process.env.SESSION_MAX_AGE_DAYS, 14),
  maxUploadMb: toNumber(process.env.MAX_UPLOAD_MB, 25),
  maxUrlFetchBytes: toNumber(process.env.MAX_URL_FETCH_BYTES, 2_000_000),
  urlFetchTimeoutMs: toNumber(process.env.URL_FETCH_TIMEOUT_MS, 12_000),
  notesDebounceMs: toNumber(process.env.NEXT_PUBLIC_NOTES_DEBOUNCE_MS, 600),
};

export const assertServerEnv = (): void => {
  if (!env.mongodbUri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }

  if (!env.authSecret || env.authSecret.length < 32) {
    throw new Error("Missing or weak AUTH_SECRET environment variable (min 32 chars)");
  }
};
