import type { MissionState, OnboardingData, ThemeMode } from '../types/onboarding';

const ONBOARDING_KEY = 'clearpath_onboarding_v1';
const MISSION_KEY = 'clearpath_mission_v1';
const THEME_KEY = 'clearpath_theme_v1';
const PRIVACY_PIN_KEY = 'clearpath_privacy_pin_v1';

export function loadOnboardingData(): OnboardingData {
  try {
    const raw = window.localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as OnboardingData;
  } catch {
    return {};
  }
}

export function saveOnboardingData(patch: Partial<OnboardingData>): OnboardingData {
  const current = loadOnboardingData();
  const next: OnboardingData = {
    createdAt: current.createdAt ?? new Date().toISOString(),
    ...current,
    ...patch,
  };
  try {
    window.localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors in restricted environments
  }
  return next;
}

export function loadMissionState(): MissionState {
  try {
    const raw = window.localStorage.getItem(MISSION_KEY);
    if (!raw) {
      return { started: false, initialTarget: 300, entries: [] };
    }
    return JSON.parse(raw) as MissionState;
  } catch {
    return { started: false, initialTarget: 300, entries: [] };
  }
}

export function saveMissionState(state: MissionState): MissionState {
  try {
    window.localStorage.setItem(MISSION_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in restricted environments
  }
  return state;
}

export function loadThemePreference(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore
  }
  return 'light';
}

export function applyThemePreference(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadPrivacyPin(): string | null {
  try {
    const raw = window.localStorage.getItem(PRIVACY_PIN_KEY);
    return raw && /^\d{4}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function savePrivacyPin(pin: string | null): void {
  try {
    if (!pin) {
      window.localStorage.removeItem(PRIVACY_PIN_KEY);
    } else if (/^\d{4}$/.test(pin)) {
      window.localStorage.setItem(PRIVACY_PIN_KEY, pin);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAllLocalData(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_KEY);
    window.localStorage.removeItem(MISSION_KEY);
    window.localStorage.removeItem('clearpath_note_draft_v1');
    window.localStorage.removeItem(PRIVACY_PIN_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}
