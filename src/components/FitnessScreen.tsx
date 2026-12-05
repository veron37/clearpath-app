import { useEffect, useMemo, useState } from 'react';
import {
  COMMON_FOODS,
  FITNESS_GOAL_OPTIONS,
  MEAL_SLOTS,
  WORKOUT_FREQUENCY_OPTIONS,
  buildSuggestedDietPlan,
  calculateNutritionTargets,
  computeFoodMacros,
  getFoodDefaultAmount,
  type FoodCategory,
  type FoodItemSpec,
} from '../data/fitness';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  FitnessGoal,
  GenderOption,
  MealLogItem,
  MealSlot,
  OnboardingData,
  WeightLogEntry,
  WorkoutFrequency,
} from '../types/onboarding';
import {
  addDaysToKey,
  getTodayKey,
  parseDateKey,
  toDateKey,
} from '../utils/mission';

interface FitnessScreenProps {
  data: OnboardingData;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
  healthSyncBanner?: string | null;
  onDismissHealthBanner?: () => void;
}

type HubTab = 'tracker' | 'diet';
type AddMode = 'foods' | 'custom';

const GENDERS: GenderOption[] = [
  'Male',
  'Female',
  'Non-binary',
  'Prefer not to say',
];

const FOOD_CATEGORIES: ('All' | FoodCategory)[] = [
  'All',
  'Grains',
  'Protein',
  'Dairy',
  'Fruits & Fats',
];

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(1);
}

function formatMealItemTitle(item: MealLogItem): string {
  if (item.unitLabel === 'ml' || item.unitLabel === 'g') {
    return `${formatQty(item.quantity)} ${item.unitLabel} ${item.name}`;
  }
  return `${formatQty(item.quantity)}× ${item.name}`;
}

function makeMealId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatCalShort(cal: number): string {
  if (cal >= 1000) return `${(cal / 1000).toFixed(1)}k`;
  return String(Math.round(cal));
}

function formatDateBarLabel(dateKey: string, todayKey: string): string {
  const dateObj = parseDateKey(dateKey);
  const shortMonthDay = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  if (dateKey === todayKey) return `Today · ${shortMonthDay}`;
  if (dateKey === addDaysToKey(todayKey, -1)) {
    return `Yesterday · ${shortMonthDay}`;
  }
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

const CALENDAR_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function FitnessScreen({
  data,
  onSaveProfile,
  healthSyncBanner,
  onDismissHealthBanner,
}: FitnessScreenProps) {
  const todayKey = getTodayKey();
  const existingFitness = data.fitness;
  const isSetupComplete = Boolean(existingFitness?.setupDone);

  const [editingSetup, setEditingSetup] = useState(false);

  // Setup draft state (auto-captures existing profile details if already saved)
  const [goalDraft, setGoalDraft] = useState<FitnessGoal>(
    existingFitness?.goal ?? 'loss'
  );
  const [freqDraft, setFreqDraft] = useState<WorkoutFrequency>(
    existingFitness?.workoutFrequency ?? 'moderate'
  );
  const [genderDraft, setGenderDraft] = useState<GenderOption>(
    data.gender ?? 'Male'
  );
  const [ageDraft, setAgeDraft] = useState<string>(String(data.age ?? 22));
  const [heightDraft, setHeightDraft] = useState<string>(
    data.heightCm ? String(data.heightCm) : '172'
  );
  const [weightDraft, setWeightDraft] = useState<string>(
    data.weightKg ? String(data.weightKg) : '70'
  );
  const [setupError, setSetupError] = useState<string | null>(null);
  const [savingSetup, setSavingSetup] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcProgress, setCalcProgress] = useState(0);

  // Hub state
  const [hubTab, setHubTab] = useState<HubTab>('tracker');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<{
    year: number;
    month: number;
  }>(() => {
    const d = parseDateKey(todayKey);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  // Target override modal state
  const [editTargetsOpen, setEditTargetsOpen] = useState(false);
  const [customCalDraft, setCustomCalDraft] = useState('');
  const [customProDraft, setCustomProDraft] = useState('');
  const [customWaterDraft, setCustomWaterDraft] = useState('');
  const [targetEditError, setTargetEditError] = useState<string | null>(null);

  // Add Meal Modal state
  const [activeModalMeal, setActiveModalMeal] = useState<MealSlot | null>(null);
  const [addMode, setAddMode] = useState<AddMode>('foods');
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategory, setFoodCategory] = useState<'All' | FoodCategory>('All');
  const [selectedFood, setSelectedFood] = useState<FoodItemSpec | null>(
    COMMON_FOODS[0]
  );
  const [foodQty, setFoodQty] = useState<number>(
    getFoodDefaultAmount(COMMON_FOODS[0])
  );
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  // Custom food inputs
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState<'serving' | 'g' | 'ml'>('serving');
  const [customQty, setCustomQty] = useState('1');
  const [customCalories, setCustomCalories] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [detectingFood, setDetectingFood] = useState(false);
  const [customAutoNote, setCustomAutoNote] = useState<string | null>(null);

  // Edit logged food item modal state
  const [editingItem, setEditingItem] = useState<MealLogItem | null>(null);
  const [editItemQty, setEditItemQty] = useState<number>(1);

  // Weight check-in draft state
  const [weightExpanded, setWeightExpanded] = useState(false);
  const [newWeightDraft, setNewWeightDraft] = useState(
    String(data.weightKg ?? 70)
  );
  const [weightSavedBanner, setWeightSavedBanner] = useState(false);

  // Apple Health Shortcut guide modal state
  const [healthGuideOpen, setHealthGuideOpen] = useState(false);
  const [copiedHealthUrl, setCopiedHealthUrl] = useState(false);

  const autoCapturedFields = useMemo(() => {
    const captured: string[] = [];
    if (data.age) captured.push(`Age ${data.age}`);
    if (data.gender) captured.push(data.gender);
    if (data.heightCm) captured.push(`${data.heightCm} cm`);
    if (data.weightKg) captured.push(`${data.weightKg} kg`);
    return captured;
  }, [data.age, data.gender, data.heightCm, data.weightKg]);

  const openEditSetup = () => {
    setGoalDraft(existingFitness?.goal ?? 'loss');
    setFreqDraft(existingFitness?.workoutFrequency ?? 'moderate');
    setGenderDraft(data.gender ?? 'Male');
    setAgeDraft(String(data.age ?? 22));
    setHeightDraft(data.heightCm ? String(data.heightCm) : '172');
    setWeightDraft(data.weightKg ? String(data.weightKg) : '70');
    setSetupError(null);
    setEditingSetup(true);
  };

  const handleSaveSetup = async () => {
    const ageNum = parseInt(ageDraft, 10);
    const heightNum = parseFloat(heightDraft);
    const weightNum = parseFloat(weightDraft);

    if (Number.isNaN(ageNum) || ageNum < 13 || ageNum > 85) {
      setSetupError('Please enter an age between 13 and 85.');
      return;
    }
    if (Number.isNaN(heightNum) || heightNum < 110 || heightNum > 240) {
      setSetupError('Please enter height between 110 and 240 cm.');
      return;
    }
    if (Number.isNaN(weightNum) || weightNum < 30 || weightNum > 250) {
      setSetupError('Please enter weight between 30 and 250 kg.');
      return;
    }

    setSetupError(null);
    setSavingSetup(true);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setCalcProgress(prefersReducedMotion ? 100 : 0);
    setIsCalculating(true);

    try {
      await onSaveProfile({
        age: ageNum,
        gender: genderDraft,
        heightCm: Math.round(heightNum),
        weightKg: Math.round(weightNum * 10) / 10,
        fitness: {
          setupDone: true,
          goal: goalDraft,
          workoutFrequency: freqDraft,
          updatedAt: new Date().toISOString(),
        },
      });
      if (prefersReducedMotion) {
        setIsCalculating(false);
        setEditingSetup(false);
      }
    } catch {
      setIsCalculating(false);
    } finally {
      setSavingSetup(false);
    }
  };

  useEffect(() => {
    if (!isCalculating) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setIsCalculating(false);
      setEditingSetup(false);
      return;
    }

    const durationMs = 3600;
    const start = performance.now();
    let frameId = 0;
    let finishTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 1.35);
      const pct = Math.min(100, Math.round(eased * 100));
      setCalcProgress(pct);

      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        finishTimer = window.setTimeout(() => {
          setIsCalculating(false);
          setEditingSetup(false);
        }, 450);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(finishTimer);
    };
  }, [isCalculating]);

  const activeGoal: FitnessGoal = existingFitness?.goal ?? 'stable';
  const activeFreq: WorkoutFrequency =
    existingFitness?.workoutFrequency ?? 'moderate';

  const targets = useMemo(
    () =>
      calculateNutritionTargets({
        age: data.age ?? 22,
        gender: data.gender ?? 'Male',
        heightCm: data.heightCm ?? 172,
        weightKg: data.weightKg ?? 70,
        workoutFrequency: activeFreq,
        goal: activeGoal,
        customCalories: existingFitness?.customCalories,
        customProtein: existingFitness?.customProtein,
        customWaterMl: existingFitness?.customWaterMl,
      }),
    [
      data.age,
      data.gender,
      data.heightCm,
      data.weightKg,
      activeFreq,
      activeGoal,
      existingFitness?.customCalories,
      existingFitness?.customProtein,
      existingFitness?.customWaterMl,
    ]
  );

  const openEditTargetsModal = () => {
    setCustomCalDraft(String(targets.targetCalories));
    setCustomProDraft(String(targets.proteinGrams));
    setCustomWaterDraft(String(targets.waterGoalMl));
    setTargetEditError(null);
    setEditTargetsOpen(true);
  };

  const handleSaveCustomTargets = async () => {
    const calNum = parseInt(customCalDraft, 10);
    const proNum = parseInt(customProDraft, 10);
    const waterNum = parseInt(customWaterDraft, 10);

    if (Number.isNaN(calNum) || calNum < 800 || calNum > 8000) {
      setTargetEditError('Enter daily calories between 800 and 8,000 kcal.');
      return;
    }
    if (Number.isNaN(proNum) || proNum < 20 || proNum > 500) {
      setTargetEditError('Enter daily protein between 20 and 500g.');
      return;
    }
    if (Number.isNaN(waterNum) || waterNum < 500 || waterNum > 10000) {
      setTargetEditError('Enter daily water goal between 500 and 10,000 ml.');
      return;
    }

    setTargetEditError(null);
    await onSaveProfile({
      fitness: {
        setupDone: true,
        goal: activeGoal,
        workoutFrequency: activeFreq,
        customCalories: calNum,
        customProtein: proNum,
        customWaterMl: waterNum,
        updatedAt: new Date().toISOString(),
      },
    });
    setEditTargetsOpen(false);
  };

  const handleResetCustomTargets = async () => {
    setTargetEditError(null);
    await onSaveProfile({
      fitness: {
        setupDone: true,
        goal: activeGoal,
        workoutFrequency: activeFreq,
        updatedAt: new Date().toISOString(),
      },
    });
    setEditTargetsOpen(false);
  };

  const suggestedMeals = useMemo(
    () => buildSuggestedDietPlan(activeGoal, targets.targetCalories),
    [activeGoal, targets.targetCalories]
  );

  const selectedLogs = useMemo(
    () => data.fitnessLogs?.[selectedDateKey] ?? [],
    [data.fitnessLogs, selectedDateKey]
  );

  const totals = useMemo(() => {
    let calories = 0;
    let protein = 0;
    for (const item of selectedLogs) {
      calories += item.calories;
      protein += item.protein;
    }
    return {
      calories: Math.round(calories),
      protein: Math.round(protein * 10) / 10,
    };
  }, [selectedLogs]);

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return COMMON_FOODS.filter((item) => {
      if (foodCategory !== 'All' && item.category !== foodCategory) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [foodSearch, foodCategory]);

  const persistSelectedLogs = async (nextItems: MealLogItem[]) => {
    const currentLogs = { ...(data.fitnessLogs ?? {}) };
    if (nextItems.length === 0) {
      delete currentLogs[selectedDateKey];
    } else {
      currentLogs[selectedDateKey] = nextItems;
    }
    // Retain up to 365 days of history locally
    const trimmed = Object.fromEntries(
      Object.entries(currentLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    );
    await onSaveProfile({ fitnessLogs: trimmed });
  };

  const openMealModal = (meal: MealSlot) => {
    setActiveModalMeal(meal);
    setAddMode('foods');
    setFoodSearch('');
    setFoodCategory('All');
    setSelectedFood(COMMON_FOODS[0]);
    setFoodQty(getFoodDefaultAmount(COMMON_FOODS[0]));
    setAddedBanner(null);
    setCustomName('');
    setCustomUnit('serving');
    setCustomQty('1');
    setCustomCalories('');
    setCustomProtein('');
    setCustomError(null);
    setDetectingFood(false);
    setCustomAutoNote(null);
  };

  useEffect(() => {
    if (!addedBanner || !activeModalMeal) return;
    const timer = window.setTimeout(() => {
      setAddedBanner(null);
      setActiveModalMeal(null);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [addedBanner, activeModalMeal]);

  const handleAutoDetectCustomFood = async () => {
    const query = customName.trim();
    if (!query) {
      setCustomError('Enter a food name first (e.g. 1 egg, besan chilla, 250ml milk).');
      return;
    }

    setCustomError(null);
    setCustomAutoNote(null);
    setDetectingFood(true);
    try {
      let accessToken = '';
      if (isSupabaseConfigured && supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token ?? '';
        if (!accessToken) {
          setCustomError(
            'Sign in from Profile to use AI Auto-Detect, or enter calories manually.'
          );
          return;
        }
      }

      const res = await fetch('/api/food-lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ query }),
      });
      const rawText = await res.text();
      let dataRes: {
        name?: string;
        quantity?: number;
        unit?: 'serving' | 'g' | 'ml';
        caloriesPerRef?: number;
        proteinPerRef?: number;
        error?: string;
      } = {};
      try {
        dataRes = JSON.parse(rawText) as typeof dataRes;
      } catch {
        dataRes = { error: `Server error (${res.status}). Please try again.` };
      }
      if (!res.ok) {
        setCustomError(dataRes.error ?? 'Could not estimate macros right now.');
        return;
      }

      if (dataRes.name) setCustomName(dataRes.name);
      if (dataRes.unit) setCustomUnit(dataRes.unit);
      if (typeof dataRes.quantity === 'number') {
        setCustomQty(String(dataRes.quantity));
      }
      if (typeof dataRes.caloriesPerRef === 'number') {
        setCustomCalories(String(dataRes.caloriesPerRef));
      }
      if (typeof dataRes.proteinPerRef === 'number') {
        setCustomProtein(String(dataRes.proteinPerRef));
      }
      setCustomAutoNote('AI estimated — feel free to adjust before adding.');
    } catch {
      setCustomError('Network error while estimating food macros.');
    } finally {
      setDetectingFood(false);
    }
  };

  const handleAddCommonFood = async () => {
    if (!activeModalMeal || !selectedFood || foodQty <= 0) return;
    const { calories, protein } = computeFoodMacros(selectedFood, foodQty);
    const savedUnitLabel = selectedFood.measureUnit ?? selectedFood.unitLabel;

    const newItem: MealLogItem = {
      id: makeMealId(),
      meal: activeModalMeal,
      name: selectedFood.name,
      quantity: foodQty,
      unitLabel: savedUnitLabel,
      calories,
      protein,
    };

    await persistSelectedLogs([...selectedLogs, newItem]);
    const shortName = selectedFood.name.split(' (')[0];
    const qtyLabel = selectedFood.measureUnit
      ? `${formatQty(foodQty)} ${selectedFood.measureUnit} ${shortName}`
      : `${formatQty(foodQty)}× ${shortName}`;
    setAddedBanner(`Added ${qtyLabel} (${calories} kcal · ${protein}g P)`);
    setFoodQty(getFoodDefaultAmount(selectedFood));
  };

  const handleAddCustomFood = async () => {
    if (!activeModalMeal) return;
    const name = customName.trim();
    const qty = parseFloat(customQty);
    const calRef = parseFloat(customCalories);
    const proRef = parseFloat(customProtein || '0');

    if (!name) {
      setCustomError('Enter a food name.');
      return;
    }
    if (Number.isNaN(qty) || qty <= 0) {
      setCustomError(
        customUnit === 'serving'
          ? 'Enter a valid quantity.'
          : `Enter valid ${customUnit} amount.`
      );
      return;
    }
    if (Number.isNaN(calRef) || calRef < 0) {
      setCustomError(
        customUnit === 'serving'
          ? 'Enter valid calories per serving.'
          : `Enter valid calories per 100${customUnit}.`
      );
      return;
    }
    if (Number.isNaN(proRef) || proRef < 0) {
      setCustomError('Enter valid protein grams.');
      return;
    }

    const factor = customUnit === 'serving' ? qty : qty / 100;
    const calories = Math.round(calRef * factor);
    const protein = Math.round(proRef * factor * 10) / 10;

    const newItem: MealLogItem = {
      id: makeMealId(),
      meal: activeModalMeal,
      name,
      quantity: qty,
      unitLabel: customUnit,
      calories,
      protein,
    };

    setCustomError(null);
    await persistSelectedLogs([...selectedLogs, newItem]);
    const label =
      customUnit === 'serving'
        ? `${formatQty(qty)}× ${name}`
        : `${formatQty(qty)} ${customUnit} ${name}`;
    setAddedBanner(`Added ${label} (${calories} kcal · ${protein}g P)`);
    setCustomName('');
    setCustomQty(customUnit === 'serving' ? '1' : '100');
    setCustomCalories('');
    setCustomProtein('');
    setCustomAutoNote(null);
  };

  const handleRemoveMealItem = async (id: string) => {
    await persistSelectedLogs(selectedLogs.filter((item) => item.id !== id));
  };

  const handleOpenEditItem = (item: MealLogItem) => {
    setEditingItem(item);
    setEditItemQty(item.quantity);
  };

  const handleSaveEditedItem = async () => {
    if (!editingItem || editItemQty <= 0) return;
    const baseQty = editingItem.quantity > 0 ? editingItem.quantity : 1;
    const ratio = editItemQty / baseQty;
    const updatedItem: MealLogItem = {
      ...editingItem,
      quantity: Math.round(editItemQty * 10) / 10,
      calories: Math.round(editingItem.calories * ratio),
      protein: Math.round(editingItem.protein * ratio * 10) / 10,
    };
    await persistSelectedLogs(
      selectedLogs.map((item) => (item.id === editingItem.id ? updatedItem : item))
    );
    setEditingItem(null);
  };

  const handleCopyYesterdayMeal = async (slot: MealSlot) => {
    const yesterdayKey = addDaysToKey(selectedDateKey, -1);
    const yesterdayItems = (data.fitnessLogs?.[yesterdayKey] ?? []).filter(
      (item) => item.meal === slot
    );
    if (yesterdayItems.length === 0) return;
    const cloned: MealLogItem[] = yesterdayItems.map((item) => ({
      ...item,
      id: makeMealId(),
      meal: slot,
    }));
    await persistSelectedLogs([...selectedLogs, ...cloned]);
  };

  const handleAdjustWater = async (deltaMl: number) => {
    const currentLogs = { ...(data.waterLogs ?? {}) };
    const currentVal = currentLogs[selectedDateKey] ?? 0;
    const nextVal = Math.max(0, Math.min(8000, currentVal + deltaMl));
    if (nextVal === 0) {
      delete currentLogs[selectedDateKey];
    } else {
      currentLogs[selectedDateKey] = nextVal;
    }
    const trimmed = Object.fromEntries(
      Object.entries(currentLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    );
    await onSaveProfile({ waterLogs: trimmed });
  };

  const handleSaveWeightLog = async () => {
    const parsed = parseFloat(newWeightDraft);
    if (Number.isNaN(parsed) || parsed < 30 || parsed > 250) return;
    const rounded = Math.round(parsed * 10) / 10;
    const existingList = [...(data.weightLogs ?? [])];
    const withoutDate = existingList.filter((w) => w.date !== selectedDateKey);
    const nextWeights: WeightLogEntry[] = [
      ...withoutDate,
      { date: selectedDateKey, weightKg: rounded },
    ]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-60);

    const latestWeight = nextWeights[nextWeights.length - 1]?.weightKg;
    const patch: Partial<OnboardingData> = { weightLogs: nextWeights };
    if (latestWeight !== undefined && latestWeight !== data.weightKg) {
      patch.weightKg = latestWeight;
    }

    await onSaveProfile(patch);
    setWeightSavedBanner(true);
  };

  const handleLogSuggestedMeal = async (meal: MealSlot) => {
    const plan = suggestedMeals.find((m) => m.meal === meal);
    if (!plan) return;
    const additions: MealLogItem[] = plan.items.map((item) => ({
      id: makeMealId(),
      meal,
      ...item,
    }));
    await persistSelectedLogs([...selectedLogs, ...additions]);
    setHubTab('tracker');
  };

  // Loading / Calculating Screen after submitting setup questions
  if (isCalculating) {
    const goalOption =
      FITNESS_GOAL_OPTIONS.find((g) => g.value === goalDraft) ??
      FITNESS_GOAL_OPTIONS[1];
    const freqOption =
      WORKOUT_FREQUENCY_OPTIONS.find((f) => f.value === freqDraft) ??
      WORKOUT_FREQUENCY_OPTIONS[2];

    const stages = [
      {
        label: `Calculating BMR (${weightDraft} kg, ${heightDraft} cm, Age ${ageDraft})`,
        threshold: 35,
      },
      {
        label: `Applying workout pace (${freqOption.label}) for ${goalOption.label}`,
        threshold: 72,
      },
      {
        label: 'Building your maintenance, target calories & diet plan',
        threshold: 100,
      },
    ];

    return (
      <section className="screen tab-screen" aria-label="Calculating fitness plan">
        <div className="step-top step-top-spaced">
          <button
            type="button"
            className="back"
            onClick={() => {
              setIsCalculating(false);
              setEditingSetup(true);
            }}
            aria-label="Go back to edit answers"
          >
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
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <span className="step-label">Analyzing Answers</span>
        </div>

        <div className="calc-phase">
          <h2 className="q-title">Calculating your fitness plan...</h2>
          <p className="q-sub">
            Turning your details into daily calorie, protein, and diet targets.
          </p>

          <div className="calc-progress-wrap">
            <div className="calc-progress-head">
              <span>{calcProgress >= 100 ? 'Complete' : 'Processing'}</span>
              <span className="calc-pct">{calcProgress}%</span>
            </div>
            <div
              className="calc-bar"
              role="progressbar"
              aria-valuenow={calcProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="calc-bar-fill"
                style={{ width: `${calcProgress}%` }}
              />
            </div>
          </div>

          <div className="calc-steps">
            {stages.map((stage, idx) => {
              const prevThreshold = idx === 0 ? 0 : stages[idx - 1].threshold;
              const stageDone = calcProgress >= stage.threshold;
              const stageActive = !stageDone && calcProgress >= prevThreshold;

              return (
                <div
                  key={stage.label}
                  className={`calc-step-row${stageDone ? ' done' : stageActive ? ' active' : ''}`}
                >
                  <span className="calc-step-icon" aria-hidden="true">
                    {stageDone && (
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
                  <span>{stage.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="footer-area">
          <button type="button" className="cta" disabled>
            Calculating...
          </button>
        </div>
      </section>
    );
  }

  // First-time Fitness Setup (or Editing Setup)
  if (!isSetupComplete || editingSetup) {
    return (
      <section className="screen tab-screen" aria-label="Fitness Calculator Setup">
        <div className="fitness-header-row">
          <div>
            <h2 className="workouts-heading">
              {editingSetup ? 'Update Fitness Plan' : 'Fitness Setup'}
            </h2>
            <p className="q-sub" style={{ marginBottom: 0 }}>
              {editingSetup
                ? 'Adjust your weight, goal, or training frequency.'
                : 'Answer once to calculate your daily calories, protein & diet plan.'}
            </p>
          </div>
          {editingSetup && (
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => setEditingSetup(false)}
            >
              Cancel
            </button>
          )}
        </div>

        <div className="fitness-setup-stack">
          {autoCapturedFields.length > 0 && !editingSetup && (
            <div className="fitness-autocapture-banner">
              <span className="fitness-autocapture-badge">Auto-captured</span>
              <span>{autoCapturedFields.join(' · ')}</span>
            </div>
          )}

          {/* 1. Fitness Goal */}
          <div className="fitness-card">
            <div className="fitness-card-title">1. What is your fitness goal?</div>
            <div className="fitness-goal-grid" role="radiogroup" aria-label="Fitness goal">
              {FITNESS_GOAL_OPTIONS.map((opt) => {
                const selected = goalDraft === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`fitness-choice-card${selected ? ' active' : ''}`}
                    onClick={() => setGoalDraft(opt.value)}
                  >
                    <div className="fitness-choice-title">{opt.label}</div>
                    <div className="fitness-choice-desc">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Workout Frequency */}
          <div className="fitness-card">
            <div className="fitness-card-title">
              2. How often do you work out?
            </div>
            <div
              className="fitness-freq-list"
              role="radiogroup"
              aria-label="Workout frequency"
            >
              {WORKOUT_FREQUENCY_OPTIONS.map((opt) => {
                const selected = freqDraft === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`fitness-freq-row${selected ? ' active' : ''}`}
                    onClick={() => setFreqDraft(opt.value)}
                  >
                    <div>
                      <div className="fitness-freq-label">{opt.label}</div>
                      <div className="fitness-freq-desc">{opt.desc}</div>
                    </div>
                    <span className="fitness-radio-dot" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Body Metrics */}
          <div className="fitness-card">
            <div className="fitness-card-title">
              3. Body measurements
              {autoCapturedFields.length > 0 && (
                <span className="fitness-title-note">Pre-filled where saved</span>
              )}
            </div>

            <div className="fitness-field-label">Gender</div>
            <div className="fitness-pill-row" role="radiogroup" aria-label="Gender">
              {GENDERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={genderDraft === g}
                  className={`fitness-pill${genderDraft === g ? ' active' : ''}`}
                  onClick={() => setGenderDraft(g)}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="fitness-metrics-grid">
              <label className="fitness-input-group">
                <span>Age (yrs)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={13}
                  max={85}
                  value={ageDraft}
                  onChange={(e) => setAgeDraft(e.target.value)}
                />
              </label>

              <label className="fitness-input-group">
                <span>Height (cm)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={110}
                  max={240}
                  value={heightDraft}
                  onChange={(e) => setHeightDraft(e.target.value)}
                />
              </label>

              <label className="fitness-input-group">
                <span>Weight (kg)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={30}
                  max={250}
                  step="0.5"
                  value={weightDraft}
                  onChange={(e) => setWeightDraft(e.target.value)}
                />
              </label>
            </div>
          </div>

          {setupError && (
            <div className="auth-error" role="alert">
              {setupError}
            </div>
          )}

          <button
            type="button"
            className="cta"
            disabled={savingSetup}
            onClick={handleSaveSetup}
          >
            {savingSetup
              ? 'Saving...'
              : editingSetup
                ? 'Save Updated Plan'
                : 'Calculate My Calories & Plan'}
          </button>
        </div>
      </section>
    );
  }

  // Calculated Hub View
  const goalMeta =
    FITNESS_GOAL_OPTIONS.find((g) => g.value === activeGoal) ??
    FITNESS_GOAL_OPTIONS[1];
  const freqMeta =
    WORKOUT_FREQUENCY_OPTIONS.find((f) => f.value === activeFreq) ??
    WORKOUT_FREQUENCY_OPTIONS[2];

  const calPct = Math.min(
    100,
    Math.round((totals.calories / Math.max(1, targets.targetCalories)) * 100)
  );
  const proPct = Math.min(
    100,
    Math.round((totals.protein / Math.max(1, targets.proteinGrams)) * 100)
  );
  const calRemaining = targets.targetCalories - totals.calories;
  const proRemaining = Math.max(
    0,
    Math.round((targets.proteinGrams - totals.protein) * 10) / 10
  );
  const waterGoalMl = targets.waterGoalMl;
  const selectedWaterMl = data.waterLogs?.[selectedDateKey] ?? 0;
  const waterPct = Math.min(
    100,
    Math.round((selectedWaterMl / Math.max(1, waterGoalMl)) * 100)
  );
  const yesterdayKey = addDaysToKey(selectedDateKey, -1);
  const yesterdayLogs = data.fitnessLogs?.[yesterdayKey] ?? [];
  const weightHistory = useMemo(() => {
    const list = [...(data.weightLogs ?? [])].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    return list;
  }, [data.weightLogs]);

  const selectedDateWeight = weightHistory.find(
    (w) => w.date === selectedDateKey
  )?.weightKg;
  const fallbackWeightForDate = [...weightHistory]
    .reverse()
    .find((w) => w.date <= selectedDateKey)?.weightKg;
  const displayWeightForDate =
    selectedDateWeight ?? fallbackWeightForDate ?? data.weightKg ?? 70;

  useEffect(() => {
    setNewWeightDraft(String(displayWeightForDate));
  }, [selectedDateKey, displayWeightForDate]);

  useEffect(() => {
    if (!weightSavedBanner) return;
    const id = window.setTimeout(() => setWeightSavedBanner(false), 1800);
    return () => window.clearTimeout(id);
  }, [weightSavedBanner]);

  const selectedHealth = data.healthLogs?.[selectedDateKey];

  const handleRunSampleHealthSync = async () => {
    const currentHealth = { ...(data.healthLogs ?? {}) };
    currentHealth[selectedDateKey] = {
      steps: 6500,
      activeCalories: 280,
      syncedAt: new Date().toISOString(),
    };
    const trimmed = Object.fromEntries(
      Object.entries(currentHealth)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 365)
    );
    await onSaveProfile({ healthLogs: trimmed });
    setHealthGuideOpen(false);
  };
  const isViewingToday = selectedDateKey === todayKey;
  const selectedShortDate = parseDateKey(selectedDateKey).toLocaleDateString(
    'en-US',
    { month: 'short', day: 'numeric' }
  );
  const todayDateObj = parseDateKey(todayKey);
  const isAtCurrentCalMonth =
    calendarMonth.year === todayDateObj.getFullYear() &&
    calendarMonth.month === todayDateObj.getMonth();

  const calFirstOfMonth = new Date(
    calendarMonth.year,
    calendarMonth.month,
    1
  );
  const calDaysInMonth = new Date(
    calendarMonth.year,
    calendarMonth.month + 1,
    0
  ).getDate();
  const calLeadingBlanks = calFirstOfMonth.getDay();
  const calMonthLabel = calFirstOfMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <section className="screen tab-screen" aria-label="Fitness & Nutrition">
      <div className="fitness-header-row">
        <div>
          <h2 className="workouts-heading">Fitness</h2>
          <p className="fitness-subtitle-meta">
            {goalMeta.label} · {freqMeta.label} · {data.weightKg ?? 70} kg
          </p>
        </div>
        <button type="button" className="icon-pill-btn" onClick={openEditSetup}>
          Edit Plan
        </button>
      </div>

      {/* Date Navigation + Calendar Picker */}
      <div className="fitness-date-bar" aria-label="Select date">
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
          onClick={() => {
            const d = parseDateKey(selectedDateKey);
            setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
            setCalendarOpen(true);
          }}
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
          <span>{formatDateBarLabel(selectedDateKey, todayKey)}</span>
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

      {/* Hero Target Summary Card */}
      <div className="fitness-hero-card">
        <div className="fitness-hero-top">
          <div>
            <div className="fitness-hero-kicker-row">
              <div className="fitness-hero-kicker">
                Daily Target ({goalMeta.shortLabel})
                {targets.isCustomTarget && (
                  <span className="fitness-custom-tag">Edited</span>
                )}
              </div>
              <button
                type="button"
                className="fitness-hero-edit-btn"
                aria-label="Edit calorie and protein targets"
                title="Edit calories & protein targets"
                onClick={openEditTargetsModal}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </button>
            </div>
            <div className="fitness-hero-big">
              {targets.targetCalories.toLocaleString()} <span>kcal</span>
            </div>
            <div className="fitness-hero-sub">
              Maintenance: {targets.maintenanceCalories.toLocaleString()} kcal{' '}
              {targets.calorieDelta < 0
                ? `(${targets.calorieDelta} kcal deficit)`
                : targets.calorieDelta > 0
                  ? `(+${targets.calorieDelta} kcal surplus)`
                  : '(Balanced)'}
            </div>
          </div>

          <div className="fitness-protein-badge">
            <strong>{targets.proteinGrams}g</strong>
            <span>Protein / day</span>
          </div>
        </div>

        {/* Selected Day's Progress Bars */}
        <div className="fitness-progress-stack">
          <div className="fitness-progress-item">
            <div className="fitness-progress-head">
              <span>
                {isViewingToday
                  ? 'Calories today'
                  : `Calories (${selectedShortDate})`}
              </span>
              <strong>
                {totals.calories.toLocaleString()} /{' '}
                {targets.targetCalories.toLocaleString()} kcal (
                {calRemaining >= 0
                  ? `${calRemaining} left`
                  : `${Math.abs(calRemaining)} over`}
                )
              </strong>
            </div>
            <div className="fitness-bar-track">
              <div
                className="fitness-bar-fill"
                style={{ width: `${calPct}%` }}
              />
            </div>
          </div>

          <div className="fitness-progress-item">
            <div className="fitness-progress-head">
              <span>
                {isViewingToday
                  ? 'Protein today'
                  : `Protein (${selectedShortDate})`}
              </span>
              <strong>
                {totals.protein}g / {targets.proteinGrams}g (
                {proRemaining > 0 ? `${proRemaining}g left` : 'Target hit!'})
              </strong>
            </div>
            <div className="fitness-bar-track">
              <div
                className="fitness-bar-fill fitness-bar-protein"
                style={{ width: `${proPct}%` }}
              />
            </div>
          </div>

          <div className="fitness-progress-item">
            <div className="fitness-progress-head">
              <span>
                {isViewingToday
                  ? 'Water today'
                  : `Water (${selectedShortDate})`}
              </span>
              <strong>
                {selectedWaterMl.toLocaleString()} /{' '}
                {waterGoalMl.toLocaleString()} ml
              </strong>
            </div>
            <div className="fitness-bar-track">
              <div
                className="fitness-bar-fill fitness-bar-water"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="fitness-water-actions">
              <button
                type="button"
                className="fitness-water-chip"
                onClick={() => handleAdjustWater(250)}
              >
                +250 ml
              </button>
              <button
                type="button"
                className="fitness-water-chip"
                onClick={() => handleAdjustWater(500)}
              >
                +500 ml
              </button>
              {selectedWaterMl > 0 && (
                <button
                  type="button"
                  className="fitness-water-chip"
                  onClick={() => handleAdjustWater(-250)}
                >
                  &minus;250 ml
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Weight Progress inside Main Card */}
          <div className="fitness-hero-weight">
            <button
              type="button"
              className="fitness-hero-weight-toggle"
              aria-expanded={weightExpanded}
              onClick={() => {
                setNewWeightDraft(String(displayWeightForDate));
                setWeightExpanded((v) => !v);
              }}
            >
              <span className="fitness-hero-weight-label">
                <span>Weight progress</span>
                <strong>
                  {isViewingToday
                    ? `${data.weightKg ?? 70} kg`
                    : selectedDateWeight !== undefined
                      ? `${selectedShortDate}: ${selectedDateWeight} kg`
                      : `Latest: ${data.weightKg ?? 70} kg`}
                  {weightHistory.length >= 2 && (() => {
                    const diff =
                      Math.round(
                        (weightHistory[weightHistory.length - 1].weightKg -
                          weightHistory[0].weightKg) *
                          10
                      ) / 10;
                    const sign = diff > 0 ? '+' : '';
                    return ` · ${sign}${diff} kg`;
                  })()}
                </strong>
              </span>
              <svg
                className={`fitness-hero-chevron${weightExpanded ? ' open' : ''}`}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {weightExpanded && (
              <div className="fitness-hero-weight-panel">
                <div className="fitness-hero-weight-form">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={30}
                    max={250}
                    step="0.1"
                    aria-label="Log weight in kg"
                    value={newWeightDraft}
                    onChange={(e) => setNewWeightDraft(e.target.value)}
                  />
                  <span>kg</span>
                  <button
                    type="button"
                    className="fitness-water-chip"
                    onClick={handleSaveWeightLog}
                  >
                    {weightSavedBanner
                      ? 'Saved ✓'
                      : isViewingToday
                        ? 'Save Today'
                        : `Save (${selectedShortDate})`}
                  </button>
                </div>

                {weightHistory.length > 0 ? (
                  (() => {
                    const recent = weightHistory.slice(-10);
                    const weights = recent.map((w) => w.weightKg);
                    const minW = Math.min(...weights);
                    const maxW = Math.max(...weights);
                    const span = Math.max(0.5, maxW - minW);
                    const width = 280;
                    const height = 56;
                    const padX = 12;
                    const padY = 10;

                    const pts = recent.map((entry, idx) => {
                      const x =
                        recent.length === 1
                          ? width / 2
                          : padX + (idx / (recent.length - 1)) * (width - padX * 2);
                      const y =
                        padY +
                        (1 - (entry.weightKg - minW) / span) * (height - padY * 2);
                      return { x, y, ...entry };
                    });
                    const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');

                    return (
                      <div className="fitness-hero-weight-chart">
                        <svg
                          viewBox={`0 0 ${width} ${height}`}
                          className="fitness-hero-weight-svg"
                          aria-label="Weight trend chart"
                        >
                          {pts.length >= 2 && (
                            <polyline
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={polyline}
                            />
                          )}
                          {pts.map((p) => (
                            <circle
                              key={p.date}
                              cx={p.x}
                              cy={p.y}
                              r={p.date === selectedDateKey ? 5 : 3.5}
                            />
                          ))}
                        </svg>
                        <div className="fitness-hero-weight-ticks">
                          <span>
                            {parseDateKey(recent[0].date).toLocaleDateString(
                              'en-US',
                              { month: 'short', day: 'numeric' }
                            )}
                            : {recent[0].weightKg} kg
                          </span>
                          {recent.length > 1 && (
                            <span>
                              {parseDateKey(
                                recent[recent.length - 1].date
                              ).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                              : {recent[recent.length - 1].weightKg} kg
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="fitness-hero-weight-empty">
                    Log today&apos;s weight above to start tracking your progress graph.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="fitness-macro-row">
          <span>BMR {targets.bmr} kcal</span>
          <span>Carbs ~{targets.carbsGrams}g</span>
          <span>Fats ~{targets.fatGrams}g</span>
        </div>
      </div>

      {healthSyncBanner && (
        <div className="fitness-health-toast" role="status">
          <span>{healthSyncBanner}</span>
          {onDismissHealthBanner && (
            <button
              type="button"
              className="fitness-remove-btn"
              aria-label="Dismiss health sync message"
              onClick={onDismissHealthBanner}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Apple Health Shortcut Sync Strip */}
      <div className="fitness-health-strip">
        <div className="fitness-health-info">
          <div className="fitness-health-title">
            <span className="fitness-health-heart" aria-hidden="true">
              ♥
            </span>
            <span>Apple Health</span>
          </div>
          <div className="fitness-health-meta">
            {selectedHealth &&
            (selectedHealth.steps !== undefined ||
              selectedHealth.activeCalories !== undefined) ? (
              <>
                {selectedHealth.steps !== undefined && (
                  <span>
                    <strong>{selectedHealth.steps.toLocaleString()}</strong> steps
                  </span>
                )}
                {selectedHealth.steps !== undefined &&
                  selectedHealth.activeCalories !== undefined && (
                    <span> · </span>
                  )}
                {selectedHealth.activeCalories !== undefined && (
                  <span>
                    <strong>
                      {selectedHealth.activeCalories.toLocaleString()}
                    </strong>{' '}
                    kcal burned
                  </span>
                )}
              </>
            ) : (
              <span>
                {isViewingToday
                  ? 'Link iPhone Shortcuts to sync steps & burned kcal'
                  : `No Apple Health data synced for ${selectedShortDate}`}
              </span>
            )}
          </div>
        </div>
        <div className="fitness-health-actions">
          <a
            href="shortcuts://run-shortcut?name=ClearPath%20Health%20Sync"
            className="fitness-add-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              textDecoration: 'none',
            }}
          >
            Sync
          </a>
          <button
            type="button"
            className="fitness-repeat-btn"
            onClick={() => {
              setCopiedHealthUrl(false);
              setHealthGuideOpen(true);
            }}
          >
            Setup
          </button>
        </div>
      </div>

      {/* Sub-navigation between Selected Day's Meal Tracker and Suggested Diet */}
      <div className="fitness-seg" role="tablist" aria-label="Fitness view">
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'tracker'}
          className={`fitness-seg-btn${hubTab === 'tracker' ? ' active' : ''}`}
          onClick={() => setHubTab('tracker')}
        >
          {isViewingToday ? "Today's Meals" : `Meals · ${selectedShortDate}`}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'diet'}
          className={`fitness-seg-btn${hubTab === 'diet' ? ' active' : ''}`}
          onClick={() => setHubTab('diet')}
        >
          Suggested Diet
        </button>
      </div>

      {hubTab === 'tracker' ? (
        <div className="fitness-meals-stack">
          {MEAL_SLOTS.map((slot) => {
            const slotItems = selectedLogs.filter((item) => item.meal === slot);
            const yesterdaySlotItems = yesterdayLogs.filter(
              (item) => item.meal === slot
            );
            const slotCalories = slotItems.reduce((s, i) => s + i.calories, 0);
            const slotProtein =
              Math.round(slotItems.reduce((s, i) => s + i.protein, 0) * 10) / 10;

            return (
              <div key={slot} className="fitness-meal-card">
                <div className="fitness-meal-head">
                  <div>
                    <div className="fitness-meal-title">{slot}</div>
                    <div className="fitness-meal-meta">
                      {slotItems.length > 0
                        ? `${slotCalories} kcal · ${slotProtein}g protein`
                        : 'Nothing added yet'}
                    </div>
                  </div>
                  <div className="fitness-meal-head-actions">
                    {slotItems.length === 0 && yesterdaySlotItems.length > 0 && (
                      <button
                        type="button"
                        className="fitness-repeat-btn"
                        onClick={() => handleCopyYesterdayMeal(slot)}
                      >
                        Copy Yesterday
                      </button>
                    )}
                    <button
                      type="button"
                      className="fitness-add-btn"
                      onClick={() => openMealModal(slot)}
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {slotItems.length > 0 && (
                  <div className="fitness-meal-items">
                    {slotItems.map((item) => (
                      <div
                        key={item.id}
                        className="fitness-meal-item fitness-meal-item-clickable"
                        role="button"
                        tabIndex={0}
                        aria-label={`Edit ${item.name}`}
                        onClick={() => handleOpenEditItem(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenEditItem(item);
                          }
                        }}
                      >
                        <div className="fitness-meal-item-main">
                          <span className="fitness-meal-item-name">
                            {formatMealItemTitle(item)}
                          </span>
                          <span className="fitness-meal-item-sub">
                            {item.calories} kcal · {item.protein}g protein · Tap to edit
                          </span>
                        </div>
                        <button
                          type="button"
                          className="fitness-remove-btn"
                          aria-label={`Remove ${item.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemoveMealItem(item.id);
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="fitness-meals-stack">
          <p className="fitness-diet-intro">
            Sample daily plan tailored for <strong>{goalMeta.label}</strong> (~
            {targets.targetCalories.toLocaleString()} kcal,{' '}
            {targets.proteinGrams}g protein target). Tap{' '}
            <strong>+ Log Meal</strong> to add a meal directly to today&apos;s
            tracker, or customize with your own foods.
          </p>

          {suggestedMeals.map((plan) => (
            <div key={plan.meal} className="fitness-meal-card">
              <div className="fitness-meal-head">
                <div>
                  <div className="fitness-meal-title">
                    {plan.meal} · {plan.title}
                  </div>
                  <div className="fitness-meal-meta">
                    {plan.totalCalories} kcal · {plan.totalProtein}g protein
                  </div>
                </div>
                <button
                  type="button"
                  className="fitness-add-btn"
                  onClick={() => handleLogSuggestedMeal(plan.meal)}
                >
                  + Log Meal
                </button>
              </div>
              <div className="fitness-diet-summary">{plan.summary}</div>
            </div>
          ))}
        </div>
      )}

      {/* Add Food Modal */}
      {activeModalMeal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Add food to ${activeModalMeal}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModalMeal(null);
          }}
        >
          <div className="modal-card fitness-modal-card">
            <div className="fitness-modal-head">
              <div>
                <h3 className="q-title" style={{ fontSize: '21px', marginBottom: '2px' }}>
                  Add to {activeModalMeal}
                </h3>
                <p className="fitness-modal-sub">
                  Pick foods (e.g. 3 rotis, 3 eggs) or enter custom macros
                </p>
              </div>
              <button
                type="button"
                className="fitness-remove-btn"
                aria-label="Close food modal"
                onClick={() => setActiveModalMeal(null)}
              >
                ✕
              </button>
            </div>

            {addedBanner && (
              <div className="saved-banner" style={{ marginTop: 0 }}>
                {addedBanner}
              </div>
            )}

            <div className="fitness-seg" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`fitness-seg-btn${addMode === 'foods' ? ' active' : ''}`}
                onClick={() => {
                  setAddMode('foods');
                  setAddedBanner(null);
                }}
              >
                Quick Food List
              </button>
              <button
                type="button"
                className={`fitness-seg-btn${addMode === 'custom' ? ' active' : ''}`}
                onClick={() => {
                  setAddMode('custom');
                  setAddedBanner(null);
                }}
              >
                Custom Food
              </button>
            </div>

            {addMode === 'foods' ? (
              <>
                <input
                  type="search"
                  className="fitness-search-input"
                  placeholder="Search (e.g. roti, egg, paneer, chicken, dal...)"
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                />

                <div className="fitness-cat-scroll">
                  {FOOD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`fitness-cat-pill${foodCategory === cat ? ' active' : ''}`}
                      onClick={() => setFoodCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="fitness-food-list">
                  {filteredFoods.map((food) => {
                    const isSelected = selectedFood?.id === food.id;
                    const unitSummary = food.measureUnit
                      ? `Per ${food.measureAmount} ${food.measureUnit} (enter any ${food.measureUnit})`
                      : `Per 1 ${food.unitLabel}`;
                    return (
                      <button
                        key={food.id}
                        type="button"
                        className={`fitness-food-row${isSelected ? ' active' : ''}`}
                        onClick={() => {
                          setSelectedFood(food);
                          setFoodQty(getFoodDefaultAmount(food));
                          setAddedBanner(null);
                        }}
                      >
                        <div>
                          <div className="fitness-food-name">{food.name}</div>
                          <div className="fitness-food-unit">{unitSummary}</div>
                        </div>
                        <div className="fitness-food-macros">
                          <strong>{food.calories} kcal</strong>
                          <span>{food.protein}g P</span>
                        </div>
                      </button>
                    );
                  })}
                  {filteredFoods.length === 0 && (
                    <div className="fitness-food-empty">
                      No matching food found. Switch to &ldquo;Custom Food&rdquo; above to add it manually.
                    </div>
                  )}
                </div>

                {selectedFood && (() => {
                  const preview = computeFoodMacros(selectedFood, foodQty);
                  const step = selectedFood.measureStep ?? 0.5;
                  const minAmount = selectedFood.measureUnit ? 5 : 0.5;
                  const maxAmount = selectedFood.measureUnit ? 3000 : 20;
                  const presets = selectedFood.measurePresets ?? [1, 2, 3, 4];

                  return (
                    <div className="fitness-qty-box">
                      <div className="fitness-qty-top">
                        <div>
                          <div className="fitness-food-name">
                            {selectedFood.name}
                          </div>
                          <div className="fitness-food-unit">
                            {preview.calories} kcal · {preview.protein}g protein
                          </div>
                        </div>
                        <div className="fitness-qty-stepper">
                          <button
                            type="button"
                            onClick={() =>
                              setFoodQty((q) =>
                                Math.max(
                                  minAmount,
                                  Math.round((q - step) * 10) / 10
                                )
                              )
                            }
                            aria-label="Decrease amount"
                          >
                            &minus;
                          </button>
                          <div className="fitness-qty-input-wrap">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={minAmount}
                              max={maxAmount}
                              step={step}
                              className="fitness-qty-input"
                              aria-label={
                                selectedFood.measureUnit
                                  ? `Amount in ${selectedFood.measureUnit}`
                                  : 'Quantity'
                              }
                              value={foodQty || ''}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setFoodQty(
                                  Number.isNaN(val)
                                    ? 0
                                    : Math.min(maxAmount, Math.max(0, val))
                                );
                              }}
                            />
                            <span className="fitness-qty-unit">
                              {selectedFood.measureUnit ?? '×'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFoodQty((q) =>
                                Math.min(
                                  maxAmount,
                                  Math.round((q + step) * 10) / 10
                                )
                              )
                            }
                            aria-label="Increase amount"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="fitness-qty-presets">
                        {presets.map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`fitness-preset-chip${foodQty === n ? ' active' : ''}`}
                            onClick={() => setFoodQty(n)}
                          >
                            {selectedFood.measureUnit
                              ? `${n} ${selectedFood.measureUnit}`
                              : `${n}×`}
                          </button>
                        ))}
                      </div>

                      <div className="fitness-modal-actions">
                        <button
                          type="button"
                          className="cta"
                          disabled={foodQty <= 0}
                          onClick={handleAddCommonFood}
                        >
                          Add to {activeModalMeal}
                        </button>
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => setActiveModalMeal(null)}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="fitness-custom-form">
                <div className="fitness-input-group">
                  <span>Food or Meal Description</span>
                  <div className="fitness-detect-row">
                    <input
                      type="text"
                      placeholder="e.g. 1 egg, besan chilla, 250ml milk"
                      value={customName}
                      onChange={(e) => {
                        setCustomName(e.target.value);
                        setCustomAutoNote(null);
                        setAddedBanner(null);
                      }}
                    />
                    <button
                      type="button"
                      className="fitness-detect-btn"
                      disabled={detectingFood || !customName.trim()}
                      onClick={handleAutoDetectCustomFood}
                    >
                      {detectingFood ? 'Detecting...' : 'Auto-Detect'}
                    </button>
                  </div>
                </div>

                {customAutoNote && (
                  <div className="fitness-auto-note">{customAutoNote}</div>
                )}

                <div className="fitness-field-label">Measure in</div>
                <div className="fitness-pill-row" role="radiogroup" aria-label="Custom food unit">
                  {(['serving', 'ml', 'g'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      role="radio"
                      aria-checked={customUnit === unit}
                      className={`fitness-pill${customUnit === unit ? ' active' : ''}`}
                      onClick={() => {
                        setCustomUnit(unit);
                        setCustomQty(unit === 'serving' ? '1' : '100');
                      }}
                    >
                      {unit === 'serving'
                        ? 'Servings'
                        : unit === 'ml'
                          ? 'ml (Liquid)'
                          : 'g (Grams)'}
                    </button>
                  ))}
                </div>

                <div className="fitness-metrics-grid">
                  <label className="fitness-input-group">
                    <span>
                      {customUnit === 'serving'
                        ? 'Quantity'
                        : `Amount (${customUnit})`}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={customUnit === 'serving' ? 0.5 : 1}
                      step={customUnit === 'serving' ? '0.5' : '10'}
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value)}
                    />
                  </label>
                  <label className="fitness-input-group">
                    <span>
                      {customUnit === 'serving'
                        ? 'kcal / serving'
                        : `kcal / 100${customUnit}`}
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      placeholder={customUnit === 'ml' ? '60' : '180'}
                      value={customCalories}
                      onChange={(e) => setCustomCalories(e.target.value)}
                    />
                  </label>
                  <label className="fitness-input-group">
                    <span>
                      {customUnit === 'serving'
                        ? 'Protein / serv'
                        : `Protein / 100${customUnit}`}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder={customUnit === 'ml' ? '3.2' : '8'}
                      value={customProtein}
                      onChange={(e) => setCustomProtein(e.target.value)}
                    />
                  </label>
                </div>

                {customCalories && !Number.isNaN(parseFloat(customCalories)) && (
                  <div className="fitness-food-unit" style={{ fontWeight: 600 }}>
                    Total:{' '}
                    {Math.round(
                      parseFloat(customCalories) *
                        ((parseFloat(customQty) || 0) /
                          (customUnit === 'serving' ? 1 : 100))
                    )}{' '}
                    kcal ·{' '}
                    {Math.round(
                      parseFloat(customProtein || '0') *
                        ((parseFloat(customQty) || 0) /
                          (customUnit === 'serving' ? 1 : 100)) *
                        10
                    ) / 10}
                    g protein
                  </div>
                )}

                {customError && (
                  <div className="auth-error" role="alert">
                    {customError}
                  </div>
                )}

                <div className="fitness-modal-actions">
                  <button
                    type="button"
                    className="cta"
                    onClick={handleAddCustomFood}
                  >
                    Add to {activeModalMeal}
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setActiveModalMeal(null)}
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fitness Meal History Calendar Modal */}
      {calendarOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Fitness meal history calendar"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCalendarOpen(false);
          }}
        >
          <div className="calendar-modal-card">
            <div className="card-head-row">
              <div>
                <h3 className="card-head-title" style={{ fontSize: '18px' }}>
                  Meal Calendar
                </h3>
                <span className="card-head-meta">{calMonthLabel}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="fitness-date-nav-btn"
                  aria-label="Previous month"
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  className="fitness-date-nav-btn"
                  aria-label="Next month"
                  disabled={isAtCurrentCalMonth}
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                >
                  &rsaquo;
                </button>
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={() => setCalendarOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>

            <div className="calendar-weekdays" aria-hidden="true">
              {CALENDAR_WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="calendar-grid-7">
              {Array.from({ length: calLeadingBlanks }, (_, i) => (
                <div key={`cal-blank-${i}`} aria-hidden="true" />
              ))}

              {Array.from({ length: calDaysInMonth }, (_, idx) => {
                const dayNum = idx + 1;
                const cellDate = new Date(
                  calendarMonth.year,
                  calendarMonth.month,
                  dayNum
                );
                const key = toDateKey(cellDate);
                const logs = data.fitnessLogs?.[key] ?? [];
                const dayCal = logs.reduce((sum, item) => sum + item.calories, 0);
                const isToday = key === todayKey;
                const isFuture = key > todayKey;
                const isSelected = key === selectedDateKey;
                const hasLogs = logs.length > 0;

                let cls = 'cal-day-cell fitness-cal-day';
                if (hasLogs) cls += ' clean';
                else if (isToday) cls += ' today';
                else if (isFuture) cls += ' future';
                if (isSelected) cls += ' selected';

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isFuture}
                    className={cls}
                    onClick={() => {
                      setSelectedDateKey(key);
                      setCalendarOpen(false);
                    }}
                  >
                    <span className="cal-day-num">{dayNum}</span>
                    {hasLogs && (
                      <span className="fitness-cal-kcal">
                        {formatCalShort(dayCal)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="fitness-cal-footer">
              <span>
                Viewing <strong>{formatDateBarLabel(selectedDateKey, todayKey)}</strong>:{' '}
                {totals.calories.toLocaleString()} kcal · {totals.protein}g protein
              </span>
              {!isViewingToday && (
                <button
                  type="button"
                  className="fitness-today-btn"
                  onClick={() => {
                    setSelectedDateKey(todayKey);
                    setCalendarOpen(false);
                  }}
                >
                  Jump to Today
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Calorie & Protein Targets Modal */}
      {editTargetsOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Edit calorie and protein targets"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditTargetsOpen(false);
          }}
        >
          <div className="modal-card fitness-modal-card">
            <div className="fitness-modal-head">
              <div>
                <h3 className="q-title" style={{ fontSize: '21px', marginBottom: '2px' }}>
                  Edit Daily Targets
                </h3>
                <p className="fitness-modal-sub">
                  Auto baseline: {targets.autoCalories.toLocaleString()} kcal ·{' '}
                  {targets.autoProteinGrams}g P ·{' '}
                  {targets.autoWaterMl.toLocaleString()} ml
                </p>
              </div>
              <button
                type="button"
                className="fitness-remove-btn"
                aria-label="Close edit targets modal"
                onClick={() => setEditTargetsOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="fitness-custom-form">
              <div className="fitness-targets-edit-grid">
                <label className="fitness-input-group">
                  <span>Daily Calories (kcal)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={800}
                    max={8000}
                    step={10}
                    value={customCalDraft}
                    onChange={(e) => setCustomCalDraft(e.target.value)}
                  />
                </label>
                <label className="fitness-input-group">
                  <span>Daily Protein (g)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={20}
                    max={500}
                    value={customProDraft}
                    onChange={(e) => setCustomProDraft(e.target.value)}
                  />
                </label>
                <label className="fitness-input-group fitness-input-span-full">
                  <span>Daily Water Goal (ml)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={500}
                    max={10000}
                    step={250}
                    value={customWaterDraft}
                    onChange={(e) => setCustomWaterDraft(e.target.value)}
                  />
                </label>
              </div>

              {targetEditError && (
                <div className="auth-error" role="alert">
                  {targetEditError}
                </div>
              )}

              <div className="fitness-modal-actions">
                <button
                  type="button"
                  className="cta"
                  onClick={handleSaveCustomTargets}
                >
                  Save Targets
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleResetCustomTargets}
                >
                  Reset Auto
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Logged Meal Item Modal */}
      {editingItem && (() => {
        const baseQty = editingItem.quantity > 0 ? editingItem.quantity : 1;
        const ratio = Math.max(0, editItemQty) / baseQty;
        const previewCal = Math.round(editingItem.calories * ratio);
        const previewPro = Math.round(editingItem.protein * ratio * 10) / 10;
        const isMeasured = editingItem.unitLabel === 'ml' || editingItem.unitLabel === 'g';
        const step = isMeasured ? 25 : 0.5;
        const minVal = isMeasured ? 5 : 0.5;
        const maxVal = isMeasured ? 3000 : 30;

        return (
          <div
            className="modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`Edit ${editingItem.name}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingItem(null);
            }}
          >
            <div className="modal-card fitness-modal-card">
              <div className="fitness-modal-head">
                <div>
                  <h3 className="q-title" style={{ fontSize: '20px', marginBottom: '2px' }}>
                    Edit {editingItem.name}
                  </h3>
                  <p className="fitness-modal-sub">
                    {previewCal} kcal · {previewPro}g protein ({editingItem.meal})
                  </p>
                </div>
                <button
                  type="button"
                  className="fitness-remove-btn"
                  aria-label="Close edit item modal"
                  onClick={() => setEditingItem(null)}
                >
                  ✕
                </button>
              </div>

              <div className="fitness-qty-box">
                <div className="fitness-qty-top">
                  <span className="fitness-food-name">
                    {isMeasured ? `Amount (${editingItem.unitLabel})` : 'Quantity'}
                  </span>
                  <div className="fitness-qty-stepper">
                    <button
                      type="button"
                      onClick={() =>
                        setEditItemQty((q) =>
                          Math.max(minVal, Math.round((q - step) * 10) / 10)
                        )
                      }
                      aria-label="Decrease quantity"
                    >
                      &minus;
                    </button>
                    <div className="fitness-qty-input-wrap">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={minVal}
                        max={maxVal}
                        step={step}
                        className="fitness-qty-input"
                        value={editItemQty || ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setEditItemQty(
                            Number.isNaN(v) ? 0 : Math.min(maxVal, Math.max(0, v))
                          );
                        }}
                      />
                      <span className="fitness-qty-unit">
                        {isMeasured ? editingItem.unitLabel : '×'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditItemQty((q) =>
                          Math.min(maxVal, Math.round((q + step) * 10) / 10)
                        )
                      }
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="fitness-modal-actions">
                  <button
                    type="button"
                    className="cta"
                    disabled={editItemQty <= 0}
                    onClick={handleSaveEditedItem}
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={async () => {
                      await handleRemoveMealItem(editingItem.id);
                      setEditingItem(null);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Apple Health Shortcut Setup Modal */}
      {healthGuideOpen && (() => {
        const origin =
          typeof window !== 'undefined'
            ? window.location.origin
            : 'https://clearpath-app-mauve.vercel.app';
        const shortcutUrlTemplate = `${origin}/?health_steps=&health_burn=&health_weight=`;

        return (
          <div
            className="modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Apple Health Shortcut Setup"
            onClick={(e) => {
              if (e.target === e.currentTarget) setHealthGuideOpen(false);
            }}
          >
            <div className="modal-card fitness-modal-card">
              <div className="fitness-modal-head">
                <div>
                  <h3 className="q-title" style={{ fontSize: '20px', marginBottom: '2px' }}>
                    Sync Apple Health (iPhone)
                  </h3>
                  <p className="fitness-modal-sub">
                    Takes 2 minutes once using Apple&apos;s free Shortcuts app
                  </p>
                </div>
                <button
                  type="button"
                  className="fitness-remove-btn"
                  aria-label="Close Apple Health setup"
                  onClick={() => setHealthGuideOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="fitness-health-steps">
                <div className="fitness-health-step">
                  <strong>1. Create Shortcut</strong>
                  <span>
                    Open the iPhone <b>Shortcuts</b> app → tap <b>+</b> → rename it
                    exactly to <b>ClearPath Health Sync</b>.
                  </span>
                </div>
                <div className="fitness-health-step">
                  <strong>2. Read Apple Health (3 actions)</strong>
                  <span>
                    Add <b>Find Health Samples</b> for:
                    <br />• <b>Steps</b> (Start Date: Today → <b>Calculate Statistics → Sum</b>)
                    <br />• <b>Active Energy</b> (Start Date: Today → <b>Calculate Statistics → Sum</b>)
                    <br />• <b>Weight</b> (Sort: Start Date Latest First, Limit: 1)
                  </span>
                </div>
                <div className="fitness-health-step">
                  <strong>3. Build URL &amp; Open</strong>
                  <span>
                    Add the <b>URL</b> action, paste this base URL, and insert each
                    variable right after its <code>=</code> sign, then add{' '}
                    <b>Open URLs</b>:
                  </span>
                  <div className="fitness-url-box">
                    <code>{shortcutUrlTemplate}</code>
                    <button
                      type="button"
                      className="fitness-add-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(shortcutUrlTemplate);
                        setCopiedHealthUrl(true);
                      }}
                    >
                      {copiedHealthUrl ? 'Copied ✓' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div className="fitness-health-step">
                  <strong>4. Tap Sync (or Automate Daily)</strong>
                  <span>
                    Tapping <b>Sync</b> in ClearPath runs the shortcut and brings your
                    Steps, Burned kcal &amp; Weight right back here. (Optional: add a daily
                    time automation in Shortcuts → Automation.)
                  </span>
                </div>
              </div>

              <div className="fitness-modal-actions">
                <a
                  href="shortcuts://run-shortcut?name=ClearPath%20Health%20Sync"
                  className="cta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textDecoration: 'none',
                  }}
                >
                  Run Shortcut
                </a>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleRunSampleHealthSync}
                >
                  Test Demo
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
