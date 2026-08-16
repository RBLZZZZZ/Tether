import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ContactInfo, PublicBioSource } from "@/lib/types";

const client = new Anthropic();

const PublicBioSchema = z.object({
  public_bio: z.string(),
  sources: z.array(
    z.object({
      title: z.string(),
      url: z.string(),
    }),
  ),
  // Basic profile fields, only set when the confirming URL / sources establish
  // them with confidence — used to correct/fill in the contact record itself
  // (e.g. a placeholder name from a calendar attendee with no display name).
  full_name: z.string().nullable(),
  company: z.string().nullable(),
  role: z.string().nullable(),
  contact_info: z
    .object({
      email: z.string().optional(),
      phone: z.string().optional(),
      linkedin: z.string().optional(),
    })
    .nullable(),
});

export type PublicBioResult = {
  publicBio: string;
  sources: PublicBioSource[];
  fullName: string | null;
  company: string | null;
  role: string | null;
  contactInfo: ContactInfo | null;
};

export async function generatePublicBio(input: {
  contactName: string;
  confirmingUrl: string;
}): Promise<PublicBioResult> {
  const empty: PublicBioResult = {
    publicBio: "",
    sources: [],
    fullName: null,
    company: null,
    role: null,
    contactInfo: null,
  };

  // Pass 1: fetch the confirming URL first to establish exactly who this
  // person is, then search the web for more public information about that
  // specific person — never conflating them with someone who shares the name.
  const gatherPass = await client.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 4096,
    tools: [
      { type: "web_fetch_20260209", name: "web_fetch", max_uses: 3 },
      { type: "web_search_20260209", name: "web_search", max_uses: 6 },
    ],
    system:
      "You are gathering publicly available background on a person ahead of a meeting. First fetch the confirming URL to establish exactly who this person is (their full name, role, company, and any other distinguishing details). Then search the web for more public information about that specific person — their professional background, public work, and other publicly listed information. If search results surface someone else who happens to share the same name, exclude them; only report information you can tie back to the person confirmed by the URL. Never speculate or infer private details — use only what public sources actually say.",
    messages: [
      {
        role: "user",
        content: `Person (name on file, may be a placeholder like an email address): ${input.contactName}\nConfirming URL (fetch this first to confirm identity): ${input.confirmingUrl}`,
      },
    ],
  });

  const rawResults: { title: string; url: string }[] = [];
  let findingsText = "";
  for (const block of gatherPass.content) {
    if (block.type === "text") {
      findingsText += `${block.text}\n`;
    } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const result of block.content) {
        rawResults.push({ title: result.title, url: result.url });
      }
    } else if (block.type === "web_fetch_tool_result" && block.content.type === "web_fetch_result") {
      rawResults.push({
        title: block.content.content.title ?? block.content.url,
        url: block.content.url,
      });
    }
  }

  if (!findingsText.trim()) {
    return empty;
  }

  // Pass 2: format into the structured shape, constrained to only cite URLs
  // that actually came back from the gather pass — never a hallucinated link.
  const formatPass = await client.messages.parse({
    model: "claude-sonnet-5",
    max_tokens: 2048,
    output_config: { format: zodOutputFormat(PublicBioSchema) },
    system:
      'Format the public background findings below into a concise, factual bio paragraph (2-4 sentences) suitable for pre-meeting prep. Only include a source in "sources" if its url appears verbatim in the raw results list below — never invent a url. Also extract full_name, company, role, and contact_info (email/phone/linkedin) as separate fields, but ONLY when the findings establish them with real confidence — leave any of them null rather than guessing. These are used to correct the contact\'s own profile record, so a wrong value is worse than a missing one.',
    messages: [
      {
        role: "user",
        content: [
          "Findings:",
          findingsText,
          "",
          "Raw sources (title | url):",
          rawResults.map((result) => `${result.title} | ${result.url}`).join("\n") || "(none)",
        ].join("\n"),
      },
    ],
  });

  const parsed = formatPass.parsed_output;
  if (!parsed) return empty;

  return {
    publicBio: parsed.public_bio,
    sources: parsed.sources,
    fullName: parsed.full_name,
    company: parsed.company,
    role: parsed.role,
    contactInfo: parsed.contact_info,
  };
}
