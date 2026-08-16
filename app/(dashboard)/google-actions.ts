"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { disconnectGoogleAccount } from "@/lib/googleCalendar";

export async function disconnectGoogleCalendar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await disconnectGoogleAccount(supabase, user.id);
  revalidatePath("/");
}
