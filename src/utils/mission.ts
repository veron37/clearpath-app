import type { DayEntry, MissionState, OnboardingData } from '../types/onboarding';

const GUARDRAIL_BY_PEAK: Record<string, string> = {
  'Late night / in bed':
    'Charge your phone across the room 30 minutes before sleep so bed stays screen-free.',
  'Early morning':
    'Keep a 5-minute morning routine ready—get out of bed right after waking up.',
  'Afternoon / alone at home':
    'Change your environment when alone: step outside, study in public, or leave the door open.',
  'After work or study':
    'Plan a 15-minute transition reset (walk, shower, or snack) right when you finish work.',
};

const GUARDRAIL_BY_TRIGGER: Record<string, string> = {
  'Boredom / nothing to do':
    'Keep a 2-minute fallback list handy (push-ups, water, short walk) whenever boredom hits.',
  'Stress or anxiety':
    'Use the 60-second breathing reset before touching your phone when stressed.',
  Loneliness:
    'Text a friend or step into a shared space instead of isolating with a screen.',
  'Social media scrolling':
    'Set a 15-minute app timer and unfollow accounts that spark urges.',
  'Trouble sleeping':
    'Switch to audio (podcast or calm music) with your screen face-down at night.',
};

export function toArray(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

export function calculateEstimatedCount(data: OnboardingData): number {
  const years = data.habitYears ?? 1;
  const weekly = data.weeklyAvg ?? 1;
  return Math.max(10, Math.round(years * 52 * weekly));
}

export function getPrimaryGuardrail(data: OnboardingData): {
  contextLabel: string;
  tip: string;
} {
  const peaks = toArray(data.peakTime);
  const triggers = toArray(data.triggers);

  if (peaks[0] && GUARDRAIL_BY_PEAK[peaks[0]]) {
    return { contextLabel: peaks[0], tip: GUARDRAIL_BY_PEAK[peaks[0]] };
  }
  if (triggers[0] && GUARDRAIL_BY_TRIGGER[triggers[0]]) {
    return { contextLabel: triggers[0], tip: GUARDRAIL_BY_TRIGGER[triggers[0]] };
  }
  return {
    contextLabel: 'high-risk moments',
    tip: 'Pause for 60 seconds and open your Urge Help tool before acting on any impulse.',
  };
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToKey(key: string, offset: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + offset);
  return toDateKey(d);
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export interface MidnightClockInfo {
  todayKey: string;
  countdownLabel: string;
  elapsedLabel: string;
  msUntilMidnight: number;
}

export function getMidnightClock(now: Date = new Date()): MidnightClockInfo {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);

  const msUntilMidnight = Math.max(0, nextMidnight.getTime() - now.getTime());
  const msElapsed = Math.max(0, now.getTime() - startOfDay.getTime());

  const fmt = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  return {
    todayKey: toDateKey(now),
    countdownLabel: fmt(msUntilMidnight),
    elapsedLabel: fmt(msElapsed),
    msUntilMidnight,
  };
}

export function getMissedDayKeys(
  startKey: string,
  todayKey: string,
  entries: DayEntry[],
  skippedDates: string[] = []
): string[] {
  if (!startKey || startKey >= todayKey) return [];
  const loggedSet = new Set(entries.map((e) => e.date));
  const skippedSet = new Set(skippedDates);
  const missed: string[] = [];

  let cursor = startKey;
  let guard = 0;
  while (cursor < todayKey && guard < 120) {
    if (!loggedSet.has(cursor) && !skippedSet.has(cursor)) {
      missed.push(cursor);
    }
    cursor = addDaysToKey(cursor, 1);
    guard++;
  }
  return missed.reverse();
}

export function computeMissionStats(
  mission: MissionState,
  todayKeyOverride?: string
) {
  const sorted = [...mission.entries].sort((a, b) => a.date.localeCompare(b.date));
  const cleanCount = sorted.filter((e) => e.status === 'clean').length;
  const slipCount = sorted.filter((e) => e.status === 'slip').length;
  const reclaimedHours = Math.round(cleanCount * 0.25 * 10) / 10;

  let currentStreak = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].status === 'clean') {
      currentStreak++;
    } else {
      break;
    }
  }

  let bestStreak = 0;
  let weeklyGiftsEarned = 0;
  let running = 0;
  for (const entry of sorted) {
    if (entry.status === 'clean') {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else {
      weeklyGiftsEarned += Math.floor(running / 7);
      running = 0;
    }
  }
  weeklyGiftsEarned += Math.floor(running / 7);

  const weeklyGiftAmount = Math.max(10, Math.round(mission.initialTarget * 0.05));
  const weeklyBonusCleared = weeklyGiftsEarned * weeklyGiftAmount;
  const masteryCleared = currentStreak >= 90;
  const remaining = masteryCleared
    ? 0
    : Math.max(
        0,
        mission.initialTarget - cleanCount + slipCount - weeklyBonusCleared
      );

  const todayKey = todayKeyOverride ?? getTodayKey();
  const entryMap: Record<string, 'clean' | 'slip'> = {};
  for (const e of sorted) {
    entryMap[e.date] = e.status;
  }

  const todayStatus = entryMap[todayKey];
  const justUnlockedWeeklyGift =
    todayStatus === 'clean' && currentStreak > 0 && currentStreak % 7 === 0;
  const weeklyGiftProgress = justUnlockedWeeklyGift ? 7 : currentStreak % 7;

  const startKey = mission.startedAt || sorted[0]?.date || todayKey;

  return {
    sortedEntries: sorted,
    entryMap,
    startKey,
    todayKey,
    cleanCount,
    slipCount,
    remaining,
    weeklyGiftAmount,
    weeklyGiftsEarned,
    weeklyBonusCleared,
    weeklyGiftProgress,
    justUnlockedWeeklyGift,
    masteryCleared,
    reclaimedHours,
    currentStreak,
    bestStreak,
    todayStatus,
    todayMood: mission.moods?.[todayKey],
  };
}

export function upsertDayEntry(
  entries: DayEntry[],
  date: string,
  status: 'clean' | 'slip'
): DayEntry[] {
  const filtered = entries.filter((e) => e.date !== date);
  return [...filtered, { date, status }].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

export interface WeeklyInsightsSummary {
  last7Clean: number;
  last7Slip: number;
  last7SuccessPct: number;
  dominantMood: string | null;
  tenseSlipCount: number;
  takeaway: string;
}

export function computeWeeklyInsights(
  mission: MissionState,
  todayKey: string = getTodayKey()
): WeeklyInsightsSummary {
  const startWindowKey = addDaysToKey(todayKey, -6);
  const recentEntries = mission.entries.filter(
    (e) => e.date >= startWindowKey && e.date <= todayKey
  );

  const last7Clean = recentEntries.filter((e) => e.status === 'clean').length;
  const last7Slip = recentEntries.filter((e) => e.status === 'slip').length;
  const totalLogged = last7Clean + last7Slip;
  const last7SuccessPct =
    totalLogged > 0 ? Math.round((last7Clean / totalLogged) * 100) : 0;

  const moods = mission.moods ?? {};
  const moodCounts: Record<string, number> = {};
  for (const [date, mood] of Object.entries(moods)) {
    if (date >= startWindowKey && date <= todayKey && mood) {
      moodCounts[mood] = (moodCounts[mood] ?? 0) + 1;
    }
  }
  const sortedMoods = Object.entries(moodCounts).sort((a, b) => b[1] - a[1]);
  const dominantMood = sortedMoods[0]?.[0] ?? null;

  let tenseSlipCount = 0;
  for (const e of mission.entries) {
    if (
      e.status === 'slip' &&
      (moods[e.date] === 'Tense' || moods[e.date] === 'Low')
    ) {
      tenseSlipCount++;
    }
  }

  let takeaway =
    'Log your daily mood alongside check-ins to reveal which days feel easiest or hardest.';
  if (tenseSlipCount > 0) {
    takeaway =
      'Slips have lined up with Tense or Low mood days — open Urge Help or HIIT Cardio early when stress rises.';
  } else if (totalLogged >= 5 && last7SuccessPct >= 85) {
    takeaway =
      'Strong weekly consistency! Keep your evening routine and 12:00 AM check-in steady.';
  } else if (dominantMood) {
    takeaway = `Your most frequent mood this week is ${dominantMood}. Keep noticing what supports calm days.`;
  }

  return {
    last7Clean,
    last7Slip,
    last7SuccessPct,
    dominantMood,
    tenseSlipCount,
    takeaway,
  };
}
