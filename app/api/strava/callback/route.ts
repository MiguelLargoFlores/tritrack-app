import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code      = searchParams.get("code");
  const athleteId = searchParams.get("state") ?? "";
  const error     = searchParams.get("error");

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? `https://${req.headers.get("host")}`;

  if (error || !code) {
    return NextResponse.redirect(`${baseUrl}/?strava_error=access_denied`);
  }

  const clientId     = process.env.NEXT_PUBLIC_STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${baseUrl}/?strava_error=config`);
  }

  try {
    const tokenRes = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${baseUrl}/?strava_error=token_exchange`);
    }

    const data = await tokenRes.json() as {
      access_token: string;
      refresh_token: string;
      expires_at: number;
      athlete: {
        id: number;
        firstname: string;
        lastname: string;
        username: string;
        profile_medium: string;
      };
    };

    // Pass tokens via URL params — client will save to localStorage and clear URL
    const params = new URLSearchParams({
      strava_ok:  "1",
      athlete_id: athleteId,
      at:  data.access_token,
      rt:  data.refresh_token,
      ea:  String(data.expires_at),
      sid: String(data.athlete.id),
      sn:  `${data.athlete.firstname} ${data.athlete.lastname}`.trim(),
      su:  data.athlete.username ?? "",
      av:  data.athlete.profile_medium ?? "",
    });

    return NextResponse.redirect(`${baseUrl}/?${params.toString()}`);
  } catch {
    return NextResponse.redirect(`${baseUrl}/?strava_error=server`);
  }
}
