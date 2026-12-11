import { useCallback, useEffect, useRef, useState } from 'react';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Step1GoalScreen } from './components/Step1GoalScreen';
import { Step2AgeDurationScreen } from './components/Step2AgeDurationScreen';
import { Step3FrequencyScreen } from './components/Step3FrequencyScreen';
import { ChoiceStepScreen } from './components/ChoiceStepScreen';
import { CalculatingScreen } from './components/CalculatingScreen';
import { SignatureScreen } from './components/SignatureScreen';
import { BlueprintSummaryScreen } from './components/BlueprintSummaryScreen';
import { AuthScreen, type AuthMode } from './components/AuthScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { HomeHubScreen } from './components/HomeHubScreen';
import { FitnessScreen } from './components/FitnessScreen';
import { NotesScreen } from './components/NotesScreen';
import { BottomNav } from './components/BottomNav';
import { ProfileScreen } from './components/ProfileScreen';
import { PrivacyLockScreen } from './components/PrivacyLockScreen';
import { AdminDashboardScreen } from './components/AdminDashboardScreen';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { UrgeHelpModal } from './components/UrgeHelpModal';
import { ONBOARDING_STEPS_4_TO_7 } from './data/onboardingSteps';
import {
  isPasswordRecoveryActive,
  isSupabaseConfigured,
  supabase,
} from './lib/supabase';
import type {
  BodyCompositionEntry,
  DayStatus,
  GoalOption,
  HealthDailyEntry,
  MissionState,
  MoodOption,
  OnboardingData,
  SavedFoodPreset,
  ThemeMode,
} from './types/onboarding';
import {
  deleteCloudAccount,
  fetchUserBundle,
  pickFresherNotes,
  syncDailyLogEntry,
  syncProfileAndMission,
  syncUserMetadata,
  type UserRole,
} from './utils/cloudSync';
import {
  calculateEstimatedCount,
  getTodayKey,
  upsertDayEntry,
} from './utils/mission';
import {
  applyThemePreference,
  clearAllLocalData,
  loadMissionState,
  loadOnboardingData,
  loadPrivacyPin,
  loadThemePreference,
  saveMissionState,
  saveOnboardingData,
} from './utils/storage';

type ScreenId =
  | 'welcome'
  | 'step-1'
  | 'step-2'
  | 'step-3'
  | 'step-4'
  | 'step-5'
  | 'step-6'
  | 'step-7'
  | 'calculating'
  | 'signature'
  | 'blueprint'
  | 'auth'
  | 'dashboard'
  | 'workout'
  | 'progress'
  | 'notes'
  | 'profile'
  | 'admin';

function isAdminUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/admin' || hash === '#admin' || hash === '#/admin';
}

const ACTIVE_TAB_KEY = 'clearpath_active_tab_v1';

function loadSavedTab(): ScreenId {
  try {
    const saved = window.sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (
      saved === 'dashboard' ||
      saved === 'workout' ||
      saved === 'progress' ||
      saved === 'notes' ||
      saved === 'profile'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'dashboard';
}

function mergeOnboardingWithLocal(
  cloud: OnboardingData,
  local: OnboardingData,
  preferLocalTodayWeight = false
): OnboardingData {
  const mergedFitnessLogs =
    cloud.fitnessLogs || local.fitnessLogs
      ? {
          ...(local.fitnessLogs ?? {}),
          ...(cloud.fitnessLogs ?? {}),
        }
      : undefined;
  const mergedWaterLogs =
    cloud.waterLogs || local.waterLogs
      ? {
          ...(local.waterLogs ?? {}),
          ...(cloud.waterLogs ?? {}),
        }
      : undefined;
  const mergedChecklistLogs =
    cloud.dailyChecklistLogs || local.dailyChecklistLogs
      ? {
          ...(local.dailyChecklistLogs ?? {}),
          ...(cloud.dailyChecklistLogs ?? {}),
        }
      : undefined;
  const mergedUrgeLogs =
    cloud.urgeLogs || local.urgeLogs
      ? {
          ...(local.urgeLogs ?? {}),
          ...(cloud.urgeLogs ?? {}),
        }
      : undefined;

  let mergedHealthLogs = cloud.healthLogs ?? local.healthLogs;
  if (cloud.healthLogs && local.healthLogs) {
    const combined: Record<string, HealthDailyEntry> = { ...local.healthLogs };
    for (const [dateKey, cloudEntry] of Object.entries(cloud.healthLogs)) {
      const localEntry = combined[dateKey];
      if (
        !localEntry ||
        (cloudEntry.syncedAt ?? '') >= (localEntry.syncedAt ?? '')
      ) {
        combined[dateKey] = cloudEntry;
      }
    }
    mergedHealthLogs = combined;
  }

  let mergedWeightLogs = preferLocalTodayWeight
    ? local.weightLogs ?? cloud.weightLogs
    : cloud.weightLogs ?? local.weightLogs;
  if (cloud.weightLogs && local.weightLogs) {
    const byDate = new Map<string, number>();
    const first = preferLocalTodayWeight ? cloud.weightLogs : local.weightLogs;
    const second = preferLocalTodayWeight ? local.weightLogs : cloud.weightLogs;
    for (const w of first) byDate.set(w.date, w.weightKg);
    for (const w of second) byDate.set(w.date, w.weightKg);
    mergedWeightLogs = Array.from(byDate.entries())
      .map(([date, weightKg]) => ({ date, weightKg }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const latestLoggedWeight =
    mergedWeightLogs && mergedWeightLogs.length > 0
      ? mergedWeightLogs[mergedWeightLogs.length - 1].weightKg
      : undefined;

  return {
    ...cloud,
    weightKg: preferLocalTodayWeight
      ? (local.weightKg ?? latestLoggedWeight ?? cloud.weightKg)
      : (latestLoggedWeight ?? cloud.weightKg ?? local.weightKg),
    theme: cloud.theme ?? local.theme,
    notes: pickFresherNotes(local.notes, cloud.notes),
    homeWidgets: cloud.homeWidgets ?? local.homeWidgets,
    fitness: cloud.fitness ?? local.fitness,
    fitnessLogs: mergedFitnessLogs,
    recentFoods: (() => {
      if (!cloud.recentFoods && !local.recentFoods) return undefined;
      const map = new Map<string, SavedFoodPreset>();
      for (const item of [...(local.recentFoods ?? []), ...(cloud.recentFoods ?? [])]) {
        const key = (item.query || item.label).trim().toLowerCase();
        const prev = map.get(key);
        if (!prev || (item.savedAt ?? '') >= (prev.savedAt ?? '')) {
          map.set(key, item);
        }
      }
      return Array.from(map.values())
        .sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''))
        .slice(0, 30);
    })(),
    waterLogs: mergedWaterLogs,
    weightLogs: mergedWeightLogs,
    bodyCompositionGoals: cloud.bodyCompositionGoals ?? local.bodyCompositionGoals,
    bodyCompositionLogs: (() => {
      if (!cloud.bodyCompositionLogs && !local.bodyCompositionLogs) return undefined;
      const map = new Map<string, BodyCompositionEntry>();
      for (const entry of [
        ...(local.bodyCompositionLogs ?? []),
        ...(cloud.bodyCompositionLogs ?? []),
      ]) {
        const prev = map.get(entry.date);
        if (!prev || (entry.updatedAt ?? '') >= (prev.updatedAt ?? '')) {
          map.set(entry.date, entry);
        }
      }
      return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    })(),
    healthLogs: mergedHealthLogs,
    dailyChecklist: cloud.dailyChecklist ?? local.dailyChecklist,
    dailyChecklistLogs: mergedChecklistLogs,
    urgeLogs: mergedUrgeLogs,
    signatureDataUrl: cloud.signatureDataUrl ?? local.signatureDataUrl,
    signedAt: cloud.signedAt ?? local.signedAt,
  };
}

function parseHealthNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/,/g, '').replace(/[^\d.]/g, '');
  if (!cleaned) return undefined;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

function consumeAppleHealthQueryParams(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawSteps = params.get('health_steps');
  const rawBurn = params.get('health_burn');
  const rawWeight = params.get('health_weight');
  if (rawSteps === null && rawBurn === null && rawWeight === null) {
    return null;
  }

  const steps = parseHealthNumber(rawSteps);
  const burn = parseHealthNumber(rawBurn);
  const weight = parseHealthNumber(rawWeight);

  const today = getTodayKey();
  const current = loadOnboardingData();
  const nextHealthLogs: Record<string, HealthDailyEntry> = {
    ...(current.healthLogs ?? {}),
  };
  const prevToday = nextHealthLogs[today] ?? {};
  const nextEntry: HealthDailyEntry = {
    steps: steps !== undefined ? Math.round(steps) : prevToday.steps,
    activeCalories:
      burn !== undefined ? Math.round(burn) : prevToday.activeCalories,
    syncedAt: new Date().toISOString(),
  };
  nextHealthLogs[today] = nextEntry;

  const patch: Partial<OnboardingData> = {
    healthLogs: Object.fromEntries(
      Object.entries(nextHealthLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    ),
  };

  let skippedStaleWeightMsg: string | null = null;
  if (weight !== undefined && weight >= 30 && weight <= 250) {
    const roundedWeight = Math.round(weight * 10) / 10;
    const syncWeightEnabled = current.fitness?.syncHealthWeight !== false;

    if (syncWeightEnabled) {
      const sortedExisting = [...(current.weightLogs ?? [])].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      const latestLoggedWeight =
        sortedExisting.length > 0
          ? sortedExisting[sortedExisting.length - 1].weightKg
          : current.weightKg;
      const hasTodayWeight = sortedExisting.some((w) => w.date === today);
      const prevHealthWeight = current.fitness?.lastAppleHealthWeight;

      const isRepeatedStaleSample =
        prevHealthWeight !== undefined &&
        roundedWeight === prevHealthWeight &&
        latestLoggedWeight !== undefined &&
        latestLoggedWeight !== roundedWeight;

      const todayManuallyDiffers =
        hasTodayWeight &&
        latestLoggedWeight !== undefined &&
        latestLoggedWeight !== roundedWeight;

      if (isRepeatedStaleSample || todayManuallyDiffers) {
        if (current.fitness && roundedWeight !== prevHealthWeight) {
          patch.fitness = {
            ...current.fitness,
            lastAppleHealthWeight: roundedWeight,
          };
        }
        skippedStaleWeightMsg = `kept ${latestLoggedWeight} kg (ignored stale Apple Health ${roundedWeight} kg)`;
      } else {
        const withoutToday = (current.weightLogs ?? []).filter(
          (w) => w.date !== today
        );
        const nextWeights = [
          ...withoutToday,
          { date: today, weightKg: roundedWeight },
        ]
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-60);
        patch.weightLogs = nextWeights;
        patch.weightKg = roundedWeight;
        if (current.fitness) {
          patch.fitness = {
            ...current.fitness,
            lastAppleHealthWeight: roundedWeight,
          };
        }
      }
    }
  }

  saveOnboardingData(patch);
  params.delete('health_steps');
  params.delete('health_burn');
  params.delete('health_weight');
  const remaining = params.toString();
  const nextUrl =
    window.location.pathname +
    (remaining ? `?${remaining}` : '') +
    window.location.hash;
  window.history.replaceState(null, '', nextUrl);

  const parts: string[] = [];
  if (nextEntry.steps !== undefined) {
    parts.push(`${nextEntry.steps.toLocaleString()} steps`);
  }
  if (nextEntry.activeCalories !== undefined) {
    parts.push(`${nextEntry.activeCalories.toLocaleString()} kcal burned`);
  }
  if (patch.weightKg !== undefined) {
    parts.push(`${patch.weightKg} kg`);
  } else if (skippedStaleWeightMsg) {
    parts.push(skippedStaleWeightMsg);
  }
  return parts.length > 0
    ? `Synced from Apple Health: ${parts.join(' · ')}`
    : 'Apple Health sync checked (no values passed).';
}

function consumeUrgeQueryParam(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('urge')) return false;
    params.delete('urge');
    const remaining = params.toString();
    const nextUrl =
      window.location.pathname +
      (remaining ? `?${remaining}` : '') +
      window.location.hash;
    window.history.replaceState(null, '', nextUrl);
    return true;
  } catch {
    return false;
  }
}

export function App() {
  const [healthSyncBanner, setHealthSyncBanner] = useState<string | null>(() =>
    consumeAppleHealthQueryParams()
  );
  const [globalHighUrgeOpen, setGlobalHighUrgeOpen] = useState<boolean>(() =>
    consumeUrgeQueryParam()
  );

  const [data, setData] = useState<OnboardingData>(() => {
    const loaded = loadOnboardingData();
    return { age: 22, ...loaded };
  });

  const [mission, setMission] = useState<MissionState>(() => loadMissionState());
  const [screen, setScreen] = useState<ScreenId>(() => {
    if (isAdminUrl()) return 'admin';
    if (isPasswordRecoveryActive()) return 'auth';
    if (loadMissionState().started) {
      return healthSyncBanner ? 'workout' : loadSavedTab();
    }
    return 'welcome';
  });

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('user');
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    isPasswordRecoveryActive() ? 'recovery' : 'login'
  );
  const [authOrigin, setAuthOrigin] = useState<
    'root' | 'welcome' | 'blueprint' | 'profile' | 'admin'
  >('root');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isAppLocked, setIsAppLocked] = useState<boolean>(
    () =>
      Boolean(loadPrivacyPin()) &&
      !isPasswordRecoveryActive() &&
      !isAdminUrl()
  );
  const screenRef = useRef<ScreenId>(screen);
  const hydratedUserIdRef = useRef<string | null>(null);
  const pendingHealthCloudSyncRef = useRef<boolean>(Boolean(healthSyncBanner));
  const lastCloudRefreshRef = useRef<number>(0);
  const refreshingCloudRef = useRef<boolean>(false);

  useEffect(() => {
    screenRef.current = screen;
    if (
      screen === 'dashboard' ||
      screen === 'workout' ||
      screen === 'progress' ||
      screen === 'notes' ||
      screen === 'profile'
    ) {
      try {
        window.sessionStorage.setItem(ACTIVE_TAB_KEY, screen);
      } catch {
        // Ignore storage errors
      }
    }
  }, [screen]);

  useEffect(() => {
    applyThemePreference(theme);
  }, [theme]);

  // Sync URL (/admin or #admin)
  useEffect(() => {
    const syncRoute = () => {
      if (isAdminUrl()) {
        setScreen('admin');
      } else {
        setScreen((prev) =>
          prev === 'admin' ? (mission.started ? 'dashboard' : 'welcome') : prev
        );
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [mission.started]);

  // Restore & hydrate Supabase session (handles email confirmation redirects cleanly)
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const hydrateSessionUser = async (user: {
      id: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    }) => {
      if (!active) return;
      if (isPasswordRecoveryActive()) {
        setUserId(user.id);
        setUserEmail(user.email ?? null);
        setAuthMode('recovery');
        setScreen('auth');
        return;
      }
      const email = user.email ?? '';
      hydratedUserIdRef.current = user.id;
      setUserId(user.id);
      setUserEmail(email || null);

      const bundle = await fetchUserBundle(user.id, email);
      if (!bundle || !active) return;
      lastCloudRefreshRef.current = Date.now();

      if (bundle.error) {
        setSyncError(`Cloud sync failed: ${bundle.error}`);
      } else {
        setSyncError(null);
      }

      setUserRole(bundle.role);
      const existingLocal = loadOnboardingData();
      const mergedBundleData = mergeOnboardingWithLocal(
        bundle.data,
        existingLocal,
        pendingHealthCloudSyncRef.current
      );
      const pushPendingHealthSync = async (source: OnboardingData) => {
        if (!pendingHealthCloudSyncRef.current) return;
        pendingHealthCloudSyncRef.current = false;
        const metaSyncRes = await syncUserMetadata({
          ...(source.healthLogs ? { healthLogs: source.healthLogs } : {}),
          ...(source.weightLogs ? { weightLogs: source.weightLogs } : {}),
          ...(source.weightKg !== undefined ? { weightKg: source.weightKg } : {}),
          ...(source.fitness ? { fitness: source.fitness } : {}),
        });
        if (!active) return;
        if (metaSyncRes.error) {
          setSyncError(`Cloud save failed: ${metaSyncRes.error}`);
        } else {
          setHealthSyncBanner((prev) =>
            prev
              ? `${prev.replace(/\s*\(saved to cloud ✓\)$/i, '')} (saved to cloud ✓)`
              : 'Synced from Apple Health (saved to cloud ✓)'
          );
        }
      };

      if (bundle.hasProfile) {
        saveOnboardingData(mergedBundleData);
        setData({ age: 22, ...mergedBundleData });
        if (mergedBundleData.theme) {
          setTheme(mergedBundleData.theme);
        }
        await pushPendingHealthSync(mergedBundleData);
      } else if (
        mergedBundleData.theme ||
        mergedBundleData.notes ||
        mergedBundleData.homeWidgets ||
        mergedBundleData.fitness ||
        mergedBundleData.fitnessLogs ||
        mergedBundleData.waterLogs ||
        mergedBundleData.weightLogs ||
        mergedBundleData.healthLogs ||
        mergedBundleData.dailyChecklist ||
        mergedBundleData.dailyChecklistLogs ||
        mergedBundleData.urgeLogs
      ) {
        const updatedExtra = saveOnboardingData({
          ...(mergedBundleData.theme ? { theme: mergedBundleData.theme } : {}),
          ...(mergedBundleData.notes ? { notes: mergedBundleData.notes } : {}),
          ...(mergedBundleData.homeWidgets
            ? { homeWidgets: mergedBundleData.homeWidgets }
            : {}),
          ...(mergedBundleData.fitness
            ? { fitness: mergedBundleData.fitness }
            : {}),
          ...(mergedBundleData.fitnessLogs
            ? { fitnessLogs: mergedBundleData.fitnessLogs }
            : {}),
          ...(mergedBundleData.waterLogs
            ? { waterLogs: mergedBundleData.waterLogs }
            : {}),
          ...(mergedBundleData.weightLogs
            ? { weightLogs: mergedBundleData.weightLogs }
            : {}),
          ...(mergedBundleData.healthLogs
            ? { healthLogs: mergedBundleData.healthLogs }
            : {}),
          ...(mergedBundleData.dailyChecklist
            ? { dailyChecklist: mergedBundleData.dailyChecklist }
            : {}),
          ...(mergedBundleData.dailyChecklistLogs
            ? { dailyChecklistLogs: mergedBundleData.dailyChecklistLogs }
            : {}),
          ...(mergedBundleData.urgeLogs
            ? { urgeLogs: mergedBundleData.urgeLogs }
            : {}),
        });
        setData((prev) => ({ ...prev, ...updatedExtra }));
        if (mergedBundleData.theme) {
          setTheme(mergedBundleData.theme);
        }
        await pushPendingHealthSync(updatedExtra);
      }
      if (bundle.mission.started) {
        saveMissionState(bundle.mission);
        setMission(bundle.mission);
        const alreadyInAppTab =
          screenRef.current === 'dashboard' ||
          screenRef.current === 'workout' ||
          screenRef.current === 'progress' ||
          screenRef.current === 'notes' ||
          screenRef.current === 'profile';
        if (!isAdminUrl() && !alreadyInAppTab) {
          setScreen('dashboard');
        }
        return;
      }

      // User just confirmed email after onboarding -> recover saved answers from localStorage or user_metadata
      const localOnboarding = loadOnboardingData();
      const metaOnboarding = user.user_metadata?.onboarding as
        | OnboardingData
        | undefined;
      const pendingOnboarding =
        localOnboarding.goal && localOnboarding.weeklyAvg
          ? localOnboarding
          : metaOnboarding?.goal && metaOnboarding?.weeklyAvg
            ? metaOnboarding
            : null;

      if (pendingOnboarding) {
        const mergedData = { age: 22, ...pendingOnboarding };
        saveOnboardingData(mergedData);
        setData(mergedData);

        const localMission = loadMissionState();
        const nextMission: MissionState = localMission.started
          ? localMission
          : {
              started: true,
              startedAt: getTodayKey(),
              initialTarget: calculateEstimatedCount(mergedData),
              entries: localMission.entries ?? [],
              moods: localMission.moods ?? {},
            };
        saveMissionState(nextMission);
        setMission(nextMission);
        const { error: syncErr } = await syncProfileAndMission(
          user.id,
          email,
          mergedData,
          nextMission
        );
        if (syncErr && active) {
          setSyncError(`Cloud save failed: ${syncErr}`);
        }
        if (!isAdminUrl() && active) {
          setScreen('dashboard');
        }
        return;
      }

      // Signed in after clicking Get Started / confirming email before onboarding -> go to Step 1
      if (!isAdminUrl() && active) {
        setScreen((prev) =>
          prev === 'auth' || prev === 'welcome' ? 'step-1' : prev
        );
      }
    };

    supabase.auth.getSession().then(async ({ data: sessionData }) => {
      if (isPasswordRecoveryActive()) {
        setAuthMode('recovery');
        setScreen('auth');
        return;
      }
      if (sessionData.session?.user) {
        await hydrateSessionUser(sessionData.session.user);
      } else if (pendingHealthCloudSyncRef.current && active) {
        pendingHealthCloudSyncRef.current = false;
        setHealthSyncBanner((prev) =>
          prev
            ? `${prev} · Saved in this browser only — log in under Profile to sync with your Home Screen app.`
            : 'Saved in this browser only — log in under Profile to sync with your Home Screen app.'
        );
      }
    });

    const handleResumeSync = async () => {
      if (!active || !supabase || document.visibilityState !== 'visible') return;
      if (isPasswordRecoveryActive()) return;
      const inTab =
        screenRef.current === 'dashboard' ||
        screenRef.current === 'workout' ||
        screenRef.current === 'progress' ||
        screenRef.current === 'notes' ||
        screenRef.current === 'profile';
      if (!inTab) return;
      if (
        refreshingCloudRef.current ||
        Date.now() - lastCloudRefreshRef.current < 8000
      ) {
        return;
      }

      refreshingCloudRef.current = true;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const currentUser = sessionData.session?.user;
        if (!currentUser || !active) return;

        const bundle = await fetchUserBundle(
          currentUser.id,
          currentUser.email ?? ''
        );
        if (!bundle || !active) return;
        lastCloudRefreshRef.current = Date.now();

        if (!bundle.error) {
          setSyncError(null);
        }
        setUserRole(bundle.role);
        if (bundle.hasProfile) {
          const merged = mergeOnboardingWithLocal(
            bundle.data,
            loadOnboardingData(),
            false
          );
          saveOnboardingData(merged);
          setData({ age: 22, ...merged });
          if (merged.theme) {
            setTheme(merged.theme);
          }
        }
        if (bundle.mission.started) {
          saveMissionState(bundle.mission);
          setMission(bundle.mission);
        }
      } finally {
        refreshingCloudRef.current = false;
      }
    };

    const onVisibilityResume = () => {
      if (document.visibilityState === 'visible') {
        void handleResumeSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityResume);

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('recovery');
        setScreen('auth');
        return;
      }
      if (!session?.user) {
        hydratedUserIdRef.current = null;
        setUserId(null);
        setUserEmail(null);
        setUserRole('user');
      } else {
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? null);
        if (
          event === 'SIGNED_IN' &&
          !isPasswordRecoveryActive() &&
          screenRef.current !== 'auth' &&
          hydratedUserIdRef.current !== session.user.id
        ) {
          void hydrateSessionUser(session.user);
        }
      }
    });

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityResume);
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleOpenAuth = useCallback(
    (
      mode: 'signup' | 'login',
      origin: 'root' | 'welcome' | 'blueprint' | 'profile' | 'admin'
    ) => {
      setAuthMode(mode);
      setAuthOrigin(origin);
      setScreen('auth');
    },
    []
  );

  const handleStart = useCallback(() => {
    if (isSupabaseConfigured && !userId) {
      handleOpenAuth('signup', 'welcome');
      return;
    }
    setScreen('step-1');
  }, [userId, handleOpenAuth]);

  const handleChangeTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setTheme(nextTheme);
      applyThemePreference(nextTheme);
      const updated = saveOnboardingData({ theme: nextTheme });
      setData((prev) => ({ ...prev, ...updated }));
      if (supabase && userId) {
        void supabase.auth.updateUser({
          data: { clearpath_theme: nextTheme },
        });
        if (userEmail) {
          void syncProfileAndMission(userId, userEmail, updated, mission);
        }
      }
    },
    [userId, userEmail, mission]
  );

  const handleSaveProfile = useCallback(
    async (patch: Partial<OnboardingData>) => {
      const updated = saveOnboardingData(patch);
      setData((prev) => ({ ...prev, ...updated }));
      if (userId) {
        const patchKeys = Object.keys(patch);
        const metadataOnlyKeys = new Set([
          'theme',
          'homeWidgets',
          'fitness',
          'fitnessLogs',
          'recentFoods',
          'waterLogs',
          'weightLogs',
          'bodyCompositionGoals',
          'bodyCompositionLogs',
          'healthLogs',
          'dailyChecklist',
          'dailyChecklistLogs',
          'urgeLogs',
        ]);
        const isMetadataOnly =
          patchKeys.length > 0 &&
          patchKeys.every((k) => metadataOnlyKeys.has(k));

        const { error } =
          isMetadataOnly || !userEmail
            ? await syncUserMetadata(updated)
            : await syncProfileAndMission(userId, userEmail, updated, mission);
        setSyncError(error ? `Cloud save failed: ${error}` : null);
      }
    },
    [userId, userEmail, mission]
  );

  const handleSelectGoal = useCallback((goal: GoalOption) => {
    setData((prev) => ({ ...prev, goal }));
  }, []);

  const handleContinueStep1 = useCallback(() => {
    if (!data.goal) return;
    const updated = saveOnboardingData({ goal: data.goal });
    setData((prev) => ({ ...prev, ...updated }));
    setScreen('step-2');
  }, [data.goal]);

  const handleChangeAge = useCallback((age: number) => {
    setData((prev) => ({ ...prev, age }));
  }, []);

  const handleSelectDuration = useCallback((label: string, years: number) => {
    setData((prev) => ({
      ...prev,
      habitDurationLabel: label,
      habitYears: years,
    }));
  }, []);

  const handleContinueStep2 = useCallback(() => {
    const updated = saveOnboardingData({
      age: data.age ?? 22,
      habitDurationLabel: data.habitDurationLabel,
      habitYears: data.habitYears,
    });
    setData((prev) => ({ ...prev, ...updated }));
    setScreen('step-3');
  }, [data.age, data.habitDurationLabel, data.habitYears]);

  const handleSelectFrequency = useCallback((label: string, weeklyAvg: number) => {
    setData((prev) => ({
      ...prev,
      weeklyLabel: label,
      weeklyAvg,
    }));
  }, []);

  const handleContinueStep3 = useCallback(() => {
    if (!data.weeklyLabel || data.weeklyAvg === undefined) return;
    const updated = saveOnboardingData({
      weeklyLabel: data.weeklyLabel,
      weeklyAvg: data.weeklyAvg,
    });
    setData((prev) => ({ ...prev, ...updated }));
    setScreen('step-4');
  }, [data.weeklyLabel, data.weeklyAvg]);

  const activeConfig = ONBOARDING_STEPS_4_TO_7.find(
    (cfg) => `step-${cfg.step}` === screen
  );

  const getSelectedValuesForStep = (): string[] => {
    if (!activeConfig) return [];
    const val = data[activeConfig.field];
    if (Array.isArray(val)) return val;
    return val ? [val] : [];
  };

  const handleChoiceChange = (values: string[]) => {
    if (!activeConfig) return;
    const nextVal = activeConfig.mode === 'multi' ? values : values[0];
    setData((prev) => ({ ...prev, [activeConfig.field]: nextVal }));
  };

  const handleChoiceContinue = () => {
    if (!activeConfig) return;
    const nextVal = data[activeConfig.field];
    const updated = saveOnboardingData({ [activeConfig.field]: nextVal });
    setData((prev) => ({ ...prev, ...updated }));
    if (activeConfig.step < 7) {
      setScreen(`step-${activeConfig.step + 1}` as ScreenId);
    } else {
      if (userId && userEmail) {
        const merged = { ...data, [activeConfig.field]: nextVal };
        void syncProfileAndMission(userId, userEmail, merged, mission);
      }
      setScreen('calculating');
    }
  };

  const handleChoiceBack = () => {
    if (!activeConfig) return;
    setScreen(`step-${activeConfig.step - 1}` as ScreenId);
  };

  const launchLocalMission = useCallback(async () => {
    const estimated = calculateEstimatedCount(data);
    const today = getTodayKey();
    const nextMission: MissionState = mission.started
      ? {
          ...mission,
          startedAt: mission.startedAt ?? today,
          initialTarget: estimated,
        }
      : {
          started: true,
          startedAt: today,
          initialTarget: estimated,
          entries: [],
          moods: {},
        };
    saveMissionState(nextMission);
    setMission(nextMission);

    if (userId && userEmail) {
      const { error } = await syncProfileAndMission(
        userId,
        userEmail,
        data,
        nextMission
      );
      setSyncError(error ? `Cloud save failed: ${error}` : null);
    }
    setScreen('dashboard');
  }, [data, mission, userId, userEmail]);

  const handleStartMission = useCallback(async () => {
    // Prompt email signup/login when Supabase is configured and user isn't signed in yet
    if (isSupabaseConfigured && !userId && !mission.started) {
      handleOpenAuth('signup', 'blueprint');
      return;
    }
    await launchLocalMission();
  }, [userId, mission.started, handleOpenAuth, launchLocalMission]);

  const handleAuthenticated = useCallback(
    async (
      nextUserId: string,
      email: string,
      isNewSignup: boolean,
      metadataOnboarding?: OnboardingData
    ) => {
      hydratedUserIdRef.current = nextUserId;
      setUserId(nextUserId);
      setUserEmail(email);

      const bundle = await fetchUserBundle(nextUserId, email);
      if (bundle) {
        setUserRole(bundle.role);
        setSyncError(
          bundle.error ? `Cloud sync failed: ${bundle.error}` : null
        );
      }

      if (authOrigin === 'admin') {
        setScreen('admin');
        return;
      }

      // Returning user with saved cloud mission -> restore from cloud
      if (!isNewSignup && bundle && bundle.mission.started) {
        const existingLocal = loadOnboardingData();
        if (bundle.hasProfile) {
          const mergedBundleData = mergeOnboardingWithLocal(
            bundle.data,
            existingLocal
          );
          saveOnboardingData(mergedBundleData);
          setData({ age: 22, ...mergedBundleData });
          if (mergedBundleData.theme) {
            setTheme(mergedBundleData.theme);
          }
          // If local had unsynced meals/water/weight/health before login, push them cleanly to cloud now
          if (
            (existingLocal.fitnessLogs && !bundle.data.fitnessLogs) ||
            (existingLocal.waterLogs && !bundle.data.waterLogs) ||
            (existingLocal.weightLogs && !bundle.data.weightLogs) ||
            existingLocal.healthLogs
          ) {
            void syncUserMetadata({
              fitnessLogs: mergedBundleData.fitnessLogs,
              waterLogs: mergedBundleData.waterLogs,
              weightLogs: mergedBundleData.weightLogs,
              healthLogs: mergedBundleData.healthLogs,
            });
          }
        }
        saveMissionState(bundle.mission);
        setMission(bundle.mission);
        setScreen('dashboard');
        return;
      }

      // Returning user who saved onboarding profile to cloud even if mission.started wasn't set yet
      const cloudHasOnboarding = Boolean(
        bundle?.hasProfile && bundle.data.goal && bundle.data.weeklyAvg
      );

      const effectiveData =
        cloudHasOnboarding && bundle
          ? { age: 22, ...bundle.data }
          : data.goal && data.weeklyAvg
            ? data
            : metadataOnboarding?.goal && metadataOnboarding?.weeklyAvg
              ? { age: 22, ...metadataOnboarding }
              : null;

      if (!effectiveData && !mission.started) {
        setScreen('step-1');
        return;
      }

      const finalData = effectiveData ?? data;
      saveOnboardingData(finalData);
      setData(finalData);
      if (finalData.theme) {
        setTheme(finalData.theme);
      }

      const estimated = calculateEstimatedCount(finalData);
      const today = getTodayKey();
      const nextMission: MissionState = mission.started
        ? mission
        : {
            started: true,
            startedAt: today,
            initialTarget: estimated,
            entries: [],
            moods: {},
          };
      saveMissionState(nextMission);
      setMission(nextMission);
      const { error: syncErr } = await syncProfileAndMission(
        nextUserId,
        email,
        finalData,
        nextMission
      );
      if (syncErr) {
        setSyncError(`Cloud save failed: ${syncErr}`);
      }
      setScreen('dashboard');
    },
    [authOrigin, data, mission]
  );

  const handleLogDate = useCallback(
    (dateKey: string, status: DayStatus) => {
      const today = getTodayKey();
      // Never allow logging future dates
      if (dateKey > today) return;

      const nextSkipped = (mission.skippedDates ?? []).filter(
        (d) => d !== dateKey
      );
      const nextMission: MissionState = {
        ...mission,
        entries: upsertDayEntry(mission.entries, dateKey, status),
        skippedDates: nextSkipped,
      };
      saveMissionState(nextMission);
      setMission(nextMission);
      if (userId) {
        void syncDailyLogEntry(
          userId,
          dateKey,
          status,
          nextMission.moods?.[dateKey] ?? null
        );
      }
    },
    [mission, userId]
  );

  const handleSkipDate = useCallback(
    (dateKey: string) => {
      const today = getTodayKey();
      if (dateKey > today) return;

      const nextSkipped = Array.from(
        new Set([...(mission.skippedDates ?? []), dateKey])
      );
      const nextMission: MissionState = {
        ...mission,
        entries: mission.entries.filter((e) => e.date !== dateKey),
        skippedDates: nextSkipped,
      };
      saveMissionState(nextMission);
      setMission(nextMission);
      if (userId) {
        void syncDailyLogEntry(
          userId,
          dateKey,
          null,
          nextMission.moods?.[dateKey] ?? null
        );
      }
    },
    [mission, userId]
  );

  const handleLogToday = useCallback(
    (status: DayStatus) => {
      handleLogDate(getTodayKey(), status);
    },
    [handleLogDate]
  );

  const handleUndoToday = useCallback(() => {
    const today = getTodayKey();
    const nextMission: MissionState = {
      ...mission,
      entries: mission.entries.filter((e) => e.date !== today),
      skippedDates: (mission.skippedDates ?? []).filter((d) => d !== today),
    };
    saveMissionState(nextMission);
    setMission(nextMission);
    if (userId) {
      void syncDailyLogEntry(
        userId,
        today,
        null,
        nextMission.moods?.[today] ?? null
      );
    }
  }, [mission, userId]);

  const handleSelectMood = useCallback(
    (mood: MoodOption) => {
      const today = getTodayKey();
      const nextMission: MissionState = {
        ...mission,
        moods: { ...(mission.moods ?? {}), [today]: mood },
      };
      saveMissionState(nextMission);
      setMission(nextMission);
      if (userId) {
        const todayStatus =
          nextMission.entries.find((e) => e.date === today)?.status ?? null;
        void syncDailyLogEntry(userId, today, todayStatus, mood);
      }
    },
    [mission, userId]
  );

  const handleSignOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    hydratedUserIdRef.current = null;
    try {
      window.sessionStorage.removeItem(ACTIVE_TAB_KEY);
    } catch {
      // Ignore
    }
    clearAllLocalData();
    setUserId(null);
    setUserEmail(null);
    setUserRole('user');
    setSyncError(null);
    setData({ age: 22 });
    setMission({ started: false, initialTarget: 300, entries: [] });
    setScreen('welcome');
  }, []);

  const handleDeleteAccount = useCallback(async () => {
    const res = await deleteCloudAccount();
    if (res.error) return res;
    hydratedUserIdRef.current = null;
    try {
      window.sessionStorage.removeItem(ACTIVE_TAB_KEY);
    } catch {
      // Ignore
    }
    clearAllLocalData();
    setUserId(null);
    setUserEmail(null);
    setUserRole('user');
    setSyncError(null);
    setData({ age: 22 });
    setMission({ started: false, initialTarget: 300, entries: [] });
    setScreen('welcome');
    return {};
  }, []);

  const handleStartOver = useCallback(() => {
    const resetMission: MissionState = {
      started: false,
      initialTarget: mission.initialTarget,
      entries: [],
    };
    saveMissionState(resetMission);
    setMission(resetMission);
    setScreen('welcome');
  }, [mission.initialTarget]);

  const handleAdminUpdateData = useCallback((patch: Partial<OnboardingData>) => {
    const updated = saveOnboardingData(patch);
    setData((prev) => ({ ...prev, ...updated }));
  }, []);

  const handleAdminUpdateMission = useCallback((next: MissionState) => {
    saveMissionState(next);
    setMission(next);
  }, []);

  const handleAdminResetAll = useCallback(() => {
    clearAllLocalData();
    setData({ age: 22 });
    setMission({ started: false, initialTarget: 300, entries: [] });
  }, []);

  const handleOpenUserAppFromAdmin = useCallback(() => {
    window.history.pushState(null, '', '/');
    if (mission.started) {
      setScreen('dashboard');
    } else if (isSupabaseConfigured && !userId) {
      setAuthMode('login');
      setAuthOrigin('root');
      setScreen('auth');
    } else {
      setScreen('welcome');
    }
  }, [mission.started, userId]);

  const isTabScreen =
    screen === 'dashboard' ||
    screen === 'workout' ||
    screen === 'progress' ||
    screen === 'notes' ||
    screen === 'profile';

  const activePin = loadPrivacyPin();
  const lockedNow = isAppLocked && Boolean(activePin);

  const isStepScreen = screen.startsWith('step-');
  const shellClass =
    !lockedNow && (isTabScreen || screen === 'admin')
      ? 'shell shell-wide'
      : isStepScreen
        ? 'shell shell-step'
        : 'shell';

  if (lockedNow && activePin) {
    return (
      <>
        <DesktopBackdrop />
        <main className="shell">
          <div className="card-backdrop" aria-hidden="true">
            <svg
              className="card-wave-bottom"
              viewBox="0 0 500 120"
              preserveAspectRatio="none"
            >
              <path
                fill="#eef5f0"
                d="M0,72 C140,22 340,104 500,48 L500,120 L0,120 Z"
              />
            </svg>
          </div>
          <PrivacyLockScreen
            expectedPin={activePin}
            onUnlock={() => setIsAppLocked(false)}
            onForgotReset={() => {
              void handleSignOut();
              setIsAppLocked(false);
            }}
          />
        </main>
      </>
    );
  }

  return (
    <>
      <DesktopBackdrop />
      <main className={shellClass}>
        {screen !== 'welcome' && (
          <div className="card-backdrop" aria-hidden="true">
            <svg
              className="card-wave-bottom"
              viewBox="0 0 500 120"
              preserveAspectRatio="none"
            >
              <path
                fill="#eef5f0"
                d="M0,72 C140,22 340,104 500,48 L500,120 L0,120 Z"
              />
            </svg>
          </div>
        )}

        {syncError && (
          <div
            className="auth-error"
            role="alert"
            style={{
              position: 'relative',
              zIndex: 5,
              margin: '12px 16px 0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              aria-label="Dismiss sync error"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'inherit',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '2px 6px',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {screen === 'welcome' && (
          <WelcomeScreen
            onStart={handleStart}
            onLogin={() => handleOpenAuth('login', 'welcome')}
          />
        )}

        {screen === 'step-1' && (
          <Step1GoalScreen
            selectedGoal={data.goal}
            onSelectGoal={handleSelectGoal}
            onBack={() => setScreen('welcome')}
            onContinue={handleContinueStep1}
          />
        )}

        {screen === 'step-2' && (
          <Step2AgeDurationScreen
            age={data.age ?? 22}
            habitDurationLabel={data.habitDurationLabel}
            onChangeAge={handleChangeAge}
            onSelectDuration={handleSelectDuration}
            onBack={() => setScreen('step-1')}
            onContinue={handleContinueStep2}
          />
        )}

        {screen === 'step-3' && (
          <Step3FrequencyScreen
            selectedLabel={data.weeklyLabel}
            onSelectFrequency={handleSelectFrequency}
            onBack={() => setScreen('step-2')}
            onContinue={handleContinueStep3}
          />
        )}

        {activeConfig && (
          <ChoiceStepScreen
            step={activeConfig.step}
            title={activeConfig.title}
            subtitle={activeConfig.subtitle}
            note={activeConfig.note}
            ctaLabel={activeConfig.ctaLabel}
            options={activeConfig.options}
            mode={activeConfig.mode}
            selectedValues={getSelectedValuesForStep()}
            onChange={handleChoiceChange}
            onBack={handleChoiceBack}
            onContinue={handleChoiceContinue}
          />
        )}

        {screen === 'calculating' && (
          <CalculatingScreen
            data={data}
            onBack={() => setScreen('step-7')}
            onComplete={() => setScreen('signature')}
          />
        )}

        {screen === 'signature' && (
          <SignatureScreen
            data={data}
            userEmail={userEmail}
            onBack={() => setScreen('calculating')}
            onSaveSignature={(signatureDataUrl) => {
              const signedAt = new Date().toISOString();
              void handleSaveProfile({ signatureDataUrl, signedAt });
              setScreen('blueprint');
            }}
          />
        )}

        {screen === 'blueprint' && (
          <BlueprintSummaryScreen
            data={data}
            userEmail={userEmail}
            missionStarted={mission.started}
            onStartMission={handleStartMission}
            onEditAnswers={() => setScreen('step-7')}
            onResign={() => setScreen('signature')}
            onStartOver={handleStartOver}
          />
        )}

        {screen === 'auth' && (
          <AuthScreen
            initialMode={authMode}
            onboardingData={data}
            showBack={authOrigin !== 'root'}
            canContinueOffline={
              authOrigin === 'root' ||
              authOrigin === 'welcome' ||
              authOrigin === 'blueprint'
            }
            onBack={() =>
              setScreen(authOrigin === 'root' ? 'welcome' : authOrigin)
            }
            onAuthenticated={handleAuthenticated}
            onContinueOffline={
              authOrigin === 'root' || authOrigin === 'welcome'
                ? () => setScreen('step-1')
                : launchLocalMission
            }
          />
        )}

        {screen === 'dashboard' && (
          <HomeHubScreen
            data={data}
            mission={mission}
            onSelectMood={handleSelectMood}
            onSaveProfile={handleSaveProfile}
            onOpenTab={(tab) => setScreen(tab)}
          />
        )}

        {screen === 'progress' && (
          <DashboardScreen
            data={data}
            mission={mission}
            onLogToday={handleLogToday}
            onUndoToday={handleUndoToday}
            onLogDate={handleLogDate}
            onSkipDate={handleSkipDate}
            onSelectMood={handleSelectMood}
            onSaveProfile={handleSaveProfile}
            onOpenTab={(tab) => setScreen(tab)}
          />
        )}

        {screen === 'workout' && (
          <FitnessScreen
            data={data}
            onSaveProfile={handleSaveProfile}
            healthSyncBanner={healthSyncBanner}
            onDismissHealthBanner={() => setHealthSyncBanner(null)}
          />
        )}

        {screen === 'notes' && (
          <NotesScreen
            data={data}
            onSaveProfile={handleSaveProfile}
            onBack={() => setScreen('dashboard')}
          />
        )}

        {screen === 'profile' && (
          <ProfileScreen
            data={data}
            mission={mission}
            userEmail={userEmail}
            userRole={userRole}
            theme={theme}
            onChangeTheme={handleChangeTheme}
            onSaveProfile={handleSaveProfile}
            onBack={() => setScreen('dashboard')}
            onOpenGoals={() => setScreen('blueprint')}
            onOpenAuth={() => handleOpenAuth('login', 'profile')}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onLogDate={handleLogDate}
            onSkipDate={handleSkipDate}
            onLockNow={() => setIsAppLocked(true)}
          />
        )}

        {isTabScreen && (
          <BottomNav
            activeTab={screen === 'notes' ? 'dashboard' : screen}
            onSelectTab={(tab) => setScreen(tab)}
          />
        )}

        {screen === 'admin' && (
          <AdminDashboardScreen
            data={data}
            mission={mission}
            userEmail={userEmail}
            userRole={userRole}
            onUpdateData={handleAdminUpdateData}
            onUpdateMission={handleAdminUpdateMission}
            onResetAll={handleAdminResetAll}
            onOpenAuth={() => handleOpenAuth('login', 'admin')}
            onOpenUserApp={handleOpenUserAppFromAdmin}
          />
        )}
      </main>

      {globalHighUrgeOpen && !isAppLocked && (
        <UrgeHelpModal
          data={data}
          onClose={() => setGlobalHighUrgeOpen(false)}
        />
      )}
    </>
  );
}

export default App;
