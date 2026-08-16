import Link from "next/link";
import type { Contact } from "@/lib/types";
import { formatDateOnly } from "@/lib/dates";
import { deleteContact } from "@/app/(dashboard)/contacts-actions";

export function ContactTable({ contacts }: { contacts: Contact[] }) {
  return (
    <table className="hidden w-full text-left text-sm md:table">
      <thead className="text-muted-foreground">
        <tr className="border-b border-border">
          <th className="py-2 pr-4 font-medium">Name</th>
          <th className="py-2 pr-4 font-medium">Company</th>
          <th className="py-2 pr-4 font-medium">Role</th>
          <th className="py-2 pr-4 font-medium">First met</th>
          <th className="py-2 pr-4 font-medium">Last met</th>
          <th className="py-2 pr-4 font-medium">Last meeting notes</th>
          <th className="py-2 pr-4 font-medium" />
        </tr>
      </thead>
      <tbody>
        {contacts.map((contact) => (
          <tr
            key={contact.id}
            className="border-b border-border/60 last:border-0 hover:bg-muted/50"
          >
            <td className="py-2 pr-4">
              <span className="flex items-center gap-2">
                <Link href={`/contacts/${contact.id}`} className="font-medium hover:underline">
                  {contact.name}
                </Link>
                {contact.needs_follow_up && (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">
                    Follow-up
                  </span>
                )}
              </span>
            </td>
            <td className="py-2 pr-4 text-muted-foreground">
              {contact.company ?? "—"}
            </td>
            <td className="py-2 pr-4 text-muted-foreground">
              {contact.role ?? "—"}
            </td>
            <td className="py-2 pr-4 text-muted-foreground">
              {formatDateOnly(contact.first_meeting_date)}
            </td>
            <td className="py-2 pr-4 text-muted-foreground">
              {formatDateOnly(contact.last_meeting_date)}
            </td>
            <td className="max-w-xs py-2 pr-4 text-muted-foreground">
              {contact.last_meeting_notes ? (
                <details className="group">
                  <summary className="line-clamp-1 max-w-xs cursor-pointer list-none whitespace-pre-wrap group-open:line-clamp-none">
                    {contact.last_meeting_notes}
                  </summary>
                </details>
              ) : (
                "—"
              )}
            </td>
            <td className="py-2 pr-4 text-right">
              <details className="group relative inline-block text-left">
                <summary className="cursor-pointer list-none text-xs text-muted-foreground underline">
                  Remove
                </summary>
                <div className="absolute right-0 z-10 mt-1 whitespace-nowrap rounded-md border border-border bg-popover p-2 shadow-lg">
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
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
