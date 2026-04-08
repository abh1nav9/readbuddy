"use client";

import { FormEvent, useState } from "react";

interface AuthScreenProps {
  initialMode?: "login" | "register";
}

const apiJson = async <T,>(response: Response): Promise<T> => {
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed");
  }
  return payload;
};

export function AuthScreen({ initialMode = "login" }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      await apiJson(response);
      window.location.href = "/";
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_15%_10%,#ffdba988,transparent_38%),radial-gradient(circle_at_90%_90%,#92b8ff55,transparent_30%),linear-gradient(180deg,#f8f7f1,#efe9de)] px-4 text-neutral-900 dark:bg-[radial-gradient(circle_at_15%_10%,#6f4e2f66,transparent_38%),radial-gradient(circle_at_90%_90%,#35558e55,transparent_35%),linear-gradient(180deg,#141824,#0f1117)] dark:text-neutral-100">
      <section className="w-full max-w-md rounded-2xl border border-neutral-300/70 bg-white/92 p-6 shadow-xl backdrop-blur-sm dark:border-neutral-700 dark:bg-neutral-900/88">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">ReadBuddy</h1>
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500 dark:text-neutral-400">Auth</p>
        </div>

        <div className="mb-4 grid grid-cols-2 rounded-lg border border-neutral-300 bg-neutral-100 p-1 text-xs dark:border-neutral-700 dark:bg-neutral-800">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-md px-2 py-2 font-semibold transition ${
              mode === "login"
                ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-md px-2 py-2 font-semibold transition ${
              mode === "register"
                ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-amber-500 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </label>

          <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300">
            Password
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-amber-500 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </label>

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-neutral-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-200 dark:text-neutral-900 dark:hover:bg-white"
          >
            {submitting ? "Please wait…" : mode === "login" ? "Login" : "Create Account"}
          </button>
        </form>
      </section>
    </main>
  );
}
