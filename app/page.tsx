"use client";

import { useState, useCallback, useEffect } from "react";
import { profileKey } from "@/lib/constants";
import { useAthlete } from "@/contexts/AthleteContext";
import AthleteSwitcher from "@/components/AthleteSwitcher";
import { getStravaToken, saveStravaToken, removeStravaToken, type StravaToken } from "@/lib/strava";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface TrainingZone {
  name: string;
  label: string;
  color: string;
  range: string;
  pct: number;
}

export interface AthleteProfile {
  name: string;
  age: string;
  weight: string;
  height: string;
  ftp: string;
  maxHR: string;
  runThresholdMin: string;
  runThresholdSec: string;
  swimThresholdMin: string;
  swimThresholdSec: string;
  level: "principiante" | "intermedio" | "avanzado";
  weeklyHours: string;
  strongSport: "natacion" | "ciclismo" | "carrera" | "equilibrado";
  sportMode: ("triathlon" | "running" | "cycling" | "swimming")[];
}


// ─── Zone calculators ─────────────────────────────────────────────────────────

const ZONE_COLORS = [
  "from-slate-500 to-slate-400 text-slate-300",
  "from-blue-600 to-blue-400 text-blue-200",
  "from-emerald-600 to-emerald-400 text-emerald-200",
  "from-yellow-600 to-yellow-400 text-yellow-200",
  "from-orange-600 to-orange-400 text-orange-200",
  "from-red-600 to-red-400 text-red-200",
  "from-pink-600 to-pink-400 text-pink-200",
];

const BAR_WIDTHS = [30, 20, 15, 14, 10, 7, 4];

function calcCyclingZones(ftp: number): TrainingZone[] {
  const w = (lo: number, hi: number | null) =>
    hi ? `${Math.round(ftp * lo / 100)}–${Math.round(ftp * hi / 100)} W` : `>${Math.round(ftp * lo / 100)} W`;
  return [
    { name: "Z1", label: "Recuperación activa", range: w(0, 55),   color: ZONE_COLORS[0], pct: BAR_WIDTHS[0] },
    { name: "Z2", label: "Resistencia",          range: w(56, 75),  color: ZONE_COLORS[1], pct: BAR_WIDTHS[1] },
    { name: "Z3", label: "Tempo",                range: w(76, 90),  color: ZONE_COLORS[2], pct: BAR_WIDTHS[2] },
    { name: "Z4", label: "Umbral (FTP)",          range: w(91, 105), color: ZONE_COLORS[3], pct: BAR_WIDTHS[3] },
    { name: "Z5", label: "VO₂ Máx",              range: w(106, 120),color: ZONE_COLORS[4], pct: BAR_WIDTHS[4] },
    { name: "Z6", label: "Anaeróbico",            range: w(121, 150),color: ZONE_COLORS[5], pct: BAR_WIDTHS[5] },
    { name: "Z7", label: "Neuromuscular",         range: w(151, null),color: ZONE_COLORS[6], pct: BAR_WIDTHS[6] },
  ];
}

function secsToStr(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

function calcRunZones(ts: number): TrainingZone[] {
  const p = (lo: number, hi: number | null) =>
    hi ? `${secsToStr(ts * lo)}–${secsToStr(ts * hi)}/km` : `>${secsToStr(ts * lo)}/km`;
  return [
    { name: "Z1", label: "Recuperación", range: p(1.30, null), color: ZONE_COLORS[0], pct: BAR_WIDTHS[0] },
    { name: "Z2", label: "Aeróbico",     range: p(1.14, 1.30), color: ZONE_COLORS[1], pct: BAR_WIDTHS[1] },
    { name: "Z3", label: "Tempo",        range: p(1.05, 1.14), color: ZONE_COLORS[2], pct: BAR_WIDTHS[2] },
    { name: "Z4", label: "Umbral",       range: p(0.97, 1.05), color: ZONE_COLORS[3], pct: BAR_WIDTHS[3] },
    { name: "Z5", label: "VO₂ Máx",      range: p(0.89, 0.97), color: ZONE_COLORS[4], pct: BAR_WIDTHS[4] },
  ];
}

function calcSwimZones(ts: number): TrainingZone[] {
  const p = (lo: number, hi: number | null) =>
    hi ? `${secsToStr(ts * lo)}–${secsToStr(ts * hi)}/100m` : `>${secsToStr(ts * lo)}/100m`;
  return [
    { name: "Z1", label: "Recuperación", range: p(1.25, null), color: ZONE_COLORS[0], pct: BAR_WIDTHS[0] },
    { name: "Z2", label: "Aeróbico",     range: p(1.12, 1.25), color: ZONE_COLORS[1], pct: BAR_WIDTHS[1] },
    { name: "Z3", label: "Tempo",        range: p(1.04, 1.12), color: ZONE_COLORS[2], pct: BAR_WIDTHS[2] },
    { name: "Z4", label: "CSS / Umbral", range: p(0.96, 1.04), color: ZONE_COLORS[3], pct: BAR_WIDTHS[3] },
    { name: "Z5", label: "VO₂ Máx",      range: p(0.88, 0.96), color: ZONE_COLORS[4], pct: BAR_WIDTHS[4] },
  ];
}

// ─── Shared UI ────────────────────────────────────────────────────────────────

function ZoneBar({ zones }: { zones: TrainingZone[] }) {
  return (
    <div className="mt-4 space-y-2">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full gap-0.5">
        {zones.map((z) => (
          <div
            key={z.name}
            className={`h-full rounded-sm bg-gradient-to-r ${z.color.split(" ").slice(0, 2).join(" ")}`}
            style={{ width: `${z.pct}%` }}
          />
        ))}
      </div>
      <div className="space-y-1 pt-1">
        {zones.map((z) => (
          <div key={z.name} className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-white/[0.03]">
            <span className={`w-6 text-xs font-bold ${z.color.split(" ")[2]}`}>{z.name}</span>
            <span className="flex-1 text-xs text-muted-foreground">{z.label}</span>
            <span className={`font-mono text-xs font-semibold tracking-tight ${z.color.split(" ")[2]}`}>{z.range}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/[0.07] bg-card p-5 ${className}`}>
      {children}
    </div>
  );
}

function SectionHeader({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/[0.06]">
        {icon}
      </div>
      <div>
        <div className="text-sm font-semibold text-foreground">{title}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </div>
    </div>
  );
}

function Field({
  label, unit, value, onChange, placeholder, type = "number",
}: {
  label: string; unit?: string; value: string;
  onChange: (v: string) => void; placeholder?: string; type?: string;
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
        {unit && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/60">
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}

function PaceField({
  label, unit, minVal, secVal, onMin, onSec,
}: {
  label: string; unit: string; minVal: string; secVal: string;
  onMin: (v: string) => void; onSec: (v: string) => void;
}) {
  const inp = "w-full rounded-xl border border-white/[0.08] bg-white/[0.05] py-2.5 text-center text-sm font-medium text-foreground placeholder:text-muted-foreground/40 outline-none transition focus:border-sky-500/60 focus:bg-white/[0.08]";
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="flex items-center gap-2">
        <input type="number" min="0" max="59" value={minVal} onChange={(e) => onMin(e.target.value)} placeholder="5" className={inp} />
        <span className="text-lg font-bold text-muted-foreground">:</span>
        <input type="number" min="0" max="59" value={secVal} onChange={(e) => onSec(e.target.value)} placeholder="00" className={inp} />
        <span className="whitespace-nowrap text-xs text-muted-foreground/70">{unit}</span>
      </div>
    </div>
  );
}

function SelectChip<T extends string>({
  options, value, onChange,
}: {
  options: { value: T; label: string }[];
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
          className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
            value === o.value
              ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
              : "bg-white/[0.04] text-muted-foreground border border-white/[0.08] hover:bg-white/[0.08]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function BikeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-sky-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5.5" cy="17.5" r="3.5" /><circle cx="18.5" cy="17.5" r="3.5" />
      <path d="M8 17.5l2.5-7H16l2.5 2.5M13 10l-2 7.5M10 6h4" />
    </svg>
  );
}
function RunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-emerald-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="13" cy="4" r="1.5" /><path d="M6 20l3.5-5L12 17l2-4 3.5 2" /><path d="M7.5 13c1.5-1.5 3.5-.5 4.5 1" />
    </svg>
  );
}
function SwimIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-cyan-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0" /><path d="M2 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0" /><circle cx="19" cy="6" r="2" /><path d="M14 8l2.5-3 2.5 1.5" />
    </svg>
  );
}
function BodyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-violet-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="5" r="2.5" /><path d="M7 21v-2a5 5 0 0 1 10 0v2" /><path d="M10 13v-2.5m4 2.5v-2.5" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" />
    </svg>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

const EMPTY: AthleteProfile = {
  name: "", age: "", weight: "", height: "", ftp: "", maxHR: "",
  runThresholdMin: "", runThresholdSec: "",
  swimThresholdMin: "", swimThresholdSec: "",
  level: "intermedio", weeklyHours: "", strongSport: "equilibrado",
  sportMode: ["triathlon"],
};

function ProfilePageInner() {
  const { activeAthleteId } = useAthlete();
  const [profile, setProfile] = useState<AthleteProfile>(EMPTY);
  const [saved, setSaved] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const [stravaToken, setStravaToken] = useState<StravaToken | null>(null);
  const [stravaError, setStravaError] = useState<string | null>(null);

  // Handle Strava OAuth callback params in URL
  useEffect(() => {
    const ok  = searchParams.get("strava_ok");
    const err = searchParams.get("strava_error");
    if (ok === "1") {
      const token: StravaToken = {
        accessToken:      searchParams.get("at") ?? "",
        refreshToken:     searchParams.get("rt") ?? "",
        expiresAt:        parseInt(searchParams.get("ea") ?? "0"),
        stravaAthleteId:  parseInt(searchParams.get("sid") ?? "0"),
        athleteName:      searchParams.get("sn") ?? "",
        athleteUsername:  searchParams.get("su") ?? "",
        avatarUrl:        searchParams.get("av") ?? "",
      };
      if (activeAthleteId) {
        saveStravaToken(activeAthleteId, token);
        setStravaToken(token);
      }
      router.replace("/");
    } else if (err) {
      setStravaError(err === "access_denied" ? "Acceso denegado por el usuario." : "Error al conectar con Strava.");
      router.replace("/");
    }
  }, [searchParams, activeAthleteId, router]);

  // Load existing Strava token when athlete changes
  useEffect(() => {
    if (!activeAthleteId) return;
    setStravaToken(getStravaToken(activeAthleteId));
  }, [activeAthleteId]);

  // Load from localStorage when athlete changes
  useEffect(() => {
    if (!activeAthleteId) return;
    const stored = localStorage.getItem(profileKey(activeAthleteId));
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        // Backward compat: old single-string format → wrap in array
        if (typeof parsed.sportMode === "string") parsed.sportMode = [parsed.sportMode];
        setProfile({ ...EMPTY, ...parsed });
      } catch { /* ignore */ }
    } else {
      setProfile(EMPTY);
    }
  }, [activeAthleteId]);

  const set = useCallback(
    (k: keyof AthleteProfile) => (v: string) => setProfile((p) => ({ ...p, [k]: v })),
    []
  );

  const ftp = parseFloat(profile.ftp) || 0;
  const runSecs = (parseInt(profile.runThresholdMin) || 0) * 60 + (parseInt(profile.runThresholdSec) || 0);
  const swimSecs = (parseInt(profile.swimThresholdMin) || 0) * 60 + (parseInt(profile.swimThresholdSec) || 0);

  const bmi = profile.weight && profile.height
    ? parseFloat((parseFloat(profile.weight) / (parseFloat(profile.height) / 100) ** 2).toFixed(1))
    : null;
  const bmiColor = !bmi ? "" : bmi < 18.5 ? "text-blue-400" : bmi < 25 ? "text-emerald-400" : bmi < 30 ? "text-yellow-400" : "text-red-400";
  const bmiLabel = !bmi ? "" : bmi < 18.5 ? "Bajo peso" : bmi < 25 ? "Normal" : bmi < 30 ? "Sobrepeso" : "Obesidad";

  const initials = profile.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

  function handleSave() {
    if (!activeAthleteId) return;
    localStorage.setItem(profileKey(activeAthleteId), JSON.stringify(profile));
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      {/* Top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.06] bg-background/80 px-5 py-3.5 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-500">
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-white" fill="currentColor">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="text-sm font-bold tracking-wide text-foreground">TriTrack</span>
        </div>
        <AthleteSwitcher />
        <span className="text-xs text-muted-foreground">Perfil del atleta</span>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-6">

        {/* Hero / Name */}
        <Card className="flex items-center gap-4">
          <div
            className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white"
            style={{ background: "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)" }}
          >
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <Field label="Nombre del atleta" type="text" value={profile.name} onChange={set("name")} placeholder="Tu nombre completo" />
          </div>
        </Card>

        {/* Sport mode selector */}
        <Card>
          <SectionHeader
            icon={
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-violet-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7z" />
              </svg>
            }
            title="Modalidad deportiva"
            sub={(() => {
              const modes = profile.sportMode ?? ["triathlon"];
              if (modes.includes("triathlon")) return "Nado · Bici · Carrera";
              if (modes.length === 2) return "Puedes combinar hasta 2 disciplinas";
              return "Selecciona hasta 2 disciplinas o Triatlón";
            })()}
          />
          <div className="grid grid-cols-2 gap-2.5">
            {([
              { value: "swimming"  as const, label: "Natación",  desc: "Natación",          icon: <SwimIcon />, border: "border-cyan-500/50",    bg: "bg-cyan-500/10",    text: "text-cyan-300"    },
              { value: "cycling"   as const, label: "Ciclismo",  desc: "Ciclismo",           icon: <BikeIcon />, border: "border-sky-500/50",     bg: "bg-sky-500/10",     text: "text-sky-300"     },
              { value: "running"   as const, label: "Running",   desc: "Running",            icon: <RunIcon />,  border: "border-emerald-500/50", bg: "bg-emerald-500/10", text: "text-emerald-300" },
              { value: "triathlon" as const, label: "Triatlón",  desc: "Exclusivo · 3 deportes", icon: (
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-violet-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7z" />
                  </svg>
                ), border: "border-violet-500/50", bg: "bg-violet-500/10", text: "text-violet-300" },
            ] as const).map((opt) => {
              const modes = profile.sportMode ?? ["triathlon"];
              const selected = modes.includes(opt.value);
              // A non-triathlon button is disabled when: triathlon is selected AND this isn't triathlon
              // OR when 2 individual sports are selected and this one isn't one of them
              const isTriathlonSelected = modes.includes("triathlon");
              const maxReached = !isTriathlonSelected && modes.length >= 2 && !selected;
              const disabled = opt.value !== "triathlon" && isTriathlonSelected ? false : maxReached;

              function handleClick() {
                setProfile((p) => {
                  const cur = p.sportMode ?? ["triathlon"];
                  if (opt.value === "triathlon") {
                    // Triathlon always overrides everything
                    return { ...p, sportMode: ["triathlon"] };
                  }
                  // Individual sport clicked
                  if (cur.includes("triathlon")) {
                    // Was triathlon — switch to just this sport
                    return { ...p, sportMode: [opt.value] };
                  }
                  if (cur.includes(opt.value)) {
                    // Already selected — deselect (keep at least 1)
                    const next = cur.filter((m) => m !== opt.value);
                    return { ...p, sportMode: next.length > 0 ? next : cur };
                  }
                  // Not selected — add if room (max 2 individual)
                  if (cur.length >= 2) return p;
                  return { ...p, sportMode: [...cur, opt.value] };
                });
              }

              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={handleClick}
                  disabled={disabled}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-4 transition-all active:scale-[0.97] ${
                    disabled
                      ? "border-white/[0.04] bg-white/[0.02] text-muted-foreground/30 cursor-not-allowed opacity-40"
                      : selected
                      ? `${opt.border} ${opt.bg} ${opt.text}`
                      : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:bg-white/[0.06]"
                  }`}
                >
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${selected ? "bg-white/[0.15]" : "bg-white/[0.05]"}`}>
                    {opt.icon}
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-semibold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] opacity-60">{opt.desc}</div>
                  </div>
                  {selected && <div className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
                </button>
              );
            })}
          </div>
          {/* Hint when 2 individual sports selected */}
          {!((profile.sportMode ?? ["triathlon"]).includes("triathlon")) &&
            (profile.sportMode ?? []).length === 2 && (
            <p className="mt-3 text-center text-[10px] text-muted-foreground/50">
              Máximo 2 disciplinas · Para las 3 elige Triatlón
            </p>
          )}
        </Card>

        {/* Body metrics */}
        <Card>
          <SectionHeader icon={<BodyIcon />} title="Métricas Corporales" />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Edad" unit="años" value={profile.age} onChange={set("age")} placeholder="30" />
            <Field label="Peso" unit="kg" value={profile.weight} onChange={set("weight")} placeholder="70" />
            <Field label="Altura" unit="cm" value={profile.height} onChange={set("height")} placeholder="175" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="FC Máxima" unit="ppm" value={profile.maxHR} onChange={set("maxHR")} placeholder="180" />
            {bmi !== null && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">IMC</label>
                <div className={`flex h-[42px] items-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-sm font-bold ${bmiColor}`}>
                  {bmi} · {bmiLabel}
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Availability */}
        <Card>
          <SectionHeader icon={<ClockIcon />} title="Disponibilidad y Perfil" />
          <div className="space-y-4">
            <Field label="Horas de entrenamiento disponibles por semana" unit="h" value={profile.weeklyHours} onChange={set("weeklyHours")} placeholder="10" />
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Nivel del atleta</label>
              <SelectChip
                options={[
                  { value: "principiante", label: "Principiante" },
                  { value: "intermedio", label: "Intermedio" },
                  { value: "avanzado", label: "Avanzado" },
                ]}
                value={profile.level}
                onChange={(v) => setProfile((p) => ({ ...p, level: v }))}
              />
            </div>
            {(profile.sportMode ?? ["triathlon"]).includes("triathlon") && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Deporte más fuerte</label>
                <SelectChip
                  options={[
                    { value: "natacion", label: "Natación" },
                    { value: "ciclismo", label: "Ciclismo" },
                    { value: "carrera", label: "Carrera" },
                    { value: "equilibrado", label: "Equilibrado" },
                  ]}
                  value={profile.strongSport}
                  onChange={(v) => setProfile((p) => ({ ...p, strongSport: v }))}
                />
              </div>
            )}
          </div>
        </Card>

        {/* Cycling */}
        {(profile.sportMode ?? ["triathlon"]).some((m) => m === "triathlon" || m === "cycling") && (
          <Card>
            <SectionHeader
              icon={<BikeIcon />}
              title="Ciclismo"
              sub={ftp > 0 ? `FTP: ${ftp} W · W/kg: ${profile.weight ? (ftp / parseFloat(profile.weight)).toFixed(2) : "—"}` : undefined}
            />
            <Field label="FTP — Potencia Funcional en Umbral" unit="W" value={profile.ftp} onChange={set("ftp")} placeholder="250" />
            {ftp > 0 && (
              <>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground/80">Zonas Coggan</span>
                  <span className="text-xs text-muted-foreground">7 zonas</span>
                </div>
                <ZoneBar zones={calcCyclingZones(ftp)} />
              </>
            )}
          </Card>
        )}

        {/* Running */}
        {(profile.sportMode ?? ["triathlon"]).some((m) => m === "triathlon" || m === "running") && (
          <Card>
            <SectionHeader
              icon={<RunIcon />}
              title="Running"
              sub={runSecs > 0 ? `Umbral: ${secsToStr(runSecs)} /km` : undefined}
            />
            <PaceField
              label="Pace en Umbral Lácteo"
              unit="/ km"
              minVal={profile.runThresholdMin}
              secVal={profile.runThresholdSec}
              onMin={set("runThresholdMin")}
              onSec={set("runThresholdSec")}
            />
            {runSecs > 0 && (
              <>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground/80">Zonas de Entrenamiento</span>
                  <span className="text-xs text-muted-foreground">5 zonas por pace</span>
                </div>
                <ZoneBar zones={calcRunZones(runSecs)} />
              </>
            )}
          </Card>
        )}

        {/* Swimming */}
        {(profile.sportMode ?? ["triathlon"]).some((m) => m === "triathlon" || m === "swimming") && (
          <Card>
            <SectionHeader
              icon={<SwimIcon />}
              title="Natación"
              sub={swimSecs > 0 ? `CSS: ${secsToStr(swimSecs)} /100m` : undefined}
            />
            <PaceField
              label="CSS — Critical Swim Speed"
              unit="/ 100m"
              minVal={profile.swimThresholdMin}
              secVal={profile.swimThresholdSec}
              onMin={set("swimThresholdMin")}
              onSec={set("swimThresholdSec")}
            />
            {swimSecs > 0 && (
              <>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground/80">Zonas de Entrenamiento</span>
                  <span className="text-xs text-muted-foreground">5 zonas por pace</span>
                </div>
                <ZoneBar zones={calcSwimZones(swimSecs)} />
              </>
            )}
          </Card>
        )}

        {/* Strava Integration */}
        <Card>
          <SectionHeader
            icon={
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-orange-400" fill="currentColor">
                <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
              </svg>
            }
            title="Strava"
            sub="Sincroniza tus actividades automáticamente"
          />

          {stravaError && (
            <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {stravaError}
            </div>
          )}

          {stravaToken ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-3 py-2.5">
                {stravaToken.avatarUrl && (
                  <img src={stravaToken.avatarUrl} alt="avatar" className="h-8 w-8 rounded-full object-cover" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-emerald-300">{stravaToken.athleteName}</p>
                  {stravaToken.athleteUsername && (
                    <p className="text-xs text-muted-foreground">@{stravaToken.athleteUsername}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="text-[10px] font-semibold text-emerald-300">Conectado</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground px-1">
                Tus actividades de Strava se usarán para verificar el cumplimiento de las sesiones y adaptar el plan automáticamente.
              </p>
              <button
                onClick={() => {
                  if (!activeAthleteId) return;
                  removeStravaToken(activeAthleteId);
                  setStravaToken(null);
                }}
                className="text-xs text-muted-foreground/50 hover:text-red-400 transition-colors"
              >
                Desconectar Strava
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Conecta tu cuenta de Strava para que TriTrack pueda leer tus entrenos completados y ajustar el plan en función de tu rendimiento real.
              </p>
              <a
                href={activeAthleteId ? `/api/strava/auth?athleteId=${activeAthleteId}` : "#"}
                className={`flex items-center justify-center gap-2.5 w-full rounded-2xl py-3 text-sm font-semibold text-white transition-all active:scale-[0.98] ${!activeAthleteId ? "opacity-40 pointer-events-none" : ""}`}
                style={{ background: "linear-gradient(135deg, #fc4c02 0%, #e34402 100%)", boxShadow: "0 8px 24px rgba(252,76,2,0.25)" }}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
                </svg>
                Conectar con Strava
              </a>
            </div>
          )}
        </Card>

        {/* Save */}
        <button
          onClick={handleSave}
          className="w-full rounded-2xl py-4 text-sm font-semibold text-white transition-all duration-300 active:scale-[0.98]"
          style={{
            background: saved
              ? "linear-gradient(135deg, #22c55e, #16a34a)"
              : "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)",
            boxShadow: saved
              ? "0 8px 32px rgba(34,197,94,0.25)"
              : "0 8px 32px rgba(56,189,248,0.2)",
          }}
        >
          {saved ? "✓  Perfil guardado" : "Guardar perfil"}
        </button>

      </main>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <ProfilePageInner />
    </Suspense>
  );
}
