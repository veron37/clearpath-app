import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_BODY_COMP_GOALS,
  calculateUsNavyBodyFat,
  cmToInches,
  computeWeightGoalProgress,
  inchesToCm,
} from '../data/fitness';
import type {
  BodyCompositionEntry,
  BodyCompositionGoals,
  BodyFatSource,
  OnboardingData,
  WeightLogEntry,
} from '../types/onboarding';
import { getTodayKey, parseDateKey } from '../utils/mission';

interface BodyCompositionCardProps {
  data: OnboardingData;
  selectedDateKey: string;
  selectedShortDate: string;
  isViewingToday: boolean;
  currentWeightKg: number;
  weightHistory: WeightLogEntry[];
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
}

const CHART_W = 320;
const CHART_H = 128;
const PAD_L = 32;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 24;

export function BodyCompositionCard({
  data,
  selectedDateKey,
  selectedShortDate,
  isViewingToday,
  currentWeightKg,
  weightHistory,
  onSaveProfile,
}: BodyCompositionCardProps) {
  const todayKey = getTodayKey();

  const goals: BodyCompositionGoals = useMemo(
    () => ({
      ...DEFAULT_BODY_COMP_GOALS,
      ...(data.bodyCompositionGoals ?? {}),
    }),
    [data.bodyCompositionGoals]
  );

  const sortedLogs = useMemo(() => {
    const raw = data.bodyCompositionLogs ?? [];
    return [...raw].sort((a, b) => a.date.localeCompare(b.date));
  }, [data.bodyCompositionLogs]);

  const historyDescending = useMemo(
    () => [...sortedLogs].reverse(),
    [sortedLogs]
  );

  // Active reading up to selected date (dynamically reflects historical date scrubber)
  const activeEntry: BodyCompositionEntry | null = useMemo(() => {
    for (let i = sortedLogs.length - 1; i >= 0; i--) {
      if (sortedLogs[i].date <= selectedDateKey) {
        return sortedLogs[i];
      }
    }
    return sortedLogs[sortedLogs.length - 1] ?? null;
  }, [sortedLogs, selectedDateKey]);

  const weightProgress = useMemo(
    () =>
      computeWeightGoalProgress(
        goals.startWeightKg,
        currentWeightKg,
        goals.targetWeightKg
      ),
    [goals.startWeightKg, currentWeightKg, goals.targetWeightKg]
  );

  // Latest waist up to selected date + waist change vs earliest recorded waist
  const waistStats = useMemo(() => {
    const withWaist = sortedLogs.filter(
      (e) => typeof e.waistCm === 'number' && e.waistCm > 0
    );
    if (withWaist.length === 0) {
      return { latest: null as number | null, delta: null as number | null };
    }
    let activeWaist = withWaist[withWaist.length - 1];
    for (let i = withWaist.length - 1; i >= 0; i--) {
      if (withWaist[i].date <= selectedDateKey) {
        activeWaist = withWaist[i];
        break;
      }
    }
    const firstWaist = withWaist[0];
    const delta =
      withWaist.length >= 2 && activeWaist.date !== firstWaist.date
        ? Math.round(((activeWaist.waistCm ?? 0) - (firstWaist.waistCm ?? 0)) * 10) /
          10
        : null;
    return {
      latest: activeWaist.waistCm ?? null,
      delta,
    };
  }, [sortedLogs, selectedDateKey]);

  const findWeightForDate = useMemo(() => {
    return (dateKey: string): number | null => {
      for (let i = weightHistory.length - 1; i >= 0; i--) {
        if (weightHistory[i].date <= dateKey) {
          return weightHistory[i].weightKg;
        }
      }
      return data.weightKg ?? null;
    };
  }, [weightHistory, data.weightKg]);

  // Unified drawer toggle & active drawer tab ('checkin' | 'goals')
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'checkin' | 'goals'>('checkin');

  // Editable goals state
  const [goalStartWeight, setGoalStartWeight] = useState(
    String(goals.startWeightKg)
  );
  const [goalTargetWeight, setGoalTargetWeight] = useState(
    String(goals.targetWeightKg)
  );
  const [goalInitBf, setGoalInitBf] = useState(String(goals.initialBodyFatPct));
  const [goalTargetBfMin, setGoalTargetBfMin] = useState(
    String(goals.targetBodyFatMin)
  );
  const [goalTargetBfMax, setGoalTargetBfMax] = useState(
    String(goals.targetBodyFatMax)
  );
  const [goalError, setGoalError] = useState<string | null>(null);
  const [savingGoals, setSavingGoals] = useState(false);

  useEffect(() => {
    if (!drawerOpen || drawerTab !== 'goals') {
      setGoalStartWeight(String(goals.startWeightKg));
      setGoalTargetWeight(String(goals.targetWeightKg));
      setGoalInitBf(String(goals.initialBodyFatPct));
      setGoalTargetBfMin(String(goals.targetBodyFatMin));
      setGoalTargetBfMax(String(goals.targetBodyFatMax));
      setGoalError(null);
    }
  }, [drawerOpen, drawerTab, goals]);

  // Check-in entry form state
  const [entryMode, setEntryMode] = useState<BodyFatSource>('navy');
  const [tapeUnit, setTapeUnit] = useState<'in' | 'cm'>('in');
  const [manualBfInput, setManualBfInput] = useState('');
  const [waistInput, setWaistInput] = useState('');
  const [neckInput, setNeckInput] = useState('');
  const [hipInput, setHipInput] = useState('');
  const [heightInput, setHeightInput] = useState(
    data.heightCm ? String(data.heightCm) : '175'
  );
  const [entryError, setEntryError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  const isFemale = data.gender === 'Female';

  const formatForUnit = (cmVal: number | undefined, unit: 'in' | 'cm') => {
    if (!cmVal || cmVal <= 0) return '';
    return unit === 'in'
      ? String(cmToInches(cmVal))
      : String(Math.round(cmVal * 10) / 10);
  };

  const handleChangeTapeUnit = (nextUnit: 'in' | 'cm') => {
    if (nextUnit === tapeUnit) return;
    const conv = (raw: string) => {
      const n = parseFloat(raw);
      if (!raw.trim() || !Number.isFinite(n) || n <= 0) return raw;
      return nextUnit === 'in'
        ? String(cmToInches(n))
        : String(Math.round(inchesToCm(n) * 10) / 10);
    };
    setWaistInput(conv);
    setNeckInput(conv);
    setHipInput(conv);
    setTapeUnit(nextUnit);
  };

  // Seed form inputs when opening drawer or changing date
  useEffect(() => {
    if (!drawerOpen) return;
    const existingForDate = sortedLogs.find((e) => e.date === selectedDateKey);
    const latestWithMeasurements =
      [...sortedLogs].reverse().find((e) => e.waistCm || e.neckCm) ?? null;

    if (existingForDate) {
      setEntryMode(existingForDate.source);
      setManualBfInput(String(existingForDate.bodyFatPct));
      setWaistInput(formatForUnit(existingForDate.waistCm, tapeUnit));
      setNeckInput(formatForUnit(existingForDate.neckCm, tapeUnit));
      setHipInput(formatForUnit(existingForDate.hipCm, tapeUnit));
      setHeightInput(
        String(existingForDate.heightCmUsed ?? data.heightCm ?? 175)
      );
    } else {
      setManualBfInput(
        activeEntry ? String(activeEntry.bodyFatPct) : String(goals.initialBodyFatPct)
      );
      setWaistInput(formatForUnit(latestWithMeasurements?.waistCm, tapeUnit));
      setNeckInput(formatForUnit(latestWithMeasurements?.neckCm, tapeUnit));
      setHipInput(formatForUnit(latestWithMeasurements?.hipCm, tapeUnit));
      setHeightInput(String(data.heightCm ?? 175));
    }
    setEntryError(null);
  }, [
    drawerOpen,
    selectedDateKey,
    sortedLogs,
    activeEntry,
    goals.initialBodyFatPct,
    data.heightCm,
  ]);

  const parsedHeight = parseFloat(heightInput);
  const parsedWaistRaw = parseFloat(waistInput);
  const parsedNeckRaw = parseFloat(neckInput);
  const parsedHipRaw = parseFloat(hipInput);

  const toCmVal = (val: number) =>
    tapeUnit === 'in' ? inchesToCm(val) : Math.round(val * 10) / 10;

  const parsedWaistCm =
    Number.isFinite(parsedWaistRaw) && parsedWaistRaw > 0
      ? toCmVal(parsedWaistRaw)
      : undefined;
  const parsedNeckCm =
    Number.isFinite(parsedNeckRaw) && parsedNeckRaw > 0
      ? toCmVal(parsedNeckRaw)
      : undefined;
  const parsedHipCm =
    Number.isFinite(parsedHipRaw) && parsedHipRaw > 0
      ? toCmVal(parsedHipRaw)
      : undefined;

  const hasAllNavyInputs =
    Number.isFinite(parsedHeight) &&
    parsedHeight > 0 &&
    parsedWaistCm !== undefined &&
    parsedNeckCm !== undefined &&
    (!isFemale || parsedHipCm !== undefined);

  const liveNavyEstimate = useMemo(() => {
    return calculateUsNavyBodyFat({
      gender: data.gender,
      heightCm: Number.isFinite(parsedHeight) ? parsedHeight : undefined,
      waistCm: parsedWaistCm,
      neckCm: parsedNeckCm,
      hipCm: parsedHipCm,
    });
  }, [data.gender, parsedHeight, parsedWaistCm, parsedNeckCm, parsedHipCm]);

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    const startW = parseFloat(goalStartWeight);
    const targetW = parseFloat(goalTargetWeight);
    const initBf = parseFloat(goalInitBf);
    const minBf = parseFloat(goalTargetBfMin);
    const maxBf = parseFloat(goalTargetBfMax);

    if (
      !Number.isFinite(startW) ||
      startW < 25 ||
      startW > 350 ||
      !Number.isFinite(targetW) ||
      targetW < 25 ||
      targetW > 350
    ) {
      setGoalError('Enter valid starting and target weights (25–350 kg).');
      return;
    }
    if (
      !Number.isFinite(initBf) ||
      initBf < 2 ||
      initBf > 70 ||
      !Number.isFinite(minBf) ||
      minBf < 2 ||
      minBf > 60 ||
      !Number.isFinite(maxBf) ||
      maxBf < minBf ||
      maxBf > 70
    ) {
      setGoalError('Enter valid body fat goals (min must be ≤ max, 2–70%).');
      return;
    }

    setSavingGoals(true);
    setGoalError(null);
    await onSaveProfile({
      bodyCompositionGoals: {
        startWeightKg: Math.round(startW * 10) / 10,
        targetWeightKg: Math.round(targetW * 10) / 10,
        initialBodyFatPct: Math.round(initBf * 10) / 10,
        targetBodyFatMin: Math.round(minBf * 10) / 10,
        targetBodyFatMax: Math.round(maxBf * 10) / 10,
      },
    });
    setSavingGoals(false);
    setDrawerOpen(false);
  };

  const handleResetDefaultGoals = async () => {
    setSavingGoals(true);
    await onSaveProfile({
      bodyCompositionGoals: { ...DEFAULT_BODY_COMP_GOALS },
    });
    setSavingGoals(false);
    setDrawerOpen(false);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError(null);

    const optionalWaist =
      waistInput.trim() && parsedWaistCm !== undefined && parsedWaistCm >= 40 && parsedWaistCm <= 250
        ? parsedWaistCm
        : undefined;
    const optionalNeck =
      neckInput.trim() && parsedNeckCm !== undefined && parsedNeckCm >= 20 && parsedNeckCm <= 90
        ? parsedNeckCm
        : undefined;
    const optionalHip =
      isFemale &&
      hipInput.trim() &&
      parsedHipCm !== undefined &&
      parsedHipCm >= 40 &&
      parsedHipCm <= 250
        ? parsedHipCm
        : undefined;

    let finalBfPct: number;
    if (entryMode === 'navy') {
      if (liveNavyEstimate === null) {
        setEntryError(
          isFemale
            ? 'Check your height, waist, neck, and hip measurements (ensure cm vs inches matches your tape).'
            : 'Check your height, waist, and neck measurements (ensure cm vs inches matches your tape, and waist > neck).'
        );
        return;
      }
      finalBfPct = liveNavyEstimate;
    } else {
      const manual = parseFloat(manualBfInput);
      if (!Number.isFinite(manual) || manual < 3 || manual > 70) {
        setEntryError('Enter a valid measured body fat percentage (3–70%).');
        return;
      }
      finalBfPct = Math.round(manual * 10) / 10;
    }

    const nextEntry: BodyCompositionEntry = {
      date: selectedDateKey,
      bodyFatPct: finalBfPct,
      source: entryMode,
      ...(optionalWaist !== undefined ? { waistCm: optionalWaist } : {}),
      ...(optionalNeck !== undefined ? { neckCm: optionalNeck } : {}),
      ...(optionalHip !== undefined ? { hipCm: optionalHip } : {}),
      ...(entryMode === 'navy' && Number.isFinite(parsedHeight)
        ? { heightCmUsed: Math.round(parsedHeight * 10) / 10 }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    const existing = data.bodyCompositionLogs ?? [];
    const filtered = existing.filter((item) => item.date !== selectedDateKey);
    const updatedLogs = [...filtered, nextEntry].sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    setSavingEntry(true);
    await onSaveProfile({ bodyCompositionLogs: updatedLogs });
    setSavingEntry(false);
    setDrawerOpen(false);
  };

  const handleDeleteEntry = async (dateKey: string) => {
    const existing = data.bodyCompositionLogs ?? [];
    const updatedLogs = existing.filter((item) => item.date !== dateKey);
    await onSaveProfile({ bodyCompositionLogs: updatedLogs });
  };

  const displayBfPct = activeEntry
    ? activeEntry.bodyFatPct
    : goals.initialBodyFatPct;

  const bfSourceBadge = activeEntry
    ? activeEntry.source === 'manual'
      ? { label: 'Measured', kind: 'measured' as const }
      : { label: 'Est. (US Navy)', kind: 'navy' as const }
    : { label: 'Initial est.', kind: 'initial' as const };

  const bfTargetStatus = useMemo(() => {
    if (
      displayBfPct >= goals.targetBodyFatMin &&
      displayBfPct <= goals.targetBodyFatMax
    ) {
      return 'In target zone';
    }
    if (displayBfPct > goals.targetBodyFatMax) {
      const diff = Math.round((displayBfPct - goals.targetBodyFatMax) * 10) / 10;
      return `-${diff}% to ${goals.targetBodyFatMax}% goal`;
    }
    return `Target ${goals.targetBodyFatMin}–${goals.targetBodyFatMax}%`;
  }, [displayBfPct, goals.targetBodyFatMin, goals.targetBodyFatMax]);

  const fatMassKg = Math.round(currentWeightKg * (displayBfPct / 100) * 10) / 10;
  const leanMassKg = Math.round((currentWeightKg - fatMassKg) * 10) / 10;

  // Build SVG Body Fat % History chart geometry (up to last 14 entries)
  const chartData = useMemo(() => {
    const series = sortedLogs.slice(-14);
    if (series.length === 0) return null;

    const plotW = CHART_W - PAD_L - PAD_R;
    const plotH = CHART_H - PAD_T - PAD_B;

    const values = [
      ...series.map((s) => s.bodyFatPct),
      goals.targetBodyFatMin,
      goals.targetBodyFatMax,
    ];
    const dataMax = Math.max(...values);
    const minVal = 0;
    const maxVal = Math.max(40, Math.min(70, Math.ceil((dataMax + 4) / 10) * 10));
    const step = maxVal > 40 ? 20 : 10;
    const ticks: number[] = [];
    for (let v = 0; v <= maxVal; v += step) {
      ticks.push(v);
    }
    const span = Math.max(10, maxVal - minVal);

    const toY = (val: number) =>
      PAD_T + ((maxVal - val) / span) * plotH;
    const toX = (idx: number) =>
      series.length === 1
        ? PAD_L + plotW / 2
        : PAD_L + (idx / (series.length - 1)) * plotW;

    const points = series.map((entry, idx) => ({
      entry,
      x: toX(idx),
      y: toY(entry.bodyFatPct),
    }));

    const bandTop = toY(goals.targetBodyFatMax);
    const bandBottom = toY(goals.targetBodyFatMin);

    const firstDate = parseDateKey(series[0].date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const lastDate = parseDateKey(
      series[series.length - 1].date
    ).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    return {
      points,
      polyline: points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      ticks: ticks.map((val) => ({ val, y: toY(val) })),
      bandTop,
      bandHeight: Math.max(4, bandBottom - bandTop),
      firstDate,
      lastDate,
      centerX: PAD_L + plotW / 2,
    };
  }, [sortedLogs, goals.targetBodyFatMin, goals.targetBodyFatMax]);

  const existingSelectedEntry = sortedLogs.find(
    (e) => e.date === selectedDateKey
  );

  return (
    <section
      className="bodycomp-card"
      aria-label="Body Composition & Goal Tracker"
    >
      {/* Header */}
      <div className="bodycomp-header">
        <div>
          <h3 className="bodycomp-title">Body Composition &amp; Goals</h3>
          <p className="bodycomp-subtitle">
            {goals.startWeightKg} → {goals.targetWeightKg} kg · Target BF{' '}
            {goals.targetBodyFatMin}–{goals.targetBodyFatMax}%
          </p>
        </div>
        <div className="bodycomp-header-actions">
          <button
            type="button"
            className="bodycomp-btn-primary"
            onClick={() => {
              setDrawerOpen((v) => {
                if (!v) setDrawerTab('checkin');
                return !v;
              });
            }}
          >
            {drawerOpen
              ? 'Close'
              : existingSelectedEntry
              ? 'Edit'
              : '+ Log / Edit'}
          </button>
        </div>
      </div>

      {/* Unified Edit / Log Drawer (Check-in | Goals) */}
      {drawerOpen && (
        <div className="bodycomp-drawer">
          <div className="bodycomp-mode-tabs" role="tablist" aria-label="Body composition edit section">
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'checkin'}
              className={`bodycomp-mode-tab ${
                drawerTab === 'checkin' ? 'active' : ''
              }`}
              onClick={() => setDrawerTab('checkin')}
            >
              {isViewingToday ? 'Check-in' : `Check-in (${selectedShortDate})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'goals'}
              className={`bodycomp-mode-tab ${
                drawerTab === 'goals' ? 'active' : ''
              }`}
              onClick={() => setDrawerTab('goals')}
            >
              Goals
            </button>
          </div>

          {drawerTab === 'goals' ? (
            <form className="bodycomp-drawer-inner" onSubmit={handleSaveGoals}>
              <div className="bodycomp-form-grid">
                <label className="bodycomp-field">
                  <span>Start weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={goalStartWeight}
                    onChange={(e) => setGoalStartWeight(e.target.value)}
                    required
                  />
                </label>
                <label className="bodycomp-field">
                  <span>Target weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={goalTargetWeight}
                    onChange={(e) => setGoalTargetWeight(e.target.value)}
                    required
                  />
                </label>
                <label className="bodycomp-field">
                  <span>Initial est. BF (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={goalInitBf}
                    onChange={(e) => setGoalInitBf(e.target.value)}
                    required
                  />
                </label>
                <label className="bodycomp-field">
                  <span>Target BF min (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={goalTargetBfMin}
                    onChange={(e) => setGoalTargetBfMin(e.target.value)}
                    required
                  />
                </label>
                <label className="bodycomp-field">
                  <span>Target BF max (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={goalTargetBfMax}
                    onChange={(e) => setGoalTargetBfMax(e.target.value)}
                    required
                  />
                </label>
              </div>
              {goalError && <p className="bodycomp-error">{goalError}</p>}
              <div className="bodycomp-drawer-footer">
                <button
                  type="button"
                  className="bodycomp-btn-ghost"
                  onClick={handleResetDefaultGoals}
                  disabled={savingGoals}
                >
                  Reset (95→80 kg · 15–18%)
                </button>
                <button
                  type="submit"
                  className="bodycomp-btn-primary"
                  disabled={savingGoals}
                >
                  {savingGoals ? 'Saving...' : 'Save Goals'}
                </button>
              </div>
            </form>
          ) : (
            <form className="bodycomp-drawer-inner" onSubmit={handleSaveEntry}>
              <div className="bodycomp-drawer-head">
                <div className="bodycomp-mode-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryMode === 'navy'}
                    className={`bodycomp-mode-tab ${
                      entryMode === 'navy' ? 'active' : ''
                    }`}
                    onClick={() => setEntryMode('navy')}
                  >
                    US Navy Estimate
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryMode === 'manual'}
                    className={`bodycomp-mode-tab ${
                      entryMode === 'manual' ? 'active' : ''
                    }`}
                    onClick={() => setEntryMode('manual')}
                  >
                    Manual % (Measured)
                  </button>
                </div>
                <div className="bodycomp-unit-bar">
                  <span>Tape unit (waist / neck{isFemale ? ' / hip' : ''}):</span>
                  <div className="bodycomp-unit-pills" role="group" aria-label="Tape measurement unit">
                    <button
                      type="button"
                      className={`bodycomp-unit-pill${tapeUnit === 'in' ? ' active' : ''}`}
                      onClick={() => handleChangeTapeUnit('in')}
                    >
                      Inches (in)
                    </button>
                    <button
                      type="button"
                      className={`bodycomp-unit-pill${tapeUnit === 'cm' ? ' active' : ''}`}
                      onClick={() => handleChangeTapeUnit('cm')}
                    >
                      cm
                    </button>
                  </div>
                </div>
              </div>

              {entryMode === 'navy' ? (
                <>
                  <div className="bodycomp-form-grid">
                    <label className="bodycomp-field">
                      <span>Height (cm)</span>
                      <input
                        type="number"
                        step="0.5"
                        placeholder="175"
                        value={heightInput}
                        onChange={(e) => setHeightInput(e.target.value)}
                        required
                      />
                    </label>
                    <label className="bodycomp-field">
                      <span>Waist ({tapeUnit})</span>
                      <input
                        type="number"
                        step="0.1"
                        placeholder={tapeUnit === 'in' ? 'e.g. 41' : 'e.g. 104'}
                        value={waistInput}
                        onChange={(e) => setWaistInput(e.target.value)}
                        required
                      />
                    </label>
                    <label className="bodycomp-field">
                      <span>Neck ({tapeUnit})</span>
                      <input
                        type="number"
                        step="0.1"
                        placeholder={tapeUnit === 'in' ? 'e.g. 16' : 'e.g. 40.5'}
                        value={neckInput}
                        onChange={(e) => setNeckInput(e.target.value)}
                        required
                      />
                    </label>
                    {isFemale && (
                      <label className="bodycomp-field">
                        <span>Hip ({tapeUnit})</span>
                        <input
                          type="number"
                          step="0.1"
                          placeholder={tapeUnit === 'in' ? 'e.g. 40' : 'e.g. 102'}
                          value={hipInput}
                          onChange={(e) => setHipInput(e.target.value)}
                          required
                        />
                      </label>
                    )}
                  </div>
                  <div className="bodycomp-navy-preview">
                    <div>
                      <span className="bodycomp-navy-preview-label">
                        US Navy Calculation
                      </span>
                      <span className="bodycomp-badge navy">Est. (US Navy)</span>
                    </div>
                    <strong className="bodycomp-navy-preview-val">
                      {liveNavyEstimate !== null
                        ? `${liveNavyEstimate}%`
                        : hasAllNavyInputs
                        ? `Check ${tapeUnit}/cm unit`
                        : 'Enter measurements'}
                    </strong>
                  </div>
                </>
              ) : (
                <div className="bodycomp-form-grid">
                  <label className="bodycomp-field">
                    <span>Body fat (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="e.g. 24.5"
                      value={manualBfInput}
                      onChange={(e) => setManualBfInput(e.target.value)}
                      required
                    />
                  </label>
                  <label className="bodycomp-field">
                    <span>Waist ({tapeUnit}, optional)</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder={tapeUnit === 'in' ? 'e.g. 40' : 'e.g. 101'}
                      value={waistInput}
                      onChange={(e) => setWaistInput(e.target.value)}
                    />
                  </label>
                  <label className="bodycomp-field">
                    <span>Neck ({tapeUnit}, optional)</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder={tapeUnit === 'in' ? 'e.g. 15.5' : 'e.g. 39'}
                      value={neckInput}
                      onChange={(e) => setNeckInput(e.target.value)}
                    />
                  </label>
                </div>
              )}

              <p className="bodycomp-mode-hint">
                {entryMode === 'navy'
                  ? 'Saved as Estimated (US Navy) using circumference tape measurements.'
                  : 'Saved as Measured (direct DEXA, caliper, or smart scale reading).'}
              </p>

              {entryError && <p className="bodycomp-error">{entryError}</p>}

              <div className="bodycomp-drawer-footer">
                <button
                  type="submit"
                  className="bodycomp-btn-primary"
                  disabled={savingEntry}
                >
                  {savingEntry ? 'Saving...' : 'Save Check-in'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 4 Key Metrics Grid */}
      <div className="bodycomp-kpi-grid">
        <div className="bodycomp-kpi">
          <span className="bodycomp-kpi-label">Current Weight</span>
          <strong className="bodycomp-kpi-val">{currentWeightKg} kg</strong>
          <span className="bodycomp-kpi-sub">
            Start {goals.startWeightKg} kg · Goal {goals.targetWeightKg} kg
          </span>
        </div>

        <div className="bodycomp-kpi">
          <span className="bodycomp-kpi-label">
            {weightProgress.isGainGoal ? 'Weight Gained' : 'Weight Lost'}
          </span>
          <strong className="bodycomp-kpi-val">
            {weightProgress.lostKg >= 0
              ? `${weightProgress.lostKg} kg`
              : `+${Math.abs(weightProgress.lostKg)} kg`}
          </strong>
          <span className="bodycomp-kpi-sub">
            {weightProgress.remainingKg} kg remaining
          </span>
        </div>

        <div className="bodycomp-kpi">
          <div className="bodycomp-kpi-top">
            <span className="bodycomp-kpi-label">Body Fat</span>
            <span className={`bodycomp-badge ${bfSourceBadge.kind}`}>
              {bfSourceBadge.label}
            </span>
          </div>
          <strong className="bodycomp-kpi-val">{displayBfPct}%</strong>
          <span className="bodycomp-kpi-sub">{bfTargetStatus}</span>
        </div>

        <div className="bodycomp-kpi">
          <span className="bodycomp-kpi-label">Waist</span>
          <strong className="bodycomp-kpi-val">
            {waistStats.latest !== null ? `${waistStats.latest} cm` : '—'}
          </strong>
          <span className="bodycomp-kpi-sub">
            {waistStats.latest !== null
              ? `${cmToInches(waistStats.latest)} inches${
                  waistStats.delta !== null
                    ? ` (${waistStats.delta > 0 ? '+' : ''}${waistStats.delta} cm)`
                    : ''
                }`
              : 'Add via check-in'}
          </span>
        </div>

        <div className="bodycomp-kpi">
          <span className="bodycomp-kpi-label">Fat mass</span>
          <strong className="bodycomp-kpi-val">{fatMassKg} kg</strong>
          <span className="bodycomp-kpi-sub">
            {displayBfPct}% of {currentWeightKg} kg
          </span>
        </div>

        <div className="bodycomp-kpi">
          <span className="bodycomp-kpi-label">Lean body mass</span>
          <strong className="bodycomp-kpi-val">{leanMassKg} kg</strong>
          <span className="bodycomp-kpi-sub">Muscle, bone &amp; organs</span>
        </div>
      </div>

      {/* Weight Loss Progress Bar */}
      <div className="bodycomp-progress-box">
        <div className="bodycomp-progress-head">
          <span>
            {weightProgress.isGainGoal ? 'Weight goal progress' : 'Weight loss progress'} (
            {goals.startWeightKg} → {goals.targetWeightKg} kg)
          </span>
          <strong>{weightProgress.progressPct}%</strong>
        </div>
        <div
          className="bodycomp-progress-track"
          role="progressbar"
          aria-valuenow={weightProgress.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="bodycomp-progress-fill"
            style={{ width: `${weightProgress.progressPct}%` }}
          />
        </div>
        <div className="bodycomp-progress-foot">
          <span>
            {weightProgress.lostKg >= 0
              ? `${weightProgress.lostKg} kg ${
                  weightProgress.isGainGoal ? 'gained' : 'lost'
                }`
              : `${Math.abs(weightProgress.lostKg)} kg above start`}
          </span>
          <span>
            {weightProgress.remainingKg > 0
              ? `${weightProgress.remainingKg} kg to go`
              : 'Target reached'}
          </span>
        </div>
      </div>

      {/* Body Fat Percentage History Chart */}
      <div className="bodycomp-chart-panel">
        <div className="bodycomp-section-head">
          <div>
            <span className="bodycomp-section-title">Body Fat % History</span>
            <span className="bodycomp-section-sub">
              Initial {goals.initialBodyFatPct}% · Target {goals.targetBodyFatMin}–
              {goals.targetBodyFatMax}%
            </span>
          </div>
          <div className="bodycomp-legend">
            <span className="bodycomp-legend-item">
              <span className="bodycomp-dot-sample measured" />
              Measured
            </span>
            <span className="bodycomp-legend-item">
              <span className="bodycomp-dot-sample navy" />
              Est. (Navy)
            </span>
          </div>
        </div>

        {chartData ? (
          <svg
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            className="bodycomp-chart-svg"
            role="img"
            aria-label="Body fat percentage history chart"
          >
            {/* Shaded target zone + label */}
            <rect
              x={PAD_L}
              y={chartData.bandTop}
              width={CHART_W - PAD_L - PAD_R}
              height={chartData.bandHeight}
              className="bodycomp-chart-band"
            />
            <line
              x1={PAD_L}
              x2={CHART_W - PAD_R}
              y1={chartData.bandTop}
              y2={chartData.bandTop}
              className="bodycomp-chart-band-line"
            />
            <line
              x1={PAD_L}
              x2={CHART_W - PAD_R}
              y1={chartData.bandTop + chartData.bandHeight}
              y2={chartData.bandTop + chartData.bandHeight}
              className="bodycomp-chart-band-line"
            />
            <text
              x={CHART_W - PAD_R - 2}
              y={chartData.bandTop - 4}
              className="bodycomp-chart-band-label"
            >
              Target {goals.targetBodyFatMin}–{goals.targetBodyFatMax}%
            </text>

            {/* Gridlines + Y-axis labels */}
            {chartData.ticks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={PAD_L}
                  x2={CHART_W - PAD_R}
                  y1={tick.y}
                  y2={tick.y}
                  className="bodycomp-chart-grid"
                />
                <text x={PAD_L - 6} y={tick.y + 3} className="bodycomp-chart-axis">
                  {tick.val}%
                </text>
              </g>
            ))}

            {/* Line */}
            {chartData.points.length >= 2 && (
              <polyline
                fill="none"
                stroke="#7fb392"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartData.polyline}
              />
            )}

            {/* Points distinguishing Measured vs Est. (US Navy) */}
            {chartData.points.map(({ entry, x, y }) => {
              const isMeasured = entry.source === 'manual';
              return (
                <g key={entry.date}>
                  <circle
                    cx={x}
                    cy={y}
                    r={isMeasured ? 4.4 : 4.2}
                    className={
                      isMeasured
                        ? 'bodycomp-chart-dot-measured'
                        : 'bodycomp-chart-dot-navy'
                    }
                  />
                  {entry.date === activeEntry?.date && (
                    <text
                      x={Math.min(CHART_W - 22, Math.max(PAD_L + 14, x))}
                      y={Math.max(11, y - 8)}
                      className="bodycomp-chart-callout"
                    >
                      {entry.bodyFatPct}%
                    </text>
                  )}
                </g>
              );
            })}

            {/* X-axis date labels */}
            {chartData.points.length === 1 ? (
              <text
                x={chartData.centerX}
                y={CHART_H - 5}
                className="bodycomp-chart-date-center"
              >
                {chartData.firstDate}
              </text>
            ) : (
              <>
                <text x={PAD_L} y={CHART_H - 5} className="bodycomp-chart-date-start">
                  {chartData.firstDate}
                </text>
                <text
                  x={CHART_W - PAD_R}
                  y={CHART_H - 5}
                  className="bodycomp-chart-date-end"
                >
                  {chartData.lastDate}
                </text>
              </>
            )}
          </svg>
        ) : (
          <div className="bodycomp-chart-empty">
            Log your first US Navy estimate or measured body fat % to plot progress
            against your {goals.targetBodyFatMin}–{goals.targetBodyFatMax}% goal band.
          </div>
        )}
      </div>

      {/* Date-Wise Body Composition History */}
      <div className="bodycomp-history-panel">
        <div className="bodycomp-section-head">
          <span className="bodycomp-section-title">Date-Wise History</span>
          <span className="bodycomp-section-sub">
            {historyDescending.length}{' '}
            {historyDescending.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {historyDescending.length === 0 ? (
          <p className="bodycomp-history-empty">
            No check-ins recorded yet. Starting baseline is {goals.initialBodyFatPct}%
            BF at {goals.startWeightKg} kg.
          </p>
        ) : (
          <div className="bodycomp-history-list">
            {historyDescending.map((entry) => {
              const dateLabel = parseDateKey(entry.date).toLocaleDateString(
                'en-US',
                {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }
              );
              const weightForEntry = findWeightForDate(entry.date);
              return (
                <div key={entry.date} className="bodycomp-history-row">
                  <div className="bodycomp-history-main">
                    <div className="bodycomp-history-date-row">
                      <strong className="bodycomp-history-date">
                        {entry.date === todayKey ? `Today (${dateLabel})` : dateLabel}
                      </strong>
                      <span
                        className={`bodycomp-badge ${
                          entry.source === 'manual' ? 'measured' : 'navy'
                        }`}
                      >
                        {entry.source === 'manual' ? 'Measured' : 'Est. (Navy)'}
                      </span>
                    </div>
                    <div className="bodycomp-history-metrics">
                      <span className="bodycomp-history-bf">{entry.bodyFatPct}% BF</span>
                      {weightForEntry !== null && (
                        <span>· {weightForEntry} kg</span>
                      )}
                      {entry.waistCm !== undefined && (
                        <span>
                          · Waist {entry.waistCm} cm ({cmToInches(entry.waistCm)} in)
                        </span>
                      )}
                      {entry.neckCm !== undefined && (
                        <span>· Neck {entry.neckCm} cm</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bodycomp-history-del"
                    aria-label={`Delete body composition entry for ${dateLabel}`}
                    onClick={() => handleDeleteEntry(entry.date)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
