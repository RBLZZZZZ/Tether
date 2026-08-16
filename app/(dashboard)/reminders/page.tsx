import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { setReminderStatus } from "./actions";
import { formatDateOnly, todayDateInputValue } from "@/lib/dates";

type ReminderRow = {
  id: string;
  due_date: string;
  note: string | null;
  contact_id: string;
  contacts: { name: string } | null;
};

function Group({
  title,
  reminders,
}: {
  title: string;
  reminders: ReminderRow[];
}) {
  if (reminders.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="space-y-2">
        {reminders.map((reminder) => (
          <li
            key={reminder.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
          >
            <div>
              <Link href={`/contacts/${reminder.contact_id}`} className="font-medium hover:underline">
                {reminder.contacts?.name ?? "Unknown contact"}
              </Link>
              <p className="text-sm text-muted-foreground">
                {formatDateOnly(reminder.due_date)}
                {reminder.note ? ` — ${reminder.note}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2 text-sm">
              <form action={setReminderStatus.bind(null, reminder.id, "done")}>
                <button type="submit" className="rounded-md border border-input px-2 py-1">
                  Done
                </button>
              </form>
              <form action={setReminderStatus.bind(null, reminder.id, "dismissed")}>
                <button type="submit" className="rounded-md border border-input px-2 py-1">
                  Dismiss
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function RemindersPage() {
  const supabase = await createClient();
  const today = todayDateInputValue();

  const { data } = await supabase
    .from("reminders")
    .select("id, due_date, note, contact_id, contacts(name)")
    .eq("status", "open")
    .order("due_date", { ascending: true });

  const reminders = (data ?? []) as unknown as ReminderRow[];
  const overdue = reminders.filter((r) => r.due_date < today);
  const dueToday = reminders.filter((r) => r.due_date === today);
  const upcoming = reminders.filter((r) => r.due_date > today);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Reminders</h1>
      {reminders.length === 0 ? (
        <p className="text-sm text-muted-foreground">No open reminders.</p>
      ) : (
        <>
          <Group title="Overdue" reminders={overdue} />
          <Group title="Due today" reminders={dueToday} />
          <Group title="Upcoming" reminders={upcoming} />
        </>
      )}
    </div>
  );
}
