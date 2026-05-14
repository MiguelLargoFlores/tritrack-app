"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import {
  Athlete,
  getAthletes,
  saveAthletes,
  getActiveAthleteId,
  setActiveAthlete,
  createAthlete as createAthleteLib,
  deleteAthlete as deleteAthleteLib,
} from "@/lib/athletes";

interface AthleteContextValue {
  athletes: Athlete[];
  activeAthleteId: string;
  activeAthlete: Athlete | null;
  switchAthlete: (id: string) => void;
  createAthlete: (name: string) => Athlete;
  deleteAthlete: (id: string) => void;
}

const AthleteContext = createContext<AthleteContextValue | null>(null);

export function AthleteProvider({ children }: { children: ReactNode }) {
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [activeAthleteId, setActiveAthleteId] = useState<string>("");

  useEffect(() => {
    let list = getAthletes();

    // Auto-create default athlete on first load
    if (list.length === 0) {
      const defaultAthlete = createAthleteLib("Mi atleta");
      list = [defaultAthlete];
    }

    let activeId = getActiveAthleteId();
    if (!activeId || !list.find((a) => a.id === activeId)) {
      activeId = list[0].id;
      setActiveAthlete(activeId);
    }

    setAthletes(list);
    setActiveAthleteId(activeId);
  }, []);

  const switchAthlete = useCallback((id: string) => {
    setActiveAthlete(id);
    setActiveAthleteId(id);
  }, []);

  const createAthlete = useCallback((name: string): Athlete => {
    const athlete = createAthleteLib(name);
    setAthletes(getAthletes());
    return athlete;
  }, []);

  const deleteAthlete = useCallback(
    (id: string) => {
      deleteAthleteLib(id);
      const remaining = getAthletes();

      // If we deleted the active athlete, switch to another
      if (id === activeAthleteId) {
        if (remaining.length === 0) {
          const fallback = createAthleteLib("Mi atleta");
          setAthletes([fallback]);
          setActiveAthlete(fallback.id);
          setActiveAthleteId(fallback.id);
        } else {
          setAthletes(remaining);
          setActiveAthlete(remaining[0].id);
          setActiveAthleteId(remaining[0].id);
        }
      } else {
        setAthletes(remaining);
      }
    },
    [activeAthleteId]
  );

  const activeAthlete = athletes.find((a) => a.id === activeAthleteId) ?? null;

  return (
    <AthleteContext.Provider
      value={{
        athletes,
        activeAthleteId,
        activeAthlete,
        switchAthlete,
        createAthlete,
        deleteAthlete,
      }}
    >
      {children}
    </AthleteContext.Provider>
  );
}

export function useAthlete(): AthleteContextValue {
  const ctx = useContext(AthleteContext);
  if (!ctx) throw new Error("useAthlete must be used inside AthleteProvider");
  return ctx;
}
