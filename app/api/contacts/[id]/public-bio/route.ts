import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generatePublicBio } from "@/lib/claude/publicBio";

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/contacts/[id]/public-bio">,
) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { sourceUrl } = (await request.json()) as { sourceUrl?: string };
  if (!sourceUrl?.trim()) {
    return NextResponse.json(
      { error: "A confirming link (e.g. their LinkedIn profile) is required." },
      { status: 400 },
    );
  }

  const { data: contact, error: contactError } = await supabase
    .from("contacts")
    .select("id, name, company, role, contact_info")
    .eq("id", id)
    .single();

  if (contactError || !contact) {
    return NextResponse.json({ error: "Contact not found." }, { status: 404 });
  }

  const { publicBio, sources, fullName, company, role, contactInfo } = await generatePublicBio({
    contactName: contact.name,
    confirmingUrl: sourceUrl.trim(),
  });

  if (!publicBio) {
    return NextResponse.json(
      { error: "Couldn't find enough public information to build a bio." },
      { status: 422 },
    );
  }

  const contactUpdate: Record<string, unknown> = {
    public_bio: publicBio,
    public_bio_sources: sources,
    public_bio_source_url: sourceUrl.trim(),
    public_bio_generated_at: new Date().toISOString(),
  };

  // Only correct these when the research confidently established them —
  // generatePublicBio returns null rather than guessing, so a present value
  // here is trustworthy enough to apply automatically.
  if (fullName) contactUpdate.name = fullName;
  if (company) contactUpdate.company = company;
  if (role) contactUpdate.role = role;
  if (contactInfo) {
    contactUpdate.contact_info = { ...contact.contact_info, ...contactInfo };
  }

  const { error: updateError } = await supabase
    .from("contacts")
    .update(contactUpdate)
    .eq("id", id);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({
    publicBio,
    sources,
    name: fullName ?? contact.name,
    company: company ?? contact.company,
    role: role ?? contact.role,
  });
}
