"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PublicBioSource } from "@/lib/types";

export function PublicBioPanel({
  contactId,
  initialPublicBio,
  initialSources,
  initialSourceUrl,
}: {
  contactId: string;
  initialPublicBio: string | null;
  initialSources: PublicBioSource[];
  initialSourceUrl: string | null;
}) {
  const router = useRouter();
  const [publicBio, setPublicBio] = useState(initialPublicBio ?? "");
  const [sources, setSources] = useState(initialSources);
  const [sourceUrl, setSourceUrl] = useState(initialSourceUrl ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    if (!sourceUrl.trim()) {
      setError("A confirming link (e.g. their LinkedIn profile) is required.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/contacts/${contactId}/public-bio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl: sourceUrl.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Failed to generate public bio.");
      setPublicBio(body.publicBio ?? "");
      setSources(body.sources ?? []);
      // The route may have also corrected name/company/role on the contact
      // record — those render in server-rendered parts of this page, so
      // refresh to pick them up without a manual reload.
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="public-bio"
      className="space-y-2 rounded-lg border border-border bg-card p-4 scroll-mt-20"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Public bio</h2>
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="text-xs font-medium text-muted-foreground underline disabled:opacity-50"
        >
          {loading ? "Researching..." : publicBio ? "Regenerate" : "Generate"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        Built from public web sources only. Provide a link that confirms exactly who this
        person is (e.g. their LinkedIn profile) so the search doesn&apos;t get confused with
        someone else who shares their name.
      </p>
      <input
        type="url"
        value={sourceUrl}
        onChange={(event) => setSourceUrl(event.target.value)}
        placeholder="https://www.linkedin.com/in/..."
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      {publicBio && (
        <div className="space-y-2">
          <p className="whitespace-pre-wrap text-sm text-foreground/90">
            {publicBio}
          </p>
          {sources.length > 0 && (
            <ul className="space-y-1">
              {sources.map((source, index) => (
                <li key={index}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-xs text-primary underline"
                  >
                    {source.title || source.url}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
