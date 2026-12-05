import { useMemo, useState } from 'react';
import {
  COMMON_FOODS,
  FITNESS_GOAL_OPTIONS,
  MEAL_SLOTS,
  WORKOUT_FREQUENCY_OPTIONS,
  buildSuggestedDietPlan,
  calculateNutritionTargets,
  type FoodCategory,
  type FoodItemSpec,
} from '../data/fitness';
import type {
  FitnessGoal,
  GenderOption,
  MealLogItem,
  MealSlot,
  OnboardingData,
  WorkoutFrequency,
} from '../types/onboarding';
import { getTodayKey } from '../utils/mission';

interface FitnessScreenProps {
  data: OnboardingData;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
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

function makeMealId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function FitnessScreen({ data, onSaveProfile }: FitnessScreenProps) {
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

  // Hub state
  const [hubTab, setHubTab] = useState<HubTab>('tracker');

  // Add Meal Modal state
  const [activeModalMeal, setActiveModalMeal] = useState<MealSlot | null>(null);
  const [addMode, setAddMode] = useState<AddMode>('foods');
  const [foodSearch, setFoodSearch] = useState('');
  const [foodCategory, setFoodCategory] = useState<'All' | FoodCategory>('All');
  const [selectedFood, setSelectedFood] = useState<FoodItemSpec | null>(
    COMMON_FOODS[0]
  );
  const [foodQty, setFoodQty] = useState<number>(1);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  // Custom food inputs
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('serving');
  const [customQty, setCustomQty] = useState('1');
  const [customCalories, setCustomCalories] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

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
      setEditingSetup(false);
    } finally {
      setSavingSetup(false);
    }
  };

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
      }),
    [data.age, data.gender, data.heightCm, data.weightKg, activeFreq, activeGoal]
  );

  const suggestedMeals = useMemo(
    () => buildSuggestedDietPlan(activeGoal, targets.targetCalories),
    [activeGoal, targets.targetCalories]
  );

  const todayLogs = useMemo(
    () => data.fitnessLogs?.[todayKey] ?? [],
    [data.fitnessLogs, todayKey]
  );

  const totals = useMemo(() => {
    let calories = 0;
    let protein = 0;
    for (const item of todayLogs) {
      calories += item.calories;
      protein += item.protein;
    }
    return {
      calories: Math.round(calories),
      protein: Math.round(protein * 10) / 10,
    };
  }, [todayLogs]);

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return COMMON_FOODS.filter((item) => {
      if (foodCategory !== 'All' && item.category !== foodCategory) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [foodSearch, foodCategory]);

  const persistTodayLogs = async (nextItems: MealLogItem[]) => {
    const currentLogs = { ...(data.fitnessLogs ?? {}) };
    currentLogs[todayKey] = nextItems;
    // Retain up to 30 recent days
    const trimmed = Object.fromEntries(
      Object.entries(currentLogs)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 30)
    );
    await onSaveProfile({ fitnessLogs: trimmed });
  };

  const openMealModal = (meal: MealSlot) => {
    setActiveModalMeal(meal);
    setAddMode('foods');
    setFoodSearch('');
    setFoodCategory('All');
    setSelectedFood(COMMON_FOODS[0]);
    setFoodQty(1);
    setAddedBanner(null);
    setCustomName('');
    setCustomUnit('serving');
    setCustomQty('1');
    setCustomCalories('');
    setCustomProtein('');
    setCustomError(null);
  };

  const handleAddCommonFood = async () => {
    if (!activeModalMeal || !selectedFood || foodQty <= 0) return;
    const calories = Math.round(selectedFood.calories * foodQty);
    const protein = Math.round(selectedFood.protein * foodQty * 10) / 10;

    const newItem: MealLogItem = {
      id: makeMealId(),
      meal: activeModalMeal,
      name: selectedFood.name,
      quantity: foodQty,
      unitLabel: selectedFood.unitLabel,
      calories,
      protein,
    };

    await persistTodayLogs([...todayLogs, newItem]);
    setAddedBanner(
      `Added ${formatQty(foodQty)}× ${selectedFood.name.split(' (')[0]} (${calories} kcal · ${protein}g P)`
    );
    setFoodQty(1);
  };

  const handleAddCustomFood = async () => {
    if (!activeModalMeal) return;
    const name = customName.trim();
    const qty = parseFloat(customQty) || 1;
    const calPerUnit = parseFloat(customCalories);
    const proPerUnit = parseFloat(customProtein || '0');

    if (!name) {
      setCustomError('Enter a food name.');
      return;
    }
    if (Number.isNaN(calPerUnit) || calPerUnit < 0) {
      setCustomError('Enter valid calories per serving.');
      return;
    }
    if (Number.isNaN(proPerUnit) || proPerUnit < 0) {
      setCustomError('Enter valid protein grams.');
      return;
    }

    const calories = Math.round(calPerUnit * qty);
    const protein = Math.round(proPerUnit * qty * 10) / 10;

    const newItem: MealLogItem = {
      id: makeMealId(),
      meal: activeModalMeal,
      name,
      quantity: qty,
      unitLabel: customUnit.trim() || 'serving',
      calories,
      protein,
    };

    setCustomError(null);
    await persistTodayLogs([...todayLogs, newItem]);
    setAddedBanner(`Added ${formatQty(qty)}× ${name} (${calories} kcal · ${protein}g P)`);
    setCustomName('');
    setCustomQty('1');
    setCustomCalories('');
    setCustomProtein('');
  };

  const handleRemoveMealItem = async (id: string) => {
    await persistTodayLogs(todayLogs.filter((item) => item.id !== id));
  };

  const handleLogSuggestedMeal = async (meal: MealSlot) => {
    const plan = suggestedMeals.find((m) => m.meal === meal);
    if (!plan) return;
    const additions: MealLogItem[] = plan.items.map((item) => ({
      id: makeMealId(),
      meal,
      ...item,
    }));
    await persistTodayLogs([...todayLogs, ...additions]);
    setHubTab('tracker');
  };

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

      {/* Hero Target Summary Card */}
      <div className="fitness-hero-card">
        <div className="fitness-hero-top">
          <div>
            <div className="fitness-hero-kicker">
              Daily Target ({goalMeta.shortLabel})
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

        {/* Today's Progress Bars */}
        <div className="fitness-progress-stack">
          <div className="fitness-progress-item">
            <div className="fitness-progress-head">
              <span>Calories today</span>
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
              <span>Protein today</span>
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
        </div>

        <div className="fitness-macro-row">
          <span>BMR {targets.bmr} kcal</span>
          <span>Carbs ~{targets.carbsGrams}g</span>
          <span>Fats ~{targets.fatGrams}g</span>
        </div>
      </div>

      {/* Sub-navigation between Today's Meal Tracker and Suggested Diet */}
      <div className="fitness-seg" role="tablist" aria-label="Fitness view">
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'tracker'}
          className={`fitness-seg-btn${hubTab === 'tracker' ? ' active' : ''}`}
          onClick={() => setHubTab('tracker')}
        >
          Today&apos;s Meals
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
            const slotItems = todayLogs.filter((item) => item.meal === slot);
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
                  <button
                    type="button"
                    className="fitness-add-btn"
                    onClick={() => openMealModal(slot)}
                  >
                    + Add
                  </button>
                </div>

                {slotItems.length > 0 && (
                  <div className="fitness-meal-items">
                    {slotItems.map((item) => (
                      <div key={item.id} className="fitness-meal-item">
                        <div className="fitness-meal-item-main">
                          <span className="fitness-meal-item-name">
                            {formatQty(item.quantity)}× {item.name}
                          </span>
                          <span className="fitness-meal-item-sub">
                            {item.calories} kcal · {item.protein}g protein
                          </span>
                        </div>
                        <button
                          type="button"
                          className="fitness-remove-btn"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => handleRemoveMealItem(item.id)}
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
                onClick={() => setAddMode('foods')}
              >
                Quick Food List
              </button>
              <button
                type="button"
                className={`fitness-seg-btn${addMode === 'custom' ? ' active' : ''}`}
                onClick={() => setAddMode('custom')}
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
                    return (
                      <button
                        key={food.id}
                        type="button"
                        className={`fitness-food-row${isSelected ? ' active' : ''}`}
                        onClick={() => {
                          setSelectedFood(food);
                          setFoodQty(1);
                        }}
                      >
                        <div>
                          <div className="fitness-food-name">{food.name}</div>
                          <div className="fitness-food-unit">
                            Per 1 {food.unitLabel}
                          </div>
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

                {selectedFood && (
                  <div className="fitness-qty-box">
                    <div className="fitness-qty-top">
                      <div>
                        <div className="fitness-food-name">
                          {selectedFood.name}
                        </div>
                        <div className="fitness-food-unit">
                          {Math.round(selectedFood.calories * foodQty)} kcal ·{' '}
                          {Math.round(selectedFood.protein * foodQty * 10) / 10}g
                          protein
                        </div>
                      </div>
                      <div className="fitness-qty-stepper">
                        <button
                          type="button"
                          onClick={() =>
                            setFoodQty((q) => Math.max(0.5, Math.round((q - 0.5) * 10) / 10))
                          }
                          aria-label="Decrease quantity"
                        >
                          &minus;
                        </button>
                        <span>{formatQty(foodQty)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setFoodQty((q) => Math.min(20, Math.round((q + 0.5) * 10) / 10))
                          }
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="fitness-qty-presets">
                      {[1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`fitness-preset-chip${foodQty === n ? ' active' : ''}`}
                          onClick={() => setFoodQty(n)}
                        >
                          {n}×
                        </button>
                      ))}
                    </div>

                    <div className="fitness-modal-actions">
                      <button
                        type="button"
                        className="cta"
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
                )}
              </>
            ) : (
              <div className="fitness-custom-form">
                <label className="fitness-input-group">
                  <span>Food Name</span>
                  <input
                    type="text"
                    placeholder="e.g. Homemade Besan Chilla"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                  />
                </label>

                <div className="fitness-metrics-grid">
                  <label className="fitness-input-group">
                    <span>Quantity</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      step="0.5"
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value)}
                    />
                  </label>
                  <label className="fitness-input-group">
                    <span>Calories / unit</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      placeholder="180"
                      value={customCalories}
                      onChange={(e) => setCustomCalories(e.target.value)}
                    />
                  </label>
                  <label className="fitness-input-group">
                    <span>Protein (g) / unit</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="8"
                      value={customProtein}
                      onChange={(e) => setCustomProtein(e.target.value)}
                    />
                  </label>
                </div>

                <label className="fitness-input-group">
                  <span>Unit label (optional)</span>
                  <input
                    type="text"
                    placeholder="serving / piece / bowl"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                  />
                </label>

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
    </section>
  );
}
