import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const client = new Anthropic();

const EmailSchema = z.object({
  subject: z.string(),
  body: z.string(),
});

export async function draftFollowUpEmail(input: {
  contactName: string;
  interactionNotes: string;
  interactionSummary: string | null;
}): Promise<{ subject: string; body: string }> {
  const message = await client.messages.parse({
    model: "claude-sonnet-5",
    max_tokens: 2048,
    output_config: { format: zodOutputFormat(EmailSchema) },
    system:
      "Draft a short, warm, specific follow-up email to send after a conversation, based on the notes below. Reference something concrete that was actually discussed rather than generic pleasantries. Sign off simply, with no placeholder name. No em dashes.",
    messages: [
      {
        role: "user",
        content: [
          `Recipient: ${input.contactName}`,
          input.interactionSummary ? `Summary: ${input.interactionSummary}` : null,
          `Conversation notes: ${input.interactionNotes}`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
  });

  if (!message.parsed_output) {
    throw new Error("Claude did not return a structured email draft.");
  }
  return message.parsed_output;
}
