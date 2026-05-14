import type { AthleteProfile } from "@/app/page";
import type { Race } from "@/app/carreras/page";
import type { ComplianceAnalysis } from "./compliance";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface WorkoutBlock {
  name: string;
  duration: number; // minutes
  zone: number;
  description: string;
  targetMetric?: string; // e.g. "280-300W", "4:30/km", "1:25/100m"
}

export interface DetailedSession {
  warmup: WorkoutBlock;
  mainSet: WorkoutBlock[];
  cooldown: WorkoutBlock;
  zoneDistribution: { zone: string; minutes: number; pct: number }[];
}

export interface Session {
  day: string;
  sport: "natacion" | "ciclismo" | "carrera" | "fuerza" | "transicion" | "descanso";
  type: string;
  duration: number;
  intensity: string;
  description: string;
  detail: DetailedSession;
}

export interface WeekPlan {
  week: number;
  phase: string;
  phaseColor: string;
  sessions: Session[];
  totalHours: number;
  tss: number;
  ctl: number; // chronic training load (calculated externally)
  atl: number; // acute training load
  tsb: number; // training stress balance = ctl - atl
  raceMarker?: { name: string; type: string; priority: string }; // B/C race happening this week
}

// ─── Zone colours ──────────────────────────────────────────────────────────────

export const PHASE_COLORS: Record<string, string> = {
  "Base":         "text-blue-400 bg-blue-500/10 border-blue-500/20",
  "Build":        "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  "Pico":         "text-orange-400 bg-orange-500/10 border-orange-500/20",
  "Taper":        "text-red-400 bg-red-500/10 border-red-500/20",
  "Descarga":     "text-slate-400 bg-slate-500/10 border-slate-500/20",
  "Pre-Carrera":  "text-amber-400 bg-amber-500/10 border-amber-500/20",
  "Carrera B":    "text-amber-400 bg-amber-500/10 border-amber-500/20",
  "Carrera C":    "text-slate-400 bg-slate-500/10 border-slate-500/20",
  "Post-Carrera": "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
};

export const SPORT_CONFIG = {
  natacion:   { label: "Natación",   emoji: "🏊", color: "text-cyan-400",    bg: "bg-cyan-500/10 border-cyan-500/20",    chartColor: "#22d3ee" },
  ciclismo:   { label: "Ciclismo",   emoji: "🚴", color: "text-sky-400",     bg: "bg-sky-500/10 border-sky-500/20",      chartColor: "#38bdf8" },
  carrera:    { label: "Carrera",    emoji: "🏃", color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20", chartColor: "#34d399" },
  fuerza:     { label: "Fuerza",     emoji: "💪", color: "text-violet-400",  bg: "bg-violet-500/10 border-violet-500/20", chartColor: "#a78bfa" },
  transicion: { label: "Transición", emoji: "⚡", color: "text-amber-400",   bg: "bg-amber-500/10 border-amber-500/20",  chartColor: "#fbbf24" },
  descanso:   { label: "Descanso",   emoji: "😴", color: "text-slate-500",   bg: "bg-slate-500/10 border-slate-500/20",  chartColor: "#64748b" },
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

export function weeksUntil(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(0, Math.round(diff / (7 * 24 * 60 * 60 * 1000)));
}

function secsToStr(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

// ─── Detailed workout builder ──────────────────────────────────────────────────

function buildSwimDetail(phase: string, recovery: boolean, sessionIndex: number, profile: AthleteProfile, durationMin: number): DetailedSession {
  const swimSecs = (parseInt(profile.swimThresholdMin) || 0) * 60 + (parseInt(profile.swimThresholdSec) || 0);
  const cssStr = swimSecs > 0 ? secsToStr(swimSecs) : "—";
  const z2str = swimSecs > 0 ? secsToStr(swimSecs * 1.18) : "—";
  const z3str = swimSecs > 0 ? secsToStr(swimSecs * 1.08) : "—";
  const z4str = swimSecs > 0 ? secsToStr(swimSecs * 1.00) : "—";
  const z5str = swimSecs > 0 ? secsToStr(swimSecs * 0.92) : "—";

  const wu: WorkoutBlock = { name: "Calentamiento", duration: 10, zone: 1, description: "400m suave + 4×25m técnica (deslizamiento, brazada, patada)", targetMetric: `>${z2str}/100m` };
  const cd: WorkoutBlock = { name: "Vuelta a la calma", duration: 5, zone: 1, description: "200m nado libre muy suave, enfoque en recuperación", targetMetric: `>${z2str}/100m` };

  let mainSet: WorkoutBlock[];
  if (recovery) {
    mainSet = [{ name: "Continuo aeróbico", duration: durationMin - 15, zone: 2, description: `${Math.round((durationMin-15)*1.5*10/10)*100}m continuo a ritmo cómodo. Sin esfuerzo.`, targetMetric: `${z2str}/100m` }];
  } else if (phase === "Base") {
    mainSet = sessionIndex === 1
      ? [
          { name: "Drills técnicos", duration: 10, zone: 2, description: "4×50m catch-up + 4×50m single arm + 4×50m fists", targetMetric: `${z2str}/100m` },
          { name: "Series largas Z2", duration: durationMin - 25, zone: 2, description: `4×${Math.round((durationMin-25)/4)}min Z2 con 30s pausa. Enfoque en mantener ritmo constante.`, targetMetric: `${z2str}/100m` },
        ]
      : sessionIndex === 2
      ? [
          { name: "Series de umbral", duration: durationMin - 15, zone: 3, description: `6×200m a Z3 con 20s de pausa. ${z3str}/100m. Concentración en braceo eficiente.`, targetMetric: `${z3str}/100m` },
        ]
      : [
          { name: "Fondo aeróbico", duration: durationMin - 15, zone: 2, description: `${Math.round((durationMin-15)*1.5*10/10)*100}m continuo a Z2. Mantén técnica en el cansancio.`, targetMetric: `${z2str}/100m` },
        ];
  } else if (phase === "Build") {
    mainSet = sessionIndex === 1
      ? [
          { name: "Series cortas Z4-Z5", duration: durationMin - 15, zone: 4, description: `10×100m a Z4-Z5 con 15s pausa. Target: ${z4str}-${z5str}/100m. Máxima eficiencia.`, targetMetric: `${z4str}/100m` },
        ]
      : sessionIndex === 2
      ? [
          { name: "Progresivo por zonas", duration: durationMin - 15, zone: 4, description: `400m Z2 + 400m Z3 + 4×200m Z4 con 20s pausa + 200m Z2. CSS: ${cssStr}/100m.`, targetMetric: `${cssStr}/100m` },
        ]
      : [
          { name: "Fondo + cambios de ritmo", duration: durationMin - 15, zone: 2, description: `${Math.round((durationMin-20)*1.5*10/10)*100}m: cada 300m hacer 50m a Z4. Mantén economía.`, targetMetric: `${z2str}-${z4str}/100m` },
        ];
  } else {
    mainSet = sessionIndex === 1
      ? [
          { name: "Simulacro de carrera", duration: durationMin - 15, zone: 4, description: `1900m (70.3) o 3800m (IM) continuo a ritmo de competición. ${z4str}/100m.`, targetMetric: `${z4str}/100m` },
        ]
      : [
          { name: "Series de velocidad", duration: durationMin - 15, zone: 5, description: `8×100m a Z5 con 20s pausa + 400m Z4 continuo. Calidad máxima.`, targetMetric: `${z5str}/100m` },
        ];
  }

  const allBlocks = [wu, ...mainSet, cd];
  const totalMin = allBlocks.reduce((s, b) => s + b.duration, 0);
  const zoneMin: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  allBlocks.forEach((b) => { zoneMin[b.zone] = (zoneMin[b.zone] || 0) + b.duration; });

  return {
    warmup: wu, mainSet, cooldown: cd,
    zoneDistribution: [1,2,3,4,5].map((z) => ({
      zone: `Z${z}`, minutes: zoneMin[z] || 0, pct: Math.round(((zoneMin[z] || 0) / totalMin) * 100),
    })).filter((z) => z.minutes > 0),
  };
}

function buildBikeDetail(phase: string, recovery: boolean, sessionType: string, profile: AthleteProfile, durationMin: number): DetailedSession {
  const ftp = parseFloat(profile.ftp) || 250;
  const z2lo = Math.round(ftp * 0.56); const z2hi = Math.round(ftp * 0.75);
  const z3lo = Math.round(ftp * 0.76); const z3hi = Math.round(ftp * 0.90);
  const z4lo = Math.round(ftp * 0.91); const z4hi = Math.round(ftp * 1.05);
  const z5lo = Math.round(ftp * 1.06); const z5hi = Math.round(ftp * 1.20);

  const wu: WorkoutBlock = { name: "Calentamiento", duration: 15, zone: 1, description: "15min progresivo: 5min Z1 + 5min Z2 + 3×1min Z3 con 1min Z1", targetMetric: `<${z2lo}W → ${z2lo}-${z2hi}W` };
  const cd: WorkoutBlock = { name: "Vuelta a la calma", duration: 10, zone: 1, description: "10min Z1 en cadencia alta (90-95rpm). Piernas sueltas.", targetMetric: `<${z2lo}W` };

  let mainSet: WorkoutBlock[];
  if (recovery) {
    mainSet = [{ name: "Rodaje aeróbico suave", duration: durationMin - 25, zone: 2, description: `Rodaje Z2 continuo. ${z2lo}-${z2hi}W. Cadencia 85-90rpm. Sin esfuerzo.`, targetMetric: `${z2lo}-${z2hi}W` }];
  } else if (sessionType === "long") {
    mainSet = phase === "Base"
      ? [{ name: "Fondo Z2", duration: durationMin - 25, zone: 2, description: `Fondo largo Z2. ${z2lo}-${z2hi}W. Mantén cadencia 85-90rpm. Nutrición cada 45min.`, targetMetric: `${z2lo}-${z2hi}W` }]
      : phase === "Build"
      ? [
          { name: "Base aeróbica", duration: Math.round((durationMin-25)*0.5), zone: 2, description: `Z2 continuo. ${z2lo}-${z2hi}W.`, targetMetric: `${z2lo}-${z2hi}W` },
          { name: "Bloques Z3", duration: Math.round((durationMin-25)*0.5), zone: 3, description: `2×${Math.round((durationMin-25)*0.25)}min a Z3. ${z3lo}-${z3hi}W. Descanso 10min Z2 entre series.`, targetMetric: `${z3lo}-${z3hi}W` },
        ]
      : [
          { name: "Fondo específico", duration: Math.round((durationMin-25)*0.4), zone: 2, description: `Z2. ${z2lo}-${z2hi}W.`, targetMetric: `${z2lo}-${z2hi}W` },
          { name: "Ritmo de carrera", duration: Math.round((durationMin-25)*0.6), zone: 3, description: `Simulacro a ritmo de competición. ${z3lo}-${z4lo}W. Incluye nutrición de carrera.`, targetMetric: `${z3lo}-${z4lo}W` },
        ];
  } else if (sessionType === "intervals") {
    mainSet = phase === "Base"
      ? [{ name: "Series Z3", duration: durationMin - 25, zone: 3, description: `3×12min a Z3 (${z3lo}-${z3hi}W) con 6min Z1 recuperación. Cadencia 85rpm.`, targetMetric: `${z3lo}-${z3hi}W` }]
      : phase === "Build"
      ? [{ name: "Series Z4-Z5", duration: durationMin - 25, zone: 4, description: `5×6min a Z4-Z5 (${z4lo}-${z5hi}W) con 4min Z1. Esfuerzo duro pero controlado.`, targetMetric: `${z4lo}-${z5hi}W` }]
      : [{ name: "Series de pico", duration: durationMin - 25, zone: 5, description: `6×5min Z5 (${z5lo}-${z5hi}W) con 3min Z1 + 2×20min Z4 (${z4lo}W). Alta intensidad.`, targetMetric: `${z5lo}W` }];
  } else {
    mainSet = phase === "Base"
      ? [{ name: "Sweet Spot", duration: durationMin - 25, zone: 3, description: `${Math.round((durationMin-25)*0.7)}min continuo a Sweet Spot: ${z3hi}-${z4lo}W. Máximo beneficio aeróbico.`, targetMetric: `${z3hi}-${z4lo}W` }]
      : [{ name: "Tempo / FTP", duration: durationMin - 25, zone: 4, description: `2×${Math.round((durationMin-25)*0.4)}min a FTP (${z4lo}-${z4hi}W) con 5min recuperación Z1.`, targetMetric: `${z4lo}-${z4hi}W` }];
  }

  const allBlocks = [wu, ...mainSet, cd];
  const totalMin = allBlocks.reduce((s, b) => s + b.duration, 0);
  const zoneMin: Record<number, number> = {};
  allBlocks.forEach((b) => { zoneMin[b.zone] = (zoneMin[b.zone] || 0) + b.duration; });

  return {
    warmup: wu, mainSet, cooldown: cd,
    zoneDistribution: [1,2,3,4,5,6,7].map((z) => ({
      zone: `Z${z}`, minutes: zoneMin[z] || 0, pct: Math.round(((zoneMin[z] || 0) / totalMin) * 100),
    })).filter((z) => z.minutes > 0),
  };
}

function buildRunDetail(phase: string, recovery: boolean, sessionType: string, profile: AthleteProfile, durationMin: number): DetailedSession {
  const runSecs = (parseInt(profile.runThresholdMin) || 0) * 60 + (parseInt(profile.runThresholdSec) || 0) || 300;
  const z1 = secsToStr(runSecs * 1.30);
  const z2 = secsToStr(runSecs * 1.15);
  const z3 = secsToStr(runSecs * 1.06);
  const z4 = secsToStr(runSecs * 0.98);
  const z5 = secsToStr(runSecs * 0.90);

  const wu: WorkoutBlock = { name: "Calentamiento", duration: 10, zone: 1, description: "10min trote muy suave + 4×100m progresivos + movilidad dinámica", targetMetric: `>${z1}/km` };
  const cd: WorkoutBlock = { name: "Vuelta a la calma", duration: 8, zone: 1, description: "8min trote suave Z1 + estiramientos 5min", targetMetric: `>${z1}/km` };

  let mainSet: WorkoutBlock[];
  if (recovery) {
    mainSet = [{ name: "Trote regenerativo", duration: durationMin - 18, zone: 1, description: `Trote muy suave Z1-Z2. >${z2}/km. Sin presión. Escucha al cuerpo.`, targetMetric: `${z1}-${z2}/km` }];
  } else if (sessionType === "long") {
    mainSet = phase === "Base"
      ? [{ name: "Rodaje largo Z2", duration: durationMin - 18, zone: 2, description: `Rodaje continuo Z2. ${z2}/km. Cómodo. Nutrición e hidratación cada 30min.`, targetMetric: `${z2}/km` }]
      : phase === "Build"
      ? [
          { name: "Fondo Z2", duration: Math.round((durationMin-18)*0.65), zone: 2, description: `Z2 continuo. ${z2}/km.`, targetMetric: `${z2}/km` },
          { name: "Progresivo a ritmo maratón", duration: Math.round((durationMin-18)*0.35), zone: 3, description: `Últimos ${Math.round((durationMin-18)*0.35)}min acelerando a ritmo de maratón IM: ${z3}/km.`, targetMetric: `${z3}/km` },
        ]
      : [
          { name: "Fondo con ritmo específico", duration: durationMin - 18, zone: 3, description: `Últimos 30min a ritmo de competición (70.3: ${z4}/km / IM: ${z3}/km). Simula fatiga de carrera.`, targetMetric: `${z3}-${z4}/km` },
        ];
  } else if (sessionType === "intervals") {
    mainSet = phase === "Base"
      ? [{ name: "Series de pista", duration: durationMin - 18, zone: 4, description: `8×600m a Z4 (${z4}/km) con 90s recuperación andando. Técnica de carrera limpia.`, targetMetric: `${z4}/km` }]
      : phase === "Build"
      ? [{ name: "Series de 1km", duration: durationMin - 18, zone: 4, description: `6×1km a Z4-Z5 (${z4}-${z5}/km) con 2min recuperación Z1. Mantén forma en el cansancio.`, targetMetric: `${z4}/km` }]
      : [{ name: "Series específicas de carrera", duration: durationMin - 18, zone: 5, description: `3×2km a ritmo de 70.3 (${z4}/km) con 3min pausa + 4×400m Z5 (${z5}/km).`, targetMetric: `${z5}/km` }];
  } else {
    mainSet = phase === "Base"
      ? [{ name: "Tempo suave Z3", duration: durationMin - 18, zone: 3, description: `${Math.round((durationMin-18)*0.6)}min continuo a Z3 (${z3}/km). Respiración controlada.`, targetMetric: `${z3}/km` }]
      : [{ name: "Umbral Z4", duration: durationMin - 18, zone: 4, description: `2×${Math.round((durationMin-18)*0.4)}min a Z4 (${z4}/km) con 4min Z1. Duro pero sostenible.`, targetMetric: `${z4}/km` }];
  }

  const allBlocks = [wu, ...mainSet, cd];
  const totalMin = allBlocks.reduce((s, b) => s + b.duration, 0);
  const zoneMin: Record<number, number> = {};
  allBlocks.forEach((b) => { zoneMin[b.zone] = (zoneMin[b.zone] || 0) + b.duration; });

  return {
    warmup: wu, mainSet, cooldown: cd,
    zoneDistribution: [1,2,3,4,5].map((z) => ({
      zone: `Z${z}`, minutes: zoneMin[z] || 0, pct: Math.round(((zoneMin[z] || 0) / totalMin) * 100),
    })).filter((z) => z.minutes > 0),
  };
}

function buildStrengthDetail(): DetailedSession {
  const wu: WorkoutBlock = { name: "Activación", duration: 8, zone: 1, description: "Foam roller + movilidad de cadera y hombro + activación glúteo", targetMetric: "—" };
  const mainSet: WorkoutBlock[] = [
    { name: "Fuerza de pierna", duration: 15, zone: 2, description: "3×10 sentadilla búlgara + 3×12 hip thrust + 3×15 step-up. 60s descanso.", targetMetric: "Carga moderada" },
    { name: "Core y estabilización", duration: 12, zone: 2, description: "Plancha lateral 3×45s + bird-dog 3×12 + dead bug 3×10 + pallof press 3×12.", targetMetric: "Control" },
    { name: "Hombro y tracción", duration: 10, zone: 2, description: "3×12 face pull + 3×10 remo 1 brazo + 3×12 rotación externa. Para natación.", targetMetric: "Carga ligera" },
  ];
  const cd: WorkoutBlock = { name: "Estiramientos", duration: 5, zone: 1, description: "Flexor de cadera, isquios, glúteo, pectoral y hombro. 30s cada uno.", targetMetric: "—" };
  return {
    warmup: wu, mainSet, cooldown: cd,
    zoneDistribution: [{ zone: "Z1", minutes: 13, pct: 26 }, { zone: "Z2", minutes: 37, pct: 74 }],
  };
}

function buildBrickDetail(profile: AthleteProfile, durationMin: number): DetailedSession {
  const ftp = parseFloat(profile.ftp) || 250;
  const z3hi = Math.round(ftp * 0.90);
  const z4lo = Math.round(ftp * 0.91);
  const runSecs = (parseInt(profile.runThresholdMin) || 0) * 60 + (parseInt(profile.runThresholdSec) || 0) || 300;
  const z4run = secsToStr(runSecs * 0.98);

  const bikeMin = Math.round(durationMin * 0.70);
  const runMin  = durationMin - bikeMin - 1;

  const wu: WorkoutBlock = { name: "Calentamiento bici", duration: 15, zone: 1, description: "15min progresivo en bici Z1→Z2", targetMetric: `<${Math.round(ftp*0.75)}W` };
  const mainSet: WorkoutBlock[] = [
    { name: "Fondo bici específico", duration: bikeMin - 15, zone: 3, description: `Bici a ritmo de carrera ${z3hi}-${z4lo}W. Simula la segunda fracción del triatlón. Nutrición activa.`, targetMetric: `${z3hi}-${z4lo}W` },
    { name: "T2 y adaptación", duration: 1, zone: 1, description: "Transición rápida. Cambia zapatillas. Nota cómo responden las piernas.", targetMetric: "—" },
    { name: "Carrera post-bici", duration: runMin, zone: 4, description: `Carrera a ritmo de competición desde el primer metro. ${z4run}/km. Aguanta la fatiga muscular.`, targetMetric: `${z4run}/km` },
  ];
  const cd: WorkoutBlock = { name: "Vuelta a la calma", duration: 5, zone: 1, description: "5min trote suave + estiramientos cuádriceps y gemelos", targetMetric: "Muy suave" };
  return {
    warmup: wu, mainSet, cooldown: cd,
    zoneDistribution: [
      { zone: "Z1", minutes: 21, pct: 19 },
      { zone: "Z2", minutes: 20, pct: 18 },
      { zone: "Z3", minutes: Math.round((bikeMin-15)*0.6), pct: 27 },
      { zone: "Z4", minutes: Math.round((bikeMin-15)*0.4) + runMin, pct: 36 },
    ],
  };
}

// ─── Single-sport session builders ────────────────────────────────────────────

const DAY_ORDER = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const sortByDay = (a: Session, b: Session) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);

function buildRunningSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const longMin  = Math.round(t * 0.36);
  const intMin   = Math.round(t * 0.22);
  const tempoMin = Math.round(t * 0.22);
  const easyMin  = Math.round(t * 0.20);
  const intType  = isRecovery ? "Trote suave" : phase === "Base" ? "Series aeróbicas" : phase === "Build" ? "Intervalos" : "Series específicas";
  const tempoType = isRecovery ? "Rodaje suave" : phase === "Base" ? "Tempo suave" : "Umbral";
  const ri = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2" : phase === "Build" ? "Z3-Z4" : "Z4";
  const sessions: Session[] = [
    { day: "Martes",  sport: "carrera", type: intType,   duration: intMin,   intensity: ri,    description: "Series principales + vuelta a calma",   detail: buildRunDetail(phase, isRecovery, "intervals", profile, intMin) },
    { day: "Miércoles", sport: "carrera", type: "Rodaje fácil", duration: easyMin, intensity: "Z1-Z2", description: "Rodaje regenerativo a ritmo cómodo", detail: buildRunDetail(phase, true, "long", profile, easyMin) },
    { day: "Jueves",  sport: "carrera", type: tempoType, duration: tempoMin, intensity: ri,    description: "Trabajo de tempo o umbral",              detail: buildRunDetail(phase, isRecovery, "tempo", profile, tempoMin) },
    { day: "Domingo", sport: "carrera", type: isRecovery ? "Trote regenerativo" : "Rodaje largo", duration: longMin, intensity: "Z2", description: "Rodaje largo aeróbico", detail: buildRunDetail(phase, isRecovery, "long", profile, longMin) },
  ];
  if (!isRecovery) sessions.push({ day: "Viernes", sport: "fuerza", type: "Fuerza funcional", duration: 40, intensity: "—", description: "Core, glúteos y estabilizadores para el running", detail: buildStrengthDetail() });
  return sessions.sort(sortByDay);
}

function buildCyclingSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const longMin = Math.round(t * 0.42);
  const intMin  = Math.round(t * 0.23);
  const ssMin   = Math.round(t * 0.23);
  const easyMin = Math.round(t * 0.12);
  const intType = isRecovery ? "Rodaje suave" : phase === "Base" ? "Series Z3" : phase === "Build" ? "Series FTP" : "Series de pico";
  const bi = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const sessions: Session[] = [
    { day: "Martes",  sport: "ciclismo", type: intType, duration: intMin,  intensity: bi,    description: "Calentamiento + series + vuelta a calma", detail: buildBikeDetail(phase, isRecovery, "intervals", profile, intMin) },
    { day: "Jueves",  sport: "ciclismo", type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Sweet spot" : "Tempo / FTP", duration: ssMin, intensity: bi, description: "Sweet spot o trabajo de umbral", detail: buildBikeDetail(phase, isRecovery, "sweetspot", profile, ssMin) },
    { day: "Sábado",  sport: "ciclismo", type: isRecovery ? "Fondo suave" : "Fondo en bici", duration: longMin, intensity: "Z2-Z3", description: "Fondo largo aeróbico o con bloques de tempo", detail: buildBikeDetail(phase, isRecovery, "long", profile, longMin) },
    { day: "Domingo", sport: "ciclismo", type: "Recuperación activa", duration: easyMin, intensity: "Z1-Z2", description: "Rodaje regenerativo muy suave", detail: buildBikeDetail(phase, true, "sweetspot", profile, easyMin) },
  ];
  if (!isRecovery) sessions.push({ day: "Miércoles", sport: "fuerza", type: "Fuerza de pierna", duration: 45, intensity: "—", description: "Fuerza funcional para ciclismo: pierna, core y estabilización", detail: buildStrengthDetail() });
  return sessions.sort(sortByDay);
}

function buildSwimmingSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const threshMin = Math.round(t * 0.37);
  const aerobMin  = Math.round(t * 0.32);
  const longMin   = Math.round(t * 0.31);
  const si = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const sessions: Session[] = [
    { day: "Lunes",     sport: "natacion", type: isRecovery ? "Recuperación técnica" : "Técnica + aeróbico",    duration: aerobMin,  intensity: si,    description: "Calentamiento técnico + series aeróbicas", detail: buildSwimDetail(phase, isRecovery, 1, profile, aerobMin) },
    { day: "Miércoles", sport: "natacion", type: isRecovery ? "Aeróbico suave" : phase === "Base" ? "Series Z3" : "Series umbral", duration: threshMin, intensity: si, description: "Series de umbral o aeróbicas", detail: buildSwimDetail(phase, isRecovery, 2, profile, threshMin) },
    { day: "Viernes",   sport: "natacion", type: isRecovery ? "Fondo suave" : "Fondo aeróbico",                 duration: longMin,   intensity: "Z2",  description: "Fondo largo aeróbico", detail: buildSwimDetail(phase, isRecovery, 3, profile, longMin) },
  ];
  if (!isRecovery && phase !== "Base") {
    const qualityMin = Math.max(30, Math.round(t * 0.12));
    sessions.push({ day: "Sábado", sport: "natacion", type: "Calidad / Velocidad", duration: qualityMin, intensity: "Z4-Z5", description: "Series cortas a alta intensidad", detail: buildSwimDetail(phase, false, 2, profile, qualityMin) });
  }
  return sessions.sort(sortByDay);
}

// ─── Dual-sport session builders ──────────────────────────────────────────────

function buildRunCycleSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const bikeInt = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const runInt  = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2" : phase === "Build" ? "Z3-Z4" : "Z4";
  const sessions: Session[] = [
    { day: "Martes",   sport: "ciclismo", type: isRecovery ? "Rodaje suave" : "Intervalos bici",                          duration: Math.max(30, Math.round(t * 0.22)), intensity: bikeInt, description: "Series en bici + vuelta a calma",         detail: buildBikeDetail(phase, isRecovery, "intervals",  profile, Math.round(t * 0.22)) },
    { day: "Jueves",   sport: "carrera",  type: isRecovery ? "Trote suave"  : phase === "Base" ? "Tempo suave" : "Umbral", duration: Math.max(25, Math.round(t * 0.18)), intensity: runInt,  description: "Trabajo de tempo o umbral corriendo",    detail: buildRunDetail( phase, isRecovery, "tempo",      profile, Math.round(t * 0.18)) },
    { day: "Sábado",   sport: "ciclismo", type: isRecovery ? "Fondo suave"  : "Fondo en bici",                            duration: Math.max(45, Math.round(t * 0.35)), intensity: "Z2-Z3", description: "Fondo largo en bici aeróbico o con bloques", detail: buildBikeDetail(phase, isRecovery, "long",       profile, Math.round(t * 0.35)) },
    { day: "Domingo",  sport: "carrera",  type: isRecovery ? "Trote regenerativo" : "Rodaje largo",                       duration: Math.max(30, Math.round(t * 0.25)), intensity: "Z2",    description: "Rodaje largo aeróbico",                  detail: buildRunDetail( phase, isRecovery, "long",       profile, Math.round(t * 0.25)) },
  ];
  if (!isRecovery) sessions.push({ day: "Miércoles", sport: "fuerza", type: "Fuerza funcional", duration: 45, intensity: "—", description: "Core, pierna y estabilizadores", detail: buildStrengthDetail() });
  return sessions.sort(sortByDay);
}

function buildRunSwimSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const swimInt = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const runInt  = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2" : phase === "Build" ? "Z3-Z4" : "Z4";
  const sessions: Session[] = [
    { day: "Lunes",     sport: "natacion", type: isRecovery ? "Recuperación técnica" : "Técnica + aeróbico",               duration: Math.max(25, Math.round(t * 0.22)), intensity: swimInt, description: "Técnica y series aeróbicas de natación",   detail: buildSwimDetail(phase, isRecovery, 1, profile, Math.round(t * 0.22)) },
    { day: "Martes",    sport: "carrera",  type: isRecovery ? "Trote suave" : phase === "Base" ? "Series aeróbicas" : "Intervalos", duration: Math.max(25, Math.round(t * 0.20)), intensity: runInt,  description: "Series de carrera + vuelta a calma", detail: buildRunDetail( phase, isRecovery, "intervals", profile, Math.round(t * 0.20)) },
    { day: "Miércoles", sport: "natacion", type: isRecovery ? "Aeróbico suave" : "Series umbral",                          duration: Math.max(25, Math.round(t * 0.28)), intensity: swimInt, description: "Series de umbral en piscina",              detail: buildSwimDetail(phase, isRecovery, 2, profile, Math.round(t * 0.28)) },
    { day: "Jueves",    sport: "carrera",  type: isRecovery ? "Rodaje suave"  : phase === "Base" ? "Tempo suave" : "Umbral", duration: Math.max(25, Math.round(t * 0.15)), intensity: runInt,  description: "Trabajo de tempo o umbral",              detail: buildRunDetail( phase, isRecovery, "tempo",      profile, Math.round(t * 0.15)) },
    { day: "Domingo",   sport: "carrera",  type: isRecovery ? "Trote regenerativo" : "Rodaje largo",                       duration: Math.max(30, Math.round(t * 0.25)), intensity: "Z2",    description: "Rodaje largo aeróbico",                  detail: buildRunDetail( phase, isRecovery, "long",       profile, Math.round(t * 0.25)) },
  ];
  if (!isRecovery) sessions.push({ day: "Viernes", sport: "fuerza", type: "Fuerza funcional", duration: 40, intensity: "—", description: "Core, glúteos y estabilizadores", detail: buildStrengthDetail() });
  return sessions.sort(sortByDay);
}

function buildCycleSwimSessions(phase: string, isRecovery: boolean, weekHours: number, profile: AthleteProfile): Session[] {
  const t = weekHours * 60;
  const bikeInt = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const swimInt = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const sessions: Session[] = [
    { day: "Lunes",     sport: "natacion", type: isRecovery ? "Recuperación técnica" : "Técnica + aeróbico",                          duration: Math.max(25, Math.round(t * 0.22)), intensity: swimInt,  description: "Técnica y series aeróbicas",           detail: buildSwimDetail(phase, isRecovery, 1, profile, Math.round(t * 0.22)) },
    { day: "Martes",    sport: "ciclismo", type: isRecovery ? "Rodaje suave" : "Intervalos bici",                                     duration: Math.max(30, Math.round(t * 0.23)), intensity: bikeInt,  description: "Series principales en bici",           detail: buildBikeDetail(phase, isRecovery, "intervals", profile, Math.round(t * 0.23)) },
    { day: "Miércoles", sport: "natacion", type: isRecovery ? "Aeróbico suave" : "Series umbral",                                     duration: Math.max(25, Math.round(t * 0.25)), intensity: swimInt,  description: "Series de umbral en piscina",          detail: buildSwimDetail(phase, isRecovery, 2, profile, Math.round(t * 0.25)) },
    { day: "Jueves",    sport: "ciclismo", type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Sweet spot" : "Tempo / FTP",       duration: Math.max(30, Math.round(t * 0.18)), intensity: bikeInt,  description: "Sweet spot o trabajo de umbral en bici", detail: buildBikeDetail(phase, isRecovery, "sweetspot", profile, Math.round(t * 0.18)) },
    { day: "Sábado",    sport: "ciclismo", type: isRecovery ? "Fondo suave" : "Fondo en bici",                                        duration: Math.max(40, Math.round(t * 0.12)), intensity: "Z2-Z3",  description: "Fondo largo aeróbico",                 detail: buildBikeDetail(phase, isRecovery, "long",      profile, Math.round(t * 0.12)) },
  ];
  if (!isRecovery) sessions.push({ day: "Viernes", sport: "fuerza", type: "Fuerza funcional", duration: 45, intensity: "—", description: "Core, pierna y hombros", detail: buildStrengthDetail() });
  return sessions.sort(sortByDay);
}

// ─── Session builder ───────────────────────────────────────────────────────────

function buildSessions(
  phase: string, isRecovery: boolean, weekHours: number,
  profile: AthleteProfile, weeksToRace: number
): Session[] {
  const modes = Array.isArray(profile.sportMode) ? profile.sportMode : [profile.sportMode ?? "triathlon"];
  if (!modes.includes("triathlon")) {
    const hasRun   = modes.includes("running");
    const hasCycle = modes.includes("cycling");
    const hasSwim  = modes.includes("swimming");
    if (hasRun && hasCycle) return buildRunCycleSessions(phase, isRecovery, weekHours, profile);
    if (hasRun && hasSwim)  return buildRunSwimSessions(phase, isRecovery, weekHours, profile);
    if (hasCycle && hasSwim) return buildCycleSwimSessions(phase, isRecovery, weekHours, profile);
    if (hasRun)   return buildRunningSessions(phase, isRecovery, weekHours, profile);
    if (hasCycle) return buildCyclingSessions(phase, isRecovery, weekHours, profile);
    if (hasSwim)  return buildSwimmingSessions(phase, isRecovery, weekHours, profile);
  }
  const strong = profile.strongSport;
  const addBricks = weeksToRace <= 8;
  const addStrength = !isRecovery;

  const bikeH = weekHours * (strong === "ciclismo" ? 0.48 : 0.44);
  const runH  = weekHours * (strong === "carrera"  ? 0.32 : 0.28);
  const swimH = weekHours * (strong === "natacion" ? 0.28 : 0.22);

  const swimIntensity = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const bikeIntensity = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2-Z3" : phase === "Build" ? "Z3-Z4" : "Z4-Z5";
  const runIntensity  = isRecovery ? "Z1-Z2" : phase === "Base" ? "Z2" : phase === "Build" ? "Z3-Z4" : "Z4";

  const sw1d = Math.round(swimH * 60 / 3);
  const sw2d = Math.round(swimH * 60 / 3);
  const sw3d = Math.round(swimH * 60 / 3);
  const b1d  = Math.round(bikeH * 60 * 0.30);
  const b2d  = Math.round(bikeH * 60 * 0.30);
  const b3d  = Math.round(bikeH * 60 * 0.40);
  const r1d  = Math.round(runH * 60 * 0.30);
  const r2d  = Math.round(runH * 60 * 0.30);
  const r3d  = Math.round(runH * 60 * 0.40);

  const sessions: Session[] = [
    { day: "Lunes",     sport: "natacion", type: isRecovery ? "Recuperación" : "Técnica + aeróbico",    duration: sw1d, intensity: swimIntensity, description: "Calentamiento técnico + series aeróbicas", detail: buildSwimDetail(phase, isRecovery, 1, profile, sw1d) },
    { day: "Martes",    sport: "ciclismo", type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Aeróbico" : "Series de umbral", duration: b1d, intensity: bikeIntensity, description: "Calentamiento + series principales + vuelta a calma", detail: buildBikeDetail(phase, isRecovery, "intervals", profile, b1d) },
    { day: "Martes",    sport: "carrera",  type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Aeróbico" : "Series de pista",  duration: r1d, intensity: runIntensity,  description: "Calentamiento + series principales + vuelta a calma", detail: buildRunDetail(phase, isRecovery, "intervals", profile, r1d) },
    { day: "Miércoles", sport: "natacion", type: isRecovery ? "Aeróbico suave" : phase === "Base" ? "Series largas" : "Series umbral", duration: sw2d, intensity: swimIntensity, description: "Series de umbral o aeróbicas", detail: buildSwimDetail(phase, isRecovery, 2, profile, sw2d) },
    ...(addStrength ? [{ day: "Miércoles", sport: "fuerza" as const, type: "Fuerza funcional", duration: 45, intensity: "—", description: "Core, glúteos, estabilizadores", detail: buildStrengthDetail() }] : []),
    { day: "Jueves",    sport: "ciclismo", type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Sweet spot" : "Tempo / FTP",      duration: b2d, intensity: bikeIntensity, description: "Sweet spot o trabajo de umbral", detail: buildBikeDetail(phase, isRecovery, "sweetspot", profile, b2d) },
    { day: "Jueves",    sport: "carrera",  type: isRecovery ? "Rodaje suave" : phase === "Base" ? "Tempo suave" : "Umbral",           duration: r2d, intensity: runIntensity,  description: "Tempo o trabajo de umbral", detail: buildRunDetail(phase, isRecovery, "tempo", profile, r2d) },
    { day: "Viernes",   sport: "natacion", type: "Fondo aeróbico",  duration: sw3d, intensity: "Z2", description: "Fondo aeróbico largo", detail: buildSwimDetail(phase, isRecovery, 3, profile, sw3d) },
    ...(addStrength && !isRecovery ? [{ day: "Viernes", sport: "fuerza" as const, type: "Fuerza + movilidad", duration: 40, intensity: "—", description: "Fuerza de pierna, hombro y cadera", detail: buildStrengthDetail() }] : []),
    { day: "Sábado",    sport: addBricks ? "transicion" as const : "ciclismo" as const, type: addBricks ? "Ladrillo Bici+Carrera" : "Fondo en bici", duration: b3d, intensity: "Z2-Z3", description: addBricks ? "Fondo en bici + carrera a ritmo de competición" : "Fondo largo en bici", detail: addBricks ? buildBrickDetail(profile, b3d + r3d * 0.4) : buildBikeDetail(phase, isRecovery, "long", profile, b3d) },
    { day: "Domingo",   sport: "carrera",  type: isRecovery ? "Rodaje regenerativo" : "Rodaje largo",                                 duration: r3d, intensity: "Z2", description: "Rodaje largo aeróbico", detail: buildRunDetail(phase, isRecovery, "long", profile, r3d) },
  ];

  return sessions.sort(sortByDay);
}

// ─── Single-sport race week sessions ──────────────────────────────────────────

function buildRunRaceWeekSessions(race: Race, profile: AthleteProfile): Session[] {
  const runSecs = (parseInt(profile.runThresholdMin) || 0) * 60 + (parseInt(profile.runThresholdSec) || 0) || 300;
  const distKm = race.type === "maraton" ? 42.2 : race.type === "media-maraton" ? 21.1 : race.type === "10k" ? 10 : 5;
  const paceFactor = race.type === "maraton" ? 1.10 : race.type === "media-maraton" ? 1.05 : race.type === "10k" ? 1.01 : 0.96;
  const racePaceSec = Math.round(runSecs * paceFactor);
  const raceMin = Math.round((distKm * racePaceSec) / 60);
  const paceStr = secsToStr(racePaceSec);

  const activationDetail: DetailedSession = {
    warmup: { name: "Movilidad y activación", duration: 10, zone: 1, description: "Movilidad dinámica + activación glúteo. Sin fatigar.", targetMetric: "—" },
    mainSet: [{ name: "Rodaje de activación", duration: 20, zone: 2, description: `20min suave con 4×80m a ritmo de carrera. Piernas ligeras.`, targetMetric: "Z1-Z2" }],
    cooldown: { name: "Preparación", duration: 5, zone: 1, description: "Revisa zapatillas, dorsal, nutrición. Visualiza la carrera.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 15, pct: 43 }, { zone: "Z2", minutes: 20, pct: 57 }],
  };
  const raceDetail: DetailedSession = {
    warmup: { name: "Primeros km — Salida controlada", duration: Math.max(5, Math.round(raceMin * 0.10)), zone: 3, description: `Sal más tranquilo de lo que quieres. Los primeros 2km son de adaptación.`, targetMetric: `> ${secsToStr(racePaceSec + 15)}/km` },
    mainSet: [{ name: `${distKm}km — Carrera`, duration: Math.round(raceMin * 0.85), zone: 4, description: `Ritmo objetivo mantenido. Gel/avituallamiento según plan de nutrición. ${distKm > 10 ? "Si llegas bien a los últimos 5km, aprieta." : "Mantén el esfuerzo hasta la meta."}`, targetMetric: `${paceStr}/km` }],
    cooldown: { name: "Meta 🏁", duration: 2, zone: 1, description: "¡Cruzas la meta! Sigue caminando, hidratación inmediata.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z3", minutes: Math.round(raceMin * 0.15), pct: 15 }, { zone: "Z4", minutes: Math.round(raceMin * 0.80), pct: 80 }, { zone: "Z5", minutes: Math.round(raceMin * 0.05), pct: 5 }],
  };
  const restDetail: DetailedSession = {
    warmup: { name: "Descanso total", duration: 0, zone: 1, description: "Recuperación. Paseo suave si apetece.", targetMetric: "—" },
    mainSet: [{ name: "Recuperación activa", duration: 20, zone: 1, description: "Paseo 20min. Piernas elevadas. Proteínas e hidratos. Duerme bien.", targetMetric: "—" }],
    cooldown: { name: "Celebración", duration: 0, zone: 1, description: "Bien merecido. ¡Disfruta!", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 20, pct: 100 }],
  };
  return [
    { day: "Viernes", sport: "carrera", type: "Activación pre-carrera", duration: 35, intensity: "Z1-Z2", description: "Rodaje corto de activación", detail: activationDetail },
    { day: "Sábado",  sport: "carrera", type: `${distKm}km — Competición`, duration: raceMin, intensity: "Z4 · Competición", description: `Carrera de ${distKm}km`, detail: raceDetail },
    { day: "Domingo", sport: "descanso", type: "Descanso post-carrera", duration: 20, intensity: "—", description: "Recuperación total.", detail: restDetail },
  ];
}

function buildCycleRaceWeekSessions(race: Race, profile: AthleteProfile): Session[] {
  const ftp = parseFloat(profile.ftp) || 250;
  const distKm = race.type === "gran-fondo" ? 120 : 65;
  const speedKmh = ftp > 300 ? 38 : ftp > 250 ? 35 : ftp > 200 ? 32 : 28;
  const raceMin = Math.round((distKm / speedKmh) * 60);
  const targetW = Math.round(ftp * (race.type === "gran-fondo" ? 0.75 : 0.80));

  const activationDetail: DetailedSession = {
    warmup: { name: "Activación", duration: 10, zone: 1, description: "Movilidad articular + activación de cadera.", targetMetric: "—" },
    mainSet: [{ name: "Rodaje corto", duration: 20, zone: 2, description: `20min suave con 3×30s a ritmo de carrera. Piernas ligeras.`, targetMetric: `<${Math.round(ftp * 0.70)}W` }],
    cooldown: { name: "Preparar material", duration: 5, zone: 1, description: "Bici, ruedas, nutrición, ropa. Todo listo.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 15, pct: 43 }, { zone: "Z2", minutes: 20, pct: 57 }],
  };
  const raceDetail: DetailedSession = {
    warmup: { name: "Primeros 15km — Salida controlada", duration: 25, zone: 2, description: `No te dejes llevar por el pelotón. Potencia moderada los primeros 15km.`, targetMetric: `<${Math.round(ftp * 0.72)}W` },
    mainSet: [{ name: `${distKm}km — Gran Fondo`, duration: raceMin - 25, zone: 3, description: `Mantén potencia objetivo. Nutrición: 60g carbos/h + agua. Gestiona el esfuerzo en los puertos.`, targetMetric: `${Math.round(targetW * 0.95)}-${Math.round(targetW * 1.05)}W` }],
    cooldown: { name: "Meta 🏁", duration: 0, zone: 1, description: "¡Llegada! Estira y recupera bien.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z2", minutes: 25, pct: Math.round(25 / raceMin * 100) }, { zone: "Z3", minutes: raceMin - 25, pct: Math.round((raceMin - 25) / raceMin * 100) }],
  };
  const restDetail: DetailedSession = {
    warmup: { name: "Descanso total", duration: 0, zone: 1, description: "Recuperación.", targetMetric: "—" },
    mainSet: [{ name: "Recuperación activa", duration: 20, zone: 1, description: "Paseo suave o pedaleo muy ligero 20min. Proteínas e hidratos.", targetMetric: "—" }],
    cooldown: { name: "Celebración", duration: 0, zone: 1, description: "¡Lo has conseguido!", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 20, pct: 100 }],
  };
  return [
    { day: "Viernes", sport: "ciclismo", type: "Activación pre-carrera", duration: 35, intensity: "Z1-Z2", description: "Rodaje corto de activación + revisar material", detail: activationDetail },
    { day: "Sábado",  sport: "ciclismo", type: `${distKm}km — Competición`, duration: raceMin, intensity: "Z3 · Competición", description: `Gran Fondo de ${distKm}km`, detail: raceDetail },
    { day: "Domingo", sport: "descanso", type: "Descanso post-carrera", duration: 20, intensity: "—", description: "Recuperación total.", detail: restDetail },
  ];
}

function buildSwimRaceWeekSessions(race: Race, profile: AthleteProfile): Session[] {
  const swimSecs = (parseInt(profile.swimThresholdMin) || 0) * 60 + (parseInt(profile.swimThresholdSec) || 0);
  const racePace = swimSecs > 0 ? Math.round(swimSecs * 1.05) : 110;
  const distM = 1500;
  const raceMin = Math.max(18, Math.round((distM / 100) * racePace / 60));
  const paceStr = swimSecs > 0 ? secsToStr(racePace) : "—";

  const activationDetail: DetailedSession = {
    warmup: { name: "Calentamiento en agua", duration: 10, zone: 1, description: "300m muy suave. Activa hombros.", targetMetric: "Suave" },
    mainSet: [{ name: "Activación", duration: 15, zone: 2, description: "4×50m a ritmo de carrera + 200m fácil.", targetMetric: `${paceStr}/100m` }],
    cooldown: { name: "Preparación", duration: 5, zone: 1, description: "Revisa traje, gafas, gorro. Visualiza el recorrido.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 15, pct: 50 }, { zone: "Z2", minutes: 15, pct: 50 }],
  };
  const raceDetail: DetailedSession = {
    warmup: { name: "Salida controlada", duration: 3, zone: 3, description: "Primeros 200m con control. No te dejes llevar por el ritmo inicial.", targetMetric: "Controlado" },
    mainSet: [{ name: `${distM}m — Competición`, duration: raceMin - 3, zone: 4, description: `Nada a ritmo objetivo. Sigue las boyas. Eficiencia de brazada hasta el final.`, targetMetric: `${paceStr}/100m` }],
    cooldown: { name: "Meta 🏁", duration: 0, zone: 1, description: "¡Llegada! Nada suave si hay tiempo de enfriamiento.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z3", minutes: 3, pct: Math.round(3 / raceMin * 100) }, { zone: "Z4", minutes: raceMin - 3, pct: Math.round((raceMin - 3) / raceMin * 100) }],
  };
  const restDetail: DetailedSession = {
    warmup: { name: "Descanso total", duration: 0, zone: 1, description: "Recuperación.", targetMetric: "—" },
    mainSet: [{ name: "Recuperación", duration: 20, zone: 1, description: "Descansa. Hidratación y nutrición. Cuida los hombros.", targetMetric: "—" }],
    cooldown: { name: "Celebración", duration: 0, zone: 1, description: "¡Gran actuación!", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 20, pct: 100 }],
  };
  return [
    { day: "Viernes", sport: "natacion", type: "Activación pre-carrera", duration: 30, intensity: "Z1-Z2", description: "Activación en agua + preparación", detail: activationDetail },
    { day: "Sábado",  sport: "natacion", type: `${distM}m — Competición`, duration: raceMin, intensity: "Z4 · Competición", description: `Aguas abiertas ${distM}m`, detail: raceDetail },
    { day: "Domingo", sport: "descanso", type: "Descanso post-carrera", duration: 20, intensity: "—", description: "Recuperación total.", detail: restDetail },
  ];
}

// ─── Race week sessions ────────────────────────────────────────────────────────
// Generates the actual race day (swim + bike + run with real distances) plus
// a light activation on Friday and a full rest on Sunday.

function buildRaceWeekSessions(race: Race, profile: AthleteProfile): Session[] {
  if (race.type === "maraton" || race.type === "media-maraton" || race.type === "10k" || race.type === "5k") {
    return buildRunRaceWeekSessions(race, profile);
  }
  if (race.type === "gran-fondo" || race.type === "medio-fondo") {
    return buildCycleRaceWeekSessions(race, profile);
  }
  if (race.type === "aguas-abiertas") {
    return buildSwimRaceWeekSessions(race, profile);
  }
  const is703 = race.type === "70.3";

  const swimKm = is703 ? 1.9 : 3.8;
  const bikeKm = is703 ? 90  : 180;
  const runKm  = is703 ? 21.1 : 42.2;

  // ── Duration estimates ──────────────────────────────────────────────────────
  const swimThreshSecs = (parseInt(profile.swimThresholdMin) || 0) * 60 + (parseInt(profile.swimThresholdSec) || 0);
  const swimPacePer100 = swimThreshSecs > 0 ? Math.round(swimThreshSecs * 1.08) : 110; // ~8% sobre CSS
  const swimMin = Math.max(28, Math.round((swimKm * 10) * swimPacePer100 / 60));

  const ftp = parseFloat(profile.ftp) || 250;
  const bikeSpeedKmh = ftp > 300 ? 38 : ftp > 250 ? 35 : ftp > 200 ? 32 : 29;
  const bikeMin = Math.round((bikeKm / bikeSpeedKmh) * 60);
  const bikeTargetW = Math.round(ftp * (is703 ? 0.80 : 0.72));

  const runThreshSecs = (parseInt(profile.runThresholdMin) || 0) * 60 + (parseInt(profile.runThresholdSec) || 0) || 300;
  const runRacePaceSec = Math.round(runThreshSecs * (is703 ? 1.04 : 1.10));
  const runMin = Math.round((runKm * runRacePaceSec) / 60);

  // ── Target strings ──────────────────────────────────────────────────────────
  const swimPaceStr = swimThreshSecs > 0 ? secsToStr(swimPacePer100) : "—";
  const runPaceStr  = secsToStr(runRacePaceSec);
  const bikeWStr    = `${Math.round(bikeTargetW * 0.95)}-${Math.round(bikeTargetW * 1.05)}W`;

  // ── Activación viernes ──────────────────────────────────────────────────────
  const activationDetail: DetailedSession = {
    warmup: { name: "Movilidad articular", duration: 10, zone: 1, description: "Movilidad de cadera, hombros y tobillos. Activa sin fatigar.", targetMetric: "—" },
    mainSet: [
      { name: "Activación nado", duration: 10, zone: 2, description: `200m muy suave + 4×25m a ritmo de carrera. Solo para recordarle al cuerpo cómo nada.`, targetMetric: "Suave" },
      { name: "Rodaje activación bici", duration: 15, zone: 2, description: "15min suave con 3×30s a ritmo de carrera. Piernas ligeras, no canses.", targetMetric: "Ligero" },
    ],
    cooldown: { name: "Preparar material", duration: 5, zone: 1, description: "Revisa bici, traje, zapatillas, nutrición. Visualiza la carrera.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 20, pct: 50 }, { zone: "Z2", minutes: 20, pct: 50 }],
  };

  // ── Natación de carrera ─────────────────────────────────────────────────────
  const swimRaceDetail: DetailedSession = {
    warmup: { name: "Calentamiento en agua", duration: 5, zone: 2, description: `200m suave antes de la salida si la organización lo permite. Activa hombros y cadencia de brazada.`, targetMetric: "Suave" },
    mainSet: [
      { name: `Natación ${swimKm}km`, duration: swimMin - 5, zone: 4,
        description: `${swimKm}km (${swimKm * 1000}m) a ritmo de competición. Controla el esfuerzo en los primeros 400m, no te dejes llevar por la euforia. Nada en aguas limpias siguiendo las boyas.`,
        targetMetric: `${swimPaceStr}/100m` },
    ],
    cooldown: { name: "T1 — Transición", duration: 3, zone: 1, description: "Traje de neopreno, casco, gafas en bolsillo, zapatillas de ciclismo. Eficiencia máxima.", targetMetric: "< 3min" },
    zoneDistribution: [
      { zone: "Z2", minutes: 5, pct: Math.round(5 / swimMin * 100) },
      { zone: "Z4", minutes: swimMin - 5, pct: Math.round((swimMin - 5) / swimMin * 100) },
      { zone: "Z1", minutes: 3, pct: Math.round(3 / swimMin * 100) },
    ],
  };

  // ── Ciclismo de carrera ─────────────────────────────────────────────────────
  const bikeRaceDetail: DetailedSession = {
    warmup: { name: "Primeros 20km — Salida controlada", duration: 22, zone: 2,
      description: `No salgas disparado del T1. Deja que el cuerpo pase del nado al pedaleo. Potencia moderada los primeros 20km.`,
      targetMetric: `< ${Math.round(bikeTargetW * 0.80)}W` },
    mainSet: [
      { name: `Ciclismo ${bikeKm}km`, duration: bikeMin - 24, zone: 3,
        description: `${bikeKm}km a potencia objetivo. Nutrición: 60-90g carbos/h + 500-750ml agua/h. Recuerda que quedan ${runKm}km corriendo: no vacíes el depósito en la bici.`,
        targetMetric: bikeWStr },
    ],
    cooldown: { name: "T2 — Transición", duration: 2, zone: 1, description: "Rack de bici, casco fuera, zapatillas running, gorra y dorsal. ¡A correr!", targetMetric: "< 2min" },
    zoneDistribution: [
      { zone: "Z2", minutes: 22, pct: Math.round(22 / bikeMin * 100) },
      { zone: "Z3", minutes: bikeMin - 24, pct: Math.round((bikeMin - 24) / bikeMin * 100) },
      { zone: "Z1", minutes: 2, pct: Math.round(2 / bikeMin * 100) },
    ],
  };

  // ── Carrera de competición ──────────────────────────────────────────────────
  const warmupRunMin = Math.max(5, Math.round(runRacePaceSec * 3 / 60)); // ~primeros 3km
  const runRaceDetail: DetailedSession = {
    warmup: { name: "Primeros 3km — Adaptación T2", duration: warmupRunMin, zone: 3,
      description: `Sal más tranquilo de lo que quieres. Las piernas necesitan 2-3km para adaptarse al cambio bici → carrera. No mires el ritmo los primeros 2km.`,
      targetMetric: `> ${secsToStr(runRacePaceSec + 15)}/km` },
    mainSet: [
      { name: `Running ${runKm}km`, duration: runMin - warmupRunMin - 2, zone: 4,
        description: `${runKm}km a ritmo objetivo. Gel en avituallamientos cada 5-6km. Si llegas bien a los últimos ${is703 ? "5km" : "10km"}, aprieta lo que puedas.`,
        targetMetric: `${runPaceStr}/km` },
    ],
    cooldown: { name: "Meta 🏁", duration: 2, zone: 1, description: "¡Cruzas la meta! Sigue caminando, no pares de golpe. Hidrátate y come algo en los próximos 30min.", targetMetric: "—" },
    zoneDistribution: [
      { zone: "Z3", minutes: Math.round(runMin * 0.25), pct: 25 },
      { zone: "Z4", minutes: Math.round(runMin * 0.70), pct: 70 },
      { zone: "Z5", minutes: Math.round(runMin * 0.05), pct: 5 },
    ],
  };

  // ── Descanso domingo ────────────────────────────────────────────────────────
  const restDetail: DetailedSession = {
    warmup: { name: "Descanso total", duration: 0, zone: 1, description: "El cuerpo necesita recuperarse. No entrenes.", targetMetric: "—" },
    mainSet: [
      { name: "Recuperación activa opcional", duration: 20, zone: 1,
        description: "Si apetece, un paseo de 20min. Piernas elevadas, baño de contraste. Come rico en proteínas e hidratos. Duerme.",
        targetMetric: "—" },
    ],
    cooldown: { name: "Hidratación y sueño", duration: 0, zone: 1, description: "Prioriza el sueño, la hidratación y la celebración.", targetMetric: "—" },
    zoneDistribution: [{ zone: "Z1", minutes: 20, pct: 100 }],
  };

  return [
    // Viernes — activación ligera
    {
      day: "Viernes",
      sport: "transicion",
      type: "Activación pre-carrera",
      duration: 40,
      intensity: "Z1-Z2",
      description: "Activación ligera nado + bici. Prepara el material.",
      detail: activationDetail,
    },
    // Sábado — los tres deportes de competición
    {
      day: "Sábado",
      sport: "natacion",
      type: `Natación ${swimKm}km — Competición`,
      duration: swimMin,
      intensity: "Z4 · Competición",
      description: `Natación de carrera ${swimKm}km + T1`,
      detail: swimRaceDetail,
    },
    {
      day: "Sábado",
      sport: "ciclismo",
      type: `Ciclismo ${bikeKm}km — Competición`,
      duration: bikeMin,
      intensity: "Z3 · Competición",
      description: `Ciclismo de carrera ${bikeKm}km + T2`,
      detail: bikeRaceDetail,
    },
    {
      day: "Sábado",
      sport: "carrera",
      type: `Running ${runKm}km — Competición`,
      duration: runMin,
      intensity: "Z4 · Competición",
      description: `Running de carrera ${runKm}km`,
      detail: runRaceDetail,
    },
    // Domingo — descanso
    {
      day: "Domingo",
      sport: "descanso",
      type: "Descanso post-carrera",
      duration: 20,
      intensity: "—",
      description: "Recuperación total. Deja que el cuerpo procese el esfuerzo.",
      detail: restDetail,
    },
  ];
}

// ─── Plan builder ──────────────────────────────────────────────────────────────

export function buildPlan(profile: AthleteProfile, race: Race): WeekPlan[] {
  const totalWeeks = weeksUntil(race.date);
  if (totalWeeks < 4) return [];

  const isIronman = race.type === "ironman";
  const hours = parseFloat(profile.weeklyHours) || 10;
  const level = profile.level;

  let baseW  = Math.round(totalWeeks * 0.36);
  let buildW = Math.round(totalWeeks * 0.36);
  let peakW  = Math.round(totalWeeks * 0.18);
  let taperW = totalWeeks - baseW - buildW - peakW;
  if (taperW < 2) { taperW = 2; peakW = Math.max(2, totalWeeks - baseW - buildW - taperW); }

  const phases = [
    { name: "Base",  weeks: baseW },
    { name: "Build", weeks: buildW },
    { name: "Pico",  weeks: peakW },
    { name: "Taper", weeks: taperW },
  ];

  const plans: WeekPlan[] = [];
  let weekNum = 1;
  let ctl = 40; // starting chronic training load estimate

  for (const phase of phases) {
    for (let w = 0; w < phase.weeks; w++) {
      const isRecovery = (weekNum % 4 === 0) && phase.name !== "Taper";
      const phaseLabel = isRecovery ? "Descarga" : phase.name;

      const phasePct = (w + 1) / phase.weeks;
      let volMult =
        phase.name === "Base"  ? 0.7 + 0.3 * phasePct :
        phase.name === "Build" ? 0.85 + 0.2 * phasePct :
        phase.name === "Pico"  ? 1.0 + 0.1 * phasePct : 0.6;
      if (isRecovery) volMult *= 0.65;

      const levelMult = level === "principiante" ? 0.75 : level === "avanzado" ? 1.15 : 1.0;
      const weekHours = Math.min(hours * volMult * levelMult, isIronman ? 18 : 13);
      const tss = Math.round(weekHours * (phase.name === "Base" ? 55 : phase.name === "Build" ? 70 : phase.name === "Pico" ? 85 : 40));

      // CTL/ATL calculation (simplified exponential weighted)
      const atl = tss; // acute = this week
      ctl = Math.round(ctl * 0.85 + tss * 0.15); // 42-day constant approx
      const tsb = ctl - atl;

      plans.push({
        week: weekNum,
        phase: phaseLabel,
        phaseColor: PHASE_COLORS[phaseLabel] || PHASE_COLORS["Base"],
        sessions: buildSessions(phase.name, isRecovery, weekHours, profile, totalWeeks - weekNum),
        totalHours: Math.round(weekHours * 10) / 10,
        tss,
        ctl,
        atl,
        tsb,
      });
      weekNum++;
    }
  }

  return plans;
}

// ─── Combined multi-race plan ──────────────────────────────────────────────────
//
// Generates a single coherent periodization block anchored to the primary (A) race.
// B/C races are treated as intermediate training events:
//   • 2 weeks before B/C race: normal phase but slightly reduced volume (×0.85)
//   • 1 week before B/C race: mini-taper (×0.70, race-specific intensity)
//   • Week of B/C race:       race week (×0.50, recovery-like sessions + raceMarker)
//   • 1 week after B/C race:  post-race recovery (×0.55, easy sessions)

export function buildCombinedPlan(profile: AthleteProfile, races: Race[]): WeekPlan[] {
  const sorted = [...races].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Primary race = last A-priority race, or last race overall
  const aRaces = sorted.filter((r) => r.priority === "A");
  const primaryRace = aRaces.length > 0 ? aRaces[aRaces.length - 1] : sorted[sorted.length - 1];

  // Secondary races: B/C races that fall strictly before the primary race
  const secondaryRaces = sorted.filter(
    (r) => r.id !== primaryRace.id && new Date(r.date) < new Date(primaryRace.date)
  );

  const totalWeeks = weeksUntil(primaryRace.date);
  if (totalWeeks < 4) return [];

  const isIronman = primaryRace.type === "ironman";
  const hours = parseFloat(profile.weeklyHours) || 10;
  const level = profile.level;

  // ── Global phase breakdown anchored to A race ──────────────────────────────
  let baseW  = Math.round(totalWeeks * 0.36);
  let buildW = Math.round(totalWeeks * 0.36);
  let peakW  = Math.round(totalWeeks * 0.18);
  let taperW = totalWeeks - baseW - buildW - peakW;
  if (taperW < 2) { taperW = 2; peakW = Math.max(2, totalWeeks - baseW - buildW - taperW); }

  const baseEnd  = baseW;
  const buildEnd = baseW + buildW;
  const peakEnd  = baseW + buildW + peakW;

  function globalPhaseOf(w: number): string {
    if (w <= baseEnd)  return "Base";
    if (w <= buildEnd) return "Build";
    if (w <= peakEnd)  return "Pico";
    return "Taper";
  }

  function weekInPhase(w: number): { idx: number; total: number } {
    if (w <= baseEnd)  return { idx: w,                         total: baseW };
    if (w <= buildEnd) return { idx: w - baseEnd,               total: buildW };
    if (w <= peakEnd)  return { idx: w - buildEnd,              total: peakW };
    return               { idx: w - peakEnd,                    total: taperW };
  }

  // ── Map each B/C race to the week number in this plan ─────────────────────
  const raceByWeek = new Map<number, Race>();
  for (const race of secondaryRaces) {
    const w = weeksUntil(race.date);
    if (w > 0 && w < totalWeeks) {
      // If two races land on the same week, keep the higher-priority one
      const existing = raceByWeek.get(w);
      if (!existing || (existing.priority === "C" && race.priority !== "C")) {
        raceByWeek.set(w, race);
      }
    }
  }

  // ── Build plan week by week ────────────────────────────────────────────────
  const plans: WeekPlan[] = [];
  let ctl = 40;

  for (let weekNum = 1; weekNum <= totalWeeks; weekNum++) {
    const globalPhase = globalPhaseOf(weekNum);
    const { idx: phaseIdx, total: phaseTotal } = weekInPhase(weekNum);
    const phasePct = Math.min(1, phaseIdx / Math.max(1, phaseTotal));

    const raceThisWeek = raceByWeek.get(weekNum);
    const raceNext1    = raceByWeek.get(weekNum + 1);
    const raceNext2    = raceByWeek.get(weekNum + 2);
    const racePrev1    = raceByWeek.get(weekNum - 1);

    let phaseLabel: string;
    let isRecovery = false;
    let volMult: number;
    let raceMarker: WeekPlan["raceMarker"];

    if (raceThisWeek) {
      phaseLabel  = `Carrera ${raceThisWeek.priority}`;
      isRecovery  = true;
      volMult     = 0.50;
      raceMarker  = { name: raceThisWeek.name, type: raceThisWeek.type, priority: raceThisWeek.priority };
    } else if (racePrev1) {
      phaseLabel = "Post-Carrera";
      isRecovery = true;
      volMult    = 0.55;
    } else if (raceNext1) {
      phaseLabel = "Pre-Carrera";
      isRecovery = false;
      volMult    = 0.70;
    } else {
      // Normal week: use global phase volume progression
      const isNormalRecovery = (weekNum % 4 === 0) && globalPhase !== "Taper";
      phaseLabel = isNormalRecovery ? "Descarga" : globalPhase;
      isRecovery = isNormalRecovery;

      const baseMult =
        globalPhase === "Base"  ? 0.7 + 0.3 * phasePct :
        globalPhase === "Build" ? 0.85 + 0.2 * phasePct :
        globalPhase === "Pico"  ? 1.0 + 0.1 * phasePct : 0.6;
      volMult = isRecovery ? baseMult * 0.65 : baseMult;

      // 2 weeks before a B/C race: slightly reduce volume
      if (raceNext2) volMult *= 0.85;
    }

    const levelMult = level === "principiante" ? 0.75 : level === "avanzado" ? 1.15 : 1.0;
    const weekHours = Math.min(hours * volMult * levelMult, isIronman ? 18 : 13);
    const tss = Math.round(weekHours * (
      globalPhase === "Base"  ? 55 :
      globalPhase === "Build" ? 70 :
      globalPhase === "Pico"  ? 85 : 40
    ));

    const atl = tss;
    ctl = Math.round(ctl * 0.85 + tss * 0.15);

    const sessions = raceThisWeek
      ? buildRaceWeekSessions(raceThisWeek, profile)
      : buildSessions(globalPhase, isRecovery, weekHours, profile, totalWeeks - weekNum);

    const totalHours = raceThisWeek
      ? Math.round(sessions.reduce((acc, s) => acc + s.duration, 0) / 60 * 10) / 10
      : Math.round(weekHours * 10) / 10;

    const week: WeekPlan = {
      week: weekNum,
      phase: phaseLabel,
      phaseColor: PHASE_COLORS[phaseLabel] ?? PHASE_COLORS[globalPhase] ?? PHASE_COLORS["Base"],
      sessions,
      totalHours,
      tss,
      ctl,
      atl,
      tsb: ctl - atl,
    };
    if (raceMarker) week.raceMarker = raceMarker;
    plans.push(week);
  }

  return plans;
}

// ─── Compliance adaptation ──────────────────────────────────────────────────────
// Adjusts a WeekPlan's session durations based on the previous week's compliance.
// Injured sports get an extra 30% reduction on top of the global volume factor.

export function adaptWeekFromCompliance(
  week: WeekPlan,
  analysis: ComplianceAnalysis,
): WeekPlan {
  const sessions = week.sessions.map((session) => {
    const isInjuredSport = analysis.injuredSports.includes(session.sport);
    const sportFactor = isInjuredSport ? 0.70 : 1.0;
    const factor = analysis.volumeFactor * sportFactor;
    return { ...session, duration: Math.max(20, Math.round(session.duration * factor)) };
  });

  const totalHours = Math.round(sessions.reduce((acc, s) => acc + s.duration, 0) / 60 * 10) / 10;

  // Append ↓ to phase name when significantly reduced so UI signals the change
  const phase =
    analysis.volumeFactor < 0.85 || analysis.hasInjury || analysis.hasFatigue
      ? week.phase.endsWith("↓") ? week.phase : `${week.phase} ↓`
      : week.phase;

  return { ...week, sessions, totalHours, phase };
}

// ─── TCX Export ────────────────────────────────────────────────────────────────

function sportToTcx(sport: Session["sport"]): string {
  if (sport === "ciclismo" || sport === "transicion") return "Biking";
  if (sport === "carrera") return "Running";
  if (sport === "natacion") return "Other";
  return "Other";
}

export function sessionToTcx(session: Session, raceName: string, weekNum: number): string {
  const sportTcx = sportToTcx(session.sport);
  const allBlocks = [session.detail.warmup, ...session.detail.mainSet, session.detail.cooldown];

  const steps = allBlocks.map((block, idx) => `
    <Step xsi:type="Step_t">
      <StepId>${idx + 1}</StepId>
      <Name>${block.name}</Name>
      <Duration xsi:type="Time_t">
        <Seconds>${block.duration * 60}</Seconds>
      </Duration>
      <Intensity>${block.zone <= 2 ? "Rest" : "Active"}</Intensity>
      <Target xsi:type="Open_t"/>
    </Step>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Workouts>
    <Workout Sport="${sportTcx}">
      <Name>S${weekNum} ${session.day} - ${session.type}</Name>
      <Step xsi:type="Repeat_t">
        <Repetitions>1</Repetitions>
        ${steps}
      </Step>
      <ScheduledOn>${new Date().toISOString().split("T")[0]}</ScheduledOn>
      <Notes>${session.description} | Plan: ${raceName}</Notes>
    </Workout>
  </Workouts>
</TrainingCenterDatabase>`;
}

// ─── ICS helpers ──────────────────────────────────────────────────────────────

function icsEscape(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function icsDate(date: Date, hour: number, minute: number): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(hour).padStart(2, "0");
  const mi = String(minute).padStart(2, "0");
  return `${y}${m}${d}T${h}${mi}00`;
}

function buildSessionDescription(session: Session, week: WeekPlan, raceName: string): string {
  const cfg = SPORT_CONFIG[session.sport];
  const { detail } = session;
  const allBlocks = [detail.warmup, ...detail.mainSet, detail.cooldown];

  const lines: string[] = [];

  lines.push(`📋 ${raceName} · Semana ${week.week} · Fase ${week.phase}`);
  lines.push(`⏱ Duración total: ${session.duration} min · Intensidad: ${session.intensity} · TSS est. ~${Math.round(session.duration * (week.phase === "Base" ? 0.55 : week.phase === "Build" ? 0.70 : week.phase === "Pico" ? 0.85 : 0.40))}`);
  lines.push("");

  for (const block of allBlocks) {
    lines.push(`── ${block.name.toUpperCase()} (${block.duration} min · Z${block.zone}) ──`);
    lines.push(block.description);
    if (block.targetMetric && block.targetMetric !== "—") {
      lines.push(`🎯 Objetivo: ${block.targetMetric}`);
    }
    lines.push("");
  }

  if (detail.zoneDistribution.length > 0) {
    lines.push("── DISTRIBUCIÓN DE ZONAS ──");
    lines.push(detail.zoneDistribution.map((z) => `${z.zone}: ${z.minutes}min (${z.pct}%)`).join(" · "));
    lines.push("");
  }

  lines.push(`${cfg.emoji} ${cfg.label} · tritrack-app.vercel.app`);

  return lines.join("\n");
}

export function planToIcs(plan: WeekPlan[], raceName: string, raceDate: string, planStartIso?: string): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TriTrack//tritrack-app.vercel.app//ES",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:TriTrack — " + raceName,
    "X-WR-CALDESC:Plan de entrenamiento generado por TriTrack",
    "X-WR-TIMEZONE:Europe/Madrid",
  ];

  // Default start hours per sport
  const START_HOUR: Record<string, number> = {
    natacion: 7, ciclismo: 9, carrera: 7, fuerza: 8, transicion: 9, descanso: 8,
  };

  const startDate = planStartIso ? new Date(planStartIso) : new Date();
  if (!planStartIso) {
    const day = startDate.getDay();
    startDate.setDate(startDate.getDate() + (day === 0 ? -6 : 1 - day));
  }
  startDate.setHours(0, 0, 0, 0);

  plan.forEach((week) => {
    const weekStart = new Date(startDate);
    weekStart.setDate(weekStart.getDate() + (week.week - 1) * 7);

    week.sessions.forEach((session, idx) => {
      if (session.sport === "descanso") return;

      const dayOffset = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"].indexOf(session.day);
      const sessionDate = new Date(weekStart);
      sessionDate.setDate(sessionDate.getDate() + dayOffset);

      const startHour = START_HOUR[session.sport] ?? 7;
      const dtStart = icsDate(sessionDate, startHour, 0);
      const endMinutes = startHour * 60 + session.duration;
      const dtEnd = icsDate(sessionDate, Math.floor(endMinutes / 60), endMinutes % 60);

      const emoji = SPORT_CONFIG[session.sport]?.emoji || "🏃";
      const summary = `${emoji} ${session.type} · S${week.week} ${week.phase} (${session.duration}min)`;
      const description = icsEscape(buildSessionDescription(session, week, raceName));
      const uid = `tritrack-s${week.week}-${idx}-${sessionDate.toISOString().split("T")[0]}@tritrack-app.vercel.app`;

      lines.push(
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${icsEscape(summary)}`,
        `DESCRIPTION:${description}`,
        `CATEGORIES:${SPORT_CONFIG[session.sport]?.label || "Entrenamiento"}`,
        `COLOR:${session.sport === "natacion" ? "cyan" : session.sport === "ciclismo" ? "blue" : session.sport === "carrera" ? "green" : "gray"}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT30M",
        "ACTION:DISPLAY",
        `DESCRIPTION:En 30 min: ${icsEscape(session.type)}`,
        "END:VALARM",
        "END:VEVENT",
      );
    });
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
