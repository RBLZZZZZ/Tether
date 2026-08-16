import Link from "next/link";
import type { Contact } from "@/lib/types";
import { formatDateOnly } from "@/lib/dates";
import { deleteContact } from "@/app/(dashboard)/contacts-actions";

export function ContactCard({ contact }: { contact: Contact }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 md:hidden">
      <Link href={`/contacts/${contact.id}`} className="block">
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            {contact.name}
            {contact.needs_follow_up && (
              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">
                Follow-up
              </span>
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDateOnly(contact.last_meeting_date)}
          </span>
        </div>
        {(contact.company || contact.role) && (
          <p className="text-sm text-muted-foreground">
            {[contact.role, contact.company].filter(Boolean).join(" at ")}
          </p>
        )}
      </Link>
      {contact.last_meeting_notes && (
        <details className="group mt-1">
          <summary className="line-clamp-2 cursor-pointer list-none whitespace-pre-wrap text-sm text-muted-foreground group-open:line-clamp-none">
            {contact.last_meeting_notes}
          </summary>
        </details>
      )}
      <details className="mt-2 text-right">
        <summary className="cursor-pointer list-none text-xs text-muted-foreground underline">
          Remove
        </summary>
        <div className="mt-2 rounded-md border border-border bg-popover p-2 text-left">
          <p className="mb-2 text-xs text-muted-foreground">
            Delete {contact.name} and their history?
          </p>
          <form action={deleteContact}>
            <input type="hidden" name="contactId" value={contact.id} />
            <button
              type="submit"
              className="rounded-md bg-destructive px-2 py-1 text-xs font-medium text-primary-foreground"
            >
              Confirm remove
            </button>
          </form>
        </div>
      </details>
    </div>
  );
}
