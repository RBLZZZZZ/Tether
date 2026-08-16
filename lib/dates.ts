/**
 * Helpers for plain `date` values (no time-of-day, no timezone) — used for
 * `<input type="date">`, and for Postgres `date` columns like
 * `first_meeting_date` / `last_meeting_date` / `due_date`.
 *
 * `new Date("2026-08-16")` parses as UTC midnight per spec. Formatting that
 * with `toLocaleDateString()` renders it in the *local* timezone, so anyone
 * west of UTC sees the previous day. Every date-only value in this app must
 * go through `parseDateOnly` (or the helpers below) instead of `new Date()`
 * directly, or picking "today" in a date picker can silently save as
 * "yesterday".
 */

export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatDateOnly(
  value: string | null,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" },
): string {
  if (!value) return "—";
  return parseDateOnly(value).toLocaleDateString(undefined, options);
}

/** Today (or N days from today) as a local "YYYY-MM-DD" string — safe to use as the value/defaultValue of an `<input type="date">`. */
export function todayDateInputValue(daysFromNow = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Converts a "YYYY-MM-DD" date-only string into an ISO timestamp anchored at
 * local noon, so that storing it (and later truncating back to a date in any
 * reasonable timezone) still lands on the calendar day the user picked.
 */
export function dateOnlyToNoonISOString(value: string): string {
  const localDate = parseDateOnly(value);
  localDate.setHours(12, 0, 0, 0);
  return localDate.toISOString();
}
