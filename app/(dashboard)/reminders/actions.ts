"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createReminder(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const contactId = String(formData.get("contactId") ?? "").trim();
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const interactionId = String(formData.get("interactionId") ?? "").trim();

  if (!contactId || !dueDate) {
    redirect(`/contacts/${contactId}`);
  }

  const { error: reminderError } = await supabase.from("reminders").insert({
    owner_id: user.id,
    contact_id: contactId,
    interaction_id: interactionId || null,
    due_date: dueDate,
    note: note || null,
  });

  if (reminderError) {
    redirect(`/contacts/${contactId}`);
  }

  revalidatePath("/");
  revalidatePath("/reminders");
  redirect(`/contacts/${contactId}`);
}

export async function setReminderStatus(id: string, status: "done" | "dismissed") {
  const supabase = await createClient();
  await supabase.from("reminders").update({ status }).eq("id", id);
  revalidatePath("/reminders");
  revalidatePath("/");
}
