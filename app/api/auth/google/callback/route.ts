import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { connectGoogleAccount } from "@/lib/googleCalendar";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", url.origin));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("google_oauth_state")?.value;

  if (oauthError || !code || !state || state !== expectedState) {
    const response = NextResponse.redirect(new URL("/?calendarError=1", url.origin));
    response.cookies.delete("google_oauth_state");
    return response;
  }

  const response = NextResponse.redirect(new URL("/", url.origin));
  response.cookies.delete("google_oauth_state");

  try {
    await connectGoogleAccount(supabase, user.id, code);
  } catch {
    return NextResponse.redirect(new URL("/?calendarError=1", url.origin));
  }

  return response;
}
