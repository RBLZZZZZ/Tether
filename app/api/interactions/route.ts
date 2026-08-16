import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractFromNotes } from "@/lib/claude/extract";
import type { Contact } from "@/lib/types";

type CreateInteractionBody = {
  contactId?: string;
  newContactName?: string;
  rawNotes: string;
  inputMode: "typed" | "voice";
  occurredAt?: string;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as CreateInteractionBody;
  const { contactId: existingContactId, newContactName, rawNotes, inputMode } = body;

  if (!rawNotes?.trim()) {
    return NextResponse.json({ error: "Notes are required." }, { status: 400 });
  }
  if (!existingContactId && !newContactName?.trim()) {
    return NextResponse.json({ error: "A contact is required." }, { status: 400 });
  }

  let contact: Contact;

  if (existingContactId) {
    const { data, error } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", existingContactId)
      .single();
    if (error || !data) {
      return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    }
    contact = data;
  } else {
    const { data, error } = await supabase
      .from("contacts")
      .insert({ owner_id: user.id, name: newContactName!.trim() })
      .select()
      .single();
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to create contact." },
        { status: 500 },
      );
    }
    contact = data;
  }

  const occurredAt = body.occurredAt ?? new Date().toISOString();

  const { data: interaction, error: interactionError } = await supabase
    .from("interactions")
    .insert({
      owner_id: user.id,
      contact_id: contact.id,
      occurred_at: occurredAt,
      raw_notes: rawNotes,
      input_mode: inputMode,
    })
    .select()
    .single();

  if (interactionError || !interaction) {
    return NextResponse.json(
      { error: interactionError?.message ?? "Failed to save interaction." },
      { status: 500 },
    );
  }

  try {
    const extraction = await extractFromNotes({
      contactName: contact.name,
      company: contact.company,
      role: contact.role,
      currentBio: contact.personal_bio ?? "",
      notes: rawNotes,
      occurredAt,
    });

    await supabase
      .from("interactions")
      .update({
        interaction_summary: extraction.interaction_summary,
        bio_delta: extraction.bio_additions,
        action_items: extraction.action_items,
      })
      .eq("id", interaction.id);

    const contactUpdate: Record<string, unknown> = { personal_bio: extraction.updated_bio };
    if (extraction.suggested_contact_info) {
      contactUpdate.contact_info = {
        ...contact.contact_info,
        ...extraction.suggested_contact_info,
      };
    }
    await supabase.from("contacts").update(contactUpdate).eq("id", contact.id);

    return NextResponse.json({
      contactId: contact.id,
      interactionId: interaction.id,
      meetingDateNote: extraction.meeting_date_note,
    });
  } catch (err) {
    // The interaction is already saved with raw notes even if extraction
    // fails — surface the failure distinctly so the UI can say so.
    return NextResponse.json(
      {
        contactId: contact.id,
        interactionId: interaction.id,
        extractionError: err instanceof Error ? err.message : "Extraction failed.",
      },
      { status: 207 },
    );
  }
}
