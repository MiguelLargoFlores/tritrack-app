import { weekLogKey } from "./constants";

// ─── Types ─────────────────────────────────────────────────────────────────────

export type SessionStatus = "done" | "partial" | "skipped";

export interface SessionLog {
  sessionIndex: number;
  status: SessionStatus;
  note: string;
}

export interface WeekLog {
  weekNum: number;
  logs: SessionLog[];
  generalNote: string;
  loggedAt: string; // ISO date string
}

export interface ComplianceAnalysis {
  complianceRate: number;   // 0–1
  volumeFactor: number;     // multiplier for next week's session durations
  injuredSports: string[];  // sport names with injury mentions
  hasFatigue: boolean;
  hasInjury: boolean;
  summary: string;
}

// ─── Storage ───────────────────────────────────────────────────────────────────

export function saveWeekLog(athleteId: string, log: WeekLog): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(weekLogKey(athleteId, log.weekNum), JSON.stringify(log));
}

export function loadWeekLog(athleteId: string, weekNum: number): WeekLog | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(weekLogKey(athleteId, weekNum));
  if (!stored) return null;
  try { return JSON.parse(stored) as WeekLog; } catch { return null; }
}

// ─── Analysis ──────────────────────────────────────────────────────────────────

const INJURY_KW  = ["lesión","lesion","dolor","rodilla","tobillo","hombro","espalda","cadera","talón","talon","isquio","gemelo","fascitis","tendinitis","tendon","tendón","contractura"];
const FATIGUE_KW = ["fatiga","cansado","cansada","agotado","agotada","piernas cargadas","muy cansado","sin energía","sin energia"];

// sessions is a minimal array of { sport } objects to identify affected sports
export function analyzeCompliance(
  log: WeekLog,
  sessions: { sport: string }[],
): ComplianceAnalysis {
  const total = log.logs.length;
  if (total === 0) {
    return { complianceRate: 1, volumeFactor: 1, injuredSports: [], hasFatigue: false, hasInjury: false, summary: "Sin datos registrados" };
  }

  const done    = log.logs.filter(l => l.status === "done").length;
  const partial = log.logs.filter(l => l.status === "partial").length;
  const complianceRate = (done + partial * 0.5) / total;

  const allNotes = [log.generalNote, ...log.logs.map(l => l.note)].join(" ").toLowerCase();
  const hasInjury  = INJURY_KW.some(kw => allNotes.includes(kw));
  const hasFatigue = FATIGUE_KW.some(kw => allNotes.includes(kw));

  // Base volume factor from compliance rate
  let volumeFactor =
    complianceRate < 0.50 ? 0.72 :
    complianceRate < 0.75 ? 0.88 :
    complianceRate < 0.90 ? 1.00 : 1.05;

  if (hasInjury)  volumeFactor = Math.min(volumeFactor, 0.78);
  if (hasFatigue) volumeFactor = Math.min(volumeFactor, 0.85);

  // Detect which sport has injury mentions in per-session notes
  const injuredSports: string[] = [];
  for (const sLog of log.logs) {
    const session = sessions[sLog.sessionIndex];
    if (!session) continue;
    const noteLower = sLog.note.toLowerCase();
    if (INJURY_KW.some(kw => noteLower.includes(kw)) && !injuredSports.includes(session.sport)) {
      injuredSports.push(session.sport);
    }
  }
  // Also check general note for sport names
  if (log.generalNote.toLowerCase().includes("nataci")) injuredSports.push("natacion");
  if (log.generalNote.toLowerCase().includes("bici") || log.generalNote.toLowerCase().includes("ciclis")) injuredSports.push("ciclismo");
  if (log.generalNote.toLowerCase().includes("corr") || log.generalNote.toLowerCase().includes("carrera")) injuredSports.push("carrera");

  const parts: string[] = [`${Math.round(complianceRate * 100)}% sesiones completadas`];
  if (hasInjury)  parts.push("posible lesión detectada");
  if (hasFatigue) parts.push("fatiga acumulada");
  if (volumeFactor < 1) parts.push(`volumen próx. semana ×${volumeFactor.toFixed(2)}`);
  if (volumeFactor >= 1.04) parts.push("ritmo excelente — ligero aumento de carga");

  return { complianceRate, volumeFactor, injuredSports: [...new Set(injuredSports)], hasFatigue, hasInjury, summary: parts.join(" · ") };
}
