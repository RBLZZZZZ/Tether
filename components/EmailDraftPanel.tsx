"use client";

import { useState } from "react";

function extractSubject(draftText: string) {
  const match = draftText.match(/^Subject:\s*(.*)$/m);
  return match?.[1]?.trim() ?? "";
}

export function EmailDraftPanel({
  interactionId,
  initialDraftText,
  contactEmail,
}: {
  interactionId: string;
  initialDraftText: string | null;
  contactEmail?: string;
}) {
  const [draftText, setDraftText] = useState(initialDraftText ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch(`/api/interactions/${interactionId}/email`, {
        method: "POST",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Failed to generate a draft.");
      setDraftText(`Subject: ${body.subject}\n\n${body.body}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(draftText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const subject = extractSubject(draftText);
  const bodyWithoutSubject = draftText.replace(/^Subject:.*\n+/, "");
  const mailtoHref = contactEmail
    ? `mailto:${encodeURIComponent(contactEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyWithoutSubject)}`
    : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Follow-up email</h3>
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="text-xs font-medium text-muted-foreground underline disabled:opacity-50"
        >
          {loading ? "Drafting..." : draftText ? "Regenerate" : "Generate"}
        </button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {draftText && (
        <div className="space-y-2">
          <textarea
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
            rows={8}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <div className="flex gap-2 text-sm">
            <button
              type="button"
              onClick={copy}
              className="rounded-md border border-input px-3 py-1"
            >
              {copied ? "Copied" : "Copy"}
            </button>
            {mailtoHref && (
              <a
                href={mailtoHref}
                className="rounded-md border border-input px-3 py-1"
              >
                Open in email
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
