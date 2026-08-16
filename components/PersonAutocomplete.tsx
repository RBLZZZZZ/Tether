"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Contact } from "@/lib/types";

export type PersonSelection =
  | { type: "existing"; contact: Contact }
  | { type: "new"; name: string };

export function PersonAutocomplete({
  onSelect,
}: {
  onSelect: (selection: PersonSelection | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Contact[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<PersonSelection | null>(null);

  useEffect(() => {
    if (selected || !query.trim()) {
      return;
    }
    const supabase = createClient();
    const handle = setTimeout(async () => {
      const { data } = await supabase
        .from("contacts")
        .select("*")
        .ilike("name", `%${query.trim()}%`)
        .order("name")
        .limit(8);
      setMatches((data ?? []) as Contact[]);
    }, 250);
    return () => clearTimeout(handle);
  }, [query, selected]);

  function pickExisting(contact: Contact) {
    setSelected({ type: "existing", contact });
    setQuery(contact.name);
    setOpen(false);
    onSelect({ type: "existing", contact });
  }

  function pickNew() {
    const name = query.trim();
    if (!name) return;
    setSelected({ type: "new", name });
    setOpen(false);
    onSelect({ type: "new", name });
  }

  return (
    <div className="relative">
      <label htmlFor="person" className="mb-1 block text-sm font-medium">
        Who did you talk to?
      </label>
      <input
        id="person"
        type="text"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(null);
          onSelect(null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Start typing a name..."
        autoComplete="off"
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-base"
      />
      {open && query.trim() && !selected && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg">
          {matches.map((contact) => (
            <li key={contact.id}>
              <button
                type="button"
                onClick={() => pickExisting(contact)}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="font-medium">{contact.name}</span>
                {contact.company && (
                  <span className="ml-2 text-muted-foreground">{contact.company}</span>
                )}
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={pickNew}
              className="block w-full border-t border-border px-3 py-2 text-left text-sm font-medium hover:bg-muted"
            >
              + Create new contact: &quot;{query.trim()}&quot;
            </button>
          </li>
        </ul>
      )}
      {selected?.type === "existing" && (
        <p className="mt-1 text-xs text-muted-foreground">Existing contact selected.</p>
      )}
      {selected?.type === "new" && (
        <p className="mt-1 text-xs text-muted-foreground">
          Will be created as a new contact when you save.
        </p>
      )}
    </div>
  );
}
