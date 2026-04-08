import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/AuthScreen";
import { getSession } from "@/lib/auth/server";

export default async function AuthPage() {
  const session = await getSession();

  if (session) {
    redirect("/");
  }

  return <AuthScreen />;
}
