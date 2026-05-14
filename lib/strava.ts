import { stravaTokenKey } from "./constants";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface StravaToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;       // Unix timestamp in seconds
  stravaAthleteId: number;
  athleteName: string;
  athleteUsername: string;
  avatarUrl: string;
}

export interface StravaActivity {
  id: number;
  name: string;
  sport_type: string;      // "Swim" | "Ride" | "Run" | "VirtualRide" | ...
  start_date: string;      // ISO date
  elapsed_time: number;    // seconds
  moving_time: number;     // seconds
  distance: number;        // meters
  total_elevation_gain: number;
  average_watts?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  suffer_score?: number;
}

// ─── Token storage ─────────────────────────────────────────────────────────────

export function getStravaToken(athleteId: string): StravaToken | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(stravaTokenKey(athleteId));
  if (!stored) return null;
  try { return JSON.parse(stored) as StravaToken; } catch { return null; }
}

export function saveStravaToken(athleteId: string, token: StravaToken): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(stravaTokenKey(athleteId), JSON.stringify(token));
}

export function removeStravaToken(athleteId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(stravaTokenKey(athleteId));
}

export function isTokenExpired(token: StravaToken): boolean {
  return Date.now() / 1000 >= token.expiresAt - 300; // refresh 5min before expiry
}

// ─── OAuth URL builder ─────────────────────────────────────────────────────────

export function buildStravaAuthUrl(athleteId: string, baseUrl: string): string {
  const clientId = process.env.NEXT_PUBLIC_STRAVA_CLIENT_ID;
  if (!clientId) throw new Error("NEXT_PUBLIC_STRAVA_CLIENT_ID not set");
  const redirectUri = `${baseUrl}/api/strava/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "activity:read_all",
    state: athleteId,
    approval_prompt: "auto",
  });
  return `https://www.strava.com/oauth/authorize?${params.toString()}`;
}

// ─── Token refresh ─────────────────────────────────────────────────────────────

export async function refreshStravaToken(
  athleteId: string,
  token: StravaToken,
): Promise<StravaToken | null> {
  try {
    const res = await fetch("/api/strava/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: token.refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json() as {
      access_token: string;
      refresh_token: string;
      expires_at: number;
    };
    const updated: StravaToken = {
      ...token,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
    };
    saveStravaToken(athleteId, updated);
    return updated;
  } catch {
    return null;
  }
}

// ─── Activity fetch ────────────────────────────────────────────────────────────

export async function fetchRecentActivities(
  athleteId: string,
  token: StravaToken,
  afterDate: Date,
): Promise<StravaActivity[]> {
  let currentToken = token;
  if (isTokenExpired(token)) {
    const refreshed = await refreshStravaToken(athleteId, token);
    if (!refreshed) return [];
    currentToken = refreshed;
  }

  try {
    const after = Math.floor(afterDate.getTime() / 1000);
    const res = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=50`,
      { headers: { Authorization: `Bearer ${currentToken.accessToken}` } },
    );
    if (!res.ok) return [];
    return res.json() as Promise<StravaActivity[]>;
  } catch {
    return [];
  }
}

// ─── Activity → sport mapping ──────────────────────────────────────────────────

export function stravaSportToTriSport(
  sportType: string,
): "natacion" | "ciclismo" | "carrera" | null {
  const t = sportType.toLowerCase();
  if (t.includes("swim")) return "natacion";
  if (t.includes("ride") || t.includes("cycling")) return "ciclismo";
  if (t.includes("run")) return "carrera";
  return null;
}
