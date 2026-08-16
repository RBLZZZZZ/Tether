"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PersonAutocomplete, type PersonSelection } from "@/components/PersonAutocomplete";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { dateOnlyToNoonISOString, todayDateInputValue } from "@/lib/dates";

type NoteMode = "typed" | "voice";

export function LogInteractionForm() {
  const router = useRouter();
  const [person, setPerson] = useState<PersonSelection | null>(null);
  const [noteMode, setNoteMode] = useState<NoteMode>("typed");
  const [notes, setNotes] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => todayDateInputValue());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = !!person && notes.trim().length > 0 && !submitting;

  function handleTranscript(transcript: string) {
    setNotes((current) => (current ? `${current} ${transcript}` : transcript));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!person || !notes.trim()) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: person.type === "existing" ? person.contact.id : undefined,
          newContactName: person.type === "new" ? person.name : undefined,
          rawNotes: notes.trim(),
          inputMode: noteMode,
          occurredAt: dateOnlyToNoonISOString(occurredAt),
        }),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error ?? "Failed to save interaction.");
      }

      router.push(`/contacts/${body.contactId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PersonAutocomplete onSelect={setPerson} />

      <div className="space-y-1">
        <label htmlFor="occurredAt" className="text-sm font-medium">
          When did this happen?
        </label>
        <input
          id="occurredAt"
          type="date"
          value={occurredAt}
          onChange={(event) => setOccurredAt(event.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-base"
        />
      </div>

      <div className="space-y-2">
        <div className="flex gap-2 text-sm">
          <button
            type="button"
            onClick={() => setNoteMode("typed")}
            className={`rounded-md px-3 py-1 ${
              noteMode === "typed"
                ? "bg-primary text-primary-foreground"
                : "border border-input"
            }`}
          >
            Type notes
          </button>
          <button
            type="button"
            onClick={() => setNoteMode("voice")}
            className={`rounded-md px-3 py-1 ${
              noteMode === "voice"
                ? "bg-primary text-primary-foreground"
                : "border border-input"
            }`}
          >
            Voice note
          </button>
        </div>

        {noteMode === "voice" && <VoiceRecorder onTranscript={handleTranscript} />}

        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="What did you talk about?"
          rows={8}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-base"
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        {submitting ? "Saving..." : "Save interaction"}
      </button>
    </form>
  );
}
