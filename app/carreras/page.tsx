"use client";

import { useState, useEffect } from "react";
import { racesKey } from "@/lib/constants";
import { useAthlete } from "@/contexts/AthleteContext";
import AthleteSwitcher from "@/components/AthleteSwitcher";

export interface Race {
  id: string;
  name: string;
  type: "70.3" | "ironman" | "5k" | "10k" | "media-maraton" | "maraton" | "gran-fondo" | "medio-fondo" | "aguas-abiertas";
  date: string;
  location: string;
  priority: "A" | "B" | "C";
}

function weeksUntil(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(0, Math.round(diff / (7 * 24 * 60 * 60 * 1000)));
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/[0.07] bg-card p-5 ${className}`}>
      {children}
    </div>
  );
}

function Field({
  label, value, onChange, placeholder, type = "text", unit,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; unit?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 pr-10 text-sm font-medium text-foreground placeholder:text-muted-foreground/40 outline-none transition focus:border-sky-500/60 focus:bg-white/[0.08]"
        />
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/60">{unit}</span>}
      </div>
    </div>
  );
}

function SelectChip<T extends string>({
  options, value, onChange,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors border ${
            value === o.value
              ? o.color || "bg-sky-500/20 text-sky-300 border-sky-500/40"
              : "bg-white/[0.04] text-muted-foreground border-white/[0.08] hover:bg-white/[0.08]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const PRIORITY_COLORS: Record<string, string> = {
  A: "bg-red-500/20 text-red-300 border-red-500/40",
  B: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  C: "bg-slate-500/20 text-slate-300 border-slate-500/40",
};

const TYPE_COLORS: Record<string, string> = {
  "70.3":           "bg-sky-500/20 text-sky-300 border-sky-500/40",
  "ironman":        "bg-violet-500/20 text-violet-300 border-violet-500/40",
  "5k":             "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  "10k":            "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  "media-maraton":  "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  "maraton":        "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  "gran-fondo":     "bg-amber-500/20 text-amber-300 border-amber-500/40",
  "medio-fondo":    "bg-amber-500/20 text-amber-300 border-amber-500/40",
  "aguas-abiertas": "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
};

const TYPE_LABELS: Record<string, string> = {
  "70.3":           "70.3",
  "ironman":        "IRONMAN",
  "5k":             "5K",
  "10k":            "10K",
  "media-maraton":  "21.1km",
  "maraton":        "42.2km",
  "gran-fondo":     "Gran Fondo",
  "medio-fondo":    "Medio Fondo",
  "aguas-abiertas": "Aguas Abiertas",
};

const EMPTY_RACE: Omit<Race, "id"> = {
  name: "", type: "70.3", date: "", location: "", priority: "A",
};

export default function CarrerasPage() {
  const { activeAthleteId } = useAthlete();
  const [races, setRaces] = useState<Race[]>([]);
  const [form, setForm] = useState<Omit<Race, "id">>(EMPTY_RACE);
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!activeAthleteId) return;
    const stored = localStorage.getItem(racesKey(activeAthleteId));
    if (stored) {
      try { setRaces(JSON.parse(stored)); } catch { /* ignore */ }
    } else {
      setRaces([]);
    }
  }, [activeAthleteId]);

  function saveRaces(updated: Race[]) {
    if (!activeAthleteId) return;
    localStorage.setItem(racesKey(activeAthleteId), JSON.stringify(updated));
    setRaces(updated);
  }

  function addRace() {
    if (!form.name || !form.date) return;
    const updated = [...races, { ...form, id: Date.now().toString() }];
    saveRaces(updated);
    setForm(EMPTY_RACE);
    setAdding(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function removeRace(id: string) {
    saveRaces(races.filter((r) => r.id !== id));
  }

  const sorted = [...races].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.06] bg-background/80 px-5 py-3.5 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-500">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
            </svg>
          </div>
          <span className="text-sm font-bold tracking-wide text-foreground">TriTrack</span>
        </div>
        <AthleteSwitcher />
        <span className="text-xs text-muted-foreground">Carreras objetivo</span>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">

        {/* Info */}
        <Card className="flex gap-4 items-start">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 17l4-8 4 4 3-6 4 10" /><path d="M3 21h18" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Añade tus pruebas objetivo</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              La IA usará las fechas para calcular las semanas disponibles y estructurar las fases de preparación automáticamente.
            </p>
          </div>
        </Card>

        {/* Priority legend */}
        <div className="flex gap-2 px-1">
          {(["A", "B", "C"] as const).map((p) => (
            <div key={p} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${PRIORITY_COLORS[p]}`}>
              <span className="font-bold">{p}</span>
              <span className="text-[10px] opacity-80">
                {p === "A" ? "Objetivo principal" : p === "B" ? "Secundaria" : "Entrenamiento"}
              </span>
            </div>
          ))}
        </div>

        {/* Race list */}
        {sorted.length === 0 && !adding && (
          <Card className="flex flex-col items-center gap-3 py-10 text-center">
            <div className="text-4xl">🏁</div>
            <p className="text-sm font-medium text-foreground">Sin carreras aún</p>
            <p className="text-xs text-muted-foreground">Añade tu primera prueba objetivo para empezar a planificar</p>
          </Card>
        )}

        {sorted.map((race) => {
          const weeks = weeksUntil(race.date);
          const dateFormatted = new Date(race.date + "T00:00:00").toLocaleDateString("es-ES", {
            day: "numeric", month: "long", year: "numeric",
          });
          return (
            <Card key={race.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${PRIORITY_COLORS[race.priority]}`}>
                      {race.priority}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TYPE_COLORS[race.type]}`}>
                      {TYPE_LABELS[race.type] ?? race.type}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground truncate">{race.name}</p>
                  {race.location && (
                    <p className="text-xs text-muted-foreground mt-0.5">{race.location}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">{dateFormatted}</p>
                </div>
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <div className="text-right">
                    <div className="text-2xl font-bold text-foreground">{weeks}</div>
                    <div className="text-[10px] text-muted-foreground">semanas</div>
                  </div>
                  <button
                    onClick={() => removeRace(race.id)}
                    className="rounded-lg p-1.5 text-muted-foreground/40 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                    </svg>
                  </button>
                </div>
              </div>
              {/* Phase preview */}
              {weeks >= 8 && (
                <div className="mt-4 pt-4 border-t border-white/[0.06]">
                  <p className="text-[10px] text-muted-foreground mb-2 uppercase tracking-wide">Fases estimadas</p>
                  <PhaseBar weeks={weeks} />
                </div>
              )}
            </Card>
          );
        })}

        {/* Add form */}
        {adding && (
          <Card className="space-y-4">
            <p className="text-sm font-semibold text-foreground">Nueva carrera</p>
            <Field label="Nombre de la prueba" value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} placeholder="Ironman Barcelona 2026" />
            <Field label="Ubicación" value={form.location} onChange={(v) => setForm((f) => ({ ...f, location: v }))} placeholder="Barcelona, España" />
            <Field label="Fecha de la carrera" type="date" value={form.date} onChange={(v) => setForm((f) => ({ ...f, date: v }))} />
            <div className="space-y-3">
              <label className="text-xs font-medium text-muted-foreground">Tipo de prueba</label>
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 px-1">Triatlón</p>
                <SelectChip
                  options={[
                    { value: "70.3",     label: "70.3 — Medio Ironman",      color: TYPE_COLORS["70.3"] },
                    { value: "ironman",  label: "IRONMAN — Larga Distancia", color: TYPE_COLORS["ironman"] },
                  ]}
                  value={form.type}
                  onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                />
              </div>
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 px-1">Running</p>
                <SelectChip
                  options={[
                    { value: "5k",            label: "5K",             color: TYPE_COLORS["5k"] },
                    { value: "10k",           label: "10K",            color: TYPE_COLORS["10k"] },
                    { value: "media-maraton", label: "Media Maratón",  color: TYPE_COLORS["media-maraton"] },
                    { value: "maraton",       label: "Maratón",        color: TYPE_COLORS["maraton"] },
                  ]}
                  value={form.type}
                  onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                />
              </div>
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 px-1">Ciclismo</p>
                <SelectChip
                  options={[
                    { value: "medio-fondo", label: "Medio Fondo (~60km)", color: TYPE_COLORS["medio-fondo"] },
                    { value: "gran-fondo",  label: "Gran Fondo (100km+)", color: TYPE_COLORS["gran-fondo"] },
                  ]}
                  value={form.type}
                  onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                />
              </div>
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 px-1">Natación</p>
                <SelectChip
                  options={[
                    { value: "aguas-abiertas", label: "Aguas Abiertas", color: TYPE_COLORS["aguas-abiertas"] },
                  ]}
                  value={form.type}
                  onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Prioridad</label>
              <SelectChip
                options={[
                  { value: "A", label: "A — Principal", color: PRIORITY_COLORS.A },
                  { value: "B", label: "B — Secundaria", color: PRIORITY_COLORS.B },
                  { value: "C", label: "C — Entrenamiento", color: PRIORITY_COLORS.C },
                ]}
                value={form.priority}
                onChange={(v) => setForm((f) => ({ ...f, priority: v }))}
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => { setAdding(false); setForm(EMPTY_RACE); }}
                className="flex-1 rounded-2xl border border-white/[0.08] py-3 text-sm text-muted-foreground hover:bg-white/[0.04] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={addRace}
                disabled={!form.name || !form.date}
                className="flex-1 rounded-2xl py-3 text-sm font-semibold text-white disabled:opacity-40 transition-all"
                style={{ background: "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)" }}
              >
                Añadir carrera
              </button>
            </div>
          </Card>
        )}

        {/* Add button */}
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="w-full rounded-2xl py-4 text-sm font-semibold text-white transition-all active:scale-[0.98]"
            style={{
              background: saved
                ? "linear-gradient(135deg, #22c55e, #16a34a)"
                : "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)",
              boxShadow: "0 8px 32px rgba(56,189,248,0.2)",
            }}
          >
            {saved ? "✓  Carrera añadida" : "+ Añadir carrera"}
          </button>
        )}

      </main>
    </div>
  );
}

// ─── Phase bar preview ─────────────────────────────────────────────────────────

function PhaseBar({ weeks }: { weeks: number }) {
  const phases = [
    { name: "Base",  pct: 36, color: "bg-blue-500/70" },
    { name: "Build", pct: 36, color: "bg-emerald-500/70" },
    { name: "Pico",  pct: 18, color: "bg-orange-500/70" },
    { name: "Taper", pct: 10, color: "bg-red-500/70" },
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full gap-0.5">
        {phases.map((p) => (
          <div key={p.name} className={`h-full rounded-sm ${p.color}`} style={{ width: `${p.pct}%` }} />
        ))}
      </div>
      <div className="flex gap-3 flex-wrap">
        {phases.map((p) => (
          <div key={p.name} className="flex items-center gap-1.5">
            <div className={`h-2 w-2 rounded-full ${p.color}`} />
            <span className="text-[10px] text-muted-foreground">
              {p.name} · {Math.round(weeks * p.pct / 100)} sem
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
