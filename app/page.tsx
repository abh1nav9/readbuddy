import { redirect } from "next/navigation";

import { ReadBuddyWorkspace } from "@/components/app/ReadBuddyWorkspace";
import { getSession } from "@/lib/auth/server";

export default async function Home() {
  const session = await getSession();

  if (!session) {
    redirect("/auth");
  }

  return <ReadBuddyWorkspace sessionUser={session} />;
}
