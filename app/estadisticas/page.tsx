"use client";

import { useState, useEffect } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
  LineChart, Line, ReferenceLine, Area, AreaChart, CartesianGrid,
} from "recharts";
import { planKey, planRaceKey, actualTssKey, planStartKey } from "@/lib/constants";
import { useAthlete } from "@/contexts/AthleteContext";
import AthleteSwitcher from "@/components/AthleteSwitcher";
import type { WeekPlan } from "@/lib/plan-engine";
import { calcActualLoad, getPlanStartMonday } from "@/lib/strava-sync";

// ─── Custom tooltip ────────────────────────────────────────────────────────────

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/[0.10] bg-[#1a1d27]/95 p-3 backdrop-blur shadow-xl">
      <p className="text-xs font-bold text-foreground mb-2">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-[11px] text-muted-foreground">{p.name}:</span>
          <span className="text-[11px] font-semibold text-foreground">{typeof p.value === "number" ? Math.round(p.value * 10) / 10 : p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Section card ─────────────────────────────────────────────────────────────

function ChartCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-card p-5">
      <div className="mb-4">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// ─── Phase color map ──────────────────────────────────────────────────────────

const PHASE_HEX: Record<string, string> = {
  Base: "#38bdf8", Build: "#34d399", Pico: "#fb923c", Taper: "#f87171", Descarga: "#64748b",
};

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function EstadisticasPage() {
  const { activeAthleteId } = useAthlete();
  const [plan, setPlan]       = useState<WeekPlan[]>([]);
  const [race, setRace]       = useState<{ name: string; type: string } | null>(null);
  const [view, setView]       = useState<"volumen" | "carga" | "deportes">("volumen");
  const [actualTss, setActualTss] = useState<Record<number, number>>({});
  const [currentWeekNum, setCurrentWeekNum] = useState<number | null>(null);

  useEffect(() => {
    if (!activeAthleteId) return;
    const stored = localStorage.getItem(planKey(activeAthleteId));
    if (stored) { try { setPlan(JSON.parse(stored)); } catch { /* ignore */ } } else { setPlan([]); }
    const r = localStorage.getItem(planRaceKey(activeAthleteId));
    if (r) { try { setRace(JSON.parse(r)); } catch { /* ignore */ } } else { setRace(null); }
    const tss = localStorage.getItem(actualTssKey(activeAthleteId));
    if (tss) { try { setActualTss(JSON.parse(tss)); } catch { /* ignore */ } }
    const planStart = localStorage.getItem(planStartKey(activeAthleteId));
    const monday = getPlanStartMonday(planStart ?? undefined);
    const now = new Date();
    const diffMs = now.getTime() - monday.getTime();
    const weekNum = Math.max(1, Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000)) + 1);
    setCurrentWeekNum(weekNum);
  }, [activeAthleteId]);

  if (!plan.length) {
    return (
      <div className="min-h-screen bg-background pb-28">
        <Header />
        <div className="mx-auto max-w-2xl px-4 pt-20 flex flex-col items-center gap-4 text-center">
          <div className="text-5xl">📊</div>
          <p className="text-sm font-semibold text-foreground">Sin plan generado</p>
          <p className="text-xs text-muted-foreground max-w-xs">Ve a la pestaña Planificación, selecciona una carrera y genera tu plan para ver los gráficos de carga y volumen.</p>
        </div>
      </div>
    );
  }

  // ── Data transforms ──────────────────────────────────────────────────────────

  const volumeData = plan.map((w) => {
    const swim = w.sessions.filter((s) => s.sport === "natacion").reduce((a, s) => a + s.duration, 0) / 60;
    const bike = w.sessions.filter((s) => s.sport === "ciclismo" || s.sport === "transicion").reduce((a, s) => a + s.duration, 0) / 60;
    const run  = w.sessions.filter((s) => s.sport === "carrera").reduce((a, s) => a + s.duration, 0) / 60;
    const str  = w.sessions.filter((s) => s.sport === "fuerza").reduce((a, s) => a + s.duration, 0) / 60;
    return {
      name: `S${w.week}`,
      Natación: Math.round(swim * 10) / 10,
      Ciclismo: Math.round(bike * 10) / 10,
      Carrera:  Math.round(run * 10) / 10,
      Fuerza:   Math.round(str * 10) / 10,
      total:    w.totalHours,
      phase:    w.phase,
    };
  });

  const actualLoad = calcActualLoad(actualTss, plan.length);
  const hasActualData = Object.keys(actualTss).length > 0;

  const loadData = plan.map((w) => {
    const actual = actualLoad.find((a) => a.week === w.week);
    const isFuture = currentWeekNum !== null && w.week > currentWeekNum;
    return {
      name: `S${w.week}`,
      "CTL plan":  w.ctl,
      "ATL plan":  w.atl,
      "TSB plan":  w.tsb,
      TSS:         w.tss,
      ...(hasActualData && !isFuture && actual && actual.tss > 0
        ? { "CTL real": actual.ctl, "ATL real": actual.atl, "TSB real": actual.tsb, "TSS real": actual.tss }
        : {}),
      phase:       w.phase,
      isCurrent:   currentWeekNum === w.week,
    };
  });

  const sportTotals = {
    Natación: plan.reduce((a, w) => a + w.sessions.filter((s) => s.sport === "natacion").reduce((b, s) => b + s.duration, 0), 0),
    Ciclismo: plan.reduce((a, w) => a + w.sessions.filter((s) => s.sport === "ciclismo" || s.sport === "transicion").reduce((b, s) => b + s.duration, 0), 0),
    Carrera:  plan.reduce((a, w) => a + w.sessions.filter((s) => s.sport === "carrera").reduce((b, s) => b + s.duration, 0), 0),
    Fuerza:   plan.reduce((a, w) => a + w.sessions.filter((s) => s.sport === "fuerza").reduce((b, s) => b + s.duration, 0), 0),
  };
  const totalMin = Object.values(sportTotals).reduce((a, b) => a + b, 0);

  const sportDistData = Object.entries(sportTotals).map(([name, min]) => ({
    name, horas: Math.round(min / 60 * 10) / 10, pct: Math.round(min / totalMin * 100),
  }));

  // Phase summary
  const phaseSummary = plan.reduce((acc, w) => {
    const phase = w.phase;
    if (!acc[phase]) acc[phase] = { weeks: 0, hours: 0, maxTss: 0 };
    acc[phase].weeks += 1;
    acc[phase].hours += w.totalHours;
    acc[phase].maxTss = Math.max(acc[phase].maxTss, w.tss);
    return acc;
  }, {} as Record<string, { weeks: number; hours: number; maxTss: number }>);

  const peakWeek = plan.reduce((a, b) => (a.totalHours > b.totalHours ? a : b));
  const maxCTL   = Math.max(...plan.map((w) => w.ctl));

  return (
    <div className="min-h-screen bg-background pb-28">
      <Header />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">

        {/* Race name */}
        {race && (
          <div className="flex items-center gap-2 px-1">
            <div className="h-2 w-2 rounded-full bg-sky-400" />
            <span className="text-xs text-muted-foreground">Plan para <span className="text-foreground font-medium">{race.name}</span> · {plan.length} semanas</span>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Horas totales", value: `${Math.round(plan.reduce((a, w) => a + w.totalHours, 0))}h`, color: "text-sky-400" },
            { label: "Semana pico", value: `S${peakWeek.week} · ${peakWeek.totalHours}h`, color: "text-amber-400" },
            { label: "CTL máximo", value: maxCTL.toString(), color: "text-emerald-400" },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-white/[0.07] bg-card p-4 text-center">
              <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Phase summary */}
        <ChartCard title="Fases de preparación" sub="Distribución de semanas, horas y TSS máximo por fase">
          <div className="space-y-2">
            {Object.entries(phaseSummary).map(([phase, data]) => (
              <div key={phase} className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
                <div className="h-3 w-3 rounded-full flex-shrink-0" style={{ background: PHASE_HEX[phase] || "#64748b" }} />
                <span className="text-xs font-semibold text-foreground w-16">{phase}</span>
                <span className="text-xs text-muted-foreground">{data.weeks} sem</span>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-xs text-muted-foreground">{Math.round(data.hours)}h</span>
                <span className="ml-auto text-[10px] text-muted-foreground">TSS pico {data.maxTss}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        {/* View tabs */}
        <div className="flex gap-2 rounded-2xl border border-white/[0.07] bg-card p-1.5">
          {(["volumen", "carga", "deportes"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`flex-1 rounded-xl py-2 text-xs font-medium transition-all capitalize ${view === v ? "bg-white/[0.10] text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {v === "volumen" ? "Volumen" : v === "carga" ? "Carga (CTL/ATL)" : "Deportes"}
            </button>
          ))}
        </div>

        {/* Volume chart */}
        {view === "volumen" && (
          <ChartCard title="Volumen semanal" sub="Horas por deporte y semana a lo largo de todo el plan">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={volumeData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={Math.floor(plan.length / 8)} />
                <YAxis tick={{ fontSize: 9, fill: "#64748b" }} unit="h" />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 10, color: "#64748b", paddingTop: 8 }} />
                <Bar dataKey="Natación" stackId="a" fill="#22d3ee" radius={[0,0,0,0]} />
                <Bar dataKey="Ciclismo" stackId="a" fill="#38bdf8" />
                <Bar dataKey="Carrera"  stackId="a" fill="#34d399" />
                <Bar dataKey="Fuerza"   stackId="a" fill="#a78bfa" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>

            {/* Weekly total line overlay hint */}
            <div className="mt-3 pt-3 border-t border-white/[0.05]">
              <p className="text-[10px] text-muted-foreground">Semana con mayor volumen: <span className="text-foreground font-medium">S{peakWeek.week} — {peakWeek.totalHours}h</span></p>
            </div>
          </ChartCard>
        )}

        {/* CTL / ATL / TSB chart */}
        {view === "carga" && (
          <>
            {hasActualData && (
              <div className="flex items-center gap-4 px-1">
                <div className="flex items-center gap-1.5"><div className="h-0.5 w-5 bg-sky-400/40 border-dashed border border-sky-400/40 rounded" /><span className="text-[10px] text-muted-foreground">Plan</span></div>
                <div className="flex items-center gap-1.5"><div className="h-1 w-5 bg-sky-400 rounded" /><span className="text-[10px] text-muted-foreground">Real (Strava)</span></div>
              </div>
            )}

            <ChartCard title="CTL — Forma crónica" sub="Fitness acumulado. Cuanto más alto, mejor base aeróbica.">
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={loadData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ctlGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="ctlRealGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={Math.floor(plan.length / 8)} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
                  <Tooltip content={<CustomTooltip />} />
                  {currentWeekNum && <ReferenceLine x={`S${currentWeekNum}`} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 3" label={{ value: "hoy", fill: "#64748b", fontSize: 8, position: "insideTopRight" }} />}
                  <Area type="monotone" dataKey="CTL plan" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="4 3" fill="url(#ctlGrad)" dot={false} strokeOpacity={0.5} />
                  {hasActualData && <Area type="monotone" dataKey="CTL real" stroke="#38bdf8" strokeWidth={2.5} fill="url(#ctlRealGrad)" dot={false} connectNulls />}
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="ATL — Fatiga aguda" sub="Carga semanal reciente. Picos altos = cansancio. Se reduce en taper.">
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={loadData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="atlGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#fb923c" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#fb923c" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="atlRealGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#fb923c" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#fb923c" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={Math.floor(plan.length / 8)} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
                  <Tooltip content={<CustomTooltip />} />
                  {currentWeekNum && <ReferenceLine x={`S${currentWeekNum}`} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 3" />}
                  <Area type="monotone" dataKey="ATL plan" stroke="#fb923c" strokeWidth={1.5} strokeDasharray="4 3" fill="url(#atlGrad)" dot={false} strokeOpacity={0.5} />
                  {hasActualData && <Area type="monotone" dataKey="ATL real" stroke="#fb923c" strokeWidth={2.5} fill="url(#atlRealGrad)" dot={false} connectNulls />}
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="TSB — Forma / Frescura" sub="TSB = CTL − ATL. Positivo = fresco para competir. Negativo = cargado. Objetivo en carrera: +5 a +20.">
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={loadData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={Math.floor(plan.length / 8)} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={0}  stroke="rgba(255,255,255,0.15)" strokeDasharray="3 3" />
                  <ReferenceLine y={5}  stroke="#34d399" strokeDasharray="2 4" label={{ value: "óptimo ↑", fill: "#34d399", fontSize: 8, position: "insideTopRight" }} />
                  <ReferenceLine y={20} stroke="#34d399" strokeDasharray="2 4" label={{ value: "óptimo ↓", fill: "#34d399", fontSize: 8, position: "insideBottomRight" }} />
                  {currentWeekNum && <ReferenceLine x={`S${currentWeekNum}`} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 3" />}
                  <Line type="monotone" dataKey="TSB plan" stroke="#a78bfa" strokeWidth={1.5} strokeDasharray="4 3" dot={false} strokeOpacity={0.5} />
                  {hasActualData && <Line type="monotone" dataKey="TSB real" stroke="#a78bfa" strokeWidth={2.5} dot={false} connectNulls />}
                </LineChart>
              </ResponsiveContainer>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 pt-3 border-t border-white/[0.05]">
                <div className="flex items-center gap-1.5"><div className="h-2 w-4 rounded-full bg-emerald-500/60" /><span className="text-[10px] text-muted-foreground">Zona óptima de carrera (+5 a +20)</span></div>
                <div className="flex items-center gap-1.5"><div className="h-2 w-4 rounded-full bg-violet-400/40" /><span className="text-[10px] text-muted-foreground">Plan</span></div>
                {hasActualData && <div className="flex items-center gap-1.5"><div className="h-2 w-4 rounded-full bg-violet-400" /><span className="text-[10px] text-muted-foreground">Real</span></div>}
              </div>
            </ChartCard>

            {!hasActualData && (
              <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 px-4 py-3 flex items-center gap-3">
                <svg viewBox="0 0 24 24" className="h-5 w-5 flex-shrink-0 text-orange-400" fill="currentColor">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/>
                </svg>
                <p className="text-xs text-muted-foreground">Conecta Strava y usa <span className="text-orange-300 font-medium">Sync</span> en la pestaña Plan para ver tu CTL/ATL/TSB real frente al planificado.</p>
              </div>
            )}
          </>
        )}

        {/* Sport distribution */}
        {view === "deportes" && (
          <>
            <ChartCard title="Distribución total por deporte" sub="Horas y porcentaje del plan completo">
              <div className="space-y-3 mb-5">
                {sportDistData.map((s) => {
                  const colors: Record<string, string> = { Natación: "#22d3ee", Ciclismo: "#38bdf8", Carrera: "#34d399", Fuerza: "#a78bfa" };
                  return (
                    <div key={s.name}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-foreground">{s.name}</span>
                        <span className="text-xs text-muted-foreground">{s.horas}h · {s.pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.05]">
                        <div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: colors[s.name] || "#64748b" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={sportDistData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} unit="h" />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="horas" name="Horas" radius={[4,4,0,0]}>
                    {sportDistData.map((entry) => {
                      const fill: Record<string, string> = { Natación: "#22d3ee", Ciclismo: "#38bdf8", Carrera: "#34d399", Fuerza: "#a78bfa" };
                      return <rect key={entry.name} fill={fill[entry.name] || "#64748b"} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Volumen por deporte y fase" sub="Cómo evoluciona la distribución a lo largo de la preparación">
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={volumeData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={Math.floor(plan.length / 8)} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} unit="h" />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10, color: "#64748b" }} />
                  <Line type="monotone" dataKey="Natación" stroke="#22d3ee" strokeWidth={1.5} dot={false} />
                  <Line type="monotone" dataKey="Ciclismo" stroke="#38bdf8" strokeWidth={1.5} dot={false} />
                  <Line type="monotone" dataKey="Carrera"  stroke="#34d399" strokeWidth={1.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </>
        )}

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
      <span className="text-xs text-muted-foreground">Estadísticas</span>
    </header>
  );
}
