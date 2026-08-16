import Link from "next/link";
import type { CalendarMeeting } from "@/lib/googleCalendar";
import { formatDateOnly } from "@/lib/dates";
import { quickAddContact } from "@/app/(dashboard)/contacts-actions";

function formatMeetingTime(meeting: CalendarMeeting) {
  if (meeting.allDay) {
    return formatDateOnly(meeting.start);
  }
  return new Date(meeting.start).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function UpcomingMeetings({
  meetings,
  contactsByEmail,
}: {
  meetings: CalendarMeeting[];
  contactsByEmail: Map<string, { id: string; name: string }>;
}) {
  if (meetings.length === 0) {
    return <p className="text-sm text-muted-foreground">No upcoming meetings in the next 7 days.</p>;
  }

  return (
    <ul className="space-y-2">
      {meetings.map((meeting) => (
        <li
          key={meeting.id}
          className="rounded-md border border-border p-3 text-sm"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium">{meeting.subject}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatMeetingTime(meeting)}</span>
          </div>
          {meeting.attendees.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {meeting.attendees.map((attendee) => {
                const contact = contactsByEmail.get(attendee.email.toLowerCase());
                return (
                  <li key={attendee.email} className="flex items-center gap-1.5">
                    {contact ? (
                      <>
                        <Link href={`/contacts/${contact.id}`} className="underline">
                          {contact.name}
                        </Link>
                        <Link
                          href={`/contacts/${contact.id}#public-bio`}
                          className="text-muted-foreground underline decoration-dotted"
                        >
                          prep
                        </Link>
                      </>
                    ) : (
                      <>
                        <span>{attendee.name || attendee.email}</span>
                        <form action={quickAddContact}>
                          <input type="hidden" name="name" value={attendee.name || attendee.email} />
                          <input type="hidden" name="email" value={attendee.email} />
                          <input type="hidden" name="anchor" value="public-bio" />
                          <button type="submit" className="text-muted-foreground underline decoration-dotted">
                            add &amp; research
                          </button>
                        </form>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
