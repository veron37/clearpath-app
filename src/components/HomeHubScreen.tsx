import { useEffect, useState } from 'react';
import {
  FITNESS_GOAL_OPTIONS,
  calculateNutritionTargets,
} from '../data/fitness';
import type {
  ChecklistItem,
  HomeWidgetId,
  MissionState,
  MoodOption,
  NoteItem,
  OnboardingData,
  UrgeResistedEntry,
} from '../types/onboarding';
import {
  addDaysToKey,
  computeMissionStats,
  getMidnightClock,
  getPrimaryGuardrail,
  getTodayKey,
  parseDateKey,
} from '../utils/mission';
import { UrgeHelpModal } from './UrgeHelpModal';

interface HomeHubScreenProps {
  data: OnboardingData;
  mission: MissionState;
  onSelectMood: (mood: MoodOption) => void;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
  onOpenTab: (tab: 'workout' | 'progress' | 'notes') => void;
}

const MOODS: { value: MoodOption; emoji: string }[] = [
  { value: 'Calm', emoji: '😌' },
  { value: 'Okay', emoji: '🙂' },
  { value: 'Tense', emoji: '😟' },
  { value: 'Low', emoji: '😔' },
];

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: 'chk-move', label: 'Move or work out 20+ min' },
  { id: 'chk-phone', label: 'Keep phone out of bed tonight' },
  { id: 'chk-reflect', label: 'Evening check-in before sleep' },
];

const URGE_TRIGGERS = ['Night', 'Stress', 'Boredom', 'Phone', 'Lonely'];

const DEFAULT_HOME_CARDS: HomeWidgetId[] = [
  'urges',
  'checklist',
  'mood',
  'guardrail',
  'notes',
];

const HOME_CARD_META: {
  id: HomeWidgetId;
  label: string;
  desc: string;
}[] = [
  { id: 'urges', label: 'Urges Resisted', desc: '1-tap urge counter & triggers' },
  { id: 'checklist', label: 'Daily Checklist', desc: 'Interactive daily habit tracker' },
  { id: 'mood', label: 'Mood check-in', desc: 'Daily private feeling tracker' },
  { id: 'guardrail', label: 'Daily Guardrail', desc: 'Action tip for your peak hour' },
  { id: 'notes', label: 'Private Notes', desc: 'Quick notes & recent reflections' },
];

interface ScoreBreakdownPart {
  label: string;
  earned: number;
  max: number;
  done: boolean;
}

function computeDailyScore(params: {
  dayStatus: 'clean' | 'slip' | undefined;
  checklistDone: number;
  checklistTotal: number;
  hasFitness: boolean;
  dayCalories: number;
  targetCalories: number;
  dayProtein: number;
  targetProtein: number;
  dayWaterMl: number;
  targetWaterMl: number;
}): {
  scorePct: number;
  parts: ScoreBreakdownPart[];
} {
  const {
    dayStatus,
    checklistDone,
    checklistTotal,
    hasFitness,
    dayCalories,
    targetCalories,
    dayProtein,
    targetProtein,
    dayWaterMl,
    targetWaterMl,
  } = params;

  const hasChecklist = checklistTotal > 0;
  const pillars: { label: string; weight: number; ratio: number }[] = [];

  if (hasFitness) {
    pillars.push({
      label: 'Clean day',
      weight: 30,
      ratio: dayStatus === 'clean' ? 1 : 0,
    });
    if (hasChecklist) {
      pillars.push({
        label: `Checklist (${checklistDone}/${checklistTotal})`,
        weight: 25,
        ratio: checklistDone / checklistTotal,
      });
    }
    let calRatio = 0;
    if (dayCalories > 0 && targetCalories > 0) {
      const low = targetCalories * 0.85;
      const high = targetCalories * 1.1;
      if (dayCalories >= low && dayCalories <= high) {
        calRatio = 1;
      } else if (dayCalories < low) {
        calRatio = dayCalories / low;
      } else {
        calRatio = Math.max(
          0.4,
          1 - (dayCalories - high) / Math.max(1, targetCalories * 0.5)
        );
      }
    }
    pillars.push({ label: 'Calories', weight: 15, ratio: calRatio });
    pillars.push({
      label: 'Protein',
      weight: 15,
      ratio: targetProtein > 0 ? Math.min(1, dayProtein / targetProtein) : 0,
    });
    pillars.push({
      label: 'Water',
      weight: 15,
      ratio: targetWaterMl > 0 ? Math.min(1, dayWaterMl / targetWaterMl) : 0,
    });
  } else {
    pillars.push({
      label: 'Clean day',
      weight: hasChecklist ? 55 : 100,
      ratio: dayStatus === 'clean' ? 1 : 0,
    });
    if (hasChecklist) {
      pillars.push({
        label: `Checklist (${checklistDone}/${checklistTotal})`,
        weight: 45,
        ratio: checklistDone / checklistTotal,
      });
    }
  }

  const totalWeight = pillars.reduce((sum, p) => sum + p.weight, 0) || 100;
  const parts: ScoreBreakdownPart[] = pillars.map((p) => {
    const normalizedMax = Math.round((p.weight / totalWeight) * 100);
    const earned = Math.round(p.ratio * normalizedMax);
    return {
      label: p.label,
      earned,
      max: normalizedMax,
      done: p.ratio >= 0.99,
    };
  });

  const scorePct = Math.min(
    100,
    parts.reduce((sum, item) => sum + item.earned, 0)
  );

  return { scorePct, parts };
}

function formatDateSwitcherLabel(dateKey: string, todayKey: string): string {
  const dateObj = parseDateKey(dateKey);
  const shortDate = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  if (dateKey === todayKey) return `Today · ${shortDate}`;
  const yesterdayKey = addDaysToKey(todayKey, -1);
  if (dateKey === yesterdayKey) return `Yesterday · ${shortDate}`;
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatShortNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function HomeHubScreen({
  data,
  mission,
  onSelectMood,
  onSaveProfile,
  onOpenTab,
}: HomeHubScreenProps) {
  const [clock, setClock] = useState(() => getMidnightClock());
  const todayKey = getTodayKey();
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [urgeOpen, setUrgeOpen] = useState(false);

  // Quick Note composer right on Home
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteBanner, setNoteBanner] = useState<string | null>(null);

  // Daily Checklist controls right on Home
  const [addingTask, setAddingTask] = useState(false);
  const [editingTasks, setEditingTasks] = useState(false);
  const [newTaskLabel, setNewTaskLabel] = useState('');

  // Urges Resisted controls
  const [selectedUrgeTrigger, setSelectedUrgeTrigger] = useState<string | null>(
    null
  );
  const [scoreDetailsOpen, setScoreDetailsOpen] = useState(false);

  // Customize Home cards (reorder / hide / show)
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<HomeWidgetId | null>(null);
  const [dragOverWidget, setDragOverWidget] = useState<HomeWidgetId | null>(null);

  useEffect(() => {
    const syncClock = () => setClock(getMidnightClock());
    const timer = window.setInterval(syncClock, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const stats = computeMissionStats(mission, clock.todayKey);
  const isViewingToday = selectedDateKey === todayKey;
  const selectedShortDate = parseDateKey(selectedDateKey).toLocaleDateString(
    'en-US',
    { month: 'short', day: 'numeric' }
  );
  const selectedDayStatus = stats.entryMap[selectedDateKey];
  const selectedMood = mission.moods?.[selectedDateKey];

  const dayNumber = Math.min(
    90,
    Math.max(1, stats.currentStreak + (stats.todayStatus === 'clean' ? 0 : 1))
  );
  const totalCleared = Math.max(0, mission.initialTarget - stats.remaining);
  const missionProgressPct =
    mission.initialTarget > 0
      ? Math.min(
          100,
          Math.max(
            totalCleared > 0 ? 2 : 0,
            Math.round((totalCleared / mission.initialTarget) * 100)
          )
        )
      : 0;

  const guardrail = getPrimaryGuardrail(data);

  const dayMeals = data.fitnessLogs?.[selectedDateKey] ?? [];
  const dayCalories = Math.round(
    dayMeals.reduce((sum, item) => sum + item.calories, 0)
  );
  const dayProtein =
    Math.round(dayMeals.reduce((sum, item) => sum + item.protein, 0) * 10) /
    10;
  const dayWaterMl = data.waterLogs?.[selectedDateKey] ?? 0;
  const dayHealth = data.healthLogs?.[selectedDateKey];
  const daySteps = dayHealth?.steps;
  const rawBurn = dayHealth?.activeCalories;
  const isEstBurn =
    rawBurn === undefined && daySteps !== undefined && daySteps > 0;
  const dayBurn =
    rawBurn !== undefined
      ? rawBurn
      : isEstBurn
        ? Math.round(daySteps * 0.04)
        : undefined;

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
  const calRemaining = fitnessTargets
    ? fitnessTargets.targetCalories - dayCalories
    : 0;
  const calPct = fitnessTargets
    ? Math.min(
        100,
        Math.round(
          (dayCalories / Math.max(1, fitnessTargets.targetCalories)) * 100
        )
      )
    : 0;
  const proPct = fitnessTargets
    ? Math.min(
        100,
        Math.round((dayProtein / Math.max(1, fitnessTargets.proteinGrams)) * 100)
      )
    : 0;
  const waterPct = fitnessTargets
    ? Math.min(
        100,
        Math.round((dayWaterMl / Math.max(1, fitnessTargets.waterGoalMl)) * 100)
      )
    : 0;
  const fitnessGoalLabel = data.fitness?.setupDone
    ? FITNESS_GOAL_OPTIONS.find((g) => g.value === data.fitness?.goal)
        ?.shortLabel ?? 'Plan'
    : null;

  const notes = data.notes ?? [];
  const recentNotes = notes.slice(0, 2);

  const checklistItems = data.dailyChecklist ?? DEFAULT_CHECKLIST;
  const dayCheckedIds = data.dailyChecklistLogs?.[selectedDateKey] ?? [];
  const checkedSet = new Set(dayCheckedIds);
  const completedChecklistCount = checklistItems.filter((item) =>
    checkedSet.has(item.id)
  ).length;
  const allChecklistDone =
    checklistItems.length > 0 &&
    completedChecklistCount === checklistItems.length;

  const handleToggleChecklistItem = async (itemId: string) => {
    const currentLogs = { ...(data.dailyChecklistLogs ?? {}) };
    const existing = currentLogs[selectedDateKey] ?? [];
    const nextDay = existing.includes(itemId)
      ? existing.filter((id) => id !== itemId)
      : [...existing, itemId];
    currentLogs[selectedDateKey] = nextDay;
    const trimmed = Object.fromEntries(
      Object.entries(currentLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    );
    await onSaveProfile({ dailyChecklistLogs: trimmed });
  };

  const handleAddChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTaskLabel.trim();
    if (!label || checklistItems.length >= 10) return;
    const created: ChecklistItem = {
      id: `chk-${Date.now()}`,
      label,
    };
    const nextItems = [...checklistItems, created];
    setNewTaskLabel('');
    setAddingTask(false);
    await onSaveProfile({ dailyChecklist: nextItems });
  };

  const handleRemoveChecklistItem = async (itemId: string) => {
    const nextItems = checklistItems.filter((item) => item.id !== itemId);
    await onSaveProfile({ dailyChecklist: nextItems });
  };

  const handleRestoreDefaultChecklist = async () => {
    setEditingTasks(false);
    await onSaveProfile({ dailyChecklist: DEFAULT_CHECKLIST });
  };

  const dayUrges = data.urgeLogs?.[selectedDateKey] ?? [];
  const dailyScoreSummary = computeDailyScore({
    dayStatus: selectedDayStatus,
    checklistDone: completedChecklistCount,
    checklistTotal: checklistItems.length,
    hasFitness: Boolean(fitnessTargets),
    dayCalories,
    targetCalories: fitnessTargets?.targetCalories ?? 0,
    dayProtein,
    targetProtein: fitnessTargets?.proteinGrams ?? 0,
    dayWaterMl,
    targetWaterMl: fitnessTargets?.waterGoalMl ?? 0,
  });
  const weekUrgesTotal = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToKey(todayKey, -i);
    return (data.urgeLogs?.[key] ?? []).length;
  }).reduce((sum, count) => sum + count, 0);

  const handleLogResistedUrge = async () => {
    const currentLogs = { ...(data.urgeLogs ?? {}) };
    const existing = currentLogs[selectedDateKey] ?? [];
    const entry: UrgeResistedEntry = {
      id: `urge-${Date.now()}`,
      ...(selectedUrgeTrigger ? { trigger: selectedUrgeTrigger } : {}),
      loggedAt: new Date().toISOString(),
    };
    currentLogs[selectedDateKey] = [entry, ...existing];
    const trimmed = Object.fromEntries(
      Object.entries(currentLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    );
    setSelectedUrgeTrigger(null);
    await onSaveProfile({ urgeLogs: trimmed });
  };

  const handleRemoveUrgeEntry = async (entryId: string) => {
    const currentLogs = { ...(data.urgeLogs ?? {}) };
    const nextDay = (currentLogs[selectedDateKey] ?? []).filter(
      (u) => u.id !== entryId
    );
    if (nextDay.length > 0) {
      currentLogs[selectedDateKey] = nextDay;
    } else {
      delete currentLogs[selectedDateKey];
    }
    await onSaveProfile({ urgeLogs: currentLogs });
  };

  const allowedHomeIds = new Set(HOME_CARD_META.map((m) => m.id));
  const savedHomeCards =
    data.homeWidgets?.filter((id) => allowedHomeIds.has(id)) ?? [];
  const activeCards =
    savedHomeCards.length > 0 ? savedHomeCards : DEFAULT_HOME_CARDS;
  const hiddenCards = HOME_CARD_META.filter(
    (c) => !activeCards.includes(c.id)
  );

  const updateCardOrder = (next: HomeWidgetId[]) => {
    void onSaveProfile({ homeWidgets: next });
  };

  const moveCard = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeCards.length) return;
    const copy = [...activeCards];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateCardOrder(copy);
  };

  const reorderByDrop = (fromId: HomeWidgetId, toId: HomeWidgetId) => {
    if (fromId === toId) return;
    const fromIdx = activeCards.indexOf(fromId);
    const toIdx = activeCards.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...activeCards];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    updateCardOrder(copy);
  };

  const removeCard = (id: HomeWidgetId) => {
    if (activeCards.length <= 1) return;
    updateCardOrder(activeCards.filter((w) => w !== id));
  };

  const addCard = (id: HomeWidgetId) => {
    if (activeCards.includes(id)) return;
    updateCardOrder([...activeCards, id]);
  };

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNote) return;
    const cleanBody = noteBody.trim();
    const cleanTitle = noteTitle.trim();
    if (!cleanBody && !cleanTitle) return;

    const now = new Date().toISOString();
    const created: NoteItem = {
      id: `note-${Date.now()}`,
      title: cleanTitle || 'Private note',
      body: cleanBody,
      tag: 'Reflection',
      createdAt: now,
      updatedAt: now,
    };
    setSavingNote(true);
    try {
      await onSaveProfile({ notes: [created, ...notes] });
      setNoteTitle('');
      setNoteBody('');
      setNoteComposerOpen(false);
      setNoteBanner('Note saved.');
    } finally {
      setSavingNote(false);
    }
  };

  const renderHomeCard = (cardId: HomeWidgetId) => {
    switch (cardId) {
      case 'urges':
        return (
          <div className="home-urge-card">
            <div className="card-head-row">
              <div className="home-checklist-title-wrap">
                <span className="card-head-title">
                  {isViewingToday
                    ? 'Urges Resisted'
                    : `Urges (${selectedShortDate})`}
                </span>
                <span
                  className={`home-checklist-count${dayUrges.length > 0 ? ' done' : ''}`}
                >
                  {dayUrges.length}
                </span>
              </div>
              <span className="home-urge-week-pill">
                7d total: <strong>{weekUrgesTotal}</strong>
              </span>
            </div>

            <div className="home-urge-main-row">
              <div className="home-urge-count-block">
                <strong className="home-urge-big-num">{dayUrges.length}</strong>
                <span className="home-urge-sub">
                  {dayUrges.length === 0
                    ? 'Beat an urge? Log the win.'
                    : dayUrges.length === 1
                      ? 'urge beaten'
                      : 'urges beaten'}
                </span>
              </div>
              <button
                type="button"
                className="home-urge-add-btn"
                onClick={() => void handleLogResistedUrge()}
              >
                + Resisted an urge
              </button>
            </div>

            <div className="home-urge-trigger-row" role="group" aria-label="Optional urge trigger">
              <span className="home-urge-trig-label">Trigger:</span>
              {URGE_TRIGGERS.map((tag) => {
                const active = selectedUrgeTrigger === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`home-urge-trig-chip${active ? ' active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedUrgeTrigger((prev) =>
                        prev === tag ? null : tag
                      )
                    }
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            {dayUrges.length > 0 && (
              <div className="home-urge-log-list">
                {dayUrges.slice(0, 6).map((u) => {
                  const timeLabel = new Date(u.loggedAt).toLocaleTimeString(
                    'en-US',
                    { hour: 'numeric', minute: '2-digit' }
                  );
                  return (
                    <span key={u.id} className="home-urge-win-pill">
                      <span>
                        ✓ {u.trigger ? `${u.trigger} · ` : ''}
                        {timeLabel}
                      </span>
                      <button
                        type="button"
                        className="home-urge-win-del"
                        aria-label="Remove entry"
                        onClick={() => void handleRemoveUrgeEntry(u.id)}
                      >
                        &times;
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'checklist':
        return (
          <div className="home-checklist-card">
            <div className="card-head-row">
              <div className="home-checklist-title-wrap">
                <span className="card-head-title">
                  {isViewingToday
                    ? 'Daily Checklist'
                    : `Checklist (${selectedShortDate})`}
                </span>
                {checklistItems.length > 0 && (
                  <span
                    className={`home-checklist-count${allChecklistDone ? ' done' : ''}`}
                  >
                    {completedChecklistCount}/{checklistItems.length}
                  </span>
                )}
              </div>
              <div className="home-notes-head-actions">
                <button
                  type="button"
                  className={`home-checklist-edit-btn${editingTasks ? ' active' : ''}`}
                  onClick={() => setEditingTasks((v) => !v)}
                >
                  {editingTasks ? 'Done' : 'Edit'}
                </button>
                {checklistItems.length < 10 && (
                  <button
                    type="button"
                    className="home-shortcut-chip"
                    onClick={() => setAddingTask((v) => !v)}
                  >
                    {addingTask ? 'Cancel' : '+ Add'}
                  </button>
                )}
              </div>
            </div>

            {addingTask && (
              <form
                className="home-checklist-add-form"
                onSubmit={(e) => void handleAddChecklistItem(e)}
              >
                <input
                  type="text"
                  className="note-input"
                  placeholder="e.g. Hit protein goal or 10 min walk"
                  maxLength={64}
                  value={newTaskLabel}
                  onChange={(e) => setNewTaskLabel(e.target.value)}
                  autoFocus
                />
                <button
                  type="submit"
                  className="home-checklist-save-btn"
                  disabled={!newTaskLabel.trim()}
                >
                  Add
                </button>
              </form>
            )}

            {checklistItems.length > 0 ? (
              <div className="home-checklist-list">
                {checklistItems.map((item) => {
                  const checked = checkedSet.has(item.id);
                  return (
                    <div key={item.id} className="home-checklist-row-wrap">
                      <button
                        type="button"
                        className={`home-checklist-row${checked ? ' checked' : ''}`}
                        aria-pressed={checked}
                        onClick={() => void handleToggleChecklistItem(item.id)}
                      >
                        <span
                          className={`home-check-box${checked ? ' checked' : ''}`}
                          aria-hidden="true"
                        >
                          {checked && (
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </span>
                        <span className="home-check-label">{item.label}</span>
                      </button>
                      {editingTasks && (
                        <button
                          type="button"
                          className="home-check-remove-btn"
                          aria-label={`Remove ${item.label}`}
                          onClick={() => void handleRemoveChecklistItem(item.id)}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="home-checklist-empty">
                <span>No habits in your list yet.</span>
                <button
                  type="button"
                  className="home-shortcut-chip"
                  onClick={() => void handleRestoreDefaultChecklist()}
                >
                  Restore defaults
                </button>
              </div>
            )}
          </div>
        );

      case 'mood':
        return (
          <div className="mood-card">
            <div className="card-head-row">
              <span className="card-head-title">
                {isViewingToday
                  ? 'How are you feeling today?'
                  : `Mood (${selectedShortDate})`}
              </span>
              <span className="card-head-meta">Private</span>
            </div>

            <div className="mood-grid">
              {MOODS.map((m) => {
                const selected = selectedMood === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    className="mood-btn"
                    aria-pressed={selected}
                    disabled={!isViewingToday}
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

      case 'notes':
        return (
          <div className="home-notes-card">
            <div className="card-head-row">
              <div>
                <span className="card-head-title">Private Notes</span>
                <span className="home-card-subdot">
                  {' '}
                  &middot; {notes.length} saved
                </span>
              </div>
              <div className="home-notes-head-actions">
                <button
                  type="button"
                  className="home-shortcut-chip"
                  onClick={() => {
                    setNoteComposerOpen((v) => !v);
                    setNoteBanner(null);
                  }}
                >
                  {noteComposerOpen ? 'Cancel' : '+ New Note'}
                </button>
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={() => onOpenTab('notes')}
                >
                  All &amp; Dates &rsaquo;
                </button>
              </div>
            </div>

            {noteBanner && (
              <div className="auth-info" role="status">
                {noteBanner}
              </div>
            )}

            {noteComposerOpen && (
              <form className="home-note-form" onSubmit={handleSaveQuickNote}>
                <input
                  type="text"
                  className="note-input"
                  placeholder="Title (optional)"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <textarea
                  className="note-textarea"
                  rows={3}
                  placeholder="Write a quick note, trigger, or win today..."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  required={!noteTitle.trim()}
                />
                <button
                  type="submit"
                  className="cta"
                  style={{ minHeight: '44px' }}
                  disabled={savingNote}
                >
                  {savingNote ? 'Saving...' : 'Save Note'}
                </button>
              </form>
            )}

            {recentNotes.length > 0 ? (
              <div className="home-notes-preview">
                {recentNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="home-note-snippet-btn"
                    onClick={() => onOpenTab('notes')}
                  >
                    <div className="home-note-snippet-top">
                      <span className="home-note-snippet-title">{n.title}</span>
                      <span className="home-note-snippet-date">
                        {formatShortNoteDate(n.updatedAt || n.createdAt)}
                      </span>
                    </div>
                    {n.body && (
                      <div className="home-note-snippet-body">{n.body}</div>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              !noteComposerOpen && (
                <div className="home-shortcut-sub">
                  Capture triggers or thoughts anytime — tap <b>+ New Note</b>.
                </div>
              )
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <section className="screen dash-screen tab-screen" aria-label="Home Today Overview">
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
            aria-label="Feeling an urge? Open rescue tools"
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

      {/* Date Switcher Bar */}
      <div className="fitness-date-bar">
        <button
          type="button"
          className="fitness-date-nav-btn"
          aria-label="Previous day"
          onClick={() =>
            setSelectedDateKey((prev) => addDaysToKey(prev, -1))
          }
        >
          &lsaquo;
        </button>

        <button
          type="button"
          className="fitness-date-pill"
          onClick={() => setSelectedDateKey(todayKey)}
          title="Jump to today"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span>{formatDateSwitcherLabel(selectedDateKey, todayKey)}</span>
        </button>

        <button
          type="button"
          className="fitness-date-nav-btn"
          aria-label="Next day"
          disabled={isViewingToday}
          onClick={() =>
            setSelectedDateKey((prev) => {
              const next = addDaysToKey(prev, 1);
              return next > todayKey ? todayKey : next;
            })
          }
        >
          &rsaquo;
        </button>

        {!isViewingToday && (
          <button
            type="button"
            className="fitness-today-btn"
            onClick={() => setSelectedDateKey(todayKey)}
          >
            Today
          </button>
        )}
      </div>

      <div className="home-hub-stack">
        {/* 1. UNIFIED MASTER EMERALD CARD (Mission Header + Clean Fitness List) */}
        <div className="dash-counter-card home-master-mission">
          <div className="home-mission-top-head">
            <div className="home-mission-head-left">
              <button
                type="button"
                className="home-mission-day-pill clickable"
                onClick={() => onOpenTab('progress')}
              >
                DAY {dayNumber}
              </button>
              <button
                type="button"
                className={`home-score-pill${dailyScoreSummary.scorePct >= 80 ? ' high' : ''}${scoreDetailsOpen ? ' open' : ''}`}
                aria-expanded={scoreDetailsOpen}
                onClick={() => setScoreDetailsOpen((v) => !v)}
              >
                <span>
                  {dailyScoreSummary.scorePct}%{' '}
                  {isViewingToday ? 'today' : selectedShortDate}
                </span>
                <span className="home-score-caret" aria-hidden="true">
                  {scoreDetailsOpen ? '▴' : '▾'}
                </span>
              </button>
            </div>
            <span className="home-mission-clock">
              <span className="hero-reset-dot" aria-hidden="true" />
              {clock.countdownLabel}
            </span>
          </div>

          {scoreDetailsOpen && (
            <div className="home-score-drawer">
              {dailyScoreSummary.parts.map((part) => (
                <span
                  key={part.label}
                  className={`home-score-chip${part.done ? ' done' : ''}`}
                >
                  {part.done ? '✓ ' : ''}
                  {part.label} {part.earned}/{part.max}%
                </span>
              ))}
            </div>
          )}

          <button
            type="button"
            className="home-mission-top-btn"
            onClick={() => onOpenTab('progress')}
          >
            <span className="home-mission-eyebrow">Remaining mission</span>

            <div className="home-mission-hero-row">
              <div className="home-mission-num-group">
                <strong className="home-mission-num">
                  {stats.remaining.toLocaleString()}
                </strong>
                <span className="home-mission-total">
                  / {mission.initialTarget.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="home-mission-track" aria-hidden="true">
              <div
                className="home-mission-fill"
                style={{ width: `${missionProgressPct}%` }}
              />
            </div>

            <div className="home-mission-sub-row">
              <span className="home-mission-cleared">
                {totalCleared.toLocaleString()} cleared
              </span>
              {selectedDayStatus ? (
                <span className={`home-day-badge ${selectedDayStatus}`}>
                  {selectedDayStatus === 'clean' ? '✓ Clean' : 'Slip'}
                </span>
              ) : (
                <span className="home-mission-sub-meta">
                  {stats.currentStreak}d streak
                </span>
              )}
            </div>
          </button>

          {/* Fitness & Health Section (Icon rows + bars, zero boxy squares) */}
          <div className="home-fitness-inner">
            <button
              type="button"
              className="home-fitness-head-btn"
              onClick={() => onOpenTab('workout')}
            >
              <span className="home-fitness-title">
                {isViewingToday
                  ? "Today's Fitness"
                  : `Fitness (${selectedShortDate})`}
              </span>
              {fitnessGoalLabel && (
                <span className="home-fitness-goal">
                  {' '}
                  &middot; {fitnessGoalLabel}
                </span>
              )}
            </button>

            {fitnessTargets ? (
              <div className="home-fit-rows">
                {/* Calories */}
                <button
                  type="button"
                  className="home-fit-bar-row"
                  onClick={() => onOpenTab('workout')}
                >
                  <div className="home-fit-row-head">
                    <span className="home-fit-label">
                      <svg
                        className="home-fit-icon cal"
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
                        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                        <path d="M7 2v20" />
                        <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3v7" />
                      </svg>
                      <span>Calories</span>
                    </span>
                    <span className="home-fit-val">
                      <strong>
                        {Math.abs(calRemaining).toLocaleString()}
                      </strong>{' '}
                      {calRemaining >= 0 ? 'kcal left' : 'kcal over'} &middot;{' '}
                      {dayCalories.toLocaleString()} /{' '}
                      {fitnessTargets.targetCalories.toLocaleString()}
                    </span>
                  </div>
                  <div className="home-fit-track">
                    <div
                      className={`home-fit-fill cal${dayCalories > fitnessTargets.targetCalories ? ' over' : ''}`}
                      style={{ width: `${calPct}%` }}
                    />
                  </div>
                </button>

                {/* Protein */}
                <button
                  type="button"
                  className="home-fit-bar-row"
                  onClick={() => onOpenTab('workout')}
                >
                  <div className="home-fit-row-head">
                    <span className="home-fit-label">
                      <svg
                        className="home-fit-icon pro"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      <span>Protein</span>
                    </span>
                    <span className="home-fit-val">
                      <strong>{dayProtein}g</strong> /{' '}
                      {fitnessTargets.proteinGrams}g
                    </span>
                  </div>
                  <div className="home-fit-track">
                    <div
                      className="home-fit-fill pro"
                      style={{ width: `${proPct}%` }}
                    />
                  </div>
                </button>

                {/* Water */}
                <button
                  type="button"
                  className="home-fit-bar-row"
                  onClick={() => onOpenTab('workout')}
                >
                  <div className="home-fit-row-head">
                    <span className="home-fit-label">
                      <svg
                        className="home-fit-icon water"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                      <span>Water</span>
                    </span>
                    <span className="home-fit-val">
                      <strong>{dayWaterMl.toLocaleString()}</strong> /{' '}
                      {fitnessTargets.waterGoalMl.toLocaleString()} ml
                    </span>
                  </div>
                  <div className="home-fit-track">
                    <div
                      className="home-fit-fill water"
                      style={{ width: `${waterPct}%` }}
                    />
                  </div>
                </button>

                {/* Steps & Calories Burned compact split */}
                <div className="home-fit-bottom-split">
                  <button
                    type="button"
                    className="home-fit-stat-inline split-btn"
                    onClick={() => onOpenTab('workout')}
                  >
                    <svg
                      className="home-fit-icon steps"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <ellipse
                        cx="8.5"
                        cy="9"
                        rx="2.6"
                        ry="4.2"
                        transform="rotate(-12 8.5 9)"
                      />
                      <ellipse
                        cx="15.5"
                        cy="14.5"
                        rx="2.6"
                        ry="4.2"
                        transform="rotate(-12 15.5 14.5)"
                      />
                    </svg>
                    <div className="home-fit-stat-text">
                      <span className="home-fit-stat-k">Steps</span>
                      <strong>
                        {daySteps !== undefined
                          ? daySteps.toLocaleString()
                          : '—'}
                      </strong>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="home-fit-stat-inline clickable"
                    onClick={() => onOpenTab('workout')}
                  >
                    <svg
                      className="home-fit-icon burn"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
                    </svg>
                    <div className="home-fit-stat-text">
                      <span className="home-fit-stat-k">
                        {isEstBurn ? 'Cal Burned (est.)' : 'Cal Burned'}
                      </span>
                      <strong>
                        {dayBurn !== undefined
                          ? `${isEstBurn ? '~' : ''}${dayBurn.toLocaleString()} kcal`
                          : '— kcal'}
                      </strong>
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="home-frosted-setup-btn"
                onClick={() => onOpenTab('workout')}
              >
                Calculate Calories, Protein &amp; Apple Health &rarr;
              </button>
            )}
          </div>
        </div>

        {/* 2. CUSTOMIZABLE HOME CARDS */}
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
                onClick={() => updateCardOrder(DEFAULT_HOME_CARDS)}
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
          {activeCards.map((cardId, idx) => {
            const meta = HOME_CARD_META.find((m) => m.id === cardId);
            const isDragging = draggedWidget === cardId;
            const isDragOver = dragOverWidget === cardId;

            return (
              <div
                key={cardId}
                draggable={isCustomizing}
                onDragStart={() => setDraggedWidget(cardId)}
                onDragOver={(e) => {
                  if (!isCustomizing) return;
                  e.preventDefault();
                  if (dragOverWidget !== cardId) {
                    setDragOverWidget(cardId);
                  }
                }}
                onDrop={(e) => {
                  if (!isCustomizing || !draggedWidget) return;
                  e.preventDefault();
                  reorderByDrop(draggedWidget, cardId);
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
                      {meta?.label ?? cardId}
                    </span>
                    <div className="dash-widget-btns">
                      <button
                        type="button"
                        className="widget-ctrl-btn"
                        disabled={idx === 0}
                        onClick={() => moveCard(idx, -1)}
                        aria-label={`Move ${meta?.label ?? cardId} up`}
                      >
                        &uarr;
                      </button>
                      <button
                        type="button"
                        className="widget-ctrl-btn"
                        disabled={idx === activeCards.length - 1}
                        onClick={() => moveCard(idx, 1)}
                        aria-label={`Move ${meta?.label ?? cardId} down`}
                      >
                        &darr;
                      </button>
                      <button
                        type="button"
                        className="widget-ctrl-btn hide"
                        disabled={activeCards.length <= 1}
                        onClick={() => removeCard(cardId)}
                        aria-label={`Hide ${meta?.label ?? cardId}`}
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                )}

                {renderHomeCard(cardId)}
              </div>
            );
          })}
        </div>

        {isCustomizing && hiddenCards.length > 0 && (
          <div className="dash-add-widgets-card">
            <div className="section-mini-title" style={{ marginBottom: '6px' }}>
              Add to Home
            </div>
            <div className="dash-add-widgets-grid">
              {hiddenCards.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="dash-add-widget-btn"
                  onClick={() => addCard(w.id)}
                >
                  <span>+ {w.label}</span>
                  <span className="dash-add-widget-desc">{w.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {urgeOpen && (
        <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
      )}
    </section>
  );
}
