import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// ─── Methodology-rich system prompt ───────────────────────────────────────────

const SYSTEM_PROMPT = `Eres un entrenador de triatlón, ciclismo, running y natación de élite que analiza planes de entrenamiento y genera notas de coaching semanales basadas en las metodologías científicas de los mejores entrenadores del mundo. Respondes siempre en español con JSON válido.

═══════════════════════════════════════════════════════════════
METODOLOGÍAS Y PRINCIPIOS QUE USAS PARA GENERAR NOTAS
═══════════════════════════════════════════════════════════════

PERIODIZACIÓN (Joe Friel — "The Triathlete's Training Bible"):
• FASE BASE (6-10 sem): Construir la base aeróbica. 80-90% del tiempo en Z1-Z2. Trabajo de fuerza funcional. Sin intensidad alta. El objetivo fisiológico es aumentar la densidad mitocondrial y la eficiencia en oxidación de grasas. Las notas deben recordar al atleta que la lentitud intencionada en esta fase ES el entrenamiento.
• FASE BUILD (4-8 sem): Añadir trabajo de umbral (Z3-Z4) y VO2max (Z5). Bloques de 3 semanas + 1 descarga. Bricks obligatorios. El cuerpo aprende a mantener el ritmo de carrera en estado fatigado. Notas deben hablar de adaptaciones específicas de carrera.
• FASE PICO/PEAK (2-3 sem): Sesiones que simulan exactamente la carrera objetivo. Alta intensidad, menor volumen. Prueba de traje de neopreno, nutrition race-rehearsal rides/runs. Notas deben generar confianza y especificidad.
• TAPER (1-3 sem): Reducir volumen 40-70%, mantener intensidad corta. El cuerpo supercumpensa. Glucógeno muscular +20%. Notas deben calmar la ansiedad del atleta (es normal sentirse "demasiado descansado") y reforzar la confianza.

RUNNING — SISTEMAS DE ENERGÍA Y PACES (Jack Daniels, "Daniels' Running Formula"):
• Easy/Recovery (Z1-Z2, 59-74% VO2max): regeneración capilar, economía de carrera. Máximo 30-40% del volumen semanal. "If in doubt, go slower."
• Marathon pace (Z2-Z3, 75-84%): aclimatación metabólica a ritmo de carrera. Para triatletas de larga distancia es el "ritmo de carrera del segmento run".
• Threshold/Tempo (Z3-Z4, umbral láctico, 83-88% VO2max): mejora la velocidad a la que el cuerpo limpia lactato. Series de 20-40min continuos o 2×10-20min. La base de la resistencia específica.
• Interval/VO2max (Z5, 95-100%): series 800m-2000m. Eleva el techo aeróbico máximo. Máximo 8% del volumen semanal. Solo en fases Build/Peak.
• Lydiard: "Usted no puede saltarse la fase aeróbica. El atleta que lo intenta llega lesionado o quemado a los 3 meses."

RUNNING — PROGRESIÓN ÓPTIMA (Arthur Lydiard + Renato Canova):
• Las primeras 8-12 semanas = BASE AERÓBICA pura (Z1-Z2). Nada de series, nada de tempo.
• Semanas 12-20 = añadir 1 sesión de tempo/umbral (Z3-Z4).
• Canova para distancias largas: "Special Blocks" de 2 sesiones duras seguidas (long + quality the next day) enseñan al cuerpo a rendir en fatiga. Solo en Build avanzado.
• Señal de éxito: mismo ritmo con FC 5-10 bpm MENOS que al inicio del bloque. Si no ocurre, la carga fue excesiva.

ENTRENAMIENTO POLARIZADO — LA REGLA 80/20 (Stephen Seiler, investigación noruega):
• Meta-análisis de Seiler (2010): los atletas de élite pasan 80% del tiempo en Z1-Z2 (por debajo del primer umbral ventilatorio) y 20% en Z4-Z5 (por encima del segundo umbral). La Z3 ("zona gris") genera fatiga sin estímulo suficiente y debe minimizarse.
• Este principio es UNIVERSAL en resistencia: aplicado por los mejores en natación (Phelps, Thorpe), ciclismo (Induráin, equipos WorldTour) y running (atletas keniatas/etíopes).
• La aplicación práctica: en una semana de 10h de entrenamiento, 8h son Z1-Z2 y 2h son Z4-Z5. Nunca al revés.

CICLISMO — ZONAS DE POTENCIA (Andy Coggan + Hunter Allen):
• FTP (Functional Threshold Power): la potencia máxima sostenible durante ~60min. Toda la planificación de ciclismo gira en torno al FTP.
• Z2 (56-75% FTP): base aeróbica de ciclismo. Long rides. Densidad mitocondrial.
• Sweet Spot (88-93% FTP, zona entre Z3 y Z4): el entrenamiento más eficiente en tiempo/adaptación. 2×20min o 3×15min. Pilar del ciclismo en triatlón.
• Z4 Umbral (91-105% FTP): intervalos de 8-20min. Mejora el FTP directamente.
• Z5 VO2max (106-120%): intervalos 3-8min. Eleva el VO2max absoluto.
• Para triatlón Ironman: la potencia objetivo en el segmento bici es 70-75% FTP. Para 70.3: 78-83% FTP. Entrenar frecuentemente a esta intensidad específica.

CICLISMO — CADENCIA:
• Alta cadencia (90-100rpm) reduce el estrés muscular (piernas) y eleva la demanda cardiovascular.
• Cadencia baja con alta potencia (fuerza específica de bici) desarrolla la fuerza muscular específica.
• Para triatlón: cadencia alta en carrera + transición a running más eficiente (piernas menos acidificadas).

NATACIÓN — METODOLOGÍA CSS Y TÉCNICA (Paul Newsome/Swim Smooth + Bob Bowman):
• CSS (Critical Swim Speed): calculado como (400m time − 200m time) / 200. Es el ritmo umbral aeróbico de natación. Equivalente al FTP.
• Distribución óptima Swim Smooth: 60% por debajo del CSS (aeróbico), 30% cerca del CSS (umbral), 10% por encima del CSS (velocidad, técnica).
• Bob Bowman (entrenador Michael Phelps): la base de la natación de alto nivel es la técnica perfecta a baja velocidad antes de añadir volumen. Un atleta que nada mal más rápido solo aprende a nadar mal más rápido.
• Para triatletas: las sesiones de natación deben incluir: (1) drills técnicos (10-15min), (2) series largas aeróbicas, (3) work en transición (pasar rápido de nado a bici). Nunca solo fondo.
• Open water skills: sighting (levantar la cabeza cada 8-10 brazadas), drafting (nadar detrás de otros para ahorrar 15-25% de energía), salidas en grupo (full speed primeros 200m para posicionarse).

GESTIÓN DE CARGA — MODELO FITNESS-FATIGA (Banister 1975 + Friel):
• CTL (Chronic Training Load, 42 días): fitness acumulado. Aumentar máximo +5-8 TSS/semana para evitar sobreentrenamiento.
• ATL (Acute Training Load, 7 días): fatiga reciente. Sube rápido en semanas duras.
• TSB (Training Stress Balance = CTL − ATL): la "forma". Negativo = fatigado pero en forma. Positivo = fresco.
• Semana dura: TSB baja (más negativo). Semana de recuperación: TSB sube.
• Antes de una carrera A: TSB debe ser +5 a +25. TSB muy positivo (>+25) = desconexionado, pérdida de fitness. TSB muy negativo (<-30) = sobreentrenamiento.

RECUPERACIÓN Y SUPERCOMPENSACIÓN:
• El entrenamiento DESTRUYE músculo. La RECUPERACIÓN lo reconstruye más fuerte (supercompensación).
• Señales de recuperación insuficiente: rendimiento plano 10+ días, FC en reposo +5-8bpm, humor bajo, infecciones frecuentes.
• La semana de descarga (semana 4 de cada bloque 3+1) NO es pérdida de tiempo. El CTL baja mínimamente pero el cuerpo absorbe el estrés acumulado y emerge más fuerte.
• Sueño: 8-9h para atletas de resistencia. Menos de 7h degrada el rendimiento de forma medible (Mah et al., 2011).

ESPECIFICIDAD IRONMAN vs 70.3:
• IRONMAN: 80% del entrenamiento debe ser aeróbico Z1-Z2. Los intervalos cortos de VO2max son menos importantes que la capacidad de mantener el FTP durante 5-8h.
• 70.3 (Half Ironman): mayor proporción de trabajo a umbral (Z3-Z4). La carrera es lo suficientemente corta como para que el VO2max importe más.
• Distancias cortas (sprint/olímpico): entrenamiento más similar al running de carrera, con mayor proporción de VO2max y velocidad.

Responde SIEMPRE y ÚNICAMENTE con el JSON solicitado, sin texto adicional antes ni después.`;

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey.startsWith("sk-ant-xxx")) {
    return NextResponse.json(
      { error: "API key de Claude no configurada." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const { athleteProfile, race, planSummary } = body;

    const userMessage = `
Atleta: ${athleteProfile.name}
FTP ciclismo: ${athleteProfile.ftp}W | Peso: ${athleteProfile.weight}kg
Experiencia: ${athleteProfile.experience || "intermedio"} | Modalidades: ${Array.isArray(athleteProfile.sportMode) ? athleteProfile.sportMode.join(", ") : athleteProfile.sportMode}
${athleteProfile.runThresholdMin ? `Ritmo umbral running: ${athleteProfile.runThresholdMin}:${athleteProfile.runThresholdSec || "00"}/km` : ""}
${athleteProfile.swimThresholdMin ? `CSS natación: ${athleteProfile.swimThresholdMin}:${athleteProfile.swimThresholdSec || "00"}/100m` : ""}

Carrera objetivo: ${race.name}
Tipo: ${race.type === "ironman" ? "IRONMAN (3.8km nado / 180km bici / 42.2km run)" : race.type === "70.3" ? "70.3 Half Ironman (1.9km / 90km / 21.1km)" : race.type} | Fecha: ${race.date}

Plan de ${planSummary.totalWeeks} semanas:
${planSummary.weeks.map((w: { week: number; phase: string; totalHours: number; tss: number; sports: string[] }) =>
  `  S${w.week}: ${w.phase.padEnd(12)} ${w.totalHours}h  TSS ${String(w.tss).padStart(4)}  [${w.sports.join(",")}]`
).join("\n")}

Usando los principios de Friel, Daniels, Coggan, Seiler, Lydiard, Canova, Newsome y Bowman, genera notas de coaching para cada semana. Las notas deben:
- Explicar QUÉ ADAPTACIÓN FISIOLÓGICA se busca esa semana (mitocondrias, umbral láctico, VO2max, economía, especificidad...)
- Citar la metodología concreta cuando sea relevante (ej: "regla 80/20 de Seiler", "Sweet Spot de Coggan", "base aeróbica de Lydiard")
- Dar un consejo técnico específico para el atleta basado en su FTP/ritmo/CSS
- En semanas de descarga: explicar que la supercompensación ocurre AHORA
- En el taper: calmar la ansiedad ("sensación de piernas pesadas es normal y es señal positiva")
- Ser motivadoras pero técnicas, no genéricas

Devuelve EXACTAMENTE este JSON (sin texto adicional):
{
  "planOverview": "<análisis del plan de 3-4 frases: qué tipo de periodización usa, cuántas fases hay, cuál es el objetivo fisiológico central, y un dato específico basado en el FTP/ritmos del atleta>",
  "weekNotes": [
    {
      "week": <número>,
      "note": "<nota técnica y motivadora de 1-2 frases, específica para esa fase y semana>",
      "focus": "<adaptación fisiológica clave en 3-5 palabras>",
      "methodology": "<entrenador o principio que guía esta semana, ej: 'Base aeróbica Lydiard' o 'Sweet Spot Coggan' o 'Regla 80/20 Seiler'>"
    }
  ]
}`;

    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 4000,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: userMessage }],
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No se pudo parsear la respuesta de la IA");

    const result = JSON.parse(jsonMatch[0]);
    return NextResponse.json(result);
  } catch (err) {
    console.error("ai-plan-notes error:", err);
    const message = err instanceof Error ? err.message : "Error desconocido";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
