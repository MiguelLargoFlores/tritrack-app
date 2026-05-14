import { ATHLETES_KEY, ACTIVE_ATHLETE_KEY } from "./constants";

export interface Athlete {
  id: string;
  name: string;
  createdAt: string;
}

export function getAthletes(): Athlete[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(ATHLETES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function saveAthletes(athletes: Athlete[]): void {
  localStorage.setItem(ATHLETES_KEY, JSON.stringify(athletes));
}

export function getActiveAthleteId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACTIVE_ATHLETE_KEY);
}

export function setActiveAthlete(id: string): void {
  localStorage.setItem(ACTIVE_ATHLETE_KEY, id);
}

export function createAthlete(name: string): Athlete {
  const athlete: Athlete = {
    id: Date.now().toString(),
    name,
    createdAt: new Date().toISOString(),
  };
  const athletes = getAthletes();
  athletes.push(athlete);
  saveAthletes(athletes);
  return athlete;
}

export function deleteAthlete(id: string): void {
  const athletes = getAthletes().filter((a) => a.id !== id);
  saveAthletes(athletes);
}
