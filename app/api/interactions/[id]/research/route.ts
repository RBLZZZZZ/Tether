import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateFollowUpResearch } from "@/lib/claude/research";

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/interactions/[id]/research">,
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
    .select("id, raw_notes, contact_id, contacts(name)")
    .eq("id", id)
    .single();

  if (interactionError || !interaction) {
    return NextResponse.json({ error: "Interaction not found." }, { status: 404 });
  }

  const contactName = (interaction.contacts as unknown as { name: string } | null)?.name ?? "this contact";

  const topics = await generateFollowUpResearch({
    contactName,
    interactionNotes: interaction.raw_notes,
  });

  const { data: researchNote, error: insertError } = await supabase
    .from("research_notes")
    .insert({ owner_id: user.id, interaction_id: id, topics })
    .select()
    .single();

  if (insertError || !researchNote) {
    return NextResponse.json(
      { error: insertError?.message ?? "Failed to save research." },
      { status: 500 },
    );
  }

  return NextResponse.json(researchNote);
}
