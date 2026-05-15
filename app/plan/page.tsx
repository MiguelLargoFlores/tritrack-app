"use client";

import { useState, useEffect } from "react";
import { profileKey, racesKey, planKey, planRaceKey, planRacesKey, planStartKey } from "@/lib/constants";
import { useAthlete } from "@/contexts/AthleteContext";
import AthleteSwitcher from "@/components/AthleteSwitcher";
import type { AthleteProfile } from "@/app/page";
import type { Race } from "@/app/carreras/page";
import { buildPlan, buildCombinedPlan, SPORT_CONFIG, PHASE_COLORS, sessionToTcx, planToIcs, weeksUntil, adaptWeekFromCompliance } from "@/lib/plan-engine";
import type { WeekPlan, Session, DetailedSession } from "@/lib/plan-engine";
import { saveWeekLog, loadWeekLog, analyzeCompliance } from "@/lib/compliance";
import type { WeekLog, SessionLog, SessionStatus } from "@/lib/compliance";
import { getStravaToken, fetchRecentActivities } from "@/lib/strava";
import { syncActivitiesToPlan, getPlanStartMonday } from "@/lib/strava-sync";
import { saveWellness, loadTodayWellness, loadRecentWellness } from "@/lib/wellness";
import type { WellnessEntry } from "@/lib/wellness";
import { aiNotesKey } from "@/lib/constants";

// ─── Helpers ───────────────────────────────────────────────────────────────────

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-white/[0.07] bg-card p-5 ${className}`}>{children}</div>;
}

// ─── Zone bar ─────────────────────────────────────────────────────────────────

const ZONE_BAR_COLORS: Record<string, string> = {
  Z1: "bg-slate-500", Z2: "bg-blue-500", Z3: "bg-emerald-500",
  Z4: "bg-yellow-500", Z5: "bg-orange-500", Z6: "bg-red-500", Z7: "bg-pink-500",
};

function ZoneDistribution({ zones }: { zones: DetailedSession["zoneDistribution"] }) {
  return (
    <div className="space-y-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full gap-0.5">
        {zones.map((z) => (
          <div key={z.zone} className={`h-full rounded-sm ${ZONE_BAR_COLORS[z.zone] || "bg-slate-500"} opacity-80`} style={{ width: `${z.pct}%` }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {zones.map((z) => (
          <div key={z.zone} className="flex items-center gap-1.5">
            <div className={`h-2 w-2 rounded-full ${ZONE_BAR_COLORS[z.zone] || "bg-slate-500"} opacity-80`} />
            <span className="text-[10px] text-muted-foreground">{z.zone} · {z.minutes}min ({z.pct}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Session detail panel ─────────────────────────────────────────────────────

function SessionDetail({ session, weekNum, raceName }: { session: Session; weekNum: number; raceName: string }) {
  const { detail } = session;
  const allBlocks = [detail.warmup, ...detail.mainSet, detail.cooldown];

  function exportTcx() {
    const xml = sessionToTcx(session, raceName, weekNum);
    downloadFile(xml, `S${weekNum}_${session.day}_${session.sport}.tcx`, "application/xml");
  }

  return (
    <div className="border-t border-white/[0.06] bg-white/[0.01] px-4 py-4 space-y-4">
      {/* Blocks */}
      <div className="space-y-2">
        {allBlocks.map((block, i) => {
          const isWarmup  = i === 0;
          const isCooldown = i === allBlocks.length - 1;
          const blockColor = isWarmup ? "border-l-slate-500/40" : isCooldown ? "border-l-slate-500/40" : `border-l-${["blue","emerald","yellow","orange","red"][block.zone - 1] || "blue"}-500/60`;
          return (
            <div key={i} className={`rounded-xl bg-white/[0.03] border border-white/[0.06] border-l-2 ${blockColor} px-3 py-2.5`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-foreground/90">{block.name}</span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {block.targetMetric && block.targetMetric !== "—" && (
                    <span className="font-mono text-[10px] text-sky-400 bg-sky-500/10 border border-sky-500/20 rounded px-1.5 py-0.5">{block.targetMetric}</span>
                  )}
                  <span className="text-[10px] text-muted-foreground">{block.duration}min</span>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{block.description}</p>
            </div>
          );
        })}
      </div>

      {/* Zone distribution */}
      <div>
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Distribución por zonas</p>
        <ZoneDistribution zones={detail.zoneDistribution} />
      </div>

      {/* Export session */}
      <button
        onClick={exportTcx}
        className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-400 hover:bg-sky-500/20 transition-colors"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        Exportar entreno (.tcx para Garmin / TrainingPeaks)
      </button>
    </div>
  );
}

// ─── Session row ──────────────────────────────────────────────────────────────

function SessionRow({ session, weekNum, raceName }: { session: Session; weekNum: number; raceName: string }) {
  const [open, setOpen] = useState(false);
  const cfg = SPORT_CONFIG[session.sport];

  return (
    <div className="border-b border-white/[0.04] last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors text-left"
      >
        <div className="flex-shrink-0 w-16 text-[10px] text-muted-foreground pt-0.5">{session.day}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm">{cfg.emoji}</span>
            <span className={`text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>
            <span className="text-xs text-muted-foreground">·</span>
            <span className="text-xs text-foreground/80">{session.type}</span>
            <span className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] ${cfg.bg}`}>{session.intensity}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{session.duration}min</p>
        </div>
        <svg
          viewBox="0 0 24 24"
          className={`h-4 w-4 flex-shrink-0 self-center text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      {open && <SessionDetail session={session} weekNum={weekNum} raceName={raceName} />}
    </div>
  );
}

// ─── Compliance panel ─────────────────────────────────────────────────────────

const STATUS_OPTIONS: { value: SessionStatus; label: string; color: string; bg: string }[] = [
  { value: "done",    label: "Hecha",    color: "text-emerald-300", bg: "border-emerald-500/40 bg-emerald-500/15" },
  { value: "partial", label: "Parcial",  color: "text-amber-300",   bg: "border-amber-500/40 bg-amber-500/15" },
  { value: "skipped", label: "No hecha", color: "text-red-300",     bg: "border-red-500/40 bg-red-500/15" },
];

interface CompliancePanelProps {
  week: WeekPlan;
  savedLog: WeekLog | undefined;
  draft: { weekNum: number; logs: SessionLog[]; generalNote: string } | null;
  onDraftChange: (d: { weekNum: number; logs: SessionLog[]; generalNote: string }) => void;
  onSave: () => void;
  onApplyAdaptation: () => void;
  hasNextWeek: boolean;
}

function CompliancePanel({ week, savedLog, draft, onDraftChange, onSave, onApplyAdaptation, hasNextWeek }: CompliancePanelProps) {
  const sessions = week.sessions;

  function setStatus(idx: number, status: SessionStatus) {
    if (!draft) return;
    const logs = draft.logs.map((l) => l.sessionIndex === idx ? { ...l, status } : l);
    onDraftChange({ ...draft, logs });
  }

  function setNote(idx: number, note: string) {
    if (!draft) return;
    const logs = draft.logs.map((l) => l.sessionIndex === idx ? { ...l, note } : l);
    onDraftChange({ ...draft, logs });
  }

  // Show saved analysis if log exists and not currently editing
  if (!draft && savedLog) {
    const analysis = analyzeCompliance(savedLog, sessions);
    const pct = Math.round(analysis.complianceRate * 100);
    const pctColor = pct >= 90 ? "text-emerald-300" : pct >= 60 ? "text-amber-300" : "text-red-300";
    return (
      <div className="border-t border-white/[0.06] bg-white/[0.01] px-4 py-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className={`text-2xl font-bold ${pctColor}`}>{pct}%</div>
          <div className="flex-1">
            <p className="text-xs font-semibold text-foreground">Semana registrada</p>
            <p className="text-[11px] text-muted-foreground">{analysis.summary}</p>
          </div>
        </div>
        {(analysis.hasInjury || analysis.hasFatigue) && (
          <div className="flex flex-wrap gap-1.5">
            {analysis.hasInjury  && <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[10px] text-red-300">⚠️ Posible lesión</span>}
            {analysis.hasFatigue && <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">😴 Fatiga detectada</span>}
            {analysis.injuredSports.map((s) => (
              <span key={s} className="rounded-full border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-[10px] text-orange-300">
                {SPORT_CONFIG[s as keyof typeof SPORT_CONFIG]?.emoji} {SPORT_CONFIG[s as keyof typeof SPORT_CONFIG]?.label} reducido
              </span>
            ))}
          </div>
        )}
        {hasNextWeek && (
          <button
            onClick={onApplyAdaptation}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 py-2.5 text-xs font-semibold text-violet-300 hover:bg-violet-500/20 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
            </svg>
            Adaptar semana {week.week + 1} con este cumplimiento
          </button>
        )}
      </div>
    );
  }

  if (!draft) return null;

  return (
    <div className="border-t border-white/[0.06] bg-white/[0.01] px-4 py-4 space-y-4">
      <p className="text-xs font-semibold text-foreground">¿Cómo fue la semana?</p>

      {/* Per-session status */}
      <div className="space-y-3">
        {sessions.map((session, idx) => {
          const cfg = SPORT_CONFIG[session.sport];
          const sLog = draft.logs.find((l) => l.sessionIndex === idx);
          const currentStatus = sLog?.status ?? "done";
          return (
            <div key={idx} className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-sm">{cfg.emoji}</span>
                <span className={`text-xs font-semibold ${cfg.color}`}>{session.day}</span>
                <span className="text-xs text-muted-foreground truncate flex-1">{session.type}</span>
                <span className="text-[10px] text-muted-foreground">{session.duration}min</span>
              </div>
              <div className="flex gap-1.5">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setStatus(idx, opt.value)}
                    className={`flex-1 rounded-lg border py-1.5 text-[10px] font-semibold transition-colors ${
                      currentStatus === opt.value ? `${opt.bg} ${opt.color}` : "border-white/[0.08] text-muted-foreground hover:bg-white/[0.04]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {(currentStatus === "partial" || currentStatus === "skipped") && (
                <input
                  type="text"
                  value={sLog?.note ?? ""}
                  onChange={(e) => setNote(idx, e.target.value)}
                  placeholder="¿Por qué? (lesión, cansancio, tiempo...)"
                  className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-sky-500/40"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* General note */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Nota general (lesiones, fatiga, sensaciones...)</label>
        <textarea
          value={draft.generalNote}
          onChange={(e) => onDraftChange({ ...draft, generalNote: e.target.value })}
          placeholder="Ej: rodilla derecha algo molesta desde el miércoles, el resto bien"
          rows={2}
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] text-foreground placeholder:text-muted-foreground/40 outline-none resize-none focus:border-sky-500/40"
        />
      </div>

      <button
        onClick={onSave}
        className="w-full rounded-xl py-2.5 text-xs font-semibold text-white transition-all"
        style={{ background: "linear-gradient(135deg,#38bdf8,#818cf8)" }}
      >
        Guardar registro
      </button>
    </div>
  );
}

// ─── AI types ────────────────────────────────────────────────────────────────

interface AiPlanNotes {
  planOverview: string;
  weekNotes: { week: number; note: string; focus: string }[];
}

interface AiAdaptResult {
  volumeMultiplier: number;
  removeIntensity: boolean;
  note: string;
  adjustedTss: number;
  sessionAdjustments: { day: string; change: string; reason: string }[];
  keyFocus: string;
}

// ─── Wellness widget ──────────────────────────────────────────────────────────

const WELLNESS_LABELS: Record<string, { label: string; low: string; high: string }> = {
  fatigue:  { label: "Fatiga",        low: "Fresco",    high: "Muy cansado" },
  sleep:    { label: "Sueño",         low: "Muy malo",  high: "Excelente"   },
  soreness: { label: "Dolor muscular",low: "Sin dolor", high: "Muy dolorido"},
  mood:     { label: "Estado ánimo",  low: "Bajo",      high: "Excelente"   },
};

function WellnessSlider({ field, value, onChange }: { field: string; value: number; onChange: (v: number) => void }) {
  const meta = WELLNESS_LABELS[field];
  const colors = field === "fatigue" || field === "soreness"
    ? ["bg-emerald-500","bg-emerald-400","bg-yellow-400","bg-orange-400","bg-red-500"]
    : ["bg-red-500","bg-orange-400","bg-yellow-400","bg-emerald-400","bg-emerald-500"];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-foreground/80">{meta.label}</span>
        <div className="flex gap-1">
          {[1,2,3,4,5].map((v) => (
            <button
              key={v}
              onClick={() => onChange(v)}
              className={`h-5 w-5 rounded-full border transition-all text-[9px] font-bold ${
                value === v ? `${colors[v-1]} border-transparent text-white` : "border-white/20 text-muted-foreground hover:border-white/40"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-between text-[9px] text-muted-foreground/50">
        <span>{meta.low}</span><span>{meta.high}</span>
      </div>
    </div>
  );
}

function WellnessWidget({ athleteId }: { athleteId: string }) {
  const today = new Date().toISOString().split("T")[0];
  const existing = loadTodayWellness(athleteId);
  const [saved, setSaved] = useState(!!existing);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Omit<WellnessEntry, "date">>({
    fatigue: existing?.fatigue ?? 3,
    sleep: existing?.sleep ?? 3,
    soreness: existing?.soreness ?? 1,
    mood: existing?.mood ?? 3,
    note: existing?.note ?? "",
  });

  function handleSave() {
    saveWellness(athleteId, { ...draft, date: today });
    setSaved(true);
    setOpen(false);
  }

  const avgStress = (draft.fatigue + draft.soreness) / 2;
  const stressColor = avgStress >= 4 ? "text-red-400" : avgStress >= 3 ? "text-amber-400" : "text-emerald-400";
  const stressLabel = avgStress >= 4 ? "Alta carga" : avgStress >= 3 ? "Carga moderada" : "Bien recuperado";

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-card overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 p-4 hover:bg-white/[0.02] transition-colors text-left"
      >
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-lg">
          {saved ? "✅" : "📊"}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">Bienestar de hoy</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {saved ? <span className={stressColor}>{stressLabel} · {today}</span> : "Registra cómo te sientes"}
          </p>
        </div>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      {open && (
        <div className="border-t border-white/[0.06] px-4 py-4 space-y-4">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">¿Cómo estás hoy? (usado para adaptar entrenamientos con IA)</p>
          {(["fatigue","sleep","soreness","mood"] as const).map((f) => (
            <WellnessSlider
              key={f}
              field={f}
              value={draft[f]}
              onChange={(v) => setDraft((d) => ({ ...d, [f]: v }))}
            />
          ))}
          <textarea
            value={draft.note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            placeholder="Nota opcional (lesión, estrés, viaje...)"
            rows={2}
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] text-foreground placeholder:text-muted-foreground/40 outline-none resize-none focus:border-violet-500/40"
          />
          <button
            onClick={handleSave}
            className="w-full rounded-xl py-2.5 text-xs font-semibold text-white transition-all"
            style={{ background: "linear-gradient(135deg,#a78bfa,#818cf8)" }}
          >
            Guardar bienestar
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function PlanPage() {
  const { activeAthleteId } = useAthlete();
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedRace, setSelectedRace] = useState<Race | null>(null);
  const [planRaces, setPlanRaces] = useState<Race[]>([]); // races used in combined plan
  const [plan, setPlan] = useState<WeekPlan[]>([]);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(1);
  const [exporting, setExporting] = useState(false);
  const [weekLogs, setWeekLogs] = useState<Record<number, WeekLog>>({});
  const [complianceOpen, setComplianceOpen] = useState<number | null>(null);
  const [draftLog, setDraftLog] = useState<{ weekNum: number; logs: SessionLog[]; generalNote: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [aiNotes, setAiNotes] = useState<AiPlanNotes | null>(null);
  const [aiNotesLoading, setAiNotesLoading] = useState(false);
  const [aiNotesError, setAiNotesError] = useState<string | null>(null);
  const [aiAdapting, setAiAdapting] = useState<number | null>(null);
  const [aiAdaptResult, setAiAdaptResult] = useState<{ weekNum: number; result: AiAdaptResult } | null>(null);

  useEffect(() => {
    if (!activeAthleteId) return;
    const p = localStorage.getItem(profileKey(activeAthleteId));
    if (p) { try { setProfile(JSON.parse(p)); } catch { /* ignore */ } } else { setProfile(null); }
    const r = localStorage.getItem(racesKey(activeAthleteId));
    if (r) { try { setRaces(JSON.parse(r)); } catch { /* ignore */ } } else { setRaces([]); }
    const savedPlan = localStorage.getItem(planKey(activeAthleteId));
    if (savedPlan) { try { setPlan(JSON.parse(savedPlan)); } catch { /* ignore */ } } else { setPlan([]); }
    const savedRace = localStorage.getItem(planRaceKey(activeAthleteId));
    if (savedRace) { try { setSelectedRace(JSON.parse(savedRace)); } catch { /* ignore */ } } else { setSelectedRace(null); }
    const savedRaces = localStorage.getItem(planRacesKey(activeAthleteId));
    if (savedRaces) { try { setPlanRaces(JSON.parse(savedRaces)); } catch { /* ignore */ } } else { setPlanRaces([]); }
    const savedAiNotes = localStorage.getItem(aiNotesKey(activeAthleteId));
    if (savedAiNotes) { try { setAiNotes(JSON.parse(savedAiNotes)); } catch { /* ignore */ } } else { setAiNotes(null); }
  }, [activeAthleteId]);

  // Load all week logs whenever the plan changes
  useEffect(() => {
    if (!activeAthleteId || plan.length === 0) return;
    const logs: Record<number, WeekLog> = {};
    plan.forEach((w) => {
      const log = loadWeekLog(activeAthleteId, w.week);
      if (log) logs[w.week] = log;
    });
    setWeekLogs(logs);
  }, [activeAthleteId, plan.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function savePlanStartDate() {
    if (!activeAthleteId) return;
    const monday = getPlanStartMonday();
    localStorage.setItem(planStartKey(activeAthleteId), monday.toISOString());
  }

  function generatePlan(race: Race) {
    if (!profile || !activeAthleteId) return;
    setSelectedRace(race);
    setPlanRaces([]);
    const generated = buildPlan(profile, race);
    setPlan(generated);
    setExpandedWeek(1);
    setAiNotes(null);
    setAiAdaptResult(null);
    savePlanStartDate();
    localStorage.setItem(planKey(activeAthleteId), JSON.stringify(generated));
    localStorage.setItem(planRaceKey(activeAthleteId), JSON.stringify(race));
    localStorage.removeItem(planRacesKey(activeAthleteId));
    localStorage.removeItem(aiNotesKey(activeAthleteId));
  }

  function generateCombinedPlan() {
    if (!profile || !activeAthleteId || races.length < 2) return;
    const sorted = [...races].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const aRaces = sorted.filter((r) => r.priority === "A");
    const primary = aRaces.length > 0 ? aRaces[aRaces.length - 1] : sorted[sorted.length - 1];
    setSelectedRace(primary);
    setPlanRaces(sorted);
    const generated = buildCombinedPlan(profile, sorted);
    setPlan(generated);
    setExpandedWeek(1);
    setAiNotes(null);
    setAiAdaptResult(null);
    savePlanStartDate();
    localStorage.setItem(planKey(activeAthleteId), JSON.stringify(generated));
    localStorage.setItem(planRaceKey(activeAthleteId), JSON.stringify(primary));
    localStorage.setItem(planRacesKey(activeAthleteId), JSON.stringify(sorted));
    localStorage.removeItem(aiNotesKey(activeAthleteId));
  }

  async function syncFromStrava() {
    if (!activeAthleteId || !profile || !plan.length) return;
    const token = getStravaToken(activeAthleteId);
    if (!token) { setSyncMsg("Conecta Strava primero en tu Perfil"); return; }

    setSyncing(true);
    setSyncMsg(null);

    const planStart = localStorage.getItem(planStartKey(activeAthleteId)) ?? undefined;
    const afterDate = planStart ? new Date(planStart) : getPlanStartMonday();
    // Fetch up to 90 days back to cover the full plan history
    const fetchFrom = new Date(Math.min(afterDate.getTime(), Date.now() - 90 * 24 * 60 * 60 * 1000));

    const activities = await fetchRecentActivities(activeAthleteId, token, fetchFrom);
    if (!activities.length) {
      setSyncing(false);
      setSyncMsg("Sin actividades recientes en Strava");
      return;
    }

    const result = syncActivitiesToPlan(activities, plan, activeAthleteId, profile, planStart);

    // Reload week logs after sync
    const logs: Record<number, WeekLog> = {};
    plan.forEach((w) => {
      const log = loadWeekLog(activeAthleteId, w.week);
      if (log) logs[w.week] = log;
    });
    setWeekLogs(logs);

    setSyncing(false);
    setSyncMsg(`${result.sessionsMatched} sesiones sincronizadas en ${result.weeksUpdated} semanas`);
    setTimeout(() => setSyncMsg(null), 5000);
  }

  const isCombined = planRaces.length > 1;

  function exportIcs() {
    if (!plan.length || !selectedRace || !activeAthleteId) return;
    setExporting(true);
    const planStart = localStorage.getItem(planStartKey(activeAthleteId)) ?? undefined;
    const ics = planToIcs(plan, selectedRace.name, selectedRace.date, planStart);
    downloadFile(ics, `TriTrack_${selectedRace.name.replace(/\s+/g,"_")}.ics`, "text/calendar");
    setTimeout(() => setExporting(false), 1500);
  }

  function exportWeekTcx(week: WeekPlan) {
    if (!selectedRace) return;
    const combined = week.sessions.map((s) => sessionToTcx(s, selectedRace.name, week.week)).join("\n\n<!-- NEXT WORKOUT -->\n\n");
    downloadFile(combined, `TriTrack_Semana${week.week}.tcx`, "application/xml");
  }

  // ── Compliance helpers ──────────────────────────────────────────────────────

  function openCompliance(week: WeekPlan) {
    const existing = weekLogs[week.week];
    setDraftLog({
      weekNum: week.week,
      generalNote: existing?.generalNote ?? "",
      logs: week.sessions.map((_, i) => ({
        sessionIndex: i,
        status: (existing?.logs[i]?.status ?? "done") as SessionStatus,
        note: existing?.logs[i]?.note ?? "",
      })),
    });
    setComplianceOpen(week.week);
  }

  function saveDraftLog() {
    if (!draftLog || !activeAthleteId) return;
    const log: WeekLog = { ...draftLog, loggedAt: new Date().toISOString() };
    saveWeekLog(activeAthleteId, log);
    setWeekLogs((prev) => ({ ...prev, [draftLog.weekNum]: log }));
    setComplianceOpen(null);
    setDraftLog(null);
  }

  function applyAdaptation(weekNum: number) {
    const log = weekLogs[weekNum];
    const currentWeek = plan.find((w) => w.week === weekNum);
    const nextWeek = plan.find((w) => w.week === weekNum + 1);
    if (!log || !currentWeek || !nextWeek || !activeAthleteId) return;

    const analysis = analyzeCompliance(log, currentWeek.sessions);
    const adapted = adaptWeekFromCompliance(nextWeek, analysis);
    const newPlan = plan.map((w) => (w.week === nextWeek.week ? adapted : w));
    setPlan(newPlan);
    localStorage.setItem(planKey(activeAthleteId), JSON.stringify(newPlan));
  }

  async function generateAiPlanNotes() {
    if (!plan.length || !selectedRace || !profile || !activeAthleteId) return;
    setAiNotesLoading(true);
    setAiNotesError(null);
    try {
      const planSummary = {
        totalWeeks: plan.length,
        weeks: plan.map((w) => ({
          week: w.week,
          phase: w.phase,
          totalHours: w.totalHours,
          tss: w.tss,
          sports: [...new Set(w.sessions.map((s) => s.sport))],
        })),
      };
      const res = await fetch("/api/ai-plan-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ athleteProfile: profile, race: selectedRace, planSummary }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (!data.weekNotes || !Array.isArray(data.weekNotes)) throw new Error("Respuesta inválida de la IA");
      setAiNotes(data);
      localStorage.setItem(aiNotesKey(activeAthleteId), JSON.stringify(data));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error desconocido";
      console.error("AI plan notes error:", msg);
      setAiNotesError(msg);
    } finally {
      setAiNotesLoading(false);
    }
  }

  async function applyAiAdaptation(weekNum: number) {
    const nextWeek = plan.find((w) => w.week === weekNum + 1);
    if (!nextWeek || !profile || !activeAthleteId) return;
    setAiAdapting(weekNum);
    try {
      const wellnessRecent = loadRecentWellness(activeAthleteId, 7);
      const log = weekLogs[weekNum];
      const complianceSummary = log
        ? (() => {
            const analysis = analyzeCompliance(log, plan.find((w) => w.week === weekNum)!.sessions);
            return `${Math.round(analysis.complianceRate * 100)}% cumplimiento esta semana. ${analysis.summary}`;
          })()
        : "Sin datos de cumplimiento esta semana";

      const res = await fetch("/api/ai-adapt-week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          athleteProfile: profile,
          nextWeek: {
            week: nextWeek.week,
            phase: nextWeek.phase,
            totalHours: nextWeek.totalHours,
            tss: nextWeek.tss,
            sessions: nextWeek.sessions.map((s) => ({
              day: s.day, sport: s.sport, type: s.type, duration: s.duration, intensity: s.intensity,
            })),
          },
          wellnessRecent,
          complianceSummary,
        }),
      });
      const data: AiAdaptResult = await res.json();
      if ((data as { error?: string }).error) throw new Error((data as { error?: string }).error);

      // Apply the adaptation to the plan
      const adapted: WeekPlan = {
        ...nextWeek,
        tss: data.adjustedTss || Math.round(nextWeek.tss * data.volumeMultiplier),
        totalHours: Math.round(nextWeek.totalHours * data.volumeMultiplier * 10) / 10,
        phase: data.volumeMultiplier < 0.9 ? `${nextWeek.phase} ↓` : nextWeek.phase,
        sessions: nextWeek.sessions.map((s) => ({
          ...s,
          duration: Math.max(20, Math.round(s.duration * data.volumeMultiplier)),
          intensity: data.removeIntensity && s.intensity === "Alto" ? "Moderado" : s.intensity,
        })),
      };

      const newPlan = plan.map((w) => (w.week === nextWeek.week ? adapted : w));
      setPlan(newPlan);
      localStorage.setItem(planKey(activeAthleteId), JSON.stringify(newPlan));
      setAiAdaptResult({ weekNum, result: data });
    } catch (e) {
      console.error("AI adapt error:", e);
    } finally {
      setAiAdapting(null);
    }
  }

  const hasProfile = profile && profile.name && profile.ftp;
  const sortedRaces = [...races].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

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
        <span className="text-xs text-muted-foreground">Plan de entrenamiento</span>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">

        {!hasProfile && (
          <Card className="flex gap-4 items-start">
            <div className="text-2xl">⚠️</div>
            <div>
              <p className="text-sm font-semibold text-foreground">Completa tu perfil primero</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Ve a la pestaña Perfil e introduce tu nombre, FTP y umbrales.</p>
            </div>
          </Card>
        )}

        {races.length === 0 && (
          <Card className="flex gap-4 items-start">
            <div className="text-2xl">🏁</div>
            <div>
              <p className="text-sm font-semibold text-foreground">Añade una carrera objetivo</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Ve a la pestaña Carreras y añade tu próxima prueba.</p>
            </div>
          </Card>
        )}

        {/* Race selector */}
        {hasProfile && sortedRaces.length > 0 && (
          <Card>
            <p className="text-sm font-semibold text-foreground mb-3">Genera el plan para</p>
            <div className="space-y-2">

              {/* Combined plan option — only shown when 2+ races */}
              {sortedRaces.length >= 2 && (
                <button
                  onClick={generateCombinedPlan}
                  className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                    isCombined
                      ? "border-violet-500/40 bg-violet-500/10"
                      : "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]"
                  }`}
                >
                  <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${isCombined ? "bg-violet-500/20" : "bg-white/[0.06]"}`}>
                    <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isCombined ? "text-violet-300" : "text-muted-foreground"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold ${isCombined ? "text-violet-300" : "text-foreground"}`}>
                      Plan combinado · {sortedRaces.length} carreras
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Periodización unificada con taper inteligente para cada carrera
                    </p>
                  </div>
                  {isCombined && (
                    <div className="flex-shrink-0 rounded-full bg-violet-500/20 border border-violet-500/40 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                      Activo
                    </div>
                  )}
                </button>
              )}

              {/* Individual race options */}
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground px-1 pt-1">
                {sortedRaces.length >= 2 ? "O planifica para una sola carrera" : "Selecciona la carrera"}
              </p>
              {sortedRaces.map((race) => {
                const weeks = weeksUntil(race.date);
                const isSelected = !isCombined && selectedRace?.id === race.id;
                const priorityColor =
                  race.priority === "A" ? "text-red-300" :
                  race.priority === "B" ? "text-amber-300" : "text-slate-400";
                return (
                  <button
                    key={race.id}
                    onClick={() => generatePlan(race)}
                    className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${isSelected ? "border-sky-500/40 bg-sky-500/10" : "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]"}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className={`text-[10px] font-bold ${priorityColor}`}>{race.priority}</span>
                        <p className={`text-sm font-semibold truncate ${isSelected ? "text-sky-300" : "text-foreground"}`}>{race.name}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{race.type === "ironman" ? "IRONMAN" : "70.3"} · {new Date(race.date + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className={`text-xl font-bold ${isSelected ? "text-sky-300" : "text-foreground"}`}>{weeks}</div>
                      <div className="text-[10px] text-muted-foreground">semanas</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        {/* Plan */}
        {plan.length > 0 && selectedRace && (
          <>
            {/* Combined plan header */}
            {isCombined && (
              <Card className="flex items-start gap-3 border-violet-500/20 bg-violet-500/5">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">Plan combinado · {planRaces.length} carreras</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Objetivo principal: <span className="text-violet-300 font-medium">{selectedRace.name}</span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {planRaces.map((r) => (
                      <span
                        key={r.id}
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          r.priority === "A" ? "border-red-500/40 bg-red-500/10 text-red-300" :
                          r.priority === "B" ? "border-amber-500/40 bg-amber-500/10 text-amber-300" :
                          "border-slate-500/40 bg-slate-500/10 text-slate-400"
                        }`}
                      >
                        {r.priority} · {r.name}
                      </span>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {/* Summary stats */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Semanas", value: plan.length.toString(), color: "text-sky-400" },
                { label: "Horas pico", value: `${Math.max(...plan.map(w => w.totalHours))}h`, color: "text-emerald-400" },
                { label: "TSS pico", value: `${Math.max(...plan.map(w => w.tss))}`, color: "text-amber-400" },
              ].map((s) => (
                <Card key={s.label} className="text-center p-4">
                  <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{s.label}</div>
                </Card>
              ))}
            </div>

            {/* Strava sync */}
            <Card className="flex items-center gap-3">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-orange-500/15">
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-orange-400" fill="currentColor">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/>
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">Sincronizar con Strava</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {syncMsg ?? "Detecta tus actividades y marca sesiones automáticamente"}
                </p>
              </div>
              <button
                onClick={syncFromStrava}
                disabled={syncing}
                className={`flex-shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  syncing
                    ? "bg-orange-500/10 text-orange-300/50 border border-orange-500/20 cursor-not-allowed"
                    : syncMsg && syncMsg.includes("sesiones")
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-orange-500/10 text-orange-300 border border-orange-500/30 hover:bg-orange-500/20"
                }`}
              >
                {syncing ? (
                  <><svg viewBox="0 0 24 24" className="h-3.5 w-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>Sincronizando…</>
                ) : syncMsg && syncMsg.includes("sesiones") ? (
                  "✓ Listo"
                ) : (
                  <><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>Sync</>
                )}
              </button>
            </Card>

            {/* Wellness widget */}
            <WellnessWidget athleteId={activeAthleteId!} />

            {/* AI plan analysis */}
            <Card className="flex items-center gap-3">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-lg">
                🤖
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">Análisis IA del plan</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {aiNotes ? "Notas de coaching personalizadas generadas" : "Genera notas de coaching con Claude"}
                </p>
              </div>
              <button
                onClick={generateAiPlanNotes}
                disabled={aiNotesLoading}
                className={`flex-shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  aiNotesLoading
                    ? "bg-violet-500/10 text-violet-300/50 border border-violet-500/20 cursor-not-allowed"
                    : aiNotes
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-violet-500/10 text-violet-300 border border-violet-500/30 hover:bg-violet-500/20"
                }`}
              >
                {aiNotesLoading ? (
                  <><svg viewBox="0 0 24 24" className="h-3.5 w-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>Analizando…</>
                ) : aiNotes ? "✓ Actualizar" : "Analizar"}
              </button>
            </Card>

            {/* AI error */}
            {aiNotesError && (
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 px-4 py-3 flex gap-3">
                <span className="text-base flex-shrink-0">⚠️</span>
                <div>
                  <p className="text-xs font-semibold text-red-400">Error al analizar el plan</p>
                  <p className="text-[11px] text-red-300/70 mt-0.5">{aiNotesError}</p>
                </div>
              </div>
            )}

            {/* AI plan overview note */}
            {aiNotes?.planOverview && (
              <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 flex gap-3">
                <span className="text-base flex-shrink-0">🤖</span>
                <p className="text-xs text-violet-200/80 leading-relaxed">{aiNotes.planOverview}</p>
              </div>
            )}

            {/* AI adapt result banner */}
            {aiAdaptResult && (
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm">✨</span>
                  <p className="text-xs font-semibold text-emerald-300">Semana {aiAdaptResult.weekNum + 1} adaptada con IA</p>
                  <button onClick={() => setAiAdaptResult(null)} className="ml-auto text-muted-foreground hover:text-foreground text-xs">✕</button>
                </div>
                <p className="text-[11px] text-emerald-200/70 leading-relaxed">{aiAdaptResult.result.note}</p>
                <div className="flex flex-wrap gap-2 mt-1">
                  {aiAdaptResult.result.keyFocus && (
                    <p className="text-[10px] text-emerald-300/60">Foco: <span className="font-semibold">{aiAdaptResult.result.keyFocus}</span></p>
                  )}
                  {(aiAdaptResult.result as { keyFocus: string; methodologyNote?: string }).methodologyNote && (
                    <p className="text-[10px] text-violet-300/60 italic">{(aiAdaptResult.result as { keyFocus: string; methodologyNote?: string }).methodologyNote}</p>
                  )}
                </div>
              </div>
            )}

            {/* Export full plan */}
            <Card className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Exportar plan completo</p>
                <p className="text-xs text-muted-foreground mt-0.5">Importa el calendario en Google Calendar, Outlook o cualquier app de agenda</p>
              </div>
              <button
                onClick={exportIcs}
                className={`flex-shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${exporting ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-white/[0.06] text-foreground border border-white/[0.10] hover:bg-white/[0.10]"}`}
              >
                {exporting ? "✓ Descargado" : (
                  <>
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                    </svg>
                    .ics Calendario
                  </>
                )}
              </button>
            </Card>

            {/* Week list */}
            {plan.map((week) => (
              <Card key={week.week} className={`p-0 overflow-hidden ${week.raceMarker ? "border-amber-500/30" : ""}`}>
                {/* Race marker banner */}
                {week.raceMarker && (
                  <div className={`flex items-center gap-2 px-4 py-2 border-b ${
                    week.raceMarker.priority === "B"
                      ? "border-amber-500/20 bg-amber-500/8"
                      : "border-slate-500/20 bg-slate-500/8"
                  }`}>
                    <span className="text-base">🏁</span>
                    <div className="flex-1 min-w-0">
                      <span className={`text-xs font-semibold ${week.raceMarker.priority === "B" ? "text-amber-300" : "text-slate-300"}`}>
                        Carrera {week.raceMarker.priority}: {week.raceMarker.name}
                      </span>
                      <span className="ml-2 text-[10px] text-muted-foreground">
                        {week.raceMarker.type === "ironman" ? "IRONMAN" : "70.3"} · Semana de competición
                      </span>
                    </div>
                  </div>
                )}
                {/* Week header */}
                <div className="flex items-center gap-3 p-4">
                  <button
                    onClick={() => setExpandedWeek(expandedWeek === week.week ? null : week.week)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <div className="flex-shrink-0 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-xs font-bold text-muted-foreground">
                      S{week.week}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${week.phaseColor}`}>{week.phase}</span>
                        <span className="text-xs text-muted-foreground">{week.totalHours}h · TSS {week.tss}</span>
                      </div>
                      <div className="mt-1 flex gap-1">
                        {week.sessions.slice(0, 7).map((s, i) => (
                          <span key={i} className="text-sm">{SPORT_CONFIG[s.sport].emoji}</span>
                        ))}
                      </div>
                    </div>
                    <svg viewBox="0 0 24 24" className={`h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform ${expandedWeek === week.week ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9l6 6 6-6"/>
                    </svg>
                  </button>

                  {/* Compliance toggle button */}
                  <button
                    onClick={() => {
                      if (complianceOpen === week.week) {
                        setComplianceOpen(null);
                        setDraftLog(null);
                      } else {
                        openCompliance(week);
                      }
                    }}
                    title="Registrar cumplimiento"
                    className={`flex-shrink-0 rounded-xl p-2 transition-colors border ${
                      weekLogs[week.week]
                        ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20"
                        : "text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10 border-white/[0.06] hover:border-violet-500/30"
                    }`}
                  >
                    {weekLogs[week.week] ? (
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6L9 17l-5-5"/>
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                      </svg>
                    )}
                  </button>

                  {/* Export week button */}
                  <button
                    onClick={() => exportWeekTcx(week)}
                    title="Exportar semana en TCX"
                    className="flex-shrink-0 rounded-xl p-2 text-muted-foreground hover:text-sky-400 hover:bg-sky-500/10 transition-colors border border-white/[0.06] hover:border-sky-500/30"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                    </svg>
                  </button>
                </div>

                {/* Sessions */}
                {expandedWeek === week.week && (
                  <div className="border-t border-white/[0.06]">
                    {week.sessions.map((session, i) => (
                      <SessionRow key={i} session={session} weekNum={week.week} raceName={selectedRace.name} />
                    ))}
                  </div>
                )}

                {/* AI coaching note for this week */}
                {aiNotes && (() => {
                  const weekNote = aiNotes.weekNotes.find((n) => n.week === week.week);
                  return weekNote ? (
                    <div className="border-t border-violet-500/10 bg-violet-500/[0.03] px-4 py-2.5 flex gap-2.5 items-start">
                      <span className="text-sm flex-shrink-0 mt-0.5">🤖</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <p className="text-[10px] font-semibold text-violet-400">{weekNote.focus}</p>
                          {(weekNote as { focus: string; note: string; methodology?: string }).methodology && (
                            <span className="rounded-full border border-violet-500/20 bg-violet-500/10 px-1.5 py-0.5 text-[9px] text-violet-400/70">
                              {(weekNote as { focus: string; note: string; methodology?: string }).methodology}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-violet-200/70 leading-relaxed">{weekNote.note}</p>
                      </div>
                    </div>
                  ) : null;
                })()}

                {/* Compliance panel */}
                {complianceOpen === week.week && (
                  <CompliancePanel
                    week={week}
                    savedLog={weekLogs[week.week]}
                    draft={draftLog?.weekNum === week.week ? draftLog : null}
                    onDraftChange={setDraftLog}
                    onSave={saveDraftLog}
                    onApplyAdaptation={() => applyAdaptation(week.week)}
                    hasNextWeek={week.week < plan.length}
                  />
                )}

                {/* AI adapt button — shown when compliance is saved and next week exists */}
                {weekLogs[week.week] && week.week < plan.length && (
                  <div className="border-t border-white/[0.04] px-4 py-2.5">
                    <button
                      onClick={() => applyAiAdaptation(week.week)}
                      disabled={aiAdapting === week.week}
                      className={`w-full flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                        aiAdapting === week.week
                          ? "border-violet-500/20 bg-violet-500/5 text-violet-300/50 cursor-not-allowed"
                          : "border-violet-500/30 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20"
                      }`}
                    >
                      {aiAdapting === week.week ? (
                        <><svg viewBox="0 0 24 24" className="h-3.5 w-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>Adaptando con IA…</>
                      ) : (
                        <>✨ Adaptar semana {week.week + 1} con IA</>
                      )}
                    </button>
                  </div>
                )}
              </Card>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
