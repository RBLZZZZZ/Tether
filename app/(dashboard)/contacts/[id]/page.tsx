import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createReminder } from "../../reminders/actions";
import { updateContactProfile } from "../../contacts-actions";
import { ResearchPanel } from "@/components/ResearchPanel";
import { EmailDraftPanel } from "@/components/EmailDraftPanel";
import { PublicBioPanel } from "@/components/PublicBioPanel";
import { formatDateOnly, todayDateInputValue } from "@/lib/dates";
import type { Contact, Interaction, ResearchTopic } from "@/lib/types";

// occurred_at is a full timestamptz (a real instant), unlike the plain `date`
// columns first_meeting_date/last_meeting_date/due_date — formatting it with
// a plain `new Date()` is correct here, no local-time anchoring needed.
function formatTimestamp(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function ContactDetailPage(
  props: PageProps<"/contacts/[id]">,
) {
  const { id } = await props.params;
  const supabase = await createClient();

  const { data: contact } = await supabase
    .from("contacts")
    .select("*")
    .eq("id", id)
    .single<Contact>();

  if (!contact) notFound();

  const { data: interactionRows } = await supabase
    .from("interactions")
    .select("*")
    .eq("contact_id", id)
    .order("occurred_at", { ascending: false });

  const interactions = (interactionRows ?? []) as Interaction[];
  const interactionIds = interactions.map((i) => i.id);

  const [{ data: researchRows }, { data: emailRows }] = await Promise.all([
    interactionIds.length
      ? supabase
          .from("research_notes")
          .select("interaction_id, topics, created_at")
          .in("interaction_id", interactionIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    interactionIds.length
      ? supabase
          .from("follow_up_emails")
          .select("interaction_id, draft_text, created_at")
          .in("interaction_id", interactionIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const latestResearchByInteraction = new Map<string, ResearchTopic[]>();
  for (const row of researchRows ?? []) {
    if (!latestResearchByInteraction.has(row.interaction_id)) {
      latestResearchByInteraction.set(row.interaction_id, row.topics ?? []);
    }
  }

  const latestEmailByInteraction = new Map<string, string>();
  for (const row of emailRows ?? []) {
    if (!latestEmailByInteraction.has(row.interaction_id)) {
      latestEmailByInteraction.set(row.interaction_id, row.draft_text);
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h1 className="text-xl font-semibold">{contact.name}</h1>
        {(contact.role || contact.company) && (
          <p className="text-sm text-muted-foreground">
            {[contact.role, contact.company].filter(Boolean).join(" at ")}
          </p>
        )}
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          {contact.contact_info?.email && <span>{contact.contact_info.email}</span>}
          {contact.contact_info?.phone && <span>{contact.contact_info.phone}</span>}
          {contact.contact_info?.linkedin && <span>{contact.contact_info.linkedin}</span>}
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span>First met {formatDateOnly(contact.first_meeting_date)}</span>
          <span>Last met {formatDateOnly(contact.last_meeting_date)}</span>
        </div>
        {contact.personal_bio && (
          <div>
            <h2 className="text-xs font-medium uppercase text-muted-foreground">Personal bio</h2>
            <p className="whitespace-pre-wrap text-sm text-foreground/90">
              {contact.personal_bio}
            </p>
          </div>
        )}

        <details className="pt-2 text-sm">
          <summary className="cursor-pointer font-medium">Edit profile</summary>
          <form action={updateContactProfile} className="mt-2 space-y-2">
            <input type="hidden" name="contactId" value={contact.id} />
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Name</label>
              <input
                type="text"
                name="name"
                defaultValue={contact.name}
                required
                className="w-full rounded-md border border-input bg-background px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Company</label>
                <input
                  type="text"
                  name="company"
                  defaultValue={contact.company ?? ""}
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Role</label>
                <input
                  type="text"
                  name="role"
                  defaultValue={contact.role ?? ""}
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Email</label>
              <input
                type="email"
                name="email"
                defaultValue={contact.contact_info?.email ?? ""}
                className="w-full rounded-md border border-input bg-background px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Phone</label>
                <input
                  type="text"
                  name="phone"
                  defaultValue={contact.contact_info?.phone ?? ""}
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">LinkedIn</label>
                <input
                  type="text"
                  name="linkedin"
                  defaultValue={contact.contact_info?.linkedin ?? ""}
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              Save profile
            </button>
          </form>
        </details>

        <details className="pt-2 text-sm">
          <summary className="cursor-pointer font-medium">Set a reminder</summary>
          <form action={createReminder} className="mt-2 space-y-2">
            <input type="hidden" name="contactId" value={contact.id} />
            <input
              type="date"
              name="dueDate"
              defaultValue={todayDateInputValue(3)}
              required
              className="w-full rounded-md border border-input bg-background px-3 py-2"
            />
            <input
              type="text"
              name="note"
              placeholder="Note (optional)"
              className="w-full rounded-md border border-input bg-background px-3 py-2"
            />
            <button
              type="submit"
              className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              Save reminder
            </button>
          </form>
        </details>
      </section>

      <PublicBioPanel
        contactId={contact.id}
        initialPublicBio={contact.public_bio}
        initialSources={contact.public_bio_sources}
        initialSourceUrl={contact.public_bio_source_url}
      />

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-muted-foreground">
          Interaction history ({interactions.length})
        </h2>
        {interactions.length === 0 && (
          <p className="text-sm text-muted-foreground">No interactions logged yet.</p>
        )}
        {interactions.map((interaction) => (
          <article
            key={interaction.id}
            className="space-y-3 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium">{formatTimestamp(interaction.occurred_at)}</span>
              <span className="text-xs uppercase text-muted-foreground">{interaction.input_mode}</span>
            </div>

            {interaction.interaction_summary && (
              <p className="text-sm text-foreground/90">
                {interaction.interaction_summary}
              </p>
            )}

            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Show full notes</summary>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {interaction.raw_notes}
              </p>
            </details>

            {interaction.action_items?.length > 0 && (
              <ul className="space-y-1 text-sm">
                {interaction.action_items.map((item, index) => (
                  <li key={index} className="flex items-center justify-between gap-2">
                    <span>{item.text}</span>
                    <form action={createReminder}>
                      <input type="hidden" name="contactId" value={contact.id} />
                      <input type="hidden" name="interactionId" value={interaction.id} />
                      <input type="hidden" name="dueDate" value={todayDateInputValue(3)} />
                      <input type="hidden" name="note" value={item.text} />
                      <button
                        type="submit"
                        className="shrink-0 rounded-md border border-input px-2 py-0.5 text-xs"
                      >
                        Remind me
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-4 border-t border-border/60 pt-3 sm:grid-cols-2">
              <ResearchPanel
                interactionId={interaction.id}
                initialTopics={latestResearchByInteraction.get(interaction.id) ?? []}
              />
              <EmailDraftPanel
                interactionId={interaction.id}
                initialDraftText={latestEmailByInteraction.get(interaction.id) ?? null}
                contactEmail={contact.contact_info?.email}
              />
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
