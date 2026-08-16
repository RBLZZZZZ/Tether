"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Bare-bones contact with no interaction/notes yet — used both for manually
 * adding someone from the home page, and for quick-adding a calendar
 * attendee who isn't in the CRM yet (which also jumps straight to the public
 * bio section via the optional `anchor` field, to start pre-meeting research). */
export async function quickAddContact(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!name) redirect("/");

  const { data, error } = await supabase
    .from("contacts")
    .insert({
      owner_id: user.id,
      name,
      contact_info: email ? { email } : {},
    })
    .select("id")
    .single();

  if (error || !data) redirect("/");

  revalidatePath("/");
  const anchor = String(formData.get("anchor") ?? "").trim();
  redirect(`/contacts/${data.id}${anchor ? `#${anchor}` : ""}`);
}

/** Manual edit form on the contact page — full replacement of the editable
 * profile fields, since the form is always pre-filled with current values. */
export async function updateContactProfile(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const contactId = String(formData.get("contactId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const company = String(formData.get("company") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const linkedin = String(formData.get("linkedin") ?? "").trim();

  if (!contactId) redirect("/");
  if (!name) redirect(`/contacts/${contactId}`);

  await supabase
    .from("contacts")
    .update({
      name,
      company: company || null,
      role: role || null,
      contact_info: {
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        ...(linkedin ? { linkedin } : {}),
      },
    })
    .eq("id", contactId);

  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
  redirect(`/contacts/${contactId}`);
}

/** Deletes a contact and, via on-delete-cascade foreign keys, all of their
 * interactions/reminders/research/email drafts. */
export async function deleteContact(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const contactId = String(formData.get("contactId") ?? "").trim();
  if (!contactId) redirect("/");

  await supabase.from("contacts").delete().eq("id", contactId);

  revalidatePath("/");
  redirect("/");
}
