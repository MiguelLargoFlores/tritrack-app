export const ATHLETES_KEY = "tritrack_athletes";
export const ACTIVE_ATHLETE_KEY = "tritrack_active_athlete";

export const profileKey   = (id: string) => `tritrack_profile_${id}`;
export const racesKey     = (id: string) => `tritrack_races_${id}`;
export const planKey      = (id: string) => `tritrack_plan_${id}`;
export const planRaceKey  = (id: string) => `tritrack_plan_race_${id}`;
export const planRacesKey = (id: string) => `tritrack_plan_races_${id}`;
export const weekLogKey   = (id: string, weekNum: number) => `tritrack_weeklog_${id}_w${weekNum}`;
export const stravaTokenKey = (id: string) => `tritrack_strava_${id}`;
export const actualTssKey   = (id: string) => `tritrack_actual_tss_${id}`;
export const planStartKey   = (id: string) => `tritrack_plan_start_${id}`;
export const wellnessKey    = (id: string) => `tritrack_wellness_${id}`;
export const aiNotesKey     = (id: string) => `tritrack_ai_notes_${id}`;
