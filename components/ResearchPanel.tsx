"use client";

import { useState } from "react";
import type { ResearchTopic } from "@/lib/types";

export function ResearchPanel({
  interactionId,
  initialTopics,
}: {
  interactionId: string;
  initialTopics: ResearchTopic[];
}) {
  const [topics, setTopics] = useState(initialTopics);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/interactions/${interactionId}/research`, {
        method: "POST",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Failed to generate research.");
      setTopics(body.topics ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Follow-up research</h3>
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="text-xs font-medium text-muted-foreground underline disabled:opacity-50"
        >
          {loading ? "Researching..." : topics.length ? "Regenerate" : "Generate"}
        </button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {topics.length > 0 && (
        <ul className="space-y-2">
          {topics.map((topic, index) => (
            <li
              key={index}
              className="rounded-md border border-border p-2 text-sm"
            >
              <p className="font-medium">{topic.topic}</p>
              <p className="text-muted-foreground">{topic.why}</p>
              {topic.source_url && (
                <a
                  href={topic.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 block truncate text-xs text-primary underline"
                >
                  {topic.source_url}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
