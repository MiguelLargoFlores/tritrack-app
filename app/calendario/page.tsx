"use client";

import { useState, useEffect } from "react";
import { planKey, planRaceKey } from "@/lib/constants";
import { useAthlete } from "@/contexts/AthleteContext";
import AthleteSwitcher from "@/components/AthleteSwitcher";
import { SPORT_CONFIG, PHASE_COLORS, sessionToTcx, weeksUntil } from "@/lib/plan-engine";
import type { WeekPlan, Session } from "@/lib/plan-engine";
import type { Race } from "@/app/carreras/page";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

const ZONE_BAR_COLORS: Record<string, string> = {
  Z1: "bg-slate-500", Z2: "bg-blue-500", Z3: "bg-emerald-500",
  Z4: "bg-yellow-500", Z5: "bg-orange-500", Z6: "bg-red-500", Z7: "bg-pink-500",
};

// ─── Session card ─────────────────────────────────────────────────────────────

function SessionCard({ session, weekNum, raceName }: { session: Session; weekNum: number; raceName: string }) {
  const [open, setOpen] = useState(false);
  const cfg = SPORT_CONFIG[session.sport];
  const allBlocks = [session.detail.warmup, ...session.detail.mainSet, session.detail.cooldown];

  function exportTcx() {
    const xml = sessionToTcx(session, raceName, weekNum);
    downloadFile(xml, `S${weekNum}_${session.day}_${session.sport}.tcx`, "application/xml");
  }

  return (
    <div className={`rounded-2xl border overflow-hidden transition-all ${cfg.bg}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-start gap-3 p-3 text-left"
      >
        <span className="text-xl mt-0.5">{cfg.emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>
            <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${cfg.bg}`}>{session.intensity}</span>
          </div>
          <p className="text-xs text-foreground/80 mt-0.5 truncate">{session.type}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">{session.duration} min</p>
        </div>
        <svg
          viewBox="0 0 24 24"
          className={`h-4 w-4 flex-shrink-0 mt-1 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>

      {open && (
        <div className="border-t border-white/[0.08] px-3 pb-3 pt-2 space-y-3 bg-black/20">
          {/* Blocks */}
          <div className="space-y-2">
            {allBlocks.map((block, i) => (
              <div key={i} className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-semibold text-foreground/90">{block.name}</span>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {block.targetMetric && block.targetMetric !== "—" && (
                      <span className="font-mono text-[9px] text-sky-400 bg-sky-500/10 border border-sky-500/20 rounded px-1.5 py-0.5">{block.targetMetric}</span>
                    )}
                    <span className="text-[10px] text-muted-foreground">{block.duration}min</span>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground leading-relaxed">{block.description}</p>
              </div>
            ))}
          </div>

          {/* Zone distribution */}
          <div>
            <p className="text-[9px] uppercase tracking-wide text-muted-foreground mb-1.5">Zonas</p>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full gap-0.5 mb-1.5">
              {session.detail.zoneDistribution.map((z) => (
                <div key={z.zone} className={`h-full rounded-sm ${ZONE_BAR_COLORS[z.zone] || "bg-slate-500"} opacity-80`} style={{ width: `${z.pct}%` }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-2 gap-y-0.5">
              {session.detail.zoneDistribution.map((z) => (
                <span key={z.zone} className="text-[9px] text-muted-foreground">{z.zone} {z.pct}%</span>
              ))}
            </div>
          </div>

          {/* Export */}
          <button
            onClick={exportTcx}
            className="flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[10px] font-medium text-sky-400 hover:bg-sky-500/20 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Exportar .tcx
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function CalendarioPage() {
  const { activeAthleteId } = useAthlete();
  const [plan, setPlan]   = useState<WeekPlan[]>([]);
  const [race, setRace]   = useState<Race | null>(null);
  const [currentWeek, setCurrentWeek] = useState(1);

  useEffect(() => {
    if (!activeAthleteId) return;
    const stored = localStorage.getItem(planKey(activeAthleteId));
    if (stored) { try { setPlan(JSON.parse(stored)); } catch { /* ignore */ } } else { setPlan([]); }
    const r = localStorage.getItem(planRaceKey(activeAthleteId));
    if (r) { try { setRace(JSON.parse(r)); } catch { /* ignore */ } } else { setRace(null); }
    setCurrentWeek(1);
  }, [activeAthleteId]);

  if (!plan.length) {
    return (
      <div className="min-h-screen bg-background pb-28">
        <Header />
        <div className="mx-auto max-w-2xl px-4 pt-20 flex flex-col items-center gap-4 text-center">
          <div className="text-5xl">🗓️</div>
          <p className="text-sm font-semibold text-foreground">Sin plan generado</p>
          <p className="text-xs text-muted-foreground max-w-xs">Ve a la pestaña Planificación, selecciona una carrera y genera tu plan para ver la vista semanal.</p>
        </div>
      </div>
    );
  }

  const week = plan[currentWeek - 1];
  const weeksLeft = race ? weeksUntil(race.date) : 0;

  // Group sessions by day
  const byDay: Record<string, Session[]> = {};
  DAYS.forEach((d) => { byDay[d] = []; });
  week.sessions.forEach((s) => { if (byDay[s.day]) byDay[s.day].push(s); });

  const restDays = DAYS.filter((d) => byDay[d].length === 0);

  return (
    <div className="min-h-screen bg-background pb-28">
      <Header />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">

        {/* Week selector */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentWeek(Math.max(1, currentWeek - 1))}
            disabled={currentWeek === 1}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-muted-foreground hover:bg-white/[0.08] disabled:opacity-30 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${PHASE_COLORS[week.phase] || PHASE_COLORS["Base"]}`}>{week.phase}</span>
              <span className="text-sm font-bold text-foreground">Semana {week.week}</span>
              <span className="text-xs text-muted-foreground">de {plan.length}</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-xs text-muted-foreground">{week.totalHours}h · TSS {week.tss}</span>
              {race && <span className="text-xs text-muted-foreground">· {weeksLeft} sem para {race.name}</span>}
            </div>
          </div>

          <button
            onClick={() => setCurrentWeek(Math.min(plan.length, currentWeek + 1))}
            disabled={currentWeek === plan.length}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-muted-foreground hover:bg-white/[0.08] disabled:opacity-30 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        </div>

        {/* Progress bar */}
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-violet-500 transition-all duration-500"
              style={{ width: `${(currentWeek / plan.length) * 100}%` }}
            />
          </div>
          <div className="flex justify-between">
            <span className="text-[9px] text-muted-foreground">Inicio</span>
            <span className="text-[9px] text-muted-foreground">{Math.round((currentWeek / plan.length) * 100)}%</span>
            <span className="text-[9px] text-muted-foreground">Carrera</span>
          </div>
        </div>

        {/* Week summary chips */}
        <div className="flex gap-2 flex-wrap">
          {[
            { label: `${week.sessions.filter(s => s.sport === "natacion").length} nado`, color: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20" },
            { label: `${week.sessions.filter(s => s.sport === "ciclismo" || s.sport === "transicion").length} bici`, color: "text-sky-400 bg-sky-500/10 border-sky-500/20" },
            { label: `${week.sessions.filter(s => s.sport === "carrera").length} carrera`, color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
            ...(week.sessions.some(s => s.sport === "fuerza") ? [{ label: `${week.sessions.filter(s => s.sport === "fuerza").length} fuerza`, color: "text-violet-400 bg-violet-500/10 border-violet-500/20" }] : []),
            ...(restDays.length > 0 ? [{ label: `${restDays.length} descanso`, color: "text-slate-400 bg-slate-500/10 border-slate-500/20" }] : []),
          ].map((chip) => (
            <span key={chip.label} className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${chip.color}`}>{chip.label}</span>
          ))}
        </div>

        {/* Days */}
        {DAYS.map((day) => {
          const daySessions = byDay[day];
          const isRest = daySessions.length === 0;
          return (
            <div key={day}>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-bold text-foreground w-20">{day}</span>
                <div className="flex-1 h-px bg-white/[0.05]" />
                {isRest && <span className="text-[10px] text-muted-foreground/60">Descanso</span>}
              </div>
              {isRest ? (
                <div className="rounded-2xl border border-white/[0.04] bg-white/[0.01] px-4 py-3 flex items-center gap-3">
                  <span className="text-lg">😴</span>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Día de descanso</p>
                    <p className="text-[10px] text-muted-foreground/60">Recuperación y adaptación</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {daySessions.map((session, i) => (
                    <SessionCard key={i} session={session} weekNum={week.week} raceName={race?.name || "Plan"} />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Week navigation bottom */}
        <div className="flex gap-3 pt-2">
          <button
            onClick={() => setCurrentWeek(Math.max(1, currentWeek - 1))}
            disabled={currentWeek === 1}
            className="flex-1 rounded-2xl border border-white/[0.08] py-3 text-xs font-medium text-muted-foreground hover:bg-white/[0.04] disabled:opacity-30 transition-colors"
          >
            ← Semana anterior
          </button>
          <button
            onClick={() => setCurrentWeek(Math.min(plan.length, currentWeek + 1))}
            disabled={currentWeek === plan.length}
            className="flex-1 rounded-2xl border border-white/[0.08] py-3 text-xs font-medium text-muted-foreground hover:bg-white/[0.04] disabled:opacity-30 transition-colors"
          >
            Semana siguiente →
          </button>
        </div>

      </main>
    </div>
  );
}

function Header() {
  return (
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
      <span className="text-xs text-muted-foreground">Vista semanal</span>
    </header>
  );
}
