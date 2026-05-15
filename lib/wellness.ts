import { wellnessKey } from "./constants";

export interface WellnessEntry {
  date: string;        // ISO date string (YYYY-MM-DD)
  fatigue: number;     // 1 (fresco) – 5 (muy cansado)
  sleep: number;       // 1 (muy mal) – 5 (excelente)
  soreness: number;    // 1 (sin dolor) – 5 (muy dolorido)
  mood: number;        // 1 (bajo) – 5 (excelente)
  note: string;
}

export function saveWellness(athleteId: string, entry: WellnessEntry): void {
  if (typeof window === "undefined") return;
  const stored = loadAllWellness(athleteId);
  const idx = stored.findIndex((e) => e.date === entry.date);
  if (idx >= 0) stored[idx] = entry; else stored.push(entry);
  localStorage.setItem(wellnessKey(athleteId), JSON.stringify(stored));
}

export function loadAllWellness(athleteId: string): WellnessEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(wellnessKey(athleteId));
    return raw ? (JSON.parse(raw) as WellnessEntry[]) : [];
  } catch { return []; }
}

export function loadTodayWellness(athleteId: string): WellnessEntry | null {
  const today = new Date().toISOString().split("T")[0];
  return loadAllWellness(athleteId).find((e) => e.date === today) ?? null;
}

export function loadRecentWellness(athleteId: string, days = 7): WellnessEntry[] {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return loadAllWellness(athleteId).filter((e) => new Date(e.date).getTime() >= cutoff);
}
