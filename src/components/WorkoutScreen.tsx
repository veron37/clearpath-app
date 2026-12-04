import { useEffect, useState } from 'react';
import {
  WORKOUT_PROGRAMS,
  type PrepStep,
  type WorkoutProgram,
} from '../data/workouts';
import type { OnboardingData } from '../types/onboarding';
import { getTodayKey } from '../utils/mission';
import { isSoundMuted, playTimerCue, setSoundMuted } from '../utils/sound';
import { UrgeHelpModal } from './UrgeHelpModal';

interface WorkoutScreenProps {
  data: OnboardingData;
}

type FilterTab =
  | 'All'
  | 'Gym'
  | 'Home'
  | 'Strength'
  | 'Cardio'
  | 'Core'
  | 'Mobility'
  | 'Beginner';

type WorkoutStage = 'overview' | 'player' | 'complete';

const FILTER_TABS: FilterTab[] = [
  'All',
  'Gym',
  'Home',
  'Strength',
  'Cardio',
  'Core',
  'Mobility',
  'Beginner',
];

function loadWorkoutChecks(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(
      `clearpath_workout_checks_${getTodayKey()}`
    );
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveWorkoutChecks(next: Record<string, boolean>) {
  try {
    window.localStorage.setItem(
      `clearpath_workout_checks_${getTodayKey()}`,
      JSON.stringify(next)
    );
  } catch {
    // Ignore storage restriction
  }
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function ProgramEquipmentIcon({ kind }: { kind: WorkoutProgram['iconKind'] }) {
  switch (kind) {
    case 'barbell':
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <path
            d="M8 14v12M13 10v20M18 16v8M46 16v8M51 10v20M56 14v12M13 20h38"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'dumbbell':
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <path
            d="M14 13v14M19 10v20M45 10v20M50 13v14M19 20h26"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'kettlebell':
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <path
            d="M25 14v-2a7 7 0 0 1 14 0v2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <rect
            x="20"
            y="14"
            width="24"
            height="19"
            rx="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
          />
        </svg>
      );
    case 'cardio':
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <path
            d="M6 21h12l5-11 7 20 6-13 4 4h18"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'stretch':
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <path
            d="M10 26c8-11 18-14 26-7s12 4 18-5M14 31h36"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'core':
    default:
      return (
        <svg viewBox="0 0 64 40" className="program-banner-svg" aria-hidden="true">
          <rect
            x="10"
            y="12"
            width="44"
            height="16"
            rx="8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
          />
          <path
            d="M24 12v16M32 12v16M40 12v16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          />
        </svg>
      );
  }
}

function PrepStepIcon({ kind }: { kind: PrepStep['icon'] }) {
  if (kind === 'warmup') {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (kind === 'gear') {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
      </svg>
    );
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function WorkoutScreen({ data }: WorkoutScreenProps) {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [stage, setStage] = useState<WorkoutStage>('overview');
  const [showExerciseList, setShowExerciseList] = useState(false);

  // Live guided timer player state
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [phase, setPhase] = useState<'work' | 'rest'>('work');
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [phaseTotalSeconds, setPhaseTotalSeconds] = useState(45);
  const [isPaused, setIsPaused] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());

  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>(() =>
    loadWorkoutChecks()
  );
  const [urgeOpen, setUrgeOpen] = useState(false);

  const toggleMute = () => {
    const next = !soundMuted;
    setSoundMutedState(next);
    setSoundMuted(next);
  };

  const selectedProgram =
    WORKOUT_PROGRAMS.find((p) => p.id === selectedProgramId) ?? null;

  const markExerciseDone = (programId: string, exerciseName: string, value = true) => {
    const key = `${programId}:${exerciseName}`;
    setCompletedMap((prev) => {
      const next = { ...prev, [key]: value };
      saveWorkoutChecks(next);
      return next;
    });
  };

  const countCompleted = (program: WorkoutProgram) =>
    program.exercises.filter((ex) => completedMap[`${program.id}:${ex.name}`]).length;

  const openProgram = (programId: string) => {
    setSelectedProgramId(programId);
    setStage('overview');
    setShowExerciseList(false);
  };

  const startGuidedWorkout = () => {
    if (!selectedProgram || selectedProgram.exercises.length === 0) return;
    const first = selectedProgram.exercises[0];
    setExerciseIndex(0);
    setPhase('work');
    setSecondsLeft(first.durationSec);
    setPhaseTotalSeconds(first.durationSec);
    setIsPaused(false);
    setStage('player');
  };

  const advanceToNextExercise = (fromPhase: 'work' | 'rest' = phase) => {
    if (!selectedProgram) return;
    const nextIdx = exerciseIndex + 1;
    if (nextIdx >= selectedProgram.exercises.length) {
      playTimerCue('finish');
      setStage('complete');
      return;
    }
    if (fromPhase === 'rest') {
      playTimerCue('rest-done');
    }
    const nextEx = selectedProgram.exercises[nextIdx];
    setExerciseIndex(nextIdx);
    setPhase('work');
    setSecondsLeft(nextEx.durationSec);
    setPhaseTotalSeconds(nextEx.durationSec);
  };

  const completeCurrentStep = () => {
    if (!selectedProgram) return;
    const currentEx = selectedProgram.exercises[exerciseIndex];
    if (!currentEx) return;

    if (phase === 'work') {
      markExerciseDone(selectedProgram.id, currentEx.name, true);
      const hasNext = exerciseIndex + 1 < selectedProgram.exercises.length;
      if (hasNext && currentEx.restSec > 0) {
        playTimerCue('work-done');
        setPhase('rest');
        setSecondsLeft(currentEx.restSec);
        setPhaseTotalSeconds(currentEx.restSec);
      } else {
        advanceToNextExercise('work');
      }
    } else {
      advanceToNextExercise('rest');
    }
  };

  const skipCurrentStep = () => {
    if (!selectedProgram) return;
    advanceToNextExercise(phase);
  };

  // Countdown tick for live guided player
  useEffect(() => {
    if (stage !== 'player' || isPaused || !selectedProgram) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [stage, isPaused, selectedProgram]);

  useEffect(() => {
    if (stage === 'player' && secondsLeft === 0) {
      completeCurrentStep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, stage]);

  const query = searchQuery.trim().toLowerCase();
  const filteredPrograms = WORKOUT_PROGRAMS.filter((p) => {
    if (activeFilter === 'Gym' && p.environment !== 'gym') return false;
    if (activeFilter === 'Home' && p.environment !== 'home') return false;
    if (
      (activeFilter === 'Strength' ||
        activeFilter === 'Cardio' ||
        activeFilter === 'Core' ||
        activeFilter === 'Mobility') &&
      p.category !== activeFilter
    ) {
      return false;
    }
    if (activeFilter === 'Beginner' && p.level !== 'Beginner') return false;

    if (!query) return true;
    return (
      p.title.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query) ||
      p.environment.toLowerCase().includes(query) ||
      p.muscles.some((m) => m.toLowerCase().includes(query))
    );
  });

  // STAGE 3: WORKOUT COMPLETE SCREEN
  if (selectedProgram && stage === 'complete') {
    const done = countCompleted(selectedProgram);
    return (
      <section className="screen tab-screen" aria-label="Workout complete">
        <header className="dash-header" style={{ marginBottom: '12px' }}>
          <button
            type="button"
            className="workout-back-btn"
            onClick={() => setStage('overview')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span>Start Workout</span>
          </button>

          <button
            type="button"
            className="urge-header-pill"
            onClick={() => setUrgeOpen(true)}
          >
            <span>Feeling an urge?</span>
          </button>
        </header>

        <div className="workout-complete-card">
          <div className="workout-complete-icon" aria-hidden="true">
            &#10003;
          </div>
          <h2 className="q-title" style={{ marginBottom: '6px' }}>
            Session Finished!
          </h2>
          <p className="q-sub" style={{ marginBottom: '14px' }}>
            You completed <strong>{done}</strong> of{' '}
            <strong>{selectedProgram.exercises.length}</strong> exercises in{' '}
            <strong>{selectedProgram.title}</strong>.
          </p>

          <div className="workout-complete-actions">
            <button
              type="button"
              className="cta"
              onClick={() => setSelectedProgramId(null)}
            >
              Back to Workouts
            </button>
            <button
              type="button"
              className="secondary-link"
              onClick={startGuidedWorkout}
            >
              Restart Workout
            </button>
          </div>
        </div>

        {urgeOpen && (
          <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
        )}
      </section>
    );
  }

  // STAGE 2: LIVE CENTER DURATION TIMER PLAYER WITH SKIP
  if (selectedProgram && stage === 'player') {
    const currentEx = selectedProgram.exercises[exerciseIndex];
    const nextEx = selectedProgram.exercises[exerciseIndex + 1];
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const progress =
      phaseTotalSeconds > 0
        ? Math.max(0, Math.min(1, secondsLeft / phaseTotalSeconds))
        : 0;
    const dashOffset = circumference * (1 - progress);

    return (
      <section className="screen tab-screen" aria-label="Guided workout timer">
        <header className="dash-header" style={{ marginBottom: '12px' }}>
          <button
            type="button"
            className="workout-back-btn"
            onClick={() => setStage('overview')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span>End Session</span>
          </button>

          <div className="dash-header-actions">
            <button
              type="button"
              className="icon-pill-btn"
              onClick={toggleMute}
              aria-label={soundMuted ? 'Unmute timer bell' : 'Mute timer bell'}
            >
              {soundMuted ? 'Muted' : 'Bell On'}
            </button>
            <span className="dash-badge">
              Exercise {exerciseIndex + 1}/{selectedProgram.exercises.length}
            </span>
          </div>
        </header>

        <div className="player-card">
          <span className={`player-phase-pill${phase === 'rest' ? ' rest' : ''}`}>
            {phase === 'work' ? currentEx.focus : 'Rest & Recover'}
          </span>

          <h2 className="player-exercise-name">
            {phase === 'work'
              ? currentEx.name
              : nextEx
                ? `Up next: ${nextEx.name}`
                : 'Recover'}
          </h2>

          <div className="player-sets-meta">
            {phase === 'work'
              ? `${currentEx.setsReps} · ${currentEx.rest}`
              : 'Breathe slowly before your next set'}
          </div>

          {/* CENTER DURATION TIMER RING */}
          <div className="player-timer-center">
            <div className="player-ring-wrap">
              <svg className="player-ring-svg" viewBox="0 0 160 160" aria-hidden="true">
                <circle className="player-ring-track" cx="80" cy="80" r={radius} />
                <circle
                  className={`player-ring-progress${phase === 'rest' ? ' rest' : ''}`}
                  cx="80"
                  cy="80"
                  r={radius}
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="player-ring-center">
                <div className="player-time-digits">
                  {formatTimerClock(secondsLeft)}
                </div>
                <div className="player-time-sub">
                  {isPaused ? 'Paused' : phase === 'work' ? 'Active' : 'Rest'}
                </div>
              </div>
            </div>
          </div>

          {phase === 'work' && (
            <p className="player-form-tip">{currentEx.tip}</p>
          )}

          {/* PLAYER CONTROLS: PAUSE / COMPLETE / SKIP */}
          <div className="player-controls-row">
            <button
              type="button"
              className="player-ctrl-btn secondary"
              onClick={() => setIsPaused((p) => !p)}
            >
              {isPaused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              className="player-ctrl-btn primary"
              onClick={completeCurrentStep}
            >
              {phase === 'work' ? '✓ Complete' : 'Ready →'}
            </button>

            <button
              type="button"
              className="player-ctrl-btn skip"
              onClick={skipCurrentStep}
            >
              Skip &rarr;
            </button>
          </div>
        </div>
      </section>
    );
  }

  // STAGE 1: START WORKOUT OVERVIEW SCREEN (TRIGGER-FREE)
  if (selectedProgram && stage === 'overview') {
    const done = countCompleted(selectedProgram);

    return (
      <section className="screen tab-screen" aria-label={selectedProgram.title}>
        <header className="dash-header" style={{ marginBottom: '12px' }}>
          <button
            type="button"
            className="workout-back-btn"
            onClick={() => setSelectedProgramId(null)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span>Start Workout</span>
          </button>

          <button
            type="button"
            className="urge-header-pill"
            onClick={() => setUrgeOpen(true)}
          >
            <span>Feeling an urge?</span>
          </button>
        </header>

        {/* Trigger-free Hero Equipment Banner */}
        <div className={`overview-hero-banner accent-${selectedProgram.accent}`}>
          <div className="program-banner-pattern" aria-hidden="true" />
          <ProgramEquipmentIcon kind={selectedProgram.iconKind} />
          <span className="program-env-pill">
            {selectedProgram.environment === 'gym' ? 'Gym' : 'Home · No Gym'}
          </span>
        </div>

        <h2 className="overview-title">{selectedProgram.title}</h2>
        <div className="program-meta-line" style={{ marginBottom: '14px' }}>
          <span aria-hidden="true">🔥</span>
          <span>
            {selectedProgram.durationMin} min &bull; {selectedProgram.level} &bull;{' '}
            {done}/{selectedProgram.exercises.length} completed today
          </span>
        </div>

        {/* 2x2 Summary Card (Est. Calories | Total Exercise > | Equipment) */}
        <div className="overview-stats-card">
          <div className="overview-stat-cell">
            <span className="overview-stat-label">🔥 Est. Calories</span>
            <span className="overview-stat-val">
              ~{selectedProgram.estimatedCalories} kcal
            </span>
          </div>

          <button
            type="button"
            className="overview-stat-cell clickable"
            onClick={() => setShowExerciseList((s) => !s)}
          >
            <span className="overview-stat-label">Total Exercise</span>
            <span className="overview-stat-val-row">
              <span className="overview-stat-val">
                {selectedProgram.exercises.length}
              </span>
              <span className="overview-chevron">
                {showExerciseList ? '⌄' : '›'}
              </span>
            </span>
          </button>

          <div className="overview-stat-cell full-row">
            <span className="overview-stat-label">Equipment</span>
            <span className="overview-stat-val-sm">
              {selectedProgram.equipmentLabel}
            </span>
          </div>
        </div>

        {showExerciseList && (
          <div className="workout-list" style={{ marginBottom: '14px' }}>
            {selectedProgram.exercises.map((ex, idx) => {
              const key = `${selectedProgram.id}:${ex.name}`;
              const isDone = Boolean(completedMap[key]);
              return (
                <button
                  key={ex.name}
                  type="button"
                  onClick={() => markExerciseDone(selectedProgram.id, ex.name, !isDone)}
                  className={`exercise-card${isDone ? ' done' : ''}`}
                >
                  <div className="exercise-top">
                    <span className="exercise-check" aria-hidden="true">
                      {isDone ? '✓' : idx + 1}
                    </span>
                    <div className="exercise-head-text">
                      <div className="exercise-name">{ex.name}</div>
                      <div className="exercise-focus">{ex.focus}</div>
                    </div>
                    <div className="exercise-meta-pills">
                      <span className="exercise-pill">{ex.setsReps}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Get Ready Row (3 clean prep cards, zero photos) */}
        <div className="overview-section-head">Get Ready</div>
        <div className="prep-grid">
          {selectedProgram.prepSteps.map((step) => (
            <div key={step.title} className="prep-card">
              <div className="prep-icon-box">
                <PrepStepIcon kind={step.icon} />
              </div>
              <div className="prep-title">{step.title}</div>
              <div className="prep-sub">{step.subtitle}</div>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="cta"
          style={{ marginTop: '14px' }}
          onClick={startGuidedWorkout}
        >
          Start Workout
        </button>

        {urgeOpen && (
          <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
        )}
      </section>
    );
  }

  // STAGE 0: WORKOUTS FEED
  return (
    <section className="screen tab-screen" aria-label="Workouts">
      <header className="dash-header" style={{ marginBottom: '12px' }}>
        <div className="dash-brand">
          <h2 className="workouts-heading">Workouts</h2>
        </div>

        <div className="dash-header-actions">
          <button
            type="button"
            className="urge-header-pill"
            onClick={() => setUrgeOpen(true)}
          >
            <svg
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
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" />
              <path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
            </svg>
            <span>Feeling an urge?</span>
          </button>
        </div>
      </header>

      <div className="workout-search-wrap">
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="workout-search-icon"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          type="search"
          className="workout-search-input"
          placeholder="Search workouts (e.g., Back, Biceps, Cardio, Gym)"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search workouts"
        />
      </div>

      <div className="workout-tabs-scroll" role="tablist" aria-label="Workout categories">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeFilter === tab}
            className={`workout-filter-tab${activeFilter === tab ? ' active' : ''}`}
            onClick={() => setActiveFilter(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="program-list">
        {filteredPrograms.map((program) => {
          const done = countCompleted(program);
          const total = program.exercises.length;
          return (
            <button
              key={program.id}
              type="button"
              className="program-card"
              onClick={() => openProgram(program.id)}
            >
              <div className={`program-banner accent-${program.accent}`}>
                <div className="program-banner-pattern" aria-hidden="true" />
                <ProgramEquipmentIcon kind={program.iconKind} />
                <span className="program-env-pill">
                  {program.environment === 'gym' ? 'Gym' : 'Home · No Gym'}
                </span>
              </div>

              <div className="program-body">
                <div className="program-title-row">
                  <h3 className="program-title">{program.title}</h3>
                  <span className="program-muscles">
                    {program.muscles.slice(0, 3).join(' · ')}
                  </span>
                </div>

                <div className="program-meta-line">
                  <span aria-hidden="true">🔥</span>
                  <span>
                    {program.durationMin} min &bull; {program.level}
                  </span>
                </div>

                <div className="program-progress-row">
                  <span
                    className={`program-done-dot${done > 0 ? ' active' : ''}`}
                    aria-hidden="true"
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </span>
                  <span className="program-progress-text">
                    Completed - {done}/{total} Exercises
                  </span>
                </div>
              </div>
            </button>
          );
        })}

        {filteredPrograms.length === 0 && (
          <div className="profile-card">
            <p className="card-head-meta" style={{ margin: 0 }}>
              No workouts matched &ldquo;{searchQuery}&rdquo;. Try searching Back,
              Chest, Biceps, Cardio, or Home.
            </p>
          </div>
        )}
      </div>

      {urgeOpen && (
        <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
      )}
    </section>
  );
}
