import { useEffect, useState } from 'react';
import {
  FITNESS_GOAL_OPTIONS,
  calculateNutritionTargets,
} from '../data/fitness';
import type {
  DayStatus,
  HomeWidgetId,
  MissionState,
  MoodOption,
  OnboardingData,
} from '../types/onboarding';
import {
  addDaysToKey,
  computeMissionStats,
  computeWeeklyInsights,
  getMidnightClock,
  getMissedDayKeys,
  getPrimaryGuardrail,
  parseDateKey,
  toArray,
  upsertDayEntry,
} from '../utils/mission';
import { playCompleteChime } from '../utils/sound';
import { UrgeHelpModal } from './UrgeHelpModal';
import { Calendar90Modal } from './Calendar90Modal';
import { MilestoneCelebrationModal } from './MilestoneCelebrationModal';
import { SlipSupportModal } from './SlipSupportModal';
import { DayActionBar } from './DayActionBar';

interface CelebrationData {
  kind: 'weekly' | 'mastery';
  streakDays: number;
  giftAmount: number;
  remainingAfter: number;
}

interface DashboardScreenProps {
  data: OnboardingData;
  mission: MissionState;
  onLogToday: (status: DayStatus) => void;
  onUndoToday: () => void;
  onLogDate: (dateKey: string, status: DayStatus) => void;
  onSkipDate: (dateKey: string) => void;
  onSelectMood: (mood: MoodOption) => void;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
  onOpenTab: (tab: 'workout' | 'notes') => void;
}

const DEFAULT_HOME_WIDGETS: HomeWidgetId[] = [
  'journey',
  'why',
  'mood',
  'guardrail',
];

const HOME_WIDGET_META: {
  id: HomeWidgetId;
  label: string;
  desc: string;
}[] = [
  { id: 'journey', label: 'Your journey', desc: '7-day strip & 90-day milestones' },
  { id: 'why', label: 'Why you started', desc: 'Your motivation reminder card' },
  { id: 'mood', label: 'Mood check-in', desc: 'Daily private feeling tracker' },
  { id: 'guardrail', label: 'Daily Guardrail', desc: 'Action tip for your peak hour' },
  { id: 'insights', label: 'Weekly Insights', desc: '7-day consistency & mood trends' },
  { id: 'workout', label: 'Fitness & Calories', desc: 'Daily calorie & protein tracker' },
  { id: 'notes', label: 'Latest Notes', desc: 'Recent private journal entries' },
];

const MILESTONES = [
  { label: 'Start', days: 0, final: false },
  { label: '1 week', days: 7, final: false },
  { label: '2 weeks', days: 14, final: false },
  { label: '1 month', days: 30, final: false },
  { label: '2 months', days: 60, final: false },
  { label: '90 days', days: 90, final: true },
];

const MOODS: { value: MoodOption; emoji: string }[] = [
  { value: 'Calm', emoji: '😌' },
  { value: 'Okay', emoji: '🙂' },
  { value: 'Tense', emoji: '😟' },
  { value: 'Low', emoji: '😔' },
];

export function DashboardScreen({
  data,
  mission,
  onLogToday,
  onUndoToday,
  onLogDate,
  onSkipDate,
  onSelectMood,
  onSaveProfile,
  onOpenTab,
}: DashboardScreenProps) {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [quotePaused, setQuotePaused] = useState(false);
  const [urgeOpen, setUrgeOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [selectedStripKey, setSelectedStripKey] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<CelebrationData | null>(null);
  const [clock, setClock] = useState(() => getMidnightClock());
  const [resetInfoOpen, setResetInfoOpen] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<HomeWidgetId | null>(null);
  const [dragOverWidget, setDragOverWidget] = useState<HomeWidgetId | null>(null);

  useEffect(() => {
    const syncClock = () => {
      setClock(getMidnightClock());
    };
    const timer = window.setInterval(syncClock, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const stats = computeMissionStats(mission, clock.todayKey);
  const skippedSet = new Set(mission.skippedDates ?? []);
  const missedDayKeys = getMissedDayKeys(
    stats.startKey,
    stats.todayKey,
    mission.entries,
    mission.skippedDates
  );

  const handleCompleteToday = () => {
    const simulatedMission: MissionState = {
      ...mission,
      entries: upsertDayEntry(mission.entries, stats.todayKey, 'clean'),
    };
    const nextStats = computeMissionStats(simulatedMission, clock.todayKey);
    onLogToday('clean');
    playCompleteChime();

    if (nextStats.masteryCleared) {
      setCelebration({
        kind: 'mastery',
        streakDays: nextStats.currentStreak,
        giftAmount: nextStats.weeklyGiftAmount,
        remainingAfter: 0,
      });
    } else if (nextStats.justUnlockedWeeklyGift) {
      setCelebration({
        kind: 'weekly',
        streakDays: nextStats.currentStreak,
        giftAmount: nextStats.weeklyGiftAmount,
        remainingAfter: nextStats.remaining,
      });
    }
  };

  const guardrail = getPrimaryGuardrail(data);
  const motivations = toArray(data.motivation);
  const quoteList =
    motivations.length > 0 ? motivations : ['Self-respect & confidence'];
  const activeQuote = quoteList[quoteIndex % quoteList.length];

  useEffect(() => {
    if (quoteList.length <= 1 || quotePaused) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const id = window.setInterval(() => {
      setQuoteIndex((i) => (i + 1) % quoteList.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, [quoteList.length, quotePaused, quoteIndex]);

  // 90-Day Hero Ring calculations
  const dayNumber = Math.min(
    90,
    Math.max(1, stats.cleanCount + (stats.todayStatus === 'clean' ? 0 : 1))
  );
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress = Math.min(1, stats.cleanCount / 90);
  const ringDashOffset = ringCircumference * (1 - ringProgress);

  const totalCleared = Math.max(0, mission.initialTarget - stats.remaining);
  const overallClearedPct =
    mission.initialTarget > 0
      ? Math.min(100, Math.round((totalCleared / mission.initialTarget) * 100))
      : 0;

  // Rolling 7-day strip showing recent past days + today + upcoming locked days
  const rollingPastStart = addDaysToKey(stats.todayKey, -4);
  const stripStartKey =
    rollingPastStart > stats.startKey ? rollingPastStart : stats.startKey;
  const weekStartDate = parseDateKey(stats.todayKey);
  const monthYearLabel = weekStartDate.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  // Next milestone
  const nextMilestone =
    MILESTONES.find((m) => m.days > 0 && stats.cleanCount < m.days) ??
    MILESTONES[MILESTONES.length - 1];
  const daysToNextMilestone = Math.max(0, nextMilestone.days - stats.cleanCount);

  const activeWidgets =
    data.homeWidgets && data.homeWidgets.length > 0
      ? data.homeWidgets
      : DEFAULT_HOME_WIDGETS;

  const hiddenWidgets = HOME_WIDGET_META.filter(
    (w) => !activeWidgets.includes(w.id)
  );

  const updateWidgetOrder = (next: HomeWidgetId[]) => {
    void onSaveProfile({ homeWidgets: next });
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeWidgets.length) return;
    const copy = [...activeWidgets];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateWidgetOrder(copy);
  };

  const reorderByDrop = (fromId: HomeWidgetId, toId: HomeWidgetId) => {
    if (fromId === toId) return;
    const fromIdx = activeWidgets.indexOf(fromId);
    const toIdx = activeWidgets.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...activeWidgets];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    updateWidgetOrder(copy);
  };

  const removeWidget = (id: HomeWidgetId) => {
    if (activeWidgets.length <= 1) return;
    updateWidgetOrder(activeWidgets.filter((w) => w !== id));
  };

  const addWidget = (id: HomeWidgetId) => {
    if (activeWidgets.includes(id)) return;
    updateWidgetOrder([...activeWidgets, id]);
  };

  const recentNotes = (data.notes ?? []).slice(0, 2);
  const insights = computeWeeklyInsights(mission, stats.todayKey);
  const todayMeals = data.fitnessLogs?.[stats.todayKey] ?? [];
  const todayCalories = Math.round(
    todayMeals.reduce((sum, item) => sum + item.calories, 0)
  );
  const todayProtein =
    Math.round(todayMeals.reduce((sum, item) => sum + item.protein, 0) * 10) / 10;
  const fitnessTargets = data.fitness?.setupDone
    ? calculateNutritionTargets({
        age: data.age ?? 22,
        gender: data.gender ?? 'Male',
        heightCm: data.heightCm ?? 172,
        weightKg: data.weightKg ?? 70,
        workoutFrequency: data.fitness.workoutFrequency,
        goal: data.fitness.goal,
        customCalories: data.fitness.customCalories,
        customProtein: data.fitness.customProtein,
        customWaterMl: data.fitness.customWaterMl,
      })
    : null;
  const fitnessGoalLabel = data.fitness?.setupDone
    ? FITNESS_GOAL_OPTIONS.find((g) => g.value === data.fitness?.goal)
        ?.label ?? 'Fitness'
    : null;

  const renderWidget = (id: HomeWidgetId) => {
    switch (id) {
      case 'journey':
        return (
          <div className="journey-card">
            <div className="card-head-row">
              <span className="card-head-title">Your journey</span>
              <span className="card-head-meta">{monthYearLabel}</span>
            </div>

            {missedDayKeys.length > 0 && !selectedStripKey && (
              <DayActionBar
                dateKey={missedDayKeys[0]}
                todayKey={stats.todayKey}
                status={stats.entryMap[missedDayKeys[0]]}
                isSkipped={skippedSet.has(missedDayKeys[0])}
                labelPrefix={
                  missedDayKeys.length > 1
                    ? `Forgot (${missedDayKeys.length} unlogged):`
                    : 'Forgot:'
                }
                onLogDate={onLogDate}
                onSkipDate={onSkipDate}
              />
            )}

            <div className="week-strip">
              {Array.from({ length: 7 }, (_, i) => {
                const key = addDaysToKey(stripStartKey, i);
                const dateObj = parseDateKey(key);
                const weekday = dateObj.toLocaleDateString('en-US', {
                  weekday: 'short',
                });
                const dayNum = dateObj.getDate();
                const status = stats.entryMap[key];
                const isToday = key === stats.todayKey;
                const isFuture = key > stats.todayKey;
                const isPastSkipped =
                  !status && key >= stats.startKey && key < stats.todayKey;

                let circleCls = 'week-day-circle';
                if (status === 'clean') circleCls += ' clean';
                else if (status === 'slip') circleCls += ' slip';
                else if (isToday) circleCls += ' today';
                else if (isPastSkipped) circleCls += ' skipped';
                else if (isFuture) circleCls += ' future';

                if (selectedStripKey === key) circleCls += ' selected';

                return (
                  <div key={key} className="week-day">
                    <span className={`week-day-name${isToday ? ' today' : ''}`}>
                      {weekday}
                    </span>
                    <button
                      type="button"
                      disabled={isFuture}
                      onClick={() =>
                        setSelectedStripKey((prev) => (prev === key ? null : key))
                      }
                      className={circleCls}
                      title={
                        isFuture
                          ? 'Future day — unlocks at 12:00 AM'
                          : 'Tap to log Clean, Slip, or Skip (0 pts)'
                      }
                    >
                      {status === 'clean' ? (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-label={`${weekday} ${dayNum} clean`}
                        >
                          <path d="M5 12l5 5 9-10" />
                        </svg>
                      ) : status === 'slip' ? (
                        <span aria-label={`${weekday} ${dayNum} slip`}>&bull;</span>
                      ) : (
                        dayNum
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedStripKey && (
              <DayActionBar
                dateKey={selectedStripKey}
                todayKey={stats.todayKey}
                status={stats.entryMap[selectedStripKey]}
                isSkipped={skippedSet.has(selectedStripKey)}
                onLogDate={(k, s) => {
                  onLogDate(k, s);
                  setSelectedStripKey(null);
                }}
                onSkipDate={(k) => {
                  onSkipDate(k);
                  setSelectedStripKey(null);
                }}
                onClose={() => setSelectedStripKey(null)}
              />
            )}

            <div className="milestone-track">
              {MILESTONES.map((m) => {
                const reached = m.days === 0 || stats.cleanCount >= m.days;
                return (
                  <div
                    key={m.label}
                    className={`milestone-node${reached ? ' reached' : ''}${m.final ? ' final' : ''}`}
                  >
                    <span className="milestone-dot" aria-hidden="true">
                      {reached && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M5 12l5 5 9-10" />
                        </svg>
                      )}
                    </span>
                    <span className="milestone-label">{m.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="milestone-next">
              {stats.cleanCount >= 90 ? (
                <>
                  <strong>90-day mastery reached!</strong> Remaining balance cleared to 0.
                </>
              ) : (
                <>
                  Next milestone: <strong>{nextMilestone.label}</strong> &middot;{' '}
                  {daysToNextMilestone} {daysToNextMilestone === 1 ? 'day' : 'days'} to go
                  {nextMilestone.days === 7 && (
                    <> (&minus;{stats.weeklyGiftAmount.toLocaleString()} gift)</>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              className="outline-wide-btn"
              onClick={() => setCalendarOpen(true)}
            >
              View all 90 days
            </button>
          </div>
        );

      case 'why':
        return (
          <div
            className="quote-card"
            onMouseEnter={() => setQuotePaused(true)}
            onMouseLeave={() => setQuotePaused(false)}
          >
            <div className="card-head-title">Why you started</div>
            <div className="quote-mark" aria-hidden="true">
              &ldquo;
            </div>
            <div key={activeQuote} className="quote-text quote-animate">
              {activeQuote}
            </div>
            <div className="quote-sub">Who you are becoming</div>

            {quoteList.length > 1 && (
              <div className="quote-dots" role="tablist" aria-label="Your motivations">
                {quoteList.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={quoteIndex % quoteList.length === idx}
                    aria-label={item}
                    className={`quote-dot-btn${quoteIndex % quoteList.length === idx ? ' active' : ''}`}
                    onClick={() => setQuoteIndex(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        );

      case 'mood':
        return (
          <div className="mood-card">
            <div className="card-head-row">
              <span className="card-head-title">How are you feeling today?</span>
              <span className="card-head-meta">Private</span>
            </div>

            <div className="mood-grid">
              {MOODS.map((m) => {
                const selected = stats.todayMood === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    className="mood-btn"
                    aria-pressed={selected}
                    onClick={() => onSelectMood(m.value)}
                  >
                    <span className="mood-emoji" aria-hidden="true">
                      {m.emoji}
                    </span>
                    <span>{m.value}</span>
                  </button>
                );
              })}
            </div>

            {(stats.todayMood === 'Tense' || stats.todayMood === 'Low') && (
              <p className="mood-note">
                Tough feelings pass faster when you don&apos;t face them alone. Tap{' '}
                <strong>Feeling an urge?</strong> anytime for a 60-second reset.
              </p>
            )}
          </div>
        );

      case 'guardrail':
        return (
          <div className="guardrail-card">
            <span className="guardrail-icon" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <div>
              <div className="guardrail-title">
                Guardrail for {guardrail.contextLabel}
              </div>
              <div className="guardrail-text">{guardrail.tip}</div>
            </div>
          </div>
        );

      case 'insights':
        return (
          <div className="home-shortcut-card">
            <div className="card-head-row">
              <span className="card-head-title">Weekly Insights</span>
              <span className="workout-progress-badge">
                {insights.last7SuccessPct}% clean (7d)
              </span>
            </div>

            <div className="insights-mini-row">
              <div className="insights-stat">
                <strong>{insights.last7Clean}</strong>
                <span>Clean (7d)</span>
              </div>
              <div className="insights-stat">
                <strong>{insights.last7Slip}</strong>
                <span>Slipped (7d)</span>
              </div>
              <div className="insights-stat">
                <strong>{insights.dominantMood ?? '—'}</strong>
                <span>Top Mood</span>
              </div>
            </div>

            <p className="insights-takeaway">{insights.takeaway}</p>
          </div>
        );

      case 'workout':
        return (
          <div className="home-shortcut-card">
            <div className="card-head-row">
              <div>
                <div className="card-head-title">Fitness &amp; Calories</div>
                <div className="home-shortcut-sub">
                  {fitnessTargets
                    ? `${todayCalories.toLocaleString()} / ${fitnessTargets.targetCalories.toLocaleString()} kcal · ${todayProtein} / ${fitnessTargets.proteinGrams}g protein`
                    : 'Set up your calorie, protein & meal plan'}
                </div>
              </div>
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => onOpenTab('workout')}
              >
                {fitnessTargets ? 'Open Fitness' : 'Set Up'} &rarr;
              </button>
            </div>
            <div className="home-shortcut-chips">
              {fitnessTargets ? (
                <>
                  <button
                    type="button"
                    className="home-shortcut-chip"
                    onClick={() => onOpenTab('workout')}
                  >
                    {fitnessGoalLabel}
                  </button>
                  <button
                    type="button"
                    className="home-shortcut-chip"
                    onClick={() => onOpenTab('workout')}
                  >
                    Maintenance {fitnessTargets.maintenanceCalories.toLocaleString()} kcal
                  </button>
                  <button
                    type="button"
                    className="home-shortcut-chip"
                    onClick={() => onOpenTab('workout')}
                  >
                    + Log Meal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="home-shortcut-chip"
                  onClick={() => onOpenTab('workout')}
                >
                  Calculate Calories &amp; Protein &rarr;
                </button>
              )}
            </div>
          </div>
        );

      case 'notes':
        return (
          <div className="home-shortcut-card">
            <div className="card-head-row">
              <div>
                <div className="card-head-title">Latest Notes</div>
                <div className="home-shortcut-sub">
                  {recentNotes.length > 0
                    ? `${(data.notes ?? []).length} saved private ${(data.notes ?? []).length === 1 ? 'note' : 'notes'}`
                    : 'No private notes yet'}
                </div>
              </div>
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => onOpenTab('notes')}
              >
                Open Notes &rarr;
              </button>
            </div>
            {recentNotes.length > 0 && (
              <div className="home-notes-preview">
                {recentNotes.map((n) => (
                  <div key={n.id} className="home-note-snippet">
                    <div className="home-note-snippet-title">{n.title}</div>
                    {n.body && (
                      <div className="home-note-snippet-body">{n.body}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <section className="screen dash-screen tab-screen" aria-label="Daily Mission Dashboard">
      {/* Top Header */}
      <header className="dash-header">
        <div className="dash-brand">
          <span className="dash-badge">
            Day {dayNumber} &bull; {stats.currentStreak}d streak
          </span>
        </div>

        <div className="dash-header-actions">
          <button
            type="button"
            className="urge-header-pill"
            onClick={() => setUrgeOpen(true)}
            aria-label="Feeling an urge? Open 60-second rescue"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" />
              <path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
            </svg>
            <span>Feeling an urge?</span>
          </button>
        </div>
      </header>

      <div className="dash-custom-layout">
        {/* 1. PINNED HERO MISSION CARD (ALWAYS FIRST & FIXED) */}
        <div className="dash-pinned-col">
          <div className="dash-counter-card">
            <div className="dash-hero-top">
              <div className="day-ring-wrap">
                <svg className="day-ring-svg" viewBox="0 0 96 96" aria-hidden="true">
                  <circle className="day-ring-track" cx="48" cy="48" r={ringRadius} />
                  <circle
                    className="day-ring-progress"
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <div className="day-ring-center">
                  <div className="day-ring-kicker">DAY</div>
                  <div className="day-ring-num">{dayNumber}</div>
                  <div className="day-ring-of">of 90</div>
                </div>
              </div>

              <div className="dash-hero-info">
                <div className="dash-hero-eyebrow-row">
                  <div className="dash-counter-eyebrow">Remaining mission</div>
                  <button
                    type="button"
                    className={`hero-reset-pill${resetInfoOpen ? ' open' : ''}`}
                    aria-expanded={resetInfoOpen}
                    aria-label="Daily reset countdown details"
                    onClick={() => setResetInfoOpen((v) => !v)}
                  >
                    <span className="hero-reset-dot" aria-hidden="true" />
                    <span>{clock.countdownLabel}</span>
                  </button>
                </div>
                <div className="dash-counter-num">
                  {stats.remaining.toLocaleString()}
                </div>
                <div className="dash-counter-sub">
                  left of {mission.initialTarget.toLocaleString()} &middot;{' '}
                  {totalCleared.toLocaleString()} cleared
                </div>
                <div className="dash-overall-bar" aria-hidden="true">
                  <div
                    className="dash-overall-bar-fill"
                    style={{ width: `${Math.max(3, overallClearedPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {resetInfoOpen && (
              <div className="hero-reset-note" role="status">
                <span>Daily reset at 12:00 AM &middot; saves automatically</span>
                <strong>{clock.countdownLabel} left</strong>
              </div>
            )}

            <div className="dash-mini-metrics">
              <div className="dash-metric-pill">
                <div className="dash-mini-metric-val">{stats.cleanCount}</div>
                <div className="dash-mini-metric-lbl">Clean days</div>
              </div>
              <div className="dash-metric-pill">
                <div className="dash-mini-metric-val">{stats.bestStreak}d</div>
                <div className="dash-mini-metric-lbl">Best streak</div>
              </div>
              <div className="dash-metric-pill">
                <div className="dash-mini-metric-val">{stats.reclaimedHours}h</div>
                <div className="dash-mini-metric-lbl">Won back</div>
              </div>
            </div>

            <div className="weekly-gift-box">
              <div className="weekly-gift-head">
                <span className="weekly-gift-title">
                  {stats.masteryCleared
                    ? '90-Day Mastery Complete!'
                    : `Weekly gift (−${stats.weeklyGiftAmount.toLocaleString()})`}
                </span>
                <span className="weekly-gift-count">
                  {stats.masteryCleared
                    ? 'Balance cleared'
                    : `${stats.weeklyGiftProgress}/7 days`}
                </span>
              </div>

              {!stats.masteryCleared && (
                <div className="weekly-gift-bars" aria-hidden="true">
                  {Array.from({ length: 7 }, (_, i) => (
                    <span
                      key={i}
                      className={`weekly-gift-seg${i < stats.weeklyGiftProgress ? ' filled' : ''}`}
                    />
                  ))}
                </div>
              )}

              {stats.weeklyGiftsEarned > 0 && (
                <div className="weekly-gift-earned">
                  {stats.weeklyGiftsEarned} weekly{' '}
                  {stats.weeklyGiftsEarned === 1 ? 'gift' : 'gifts'} earned (&minus;
                  {stats.weeklyBonusCleared.toLocaleString()} kept permanently)
                </div>
              )}
            </div>

            <div className="hero-checkin-box">
              {!stats.todayStatus ? (
                <div className="hero-checkin-actions">
                  <button
                    type="button"
                    className="hero-complete-btn"
                    onClick={handleCompleteToday}
                  >
                    &#10003; Complete Today (&minus;1)
                  </button>
                  <button
                    type="button"
                    className="hero-slip-btn"
                    onClick={() => {
                      onLogToday('slip');
                      setSlipModalOpen(true);
                    }}
                  >
                    I slipped today
                  </button>
                </div>
              ) : (
                <div className="hero-checkin-status-row" role="status">
                  <div className="hero-checkin-status-text">
                    {stats.todayStatus === 'clean' ? (
                      stats.masteryCleared ? (
                        <>
                          <strong>90-Day Mastery Complete!</strong> Balance is now{' '}
                          <strong>0</strong>.
                        </>
                      ) : stats.justUnlockedWeeklyGift ? (
                        <>
                          <strong>7-Day Gift Unlocked!</strong> (&minus;1) +{' '}
                          &minus;{stats.weeklyGiftAmount.toLocaleString()} gift. Left:{' '}
                          <strong>{stats.remaining.toLocaleString()}</strong>.
                        </>
                      ) : (
                        <>
                          <strong>Today logged clean (&minus;1)!</strong> Left:{' '}
                          <strong>{stats.remaining.toLocaleString()}</strong>.
                        </>
                      )
                    ) : (
                      <>
                        Paused at <strong>{stats.remaining.toLocaleString()}</strong> — clean
                        days saved.
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="hero-undo-btn"
                    onClick={onUndoToday}
                  >
                    Undo today
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. CUSTOMIZABLE & DRAGGABLE HOME WIDGETS */}
        <div className="dash-widgets-col">
          <div className="dash-customize-bar">
            <span className="dash-customize-hint">
              {isCustomizing
                ? 'Drag cards or tap arrows to reorder'
                : 'Your Home cards'}
            </span>
            <div className="dash-customize-actions">
              {isCustomizing && (
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={() => updateWidgetOrder(DEFAULT_HOME_WIDGETS)}
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                className={`dash-customize-btn${isCustomizing ? ' active' : ''}`}
                onClick={() => setIsCustomizing((c) => !c)}
              >
                {isCustomizing ? 'Done' : 'Customize'}
              </button>
            </div>
          </div>

          <div className="dash-widgets-stack">
            {activeWidgets.map((widgetId, idx) => {
              const meta = HOME_WIDGET_META.find((m) => m.id === widgetId);
              const isDragging = draggedWidget === widgetId;
              const isDragOver = dragOverWidget === widgetId;

              return (
                <div
                  key={widgetId}
                  draggable={isCustomizing}
                  onDragStart={() => setDraggedWidget(widgetId)}
                  onDragOver={(e) => {
                    if (!isCustomizing) return;
                    e.preventDefault();
                    if (dragOverWidget !== widgetId) {
                      setDragOverWidget(widgetId);
                    }
                  }}
                  onDrop={(e) => {
                    if (!isCustomizing || !draggedWidget) return;
                    e.preventDefault();
                    reorderByDrop(draggedWidget, widgetId);
                    setDraggedWidget(null);
                    setDragOverWidget(null);
                  }}
                  onDragEnd={() => {
                    setDraggedWidget(null);
                    setDragOverWidget(null);
                  }}
                  className={`dash-widget-frame${isCustomizing ? ' is-editing' : ''}${isDragging ? ' is-dragging' : ''}${isDragOver ? ' is-drag-over' : ''}`}
                >
                  {isCustomizing && (
                    <div className="dash-widget-controls">
                      <span className="dash-widget-drag-label">
                        <span aria-hidden="true">&#8942;&#8942;</span>{' '}
                        {meta?.label ?? widgetId}
                      </span>
                      <div className="dash-widget-btns">
                        <button
                          type="button"
                          className="widget-ctrl-btn"
                          disabled={idx === 0}
                          onClick={() => moveWidget(idx, -1)}
                          aria-label={`Move ${meta?.label ?? widgetId} up`}
                        >
                          &uarr;
                        </button>
                        <button
                          type="button"
                          className="widget-ctrl-btn"
                          disabled={idx === activeWidgets.length - 1}
                          onClick={() => moveWidget(idx, 1)}
                          aria-label={`Move ${meta?.label ?? widgetId} down`}
                        >
                          &darr;
                        </button>
                        <button
                          type="button"
                          className="widget-ctrl-btn hide"
                          disabled={activeWidgets.length <= 1}
                          onClick={() => removeWidget(widgetId)}
                          aria-label={`Hide ${meta?.label ?? widgetId}`}
                        >
                          Hide
                        </button>
                      </div>
                    </div>
                  )}

                  {renderWidget(widgetId)}
                </div>
              );
            })}
          </div>

          {isCustomizing && hiddenWidgets.length > 0 && (
            <div className="dash-add-widgets-card">
              <div className="section-mini-title" style={{ marginBottom: '6px' }}>
                Add to Home
              </div>
              <div className="dash-add-widgets-grid">
                {hiddenWidgets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className="dash-add-widget-btn"
                    onClick={() => addWidget(w.id)}
                  >
                    <span>+ {w.label}</span>
                    <span className="dash-add-widget-desc">{w.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {urgeOpen && (
        <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
      )}

      {calendarOpen && (
        <Calendar90Modal
          startKey={stats.startKey}
          todayKey={stats.todayKey}
          entryMap={stats.entryMap}
          skippedDates={mission.skippedDates}
          onLogDate={onLogDate}
          onSkipDate={onSkipDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}

      {celebration && (
        <MilestoneCelebrationModal
          kind={celebration.kind}
          streakDays={celebration.streakDays}
          giftAmount={celebration.giftAmount}
          remainingAfter={celebration.remainingAfter}
          onClose={() => setCelebration(null)}
        />
      )}

      {slipModalOpen && (
        <SlipSupportModal
          data={data}
          cleanCount={stats.cleanCount}
          bestStreak={stats.bestStreak}
          remaining={stats.remaining}
          weeklyGiftsEarned={stats.weeklyGiftsEarned}
          weeklyBonusCleared={stats.weeklyBonusCleared}
          onClose={() => setSlipModalOpen(false)}
        />
      )}
    </section>
  );
}
