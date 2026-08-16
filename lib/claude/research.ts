import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ResearchTopic } from "@/lib/types";

const client = new Anthropic();

const ResearchSchema = z.object({
  topics: z.array(
    z.object({
      topic: z.string(),
      why: z.string(),
      source_url: z.string().optional(),
      snippet: z.string().optional(),
    }),
  ),
});

export async function generateFollowUpResearch(input: {
  contactName: string;
  interactionNotes: string;
}): Promise<ResearchTopic[]> {
  // Pass 1: let Claude search the web for real, current sources tied to
  // themes raised in the conversation. web_search runs server-side, so
  // Claude's own tool calls and results land in this single response.
  const searchPass = await client.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 4096,
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 6 }],
    system:
      "Identify 2-4 distinct themes worth following up on from these conversation notes, then search the web for one good, current resource per theme. Explain briefly why each theme matters for staying in touch with this specific person.",
    messages: [
      {
        role: "user",
        content: `Contact: ${input.contactName}\n\nConversation notes:\n${input.interactionNotes}`,
      },
    ],
  });

  const rawResults: { title: string; url: string }[] = [];
  let findingsText = "";
  for (const block of searchPass.content) {
    if (block.type === "text") {
      findingsText += `${block.text}\n`;
    } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const result of block.content) {
        rawResults.push({ title: result.title, url: result.url });
      }
    }
  }

  if (!findingsText.trim()) {
    return [];
  }

  // Pass 2: format into the structured shape, constrained to only cite URLs
  // that actually came back from the search pass — never a hallucinated link.
  const formatPass = await client.messages.parse({
    model: "claude-sonnet-5",
    max_tokens: 2048,
    output_config: { format: zodOutputFormat(ResearchSchema) },
    system:
      "Format the research findings below into structured topics. Only set source_url to a value that appears verbatim in the raw search results list; if no matching result exists for a theme, omit source_url and snippet for that entry.",
    messages: [
      {
        role: "user",
        content: [
          "Findings:",
          findingsText,
          "",
          "Raw search results (title | url):",
          rawResults.map((result) => `${result.title} | ${result.url}`).join("\n") || "(none)",
        ].join("\n"),
      },
    ],
  });

  return formatPass.parsed_output?.topics ?? [];
}
