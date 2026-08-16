import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ContactCard } from "@/components/ContactCard";
import { ContactTable } from "@/components/ContactTable";
import { UpcomingMeetings } from "@/components/UpcomingMeetings";
import { disconnectGoogleCalendar } from "./google-actions";
import { quickAddContact } from "./contacts-actions";
import { getGoogleConnection, getUpcomingMeetings, getValidAccessToken } from "@/lib/googleCalendar";
import { todayDateInputValue } from "@/lib/dates";
import type { Contact } from "@/lib/types";

type SortOption =
  | "name_asc"
  | "name_desc"
  | "last_met_desc"
  | "last_met_asc"
  | "first_met_desc"
  | "first_met_asc"
  | "company_asc"
  | "company_desc";

const SORT_COLUMNS: Record<SortOption, { column: string; ascending: boolean }> = {
  name_asc: { column: "name", ascending: true },
  name_desc: { column: "name", ascending: false },
  last_met_desc: { column: "last_meeting_date", ascending: false },
  last_met_asc: { column: "last_meeting_date", ascending: true },
  first_met_desc: { column: "first_meeting_date", ascending: false },
  first_met_asc: { column: "first_meeting_date", ascending: true },
  company_asc: { column: "company", ascending: true },
  company_desc: { column: "company", ascending: false },
};

const SORT_LABELS: Record<SortOption, string> = {
  name_asc: "Name (A–Z)",
  name_desc: "Name (Z–A)",
  last_met_desc: "Last met (newest)",
  last_met_asc: "Last met (oldest)",
  first_met_desc: "First met (newest)",
  first_met_asc: "First met (oldest)",
  company_asc: "Company (A–Z)",
  company_desc: "Company (Z–A)",
};

function isSortOption(value: string | undefined): value is SortOption {
  return !!value && value in SORT_COLUMNS;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string; followUp?: string; calendarError?: string }>;
}) {
  const { q, sort, followUp, calendarError: connectError } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const sortOption: SortOption = isSortOption(sort) ? sort : "name_asc";
  const { column, ascending } = SORT_COLUMNS[sortOption];

  let query = supabase
    .from("contacts")
    .select("*")
    .order(column, { ascending, nullsFirst: false });

  if (q) {
    query = query.ilike("name", `%${q}%`);
  }
  if (followUp === "1") {
    query = query.eq("needs_follow_up", true);
  }

  const [{ data: contacts }, { count: dueCount }, googleConnection] = await Promise.all([
    query,
    supabase
      .from("reminders")
      .select("id", { count: "exact", head: true })
      .eq("status", "open")
      .lte("due_date", todayDateInputValue()),
    user ? getGoogleConnection(supabase, user.id) : Promise.resolve(null),
  ]);

  const list = (contacts ?? []) as Contact[];

  let meetings: Awaited<ReturnType<typeof getUpcomingMeetings>> = [];
  let calendarLoadError = false;
  if (googleConnection && user) {
    try {
      const accessToken = await getValidAccessToken(supabase, user.id);
      if (accessToken) {
        const now = new Date();
        const weekOut = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        meetings = await getUpcomingMeetings(accessToken, now.toISOString(), weekOut.toISOString());
      } else {
        calendarLoadError = true;
      }
    } catch {
      calendarLoadError = true;
    }
  }

  const contactsByEmail = new Map<string, { id: string; name: string }>();
  for (const contact of list) {
    const email = contact.contact_info?.email?.toLowerCase();
    if (email) contactsByEmail.set(email, { id: contact.id, name: contact.name });
  }

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">Upcoming meetings</h2>
          {googleConnection && (
            <form action={disconnectGoogleCalendar}>
              <button type="submit" className="text-xs text-muted-foreground underline">
                Disconnect {googleConnection.connected_email ?? "Google Calendar"}
              </button>
            </form>
          )}
        </div>
        {connectError && (
          <p className="text-xs text-destructive">
            Couldn&apos;t connect your Google Calendar. Try again.
          </p>
        )}
        {!googleConnection ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Connect your Google Calendar to see who you&apos;re meeting with here.
            </p>
            <a
              href="/api/auth/google"
              className="inline-block rounded-md border border-input px-3 py-1.5 text-sm font-medium"
            >
              Connect Google Calendar
            </a>
          </div>
        ) : calendarLoadError ? (
          <p className="text-sm text-destructive">
            Couldn&apos;t load your calendar — try reconnecting.
          </p>
        ) : (
          <UpcomingMeetings meetings={meetings} contactsByEmail={contactsByEmail} />
        )}
      </section>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search contacts..."
          className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-base"
        />
        <select
          name="sort"
          defaultValue={sortOption}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-md border border-input px-3 py-2 text-sm">
          <input type="checkbox" name="followUp" value="1" defaultChecked={followUp === "1"} />
          Needs follow-up
        </label>
        <button
          type="submit"
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          Apply
        </button>
      </form>

      <Link
        href="/log"
        className="block rounded-md bg-primary px-4 py-3 text-center text-sm font-medium text-primary-foreground"
      >
        Log new interaction
      </Link>

      <details className="rounded-lg border border-border bg-card p-3 text-sm">
        <summary className="cursor-pointer font-medium">+ Add a contact</summary>
        <form action={quickAddContact} className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            name="name"
            placeholder="Name"
            required
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2"
          />
          <input
            type="email"
            name="email"
            placeholder="Email (optional)"
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground"
          >
            Add
          </button>
        </form>
      </details>

      {!!dueCount && (
        <Link
          href="/reminders"
          className="block rounded-md bg-accent px-4 py-2 text-sm text-accent-foreground"
        >
          {dueCount} reminder{dueCount === 1 ? "" : "s"} due or overdue — review
        </Link>
      )}

      {list.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {q || followUp === "1"
            ? "No contacts match that search/filter."
            : "No contacts yet. Log your first interaction to get started."}
        </p>
      ) : (
        <div className="space-y-2">
          <div className="space-y-2 md:hidden">
            {list.map((contact) => (
              <ContactCard key={contact.id} contact={contact} />
            ))}
          </div>
          <ContactTable contacts={list} />
        </div>
      )}
    </div>
  );
}
