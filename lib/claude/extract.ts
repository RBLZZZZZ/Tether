import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ExtractionResult } from "@/lib/types";

const client = new Anthropic();

const ExtractionSchema = z.object({
  updated_bio: z
    .string()
    .describe(
      "Full replacement bio text: durable, comprehensive facts about the contact built up over time.",
    ),
  bio_additions: z
    .string()
    .describe(
      "Just the new durable facts folded into the bio from this conversation specifically (empty string if nothing durable was learned). This is an audit trail, not shown as the primary bio.",
    ),
  interaction_summary: z
    .string()
    .describe("Summary specific to this one conversation, more detailed than the bio."),
  action_items: z.array(z.object({ text: z.string() })),
  suggested_contact_info: z
    .object({
      email: z.string().optional(),
      phone: z.string().optional(),
      linkedin: z.string().optional(),
    })
    .nullable(),
  meeting_date_note: z
    .string()
    .nullable()
    .describe(
      "Set only if the notes imply the conversation happened on a different date than provided; otherwise null.",
    ),
});

const SYSTEM_PROMPT = `You maintain a personal CRM. Given the current bio for a contact and raw notes from a new conversation with them, extract structured updates.

- "updated_bio" is a complete replacement for the bio: merge new durable facts (role, background, interests, family, recurring themes worth remembering long-term) into the existing bio. Don't duplicate or contradict existing bio content. Leave out one-off situational details that belong only to this conversation, not the durable picture of who this person is.
- "bio_additions" states just the new durable facts this conversation contributed to the bio (for an audit trail) — empty string if nothing durable was learned.
- "interaction_summary" covers only this conversation, in more specific detail than the bio.
- "action_items" lists concrete follow-ups implied by the notes. Empty array if none.
- "suggested_contact_info" is set only when the notes mention new email/phone/linkedin info; otherwise null.
- "meeting_date_note" is set only when the notes imply a different date than the one given; otherwise null. This is surfaced to the user for confirmation and is never applied automatically.

Never invent facts that are not present in the notes.`;

export async function extractFromNotes(input: {
  contactName: string;
  company: string | null;
  role: string | null;
  currentBio: string;
  notes: string;
  occurredAt: string;
}): Promise<ExtractionResult> {
  const contactLine = [input.role, input.company].filter(Boolean).join(" at ");

  const message = await client.messages.parse({
    model: "claude-sonnet-5",
    max_tokens: 4096,
    output_config: { format: zodOutputFormat(ExtractionSchema) },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          `Contact: ${input.contactName}${contactLine ? ` (${contactLine})` : ""}`,
          `Conversation date: ${input.occurredAt}`,
          "",
          "Current bio:",
          input.currentBio || "(no bio yet)",
          "",
          "New conversation notes:",
          input.notes,
        ].join("\n"),
      },
    ],
  });

  if (!message.parsed_output) {
    throw new Error("Claude did not return structured extraction output.");
  }

  return message.parsed_output;
}
