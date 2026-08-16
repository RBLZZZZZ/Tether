import type { SupabaseClient } from "@supabase/supabase-js";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = "https://www.googleapis.com/auth/calendar.readonly openid email";

export function buildAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    response_type: "code",
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};

async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to exchange Google authorization code: ${await response.text()}`);
  }
  return response.json();
}

async function refreshTokens(refreshToken: string): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to refresh Google access token: ${await response.text()}`);
  }
  return response.json();
}

export async function connectGoogleAccount(
  supabase: SupabaseClient,
  userId: string,
  code: string,
): Promise<void> {
  const tokens = await exchangeCodeForTokens(code);
  if (!tokens.refresh_token) {
    // Google only returns a refresh_token on first consent (or when
    // prompt=consent forces re-consent, which buildAuthorizeUrl always sets)
    // — if it's still missing, there's nothing to persist for offline access.
    throw new Error("Google did not return a refresh token — try reconnecting.");
  }
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

  const meResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const me = meResponse.ok ? await meResponse.json() : null;

  await supabase.from("google_connections").upsert({
    owner_id: userId,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    token_expires_at: expiresAt,
    connected_email: me?.email ?? null,
    updated_at: new Date().toISOString(),
  });
}

export async function disconnectGoogleAccount(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  await supabase.from("google_connections").delete().eq("owner_id", userId);
}

type GoogleConnectionRow = {
  access_token: string;
  refresh_token: string;
  token_expires_at: string;
  connected_email: string | null;
};

export async function getGoogleConnection(
  supabase: SupabaseClient,
  userId: string,
): Promise<GoogleConnectionRow | null> {
  const { data } = await supabase
    .from("google_connections")
    .select("access_token, refresh_token, token_expires_at, connected_email")
    .eq("owner_id", userId)
    .maybeSingle<GoogleConnectionRow>();
  return data ?? null;
}

/** Returns a valid access token, refreshing and persisting if needed. Null if not connected or the refresh token was revoked. */
export async function getValidAccessToken(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const connection = await getGoogleConnection(supabase, userId);
  if (!connection) return null;

  const expiresAt = new Date(connection.token_expires_at).getTime();
  const isExpiringSoon = expiresAt - Date.now() < 5 * 60 * 1000;

  if (!isExpiringSoon) {
    return connection.access_token;
  }

  try {
    const tokens = await refreshTokens(connection.refresh_token);
    const newExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
    await supabase
      .from("google_connections")
      .update({
        access_token: tokens.access_token,
        // Google usually doesn't rotate the refresh token on refresh — keep
        // the existing one unless a new one comes back.
        refresh_token: tokens.refresh_token ?? connection.refresh_token,
        token_expires_at: newExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("owner_id", userId);
    return tokens.access_token;
  } catch {
    // Refresh token revoked or expired — treat as disconnected rather than
    // throwing, so a stale connection just falls back to "not connected" UI.
    return null;
  }
}

export type CalendarMeeting = {
  id: string;
  subject: string;
  start: string;
  end: string;
  /** True for all-day events, where `start`/`end` are plain "YYYY-MM-DD" dates rather than instants — format with formatDateOnly, not a timestamp formatter. */
  allDay: boolean;
  attendees: { name: string; email: string }[];
};

type GoogleEvent = {
  id: string;
  summary?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: Array<{ email: string; displayName?: string; self?: boolean }>;
};

export async function getUpcomingMeetings(
  accessToken: string,
  fromISO: string,
  toISO: string,
): Promise<CalendarMeeting[]> {
  const params = new URLSearchParams({
    timeMin: fromISO,
    timeMax: toISO,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "50",
  });

  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch Google Calendar: ${await response.text()}`);
  }

  const body = await response.json();
  const events = (body.items ?? []) as GoogleEvent[];

  return events
    .filter((event) => event.status !== "cancelled")
    .map((event) => ({
      id: event.id,
      subject: event.summary || "(no subject)",
      // All-day events carry only `date` (e.g. "2026-08-20"), not `dateTime`.
      start: event.start?.dateTime ?? event.start?.date ?? fromISO,
      end: event.end?.dateTime ?? event.end?.date ?? toISO,
      allDay: !event.start?.dateTime,
      // Exclude the calendar owner themselves — attendees here are meant to
      // be people to research/prep for, not the user's own account.
      attendees: (event.attendees ?? [])
        .filter((attendee) => !attendee.self)
        .map((attendee) => ({
          name: attendee.displayName ?? attendee.email,
          email: attendee.email,
        })),
    }));
}
