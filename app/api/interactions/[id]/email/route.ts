import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { draftFollowUpEmail } from "@/lib/claude/email";

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/interactions/[id]/email">,
) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: interaction, error: interactionError } = await supabase
    .from("interactions")
    .select("id, raw_notes, interaction_summary, contact_id, contacts(name)")
    .eq("id", id)
    .single();

  if (interactionError || !interaction) {
    return NextResponse.json({ error: "Interaction not found." }, { status: 404 });
  }

  const contactName = (interaction.contacts as unknown as { name: string } | null)?.name ?? "this contact";

  const { subject, body } = await draftFollowUpEmail({
    contactName,
    interactionNotes: interaction.raw_notes,
    interactionSummary: interaction.interaction_summary,
  });

  const draftText = `Subject: ${subject}\n\n${body}`;

  const { data: draft, error: insertError } = await supabase
    .from("follow_up_emails")
    .insert({ owner_id: user.id, interaction_id: id, draft_text: draftText })
    .select()
    .single();

  if (insertError || !draft) {
    return NextResponse.json(
      { error: insertError?.message ?? "Failed to save draft." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ...draft, subject, body });
}
