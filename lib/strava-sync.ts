import type { AthleteProfile } from "@/app/page";
import type { WeekPlan } from "./plan-engine";
import type { SessionStatus } from "./compliance";
import { saveWeekLog, loadWeekLog } from "./compliance";
import { actualTssKey } from "./constants";
import { stravaSportToTriSport, type StravaActivity } from "./strava";

// ─── TSS calculation from Strava activity ──────────────────────────────────────
// Uses power (cycling), pace (run/swim) or HR as fallback.

export function calculateActivityTss(activity: StravaActivity, profile: AthleteProfile): number {
  const sport = stravaSportToTriSport(activity.sport_type);
  const secs = activity.moving_time;
  if (secs <= 0) return 0;

  if (sport === "ciclismo") {
    const ftp = parseFloat(profile.ftp) || 250;
    if (activity.average_watts && activity.average_watts > 30) {
      const IF = Math.min(1.5, activity.average_watts / ftp);
      return Math.round((secs * IF * IF) / 3600 * 100);
    }
    if (activity.average_heartrate && profile.maxHR) {
      const lthr = (parseFloat(profile.maxHR) || 180) * 0.88;
      const IF = Math.min(1.3, activity.average_heartrate / lthr);
      return Math.round((secs * IF * IF) / 3600 * 100);
    }
    return Math.round(secs / 60 * 0.7);
  }

  if (sport === "carrera") {
    const thSecs =
      (parseInt(profile.runThresholdMin) || 0) * 60 +
      (parseInt(profile.runThresholdSec) || 0);
    if (thSecs > 0 && activity.distance > 100) {
      const avgPaceSec = secs / (activity.distance / 1000); // sec/km
      const IF = Math.min(1.5, thSecs / avgPaceSec);
      return Math.round((secs * IF * IF) / 3600 * 100);
    }
    if (activity.average_heartrate && profile.maxHR) {
      const lthr = (parseFloat(profile.maxHR) || 180) * 0.88;
      const IF = Math.min(1.3, activity.average_heartrate / lthr);
      return Math.round((secs * IF * IF) / 3600 * 100);
    }
    return Math.round(secs / 60 * 0.65);
  }

  if (sport === "natacion") {
    const cssSecs =
      (parseInt(profile.swimThresholdMin) || 0) * 60 +
      (parseInt(profile.swimThresholdSec) || 0);
    if (cssSecs > 0 && activity.distance > 100) {
      const avgPaceSec = secs / (activity.distance / 100); // sec/100m
      const IF = Math.min(1.3, cssSecs / avgPaceSec);
      return Math.round((secs * IF * IF) / 3600 * 100);
    }
    return Math.round(secs / 60 * 0.55);
  }

  return Math.round(secs / 60 * 0.4);
}

// ─── Week date helpers ─────────────────────────────────────────────────────────

export function getPlanStartMonday(planStartIso?: string): Date {
  if (planStartIso) {
    const d = new Date(planStartIso);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const today = new Date();
  const diff = today.getDay() === 0 ? -6 : 1 - today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export function getWeekStartDate(weekNum: number, planStartIso?: string): Date {
  const start = getPlanStartMonday(planStartIso);
  start.setDate(start.getDate() + (weekNum - 1) * 7);
  return start;
}

// ─── Activity → session matching ──────────────────────────────────────────────

export interface ActivityMatch {
  sessionIndex: number;
  activity: StravaActivity;
  completionRatio: number;
  status: SessionStatus;
  tss: number;
}

const DAY_OFFSETS: Record<string, number> = {
  Lunes: 0, Martes: 1, "Miércoles": 2, Jueves: 3, Viernes: 4, Sábado: 5, Domingo: 6,
};

export function matchActivitiesToWeek(
  activities: StravaActivity[],
  week: WeekPlan,
  weekStart: Date,
  profile: AthleteProfile,
): ActivityMatch[] {
  const matches: ActivityMatch[] = [];
  const usedIds = new Set<number>();

  for (let i = 0; i < week.sessions.length; i++) {
    const session = week.sessions[i];
    if (session.sport === "descanso" || session.sport === "fuerza") continue;

    const offset = DAY_OFFSETS[session.day];
    if (offset === undefined) continue;

    const sessionDate = new Date(weekStart);
    sessionDate.setDate(sessionDate.getDate() + offset);
    const sessionDateStr = sessionDate.toISOString().split("T")[0];

    const targetSport = session.sport === "transicion" ? "ciclismo" : session.sport;

    for (const activity of activities) {
      if (usedIds.has(activity.id)) continue;
      if (stravaSportToTriSport(activity.sport_type) !== targetSport) continue;
      if (activity.start_date.split("T")[0] !== sessionDateStr) continue;

      const ratio = activity.moving_time / (session.duration * 60);
      const status: SessionStatus = ratio >= 0.80 ? "done" : ratio >= 0.50 ? "partial" : "skipped";
      const tss = calculateActivityTss(activity, profile);

      matches.push({ sessionIndex: i, activity, completionRatio: ratio, status, tss });
      usedIds.add(activity.id);
      break;
    }
  }

  return matches;
}

// ─── Full plan sync ────────────────────────────────────────────────────────────

export interface SyncResult {
  weeksUpdated: number;
  sessionsMatched: number;
  actualTssByWeek: Record<number, number>;
}

export function syncActivitiesToPlan(
  activities: StravaActivity[],
  plan: WeekPlan[],
  athleteId: string,
  profile: AthleteProfile,
  planStartIso?: string,
): SyncResult {
  const now = new Date();
  let weeksUpdated = 0;
  let sessionsMatched = 0;

  // Load existing stored TSS so we don't wipe manually-skipped weeks
  const storedRaw = localStorage.getItem(actualTssKey(athleteId));
  const actualTssByWeek: Record<number, number> = storedRaw
    ? (JSON.parse(storedRaw) as Record<number, number>)
    : {};

  for (const week of plan) {
    const weekStart = getWeekStartDate(week.week, planStartIso);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    // Only process past and current weeks
    if (weekStart > now) break;

    const weekActivities = activities.filter((a) => {
      const d = new Date(a.start_date);
      return d >= weekStart && d < weekEnd;
    });

    // Always update actual TSS for this week (even if no matched sessions)
    const weekTss = weekActivities.reduce(
      (sum, a) => sum + calculateActivityTss(a, profile),
      0,
    );
    if (weekActivities.length > 0) {
      actualTssByWeek[week.week] = weekTss;
    }

    const matches = matchActivitiesToWeek(weekActivities, week, weekStart, profile);
    if (matches.length === 0) continue;

    // Build updated log: keep existing manual notes, apply matched statuses
    const existing = loadWeekLog(athleteId, week.week);
    const logs = week.sessions.map((_, i) => ({
      sessionIndex: i,
      status: (existing?.logs[i]?.status ?? "done") as SessionStatus,
      note: existing?.logs[i]?.note ?? "",
    }));

    for (const match of matches) {
      logs[match.sessionIndex] = {
        sessionIndex: match.sessionIndex,
        status: match.status,
        note: existing?.logs[match.sessionIndex]?.note ?? "",
      };
      sessionsMatched++;
    }

    saveWeekLog(athleteId, {
      weekNum: week.week,
      logs,
      generalNote: existing?.generalNote ?? "",
      loggedAt: new Date().toISOString(),
    });
    weeksUpdated++;
  }

  localStorage.setItem(actualTssKey(athleteId), JSON.stringify(actualTssByWeek));
  return { weeksUpdated, sessionsMatched, actualTssByWeek };
}

// ─── CTL / ATL calculation from actual TSS ────────────────────────────────────
// Uses same weekly exponential smoothing as plan-engine.ts

export interface TrainingLoad {
  week: number;
  ctl: number;
  atl: number;
  tsb: number;
  tss: number;
}

export function calcActualLoad(
  actualTssByWeek: Record<number, number>,
  totalWeeks: number,
  startCtl = 40,
): TrainingLoad[] {
  const result: TrainingLoad[] = [];
  let ctl = startCtl;

  for (let w = 1; w <= totalWeeks; w++) {
    const tss = actualTssByWeek[w] ?? 0;
    if (tss > 0) {
      ctl = Math.round(ctl * 0.85 + tss * 0.15);
    }
    result.push({ week: w, ctl, atl: tss, tsb: ctl - tss, tss });
  }

  return result;
}
