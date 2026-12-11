import { supabase } from '../lib/supabase';
import type {
  BodyCompositionEntry,
  BodyCompositionGoals,
  ChecklistItem,
  DayEntry,
  DayStatus,
  FitnessProfile,
  GenderOption,
  GoalOption,
  HealthDailyEntry,
  HomeWidgetId,
  MealLogItem,
  MissionState,
  MoodOption,
  NoteItem,
  OnboardingData,
  SavedFoodPreset,
  ThemeMode,
  UrgeResistedEntry,
  WeightLogEntry,
} from '../types/onboarding';
import { computeMissionStats, toArray } from './mission';

export type UserRole = 'user' | 'admin';

export interface CloudUserBundle {
  role: UserRole;
  email: string;
  hasProfile: boolean;
  data: OnboardingData;
  mission: MissionState;
  error?: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  role: UserRole;
  goal?: string;
  initialTarget: number;
  started: boolean;
  cleanCount: number;
  currentStreak: number;
  remaining: number;
  lastLogDate?: string;
  createdAt: string;
}

interface ProfileRow {
  id: string;
  email: string;
  role: UserRole;
  goal: GoalOption | null;
  age: number | null;
  habit_duration_label: string | null;
  habit_years: number | null;
  weekly_label: string | null;
  weekly_avg: number | null;
  last_time: string | null;
  peak_time: string[] | null;
  triggers: string[] | null;
  motivation: string[] | null;
  display_name?: string | null;
  avatar_url?: string | null;
  gender?: GenderOption | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  theme?: ThemeMode | null;
  reminder_time?: string | null;
  notes?: NoteItem[] | null;
  signature_data_url?: string | null;
  signed_at?: string | null;
  created_at: string;
}

interface MissionRow {
  user_id: string;
  started: boolean;
  started_at: string | null;
  initial_target: number;
}

interface DailyLogRow {
  user_id: string;
  log_date: string;
  status: DayStatus | null;
  mood: MoodOption | null;
}

function getLatestNoteTimestamp(items: NoteItem[]): number {
  let latest = 0;
  for (const item of items) {
    const raw = item?.updatedAt || item?.createdAt;
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > latest) {
      latest = ms;
    }
  }
  return latest;
}

export function pickFresherNotes(
  primary?: NoteItem[] | null,
  secondary?: NoteItem[] | null
): NoteItem[] | undefined {
  const hasPrimary = Array.isArray(primary);
  const hasSecondary = Array.isArray(secondary);
  if (!hasPrimary && !hasSecondary) return undefined;
  if (hasPrimary && !hasSecondary) return primary;
  if (!hasPrimary && hasSecondary) return secondary;

  const pList = primary as NoteItem[];
  const sList = secondary as NoteItem[];
  if (pList.length === 0 && sList.length > 0) return sList;
  if (sList.length === 0 && pList.length > 0) return pList;

  const pLatest = getLatestNoteTimestamp(pList);
  const sLatest = getLatestNoteTimestamp(sList);
  if (sLatest !== pLatest) {
    return sLatest > pLatest ? sList : pList;
  }
  return sList.length >= pList.length ? sList : pList;
}

function logsToMissionParts(logs: DailyLogRow[]): {
  entries: DayEntry[];
  moods: Record<string, MoodOption>;
} {
  const entries: DayEntry[] = [];
  const moods: Record<string, MoodOption> = {};
  for (const row of logs) {
    if (row.status === 'clean' || row.status === 'slip') {
      entries.push({ date: row.log_date, status: row.status });
    }
    if (row.mood) {
      moods[row.log_date] = row.mood;
    }
  }
  entries.sort((a, b) => a.date.localeCompare(b.date));
  return { entries, moods };
}

export async function fetchUserBundle(
  userId: string,
  fallbackEmail: string
): Promise<CloudUserBundle | null> {
  if (!supabase) return null;

  const [userAuthRes, profileRes, missionRes, logsRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('missions').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('daily_logs')
      .select('user_id, log_date, status, mood')
      .eq('user_id', userId),
  ]);

  if (profileRes.error) {
    console.error('Failed to load profile:', profileRes.error.message);
  }
  if (missionRes.error) {
    console.error('Failed to load mission:', missionRes.error.message);
  }

  const profile = profileRes.data as ProfileRow | null;
  const missionRow = missionRes.data as MissionRow | null;
  const logRows = (logsRes.data as DailyLogRow[] | null) ?? [];
  const { entries, moods } = logsToMissionParts(logRows);
  const metaNotes = userAuthRes.data.user?.user_metadata?.clearpath_notes as
    | NoteItem[]
    | undefined;
  const metaWidgets = userAuthRes.data.user?.user_metadata
    ?.clearpath_home_widgets as HomeWidgetId[] | undefined;
  const metaFitness = userAuthRes.data.user?.user_metadata
    ?.clearpath_fitness as FitnessProfile | undefined;
  const metaFitnessLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_fitness_logs as Record<string, MealLogItem[]> | undefined;
  const metaWaterLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_water_logs as Record<string, number> | undefined;
  const metaWeightLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_weight_logs as WeightLogEntry[] | undefined;
  const metaWeightKg = userAuthRes.data.user?.user_metadata
    ?.clearpath_weight_kg as number | undefined;
  const metaHealthLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_health_logs as Record<string, HealthDailyEntry> | undefined;
  const metaChecklist = userAuthRes.data.user?.user_metadata
    ?.clearpath_daily_checklist as ChecklistItem[] | undefined;
  const metaChecklistLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_daily_checklist_logs as Record<string, string[]> | undefined;
  const metaUrgeLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_urge_logs as Record<string, UrgeResistedEntry[]> | undefined;
  const metaRecentFoods = userAuthRes.data.user?.user_metadata
    ?.clearpath_recent_foods as SavedFoodPreset[] | undefined;
  const metaBodyCompGoals = userAuthRes.data.user?.user_metadata
    ?.clearpath_body_comp_goals as BodyCompositionGoals | undefined;
  const metaBodyCompLogs = userAuthRes.data.user?.user_metadata
    ?.clearpath_body_comp_logs as BodyCompositionEntry[] | undefined;
  const metaTheme = userAuthRes.data.user?.user_metadata?.clearpath_theme as
    | ThemeMode
    | undefined;
  const resolvedNotes = pickFresherNotes(profile?.notes, metaNotes);
  const resolvedHomeWidgets = Array.isArray(metaWidgets)
    ? metaWidgets
    : undefined;
  const resolvedFitness =
    metaFitness && typeof metaFitness === 'object' ? metaFitness : undefined;
  const resolvedFitnessLogs =
    metaFitnessLogs && typeof metaFitnessLogs === 'object'
      ? metaFitnessLogs
      : undefined;
  const resolvedWaterLogs =
    metaWaterLogs && typeof metaWaterLogs === 'object'
      ? metaWaterLogs
      : undefined;
  const resolvedWeightLogs = Array.isArray(metaWeightLogs)
    ? metaWeightLogs
    : undefined;
  const resolvedWeightKg =
    typeof metaWeightKg === 'number' && Number.isFinite(metaWeightKg)
      ? metaWeightKg
      : profile?.weight_kg ?? undefined;
  const resolvedHealthLogs =
    metaHealthLogs && typeof metaHealthLogs === 'object'
      ? metaHealthLogs
      : undefined;
  const resolvedChecklist = Array.isArray(metaChecklist)
    ? metaChecklist
    : undefined;
  const resolvedChecklistLogs =
    metaChecklistLogs && typeof metaChecklistLogs === 'object'
      ? metaChecklistLogs
      : undefined;
  const resolvedUrgeLogs =
    metaUrgeLogs && typeof metaUrgeLogs === 'object'
      ? metaUrgeLogs
      : undefined;
  const resolvedRecentFoods = Array.isArray(metaRecentFoods)
    ? metaRecentFoods
    : undefined;
  const resolvedBodyCompGoals =
    metaBodyCompGoals && typeof metaBodyCompGoals === 'object'
      ? metaBodyCompGoals
      : undefined;
  const resolvedBodyCompLogs = Array.isArray(metaBodyCompLogs)
    ? metaBodyCompLogs
    : undefined;
  const resolvedTheme =
    metaTheme === 'light' || metaTheme === 'dark'
      ? metaTheme
      : profile?.theme ?? undefined;

  const data: OnboardingData = profile
    ? {
        goal: profile.goal ?? undefined,
        age: profile.age ?? 22,
        habitDurationLabel: profile.habit_duration_label ?? undefined,
        habitYears: profile.habit_years ?? undefined,
        weeklyLabel: profile.weekly_label ?? undefined,
        weeklyAvg: profile.weekly_avg ?? undefined,
        lastTime: profile.last_time ?? undefined,
        peakTime: profile.peak_time ?? undefined,
        triggers: profile.triggers ?? undefined,
        motivation: profile.motivation ?? undefined,
        displayName: profile.display_name ?? undefined,
        avatarDataUrl: profile.avatar_url ?? undefined,
        gender: profile.gender ?? undefined,
        heightCm: profile.height_cm ?? undefined,
        weightKg: resolvedWeightKg,
        theme: resolvedTheme,
        reminderTime: profile.reminder_time ?? undefined,
        notes: resolvedNotes,
        homeWidgets: resolvedHomeWidgets,
        fitness: resolvedFitness,
        fitnessLogs: resolvedFitnessLogs,
        recentFoods: resolvedRecentFoods,
        waterLogs: resolvedWaterLogs,
        weightLogs: resolvedWeightLogs,
        bodyCompositionGoals: resolvedBodyCompGoals,
        bodyCompositionLogs: resolvedBodyCompLogs,
        healthLogs: resolvedHealthLogs,
        dailyChecklist: resolvedChecklist,
        dailyChecklistLogs: resolvedChecklistLogs,
        urgeLogs: resolvedUrgeLogs,
        signatureDataUrl: profile.signature_data_url ?? undefined,
        signedAt: profile.signed_at ?? undefined,
        createdAt: profile.created_at,
      }
    : {
        age: 22,
        weightKg: resolvedWeightKg,
        theme: resolvedTheme,
        notes: resolvedNotes,
        homeWidgets: resolvedHomeWidgets,
        fitness: resolvedFitness,
        fitnessLogs: resolvedFitnessLogs,
        recentFoods: resolvedRecentFoods,
        waterLogs: resolvedWaterLogs,
        weightLogs: resolvedWeightLogs,
        bodyCompositionGoals: resolvedBodyCompGoals,
        bodyCompositionLogs: resolvedBodyCompLogs,
        healthLogs: resolvedHealthLogs,
        dailyChecklist: resolvedChecklist,
        dailyChecklistLogs: resolvedChecklistLogs,
        urgeLogs: resolvedUrgeLogs,
      };

  const mission: MissionState = missionRow
    ? {
        started: missionRow.started,
        startedAt: missionRow.started_at ?? undefined,
        initialTarget: missionRow.initial_target,
        entries,
        moods,
      }
    : { started: false, initialTarget: 300, entries: [], moods: {} };

  return {
    role: profile?.role ?? 'user',
    email: profile?.email ?? fallbackEmail,
    hasProfile: Boolean(profile),
    data,
    mission,
    error: profileRes.error?.message || missionRes.error?.message,
  };
}

function buildMetadataPatch(data: Partial<OnboardingData>): Record<string, unknown> {
  const metaPatch: Record<string, unknown> = {};
  if (data.theme !== undefined) metaPatch.clearpath_theme = data.theme;
  if (data.notes !== undefined) metaPatch.clearpath_notes = data.notes;
  if (data.homeWidgets !== undefined) {
    metaPatch.clearpath_home_widgets = data.homeWidgets;
  }
  if (data.fitness !== undefined) metaPatch.clearpath_fitness = data.fitness;
  if (data.fitnessLogs !== undefined) {
    // Keep the most recent 14 days in auth user_metadata so JWT metadata stays well below size limits
    const recentEntries = Object.entries(data.fitnessLogs)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 14);
    metaPatch.clearpath_fitness_logs = Object.fromEntries(recentEntries);
  }
  if (data.waterLogs !== undefined) {
    const recentWater = Object.entries(data.waterLogs)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 14);
    metaPatch.clearpath_water_logs = Object.fromEntries(recentWater);
  }
  if (data.weightLogs !== undefined) {
    metaPatch.clearpath_weight_logs = data.weightLogs
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);
  }
  if (data.weightKg !== undefined) {
    metaPatch.clearpath_weight_kg = data.weightKg;
  }
  if (data.healthLogs !== undefined) {
    const recentHealth = Object.entries(data.healthLogs)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 14);
    metaPatch.clearpath_health_logs = Object.fromEntries(recentHealth);
  }
  if (data.dailyChecklist !== undefined) {
    metaPatch.clearpath_daily_checklist = data.dailyChecklist;
  }
  if (data.dailyChecklistLogs !== undefined) {
    const recentChecklistLogs = Object.entries(data.dailyChecklistLogs)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 14);
    metaPatch.clearpath_daily_checklist_logs =
      Object.fromEntries(recentChecklistLogs);
  }
  if (data.urgeLogs !== undefined) {
    const recentUrgeLogs = Object.entries(data.urgeLogs)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 14);
    metaPatch.clearpath_urge_logs = Object.fromEntries(recentUrgeLogs);
  }
  if (data.recentFoods !== undefined) {
    metaPatch.clearpath_recent_foods = data.recentFoods.slice(0, 25);
  }
  if (data.bodyCompositionGoals !== undefined) {
    metaPatch.clearpath_body_comp_goals = data.bodyCompositionGoals;
  }
  if (data.bodyCompositionLogs !== undefined) {
    metaPatch.clearpath_body_comp_logs = [...data.bodyCompositionLogs]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);
  }
  return metaPatch;
}

export async function syncUserMetadata(
  patch: Partial<OnboardingData>
): Promise<{ error?: string }> {
  if (!supabase) return {};
  const metaPatch = buildMetadataPatch(patch);
  if (Object.keys(metaPatch).length === 0) return {};

  const { error } = await supabase.auth.updateUser({
    data: metaPatch,
  });
  if (error) {
    console.error('Failed to sync user metadata:', error.message);
    return { error: error.message };
  }
  return {};
}

export async function syncProfileAndMission(
  userId: string,
  email: string,
  data: OnboardingData,
  mission: MissionState
): Promise<{ error?: string }> {
  if (!supabase) return {};

  const { data: existingProfile, error: selectErr } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (selectErr) {
    console.error('Profile lookup failed:', selectErr.message);
    return { error: selectErr.message };
  }

  const basePayload = {
    email,
    goal: data.goal ?? null,
    age: data.age !== undefined ? Math.round(data.age) : null,
    habit_duration_label: data.habitDurationLabel ?? null,
    habit_years: data.habitYears ?? null,
    weekly_label: data.weeklyLabel ?? null,
    weekly_avg: data.weeklyAvg ?? null,
    last_time: data.lastTime ?? null,
    peak_time: data.peakTime ? toArray(data.peakTime) : null,
    triggers: data.triggers ? toArray(data.triggers) : null,
    motivation: data.motivation ? toArray(data.motivation) : null,
    updated_at: new Date().toISOString(),
  };

  const extendedPayload = {
    ...basePayload,
    display_name: data.displayName ?? null,
    avatar_url: data.avatarDataUrl ?? null,
    gender: data.gender ?? null,
    height_cm: data.heightCm !== undefined ? Math.round(data.heightCm) : null,
    weight_kg: data.weightKg ?? null,
    theme: data.theme ?? null,
    reminder_time: data.reminderTime ?? null,
    notes: data.notes ?? null,
    signature_data_url: data.signatureDataUrl ?? null,
    signed_at: data.signedAt ?? null,
  };

  if (existingProfile) {
    const { error } = await supabase
      .from('profiles')
      .update(extendedPayload)
      .eq('id', userId);
    if (error) {
      const { error: fallbackErr } = await supabase
        .from('profiles')
        .update(basePayload)
        .eq('id', userId);
      if (fallbackErr) {
        console.error('Failed to update profile:', fallbackErr.message);
        return { error: fallbackErr.message };
      }
    }
  } else {
    const { error } = await supabase
      .from('profiles')
      .insert({ id: userId, role: 'user', ...extendedPayload });
    if (error) {
      const { error: fallbackErr } = await supabase
        .from('profiles')
        .insert({ id: userId, role: 'user', ...basePayload });
      if (fallbackErr) {
        console.error('Failed to insert profile:', fallbackErr.message);
        return { error: fallbackErr.message };
      }
    }
  }

  // Always mirror theme, notes, widget order & fitness data into Supabase auth metadata
  // so they survive logout/login without requiring schema migrations.
  const metaRes = await syncUserMetadata(data);
  if (metaRes.error) {
    return { error: metaRes.error };
  }

  const { error: missionErr } = await supabase.from('missions').upsert(
    {
      user_id: userId,
      started: mission.started,
      started_at: mission.startedAt ?? null,
      initial_target: Math.round(mission.initialTarget),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (missionErr) {
    console.error('Failed to sync mission:', missionErr.message);
    return { error: missionErr.message };
  }

  const dates = new Set<string>([
    ...mission.entries.map((e) => e.date),
    ...Object.keys(mission.moods ?? {}),
  ]);
  if (dates.size > 0) {
    const rows = Array.from(dates).map((date) => ({
      user_id: userId,
      log_date: date,
      status: mission.entries.find((e) => e.date === date)?.status ?? null,
      mood: mission.moods?.[date] ?? null,
      updated_at: new Date().toISOString(),
    }));
    const { error: logErr } = await supabase
      .from('daily_logs')
      .upsert(rows, { onConflict: 'user_id,log_date' });
    if (logErr) {
      console.error('Failed to sync daily logs:', logErr.message);
      return { error: logErr.message };
    }
  }
  return {};
}

export async function syncDailyLogEntry(
  userId: string,
  logDate: string,
  status: DayStatus | null,
  mood: MoodOption | null
): Promise<void> {
  if (!supabase) return;

  if (status === null && mood === null) {
    await supabase
      .from('daily_logs')
      .delete()
      .eq('user_id', userId)
      .eq('log_date', logDate);
    return;
  }

  await supabase.from('daily_logs').upsert(
    {
      user_id: userId,
      log_date: logDate,
      status,
      mood,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,log_date' }
  );
}

export async function deleteCloudAccount(): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase.rpc('delete_my_account');
  if (error) return { error: error.message };
  await supabase.auth.signOut();
  return {};
}

export async function fetchAllUsersForAdmin(): Promise<{
  users: AdminUserSummary[];
  error?: string;
}> {
  if (!supabase) return { users: [] };

  const [profilesRes, missionsRes, logsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, role, goal, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('missions').select('user_id, started, started_at, initial_target'),
    supabase.from('daily_logs').select('user_id, log_date, status, mood'),
  ]);

  if (profilesRes.error) {
    return { users: [], error: profilesRes.error.message };
  }

  const profiles = (profilesRes.data ?? []) as Pick<
    ProfileRow,
    'id' | 'email' | 'role' | 'goal' | 'created_at'
  >[];
  const missions = (missionsRes.data ?? []) as MissionRow[];
  const logs = (logsRes.data ?? []) as DailyLogRow[];

  const missionByUser = new Map<string, MissionRow>();
  for (const m of missions) missionByUser.set(m.user_id, m);

  const logsByUser = new Map<string, DailyLogRow[]>();
  for (const l of logs) {
    const arr = logsByUser.get(l.user_id) ?? [];
    arr.push(l);
    logsByUser.set(l.user_id, arr);
  }

  const users: AdminUserSummary[] = profiles.map((p) => {
    const m = missionByUser.get(p.id);
    const userLogs = logsByUser.get(p.id) ?? [];
    const { entries, moods } = logsToMissionParts(userLogs);
    const computed = computeMissionStats({
      started: m?.started ?? false,
      startedAt: m?.started_at ?? undefined,
      initialTarget: m?.initial_target ?? 300,
      entries,
      moods,
    });

    const lastLogDate = computed.sortedEntries[computed.sortedEntries.length - 1]?.date;

    return {
      id: p.id,
      email: p.email,
      role: p.role,
      goal: p.goal ?? undefined,
      initialTarget: m?.initial_target ?? 300,
      started: m?.started ?? false,
      cleanCount: computed.cleanCount,
      currentStreak: computed.currentStreak,
      remaining: computed.remaining,
      lastLogDate,
      createdAt: p.created_at,
    };
  });

  return { users };
}

export async function adminUpdateUserTarget(
  userId: string,
  initialTarget: number
): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase
    .from('missions')
    .update({
      initial_target: initialTarget,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);
  return error ? { error: error.message } : {};
}
