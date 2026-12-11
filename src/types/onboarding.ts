export type GoalOption =
  | 'Quit porn completely'
  | 'Stop masturbation / lust habits'
  | 'Cut back & build self-control'
  | 'Just exploring';

export type GenderOption = 'Male' | 'Female' | 'Non-binary' | 'Prefer not to say';
export type ThemeMode = 'light' | 'dark';
export type FitnessGoal = 'loss' | 'gain' | 'stable';
export type WorkoutFrequency =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'athlete';
export type MealSlot =
  | 'Breakfast'
  | 'Lunch'
  | 'Pre-Post Workout'
  | 'Dinner'
  | 'Snacks';

export interface FitnessProfile {
  setupDone: boolean;
  goal: FitnessGoal;
  workoutFrequency: WorkoutFrequency;
  customCalories?: number;
  customProtein?: number;
  customWaterMl?: number;
  syncHealthWeight?: boolean;
  lastAppleHealthWeight?: number;
  updatedAt?: string;
}

export interface MealLogItem {
  id: string;
  meal: MealSlot;
  name: string;
  quantity: number;
  unitLabel: string;
  calories: number;
  protein: number;
}

export interface SavedFoodPresetItem {
  name: string;
  quantity: number;
  unit: 'serving' | 'g' | 'ml';
  caloriesPerRef: number;
  proteinPerRef: number;
  calories: number;
  protein: number;
}

export interface SavedFoodPreset {
  id: string;
  query?: string;
  label: string;
  totalCalories: number;
  totalProtein: number;
  items: SavedFoodPresetItem[];
  savedAt: string;
}

export interface WeightLogEntry {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

export type BodyFatSource = 'manual' | 'navy';

export interface BodyCompositionGoals {
  startWeightKg: number;
  targetWeightKg: number;
  initialBodyFatPct: number;
  targetBodyFatMin: number;
  targetBodyFatMax: number;
}

export interface BodyCompositionEntry {
  date: string; // YYYY-MM-DD
  bodyFatPct: number;
  source: BodyFatSource;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
  heightCmUsed?: number;
  updatedAt: string; // ISO string for merge conflict resolution
}

export interface HealthDailyEntry {
  steps?: number;
  activeCalories?: number;
  syncedAt?: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
}

export interface UrgeResistedEntry {
  id: string;
  trigger?: string;
  loggedAt: string;
}

export interface OnboardingData {
  goal?: GoalOption;
  age?: number;
  habitDurationLabel?: string;
  habitYears?: number;
  weeklyLabel?: string;
  weeklyAvg?: number;
  lastTime?: string;
  peakTime?: string[];
  triggers?: string[];
  motivation?: string[];
  // Profile & preferences
  displayName?: string;
  avatarDataUrl?: string;
  gender?: GenderOption;
  heightCm?: number;
  weightKg?: number;
  theme?: ThemeMode;
  reminderTime?: string;
  notes?: NoteItem[];
  homeWidgets?: HomeWidgetId[];
  fitness?: FitnessProfile;
  fitnessLogs?: Record<string, MealLogItem[]>; // YYYY-MM-DD -> logged meals
  recentFoods?: SavedFoodPreset[]; // saved custom & AI-detected foods/combos
  waterLogs?: Record<string, number>; // YYYY-MM-DD -> ml drank
  weightLogs?: WeightLogEntry[];
  bodyCompositionGoals?: BodyCompositionGoals;
  bodyCompositionLogs?: BodyCompositionEntry[];
  healthLogs?: Record<string, HealthDailyEntry>; // YYYY-MM-DD -> Apple Health Shortcut sync
  dailyChecklist?: ChecklistItem[];
  dailyChecklistLogs?: Record<string, string[]>; // YYYY-MM-DD -> completed ChecklistItem IDs
  urgeLogs?: Record<string, UrgeResistedEntry[]>; // YYYY-MM-DD -> urges resisted entries
  signatureDataUrl?: string;
  signedAt?: string;
  createdAt?: string;
}

export type DayStatus = 'clean' | 'slip';
export type MoodOption = 'Calm' | 'Okay' | 'Tense' | 'Low';
export type NoteTag = 'Reflection' | 'Win' | 'Urge' | 'Trigger' | 'Workout';
export type HomeWidgetId =
  | 'urges'
  | 'checklist'
  | 'journey'
  | 'why'
  | 'mood'
  | 'guardrail'
  | 'insights'
  | 'workout'
  | 'notes';

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  tag: NoteTag;
  createdAt: string;
  updatedAt: string;
}

export interface DayEntry {
  date: string; // YYYY-MM-DD
  status: DayStatus;
}

export interface MissionState {
  started: boolean;
  startedAt?: string; // YYYY-MM-DD
  initialTarget: number;
  entries: DayEntry[];
  moods?: Record<string, MoodOption>; // YYYY-MM-DD -> MoodOption
  skippedDates?: string[]; // YYYY-MM-DD explicitly skipped (0 pts, streak kept)
}
