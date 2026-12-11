import type {
  BodyCompositionGoals,
  FitnessGoal,
  GenderOption,
  MealLogItem,
  MealSlot,
  WorkoutFrequency,
} from '../types/onboarding';

export interface ActivityOption {
  value: WorkoutFrequency;
  label: string;
  desc: string;
  multiplier: number;
}

export const WORKOUT_FREQUENCY_OPTIONS: ActivityOption[] = [
  {
    value: 'sedentary',
    label: '0 days / week',
    desc: 'Desk routine, minimal workouts',
    multiplier: 1.2,
  },
  {
    value: 'light',
    label: '1–2 days / week',
    desc: 'Light training or brisk walks',
    multiplier: 1.375,
  },
  {
    value: 'moderate',
    label: '3–4 days / week',
    desc: 'Steady gym or home sessions',
    multiplier: 1.55,
  },
  {
    value: 'active',
    label: '5–6 days / week',
    desc: 'Consistent intense workouts',
    multiplier: 1.725,
  },
  {
    value: 'athlete',
    label: 'Daily training',
    desc: 'High-volume sport or lifting',
    multiplier: 1.9,
  },
];

export interface FitnessGoalOption {
  value: FitnessGoal;
  label: string;
  shortLabel: string;
  desc: string;
  calorieDelta: number;
  proteinPerKg: number;
}

export const FITNESS_GOAL_OPTIONS: FitnessGoalOption[] = [
  {
    value: 'loss',
    label: 'Weight Loss',
    shortLabel: 'Fat Loss',
    desc: 'Steady calorie deficit with high protein to protect lean muscle',
    calorieDelta: -450,
    proteinPerKg: 1.9,
  },
  {
    value: 'stable',
    label: 'Stable / Maintain',
    shortLabel: 'Maintain',
    desc: 'Match your maintenance calories for energy and body recomposition',
    calorieDelta: 0,
    proteinPerKg: 1.6,
  },
  {
    value: 'gain',
    label: 'Weight Gain',
    shortLabel: 'Lean Gain',
    desc: 'Clean calorie surplus to build strength and size gradually',
    calorieDelta: 350,
    proteinPerKg: 1.8,
  },
];

export interface NutritionTargets {
  bmr: number;
  maintenanceCalories: number;
  autoCalories: number;
  autoProteinGrams: number;
  autoWaterMl: number;
  targetCalories: number;
  calorieDelta: number;
  proteinGrams: number;
  waterGoalMl: number;
  carbsGrams: number;
  fatGrams: number;
  isCustomTarget: boolean;
}

export function calculateNutritionTargets(params: {
  age: number;
  gender: GenderOption;
  heightCm: number;
  weightKg: number;
  workoutFrequency: WorkoutFrequency;
  goal: FitnessGoal;
  customCalories?: number;
  customProtein?: number;
  customWaterMl?: number;
}): NutritionTargets {
  const safeAge = Math.min(85, Math.max(13, params.age));
  const safeHeight = Math.min(240, Math.max(110, params.heightCm));
  const safeWeight = Math.min(250, Math.max(30, params.weightKg));

  const genderOffset =
    params.gender === 'Male' ? 5 : params.gender === 'Female' ? -161 : -78;

  const bmr = Math.round(
    10 * safeWeight + 6.25 * safeHeight - 5 * safeAge + genderOffset
  );

  const activity =
    WORKOUT_FREQUENCY_OPTIONS.find((o) => o.value === params.workoutFrequency) ??
    WORKOUT_FREQUENCY_OPTIONS[2];

  const goalMeta =
    FITNESS_GOAL_OPTIONS.find((g) => g.value === params.goal) ??
    FITNESS_GOAL_OPTIONS[1];

  const maintenanceCalories = Math.round(bmr * activity.multiplier);
  const rawTarget = maintenanceCalories + goalMeta.calorieDelta;
  const minFloor = params.gender === 'Female' ? 1200 : 1400;
  const autoCalories = Math.max(minFloor, Math.round(rawTarget / 10) * 10);
  const autoProteinGrams = Math.round(safeWeight * goalMeta.proteinPerKg);
  const autoWaterMl = Math.min(
    4500,
    Math.max(2000, Math.round((safeWeight * 35) / 250) * 250)
  );

  const hasCustomCal =
    typeof params.customCalories === 'number' && params.customCalories > 0;
  const hasCustomPro =
    typeof params.customProtein === 'number' && params.customProtein > 0;
  const hasCustomWater =
    typeof params.customWaterMl === 'number' && params.customWaterMl > 0;

  const targetCalories = hasCustomCal
    ? Math.round(params.customCalories!)
    : autoCalories;
  const proteinGrams = hasCustomPro
    ? Math.round(params.customProtein!)
    : autoProteinGrams;
  const waterGoalMl = hasCustomWater
    ? Math.round(params.customWaterMl!)
    : autoWaterMl;

  const fatCalories = Math.round(targetCalories * 0.27);
  const fatGrams = Math.round(fatCalories / 9);
  const remainingCalories = Math.max(
    160,
    targetCalories - proteinGrams * 4 - fatGrams * 9
  );
  const carbsGrams = Math.round(remainingCalories / 4);

  return {
    bmr,
    maintenanceCalories,
    autoCalories,
    autoProteinGrams,
    autoWaterMl,
    targetCalories,
    calorieDelta: targetCalories - maintenanceCalories,
    proteinGrams,
    waterGoalMl,
    carbsGrams,
    fatGrams,
    isCustomTarget: hasCustomCal || hasCustomPro || hasCustomWater,
  };
}

export type FoodCategory = 'Grains' | 'Protein' | 'Dairy' | 'Fruits & Fats';

export interface FoodItemSpec {
  id: string;
  name: string;
  category: FoodCategory;
  unitLabel: string;
  calories: number;
  protein: number;
  measureUnit?: 'ml' | 'g';
  measureAmount?: number;
  measureStep?: number;
  measurePresets?: number[];
}

export function getFoodDefaultAmount(food: FoodItemSpec): number {
  return food.measureUnit ? (food.measureAmount ?? 100) : 1;
}

export function computeFoodMacros(
  food: FoodItemSpec,
  amount: number
): { calories: number; protein: number } {
  const divisor = food.measureUnit ? (food.measureAmount ?? 100) : 1;
  const ratio = Math.max(0, amount) / divisor;
  return {
    calories: Math.round(food.calories * ratio),
    protein: Math.round(food.protein * ratio * 10) / 10,
  };
}

export const COMMON_FOODS: FoodItemSpec[] = [
  {
    id: 'roti',
    name: 'Roti / Chapati',
    category: 'Grains',
    unitLabel: 'roti',
    calories: 105,
    protein: 3.2,
  },
  {
    id: 'paratha',
    name: 'Plain Paratha',
    category: 'Grains',
    unitLabel: 'paratha',
    calories: 190,
    protein: 4,
  },
  {
    id: 'cooked_rice',
    name: 'Cooked White Rice',
    category: 'Grains',
    unitLabel: 'katori (150g)',
    calories: 195,
    protein: 4,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 300],
  },
  {
    id: 'brown_rice',
    name: 'Cooked Brown Rice',
    category: 'Grains',
    unitLabel: 'katori (150g)',
    calories: 170,
    protein: 4.2,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 300],
  },
  {
    id: 'oats',
    name: 'Rolled Oats (Dry)',
    category: 'Grains',
    unitLabel: 'bowl (50g)',
    calories: 190,
    protein: 6.5,
    measureUnit: 'g',
    measureAmount: 50,
    measureStep: 10,
    measurePresets: [40, 50, 75, 100],
  },
  {
    id: 'poha',
    name: 'Vegetable Poha',
    category: 'Grains',
    unitLabel: 'bowl (150g)',
    calories: 210,
    protein: 4.2,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 250],
  },
  {
    id: 'idli',
    name: 'Idli',
    category: 'Grains',
    unitLabel: 'piece',
    calories: 58,
    protein: 2,
  },
  {
    id: 'dosa',
    name: 'Plain Dosa',
    category: 'Grains',
    unitLabel: 'dosa',
    calories: 165,
    protein: 3.8,
  },
  {
    id: 'bread',
    name: 'Whole Wheat Bread',
    category: 'Grains',
    unitLabel: 'slice',
    calories: 75,
    protein: 2.6,
  },
  {
    id: 'whole_egg',
    name: 'Whole Egg (Boiled / Omelette)',
    category: 'Protein',
    unitLabel: 'egg',
    calories: 72,
    protein: 6.3,
  },
  {
    id: 'egg_white',
    name: 'Egg White',
    category: 'Protein',
    unitLabel: 'egg white',
    calories: 17,
    protein: 3.6,
  },
  {
    id: 'chicken_breast',
    name: 'Chicken Breast (Cooked)',
    category: 'Protein',
    unitLabel: '100g',
    calories: 165,
    protein: 31,
    measureUnit: 'g',
    measureAmount: 100,
    measureStep: 25,
    measurePresets: [100, 150, 200, 250],
  },
  {
    id: 'paneer',
    name: 'Paneer',
    category: 'Protein',
    unitLabel: '100g',
    calories: 265,
    protein: 18,
    measureUnit: 'g',
    measureAmount: 100,
    measureStep: 25,
    measurePresets: [50, 100, 150, 200],
  },
  {
    id: 'tofu',
    name: 'Tofu (Firm)',
    category: 'Protein',
    unitLabel: '100g',
    calories: 144,
    protein: 15.5,
    measureUnit: 'g',
    measureAmount: 100,
    measureStep: 25,
    measurePresets: [50, 100, 150, 200],
  },
  {
    id: 'dal',
    name: 'Cooked Dal / Lentils',
    category: 'Protein',
    unitLabel: 'katori (150g)',
    calories: 165,
    protein: 9,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 300],
  },
  {
    id: 'rajma_chole',
    name: 'Rajma / Chole (Cooked)',
    category: 'Protein',
    unitLabel: 'katori (150g)',
    calories: 195,
    protein: 10,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 300],
  },
  {
    id: 'soya_chunks',
    name: 'Soya Chunks (Dry)',
    category: 'Protein',
    unitLabel: '50g',
    calories: 172,
    protein: 26,
    measureUnit: 'g',
    measureAmount: 50,
    measureStep: 10,
    measurePresets: [30, 50, 75, 100],
  },
  {
    id: 'sprouts',
    name: 'Moong Sprouts',
    category: 'Protein',
    unitLabel: 'bowl (100g)',
    calories: 105,
    protein: 7.5,
    measureUnit: 'g',
    measureAmount: 100,
    measureStep: 25,
    measurePresets: [50, 100, 150, 200],
  },
  {
    id: 'whey_scoop',
    name: 'Whey Protein Scoop',
    category: 'Protein',
    unitLabel: 'scoop (30g)',
    calories: 120,
    protein: 24,
  },
  {
    id: 'toned_milk',
    name: 'Toned Milk',
    category: 'Dairy',
    unitLabel: 'glass (250ml)',
    calories: 150,
    protein: 8,
    measureUnit: 'ml',
    measureAmount: 250,
    measureStep: 50,
    measurePresets: [150, 250, 350, 500],
  },
  {
    id: 'full_cream_milk',
    name: 'Full Cream Milk',
    category: 'Dairy',
    unitLabel: 'glass (250ml)',
    calories: 175,
    protein: 8,
    measureUnit: 'ml',
    measureAmount: 250,
    measureStep: 50,
    measurePresets: [150, 250, 350, 500],
  },
  {
    id: 'buttermilk',
    name: 'Buttermilk / Chaas',
    category: 'Dairy',
    unitLabel: 'glass (250ml)',
    calories: 70,
    protein: 3.5,
    measureUnit: 'ml',
    measureAmount: 250,
    measureStep: 50,
    measurePresets: [200, 250, 350, 500],
  },
  {
    id: 'curd',
    name: 'Curd / Dahi',
    category: 'Dairy',
    unitLabel: 'bowl (150g)',
    calories: 95,
    protein: 5.5,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 250],
  },
  {
    id: 'greek_yogurt',
    name: 'Greek Yogurt / Hung Curd',
    category: 'Dairy',
    unitLabel: 'cup (150g)',
    calories: 110,
    protein: 13,
    measureUnit: 'g',
    measureAmount: 150,
    measureStep: 50,
    measurePresets: [100, 150, 200, 250],
  },
  {
    id: 'banana',
    name: 'Banana',
    category: 'Fruits & Fats',
    unitLabel: 'medium',
    calories: 105,
    protein: 1.3,
  },
  {
    id: 'apple',
    name: 'Apple',
    category: 'Fruits & Fats',
    unitLabel: 'medium',
    calories: 95,
    protein: 0.5,
  },
  {
    id: 'peanut_butter',
    name: 'Peanut Butter',
    category: 'Fruits & Fats',
    unitLabel: 'tbsp (16g)',
    calories: 95,
    protein: 4,
    measureUnit: 'g',
    measureAmount: 16,
    measureStep: 8,
    measurePresets: [16, 24, 32, 48],
  },
  {
    id: 'almonds',
    name: 'Almonds / Peanuts',
    category: 'Fruits & Fats',
    unitLabel: 'handful (20g)',
    calories: 115,
    protein: 4.5,
    measureUnit: 'g',
    measureAmount: 20,
    measureStep: 10,
    measurePresets: [15, 20, 30, 50],
  },
  {
    id: 'ghee_oil',
    name: 'Ghee / Cooking Oil',
    category: 'Fruits & Fats',
    unitLabel: 'tsp (5g)',
    calories: 45,
    protein: 0,
    measureUnit: 'g',
    measureAmount: 5,
    measureStep: 5,
    measurePresets: [5, 10, 15, 20],
  },
];

export interface SuggestedMealItem {
  foodId: string;
  quantity: number;
}

export interface SuggestedMealPlan {
  meal: MealSlot;
  title: string;
  summary: string;
  totalCalories: number;
  totalProtein: number;
  items: Omit<MealLogItem, 'id' | 'meal'>[];
}

function resolveMealItems(specs: SuggestedMealItem[]): {
  items: Omit<MealLogItem, 'id' | 'meal'>[];
  totalCalories: number;
  totalProtein: number;
} {
  const items: Omit<MealLogItem, 'id' | 'meal'>[] = [];
  let totalCalories = 0;
  let totalProtein = 0;

  for (const spec of specs) {
    const food = COMMON_FOODS.find((f) => f.id === spec.foodId);
    if (!food) continue;
    const calories = Math.round(food.calories * spec.quantity);
    const protein = Math.round(food.protein * spec.quantity * 10) / 10;
    totalCalories += calories;
    totalProtein += protein;
    items.push({
      name: food.name,
      quantity: spec.quantity,
      unitLabel: food.unitLabel,
      calories,
      protein,
    });
  }

  return {
    items,
    totalCalories,
    totalProtein: Math.round(totalProtein * 10) / 10,
  };
}

export function buildSuggestedDietPlan(
  goal: FitnessGoal,
  targetCalories: number
): SuggestedMealPlan[] {
  const heavyTemplate = targetCalories >= 2350;
  const lightTemplate = targetCalories <= 1750;

  const rotiLunch = goal === 'gain' || heavyTemplate ? 3 : lightTemplate ? 1.5 : 2;
  const rotiDinner = goal === 'loss' ? (lightTemplate ? 1 : 2) : heavyTemplate ? 3 : 2;
  const riceQty = goal === 'gain' || heavyTemplate ? 1.5 : 1;
  const eggsBreakfast = goal === 'loss' ? 3 : goal === 'gain' ? 4 : 3;
  const eggWhitesBreakfast = goal === 'loss' ? 2 : 0;
  const proteinPortionDinner = goal === 'gain' ? 1.5 : 1;

  const breakfastItems: SuggestedMealItem[] =
    goal === 'gain'
      ? [
          { foodId: 'whole_egg', quantity: eggsBreakfast },
          { foodId: 'oats', quantity: 1 },
          { foodId: 'toned_milk', quantity: 1 },
          { foodId: 'banana', quantity: 1 },
          ...(heavyTemplate ? [{ foodId: 'peanut_butter', quantity: 1 }] : []),
        ]
      : goal === 'loss'
        ? [
            { foodId: 'whole_egg', quantity: 2 },
            { foodId: 'egg_white', quantity: eggWhitesBreakfast || 3 },
            { foodId: 'bread', quantity: lightTemplate ? 1 : 2 },
            { foodId: 'apple', quantity: 1 },
          ]
        : [
            { foodId: 'whole_egg', quantity: eggsBreakfast },
            { foodId: 'oats', quantity: 1 },
            { foodId: 'banana', quantity: 1 },
          ];

  const lunchItems: SuggestedMealItem[] = [
    { foodId: 'roti', quantity: rotiLunch },
    { foodId: 'cooked_rice', quantity: riceQty },
    { foodId: 'dal', quantity: 1 },
    { foodId: 'curd', quantity: 1 },
    ...(goal !== 'loss' ? [{ foodId: 'chicken_breast', quantity: 1 }] : [{ foodId: 'paneer', quantity: 0.75 }]),
  ];

  const workoutMealItems: SuggestedMealItem[] =
    goal === 'gain'
      ? [
          { foodId: 'whey_scoop', quantity: 1 },
          { foodId: 'banana', quantity: 1 },
        ]
      : goal === 'loss'
        ? [{ foodId: 'whey_scoop', quantity: 1 }]
        : [
            { foodId: 'whey_scoop', quantity: 1 },
            { foodId: 'banana', quantity: 0.5 },
          ];

  const snackItems: SuggestedMealItem[] =
    goal === 'gain'
      ? [
          { foodId: 'almonds', quantity: 1 },
          { foodId: 'apple', quantity: 1 },
        ]
      : goal === 'loss'
        ? [
            { foodId: 'sprouts', quantity: 1 },
            { foodId: 'apple', quantity: 1 },
          ]
        : [
            { foodId: 'greek_yogurt', quantity: 1 },
            { foodId: 'almonds', quantity: 1 },
          ];

  const dinnerItems: SuggestedMealItem[] = [
    { foodId: 'roti', quantity: rotiDinner },
    {
      foodId: goal === 'loss' ? 'chicken_breast' : 'paneer',
      quantity: proteinPortionDinner,
    },
    { foodId: 'dal', quantity: 1 },
    ...(goal === 'gain' ? [{ foodId: 'toned_milk', quantity: 1 }] : []),
  ];

  const configs: {
    meal: MealSlot;
    title: string;
    specs: SuggestedMealItem[];
  }[] = [
    {
      meal: 'Breakfast',
      title:
        goal === 'loss'
          ? 'Lean Protein Start'
          : goal === 'gain'
            ? 'Strength Oats & Eggs'
            : 'Balanced Morning Fuel',
      specs: breakfastItems,
    },
    {
      meal: 'Lunch',
      title: 'Home Plate + Protein',
      specs: lunchItems,
    },
    {
      meal: 'Pre-Post Workout',
      title:
        goal === 'loss'
          ? 'Lean Recovery Shake'
          : goal === 'gain'
            ? 'Pre / Post Workout Fuel'
            : 'Workout Shake & Fruit',
      specs: workoutMealItems,
    },
    {
      meal: 'Dinner',
      title:
        goal === 'loss'
          ? 'Light & High-Protein Dinner'
          : goal === 'gain'
            ? 'Recovery & Muscle Repair'
            : 'Steady Evening Plate',
      specs: dinnerItems,
    },
    {
      meal: 'Snacks',
      title:
        goal === 'loss'
          ? 'Light Crunch Bridge'
          : goal === 'gain'
            ? 'Healthy Energy Snack'
            : 'Afternoon Protein Boost',
      specs: snackItems,
    },
  ];

  return configs.map((cfg) => {
    const resolved = resolveMealItems(cfg.specs);
    return {
      meal: cfg.meal,
      title: cfg.title,
      summary: resolved.items
        .map((i) => `${i.quantity}× ${i.name.split(' (')[0]}`)
        .join(' · '),
      totalCalories: resolved.totalCalories,
      totalProtein: resolved.totalProtein,
      items: resolved.items,
    };
  });
}

export const MEAL_SLOTS: MealSlot[] = [
  'Breakfast',
  'Lunch',
  'Pre-Post Workout',
  'Dinner',
  'Snacks',
];

export const DEFAULT_BODY_COMP_GOALS: BodyCompositionGoals = {
  startWeightKg: 95,
  targetWeightKg: 80,
  initialBodyFatPct: 28,
  targetBodyFatMin: 15,
  targetBodyFatMax: 18,
};

export function inchesToCm(inches: number): number {
  return Math.round(inches * 2.54 * 100) / 100;
}

export function cmToInches(cm: number): number {
  return Math.round((cm / 2.54) * 10) / 10;
}

/**
 * Computes US Navy body fat percentage from metric (cm) circumferences and height.
 * Returns null if measurements are missing, invalid, or produce an unrealistic (< 3% or > 70%)
 * result (for example when inches were entered into cm inputs).
 */
export function calculateUsNavyBodyFat(params: {
  gender?: GenderOption;
  heightCm?: number;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
}): number | null {
  const { gender, heightCm, waistCm, neckCm, hipCm } = params;
  if (!heightCm || heightCm <= 0 || !waistCm || waistCm <= 0 || !neckCm || neckCm <= 0) {
    return null;
  }

  let bodyFat: number;
  if (gender === 'Female') {
    if (!hipCm || hipCm <= 0) return null;
    const sumMinusNeck = waistCm + hipCm - neckCm;
    if (sumMinusNeck <= 0) return null;
    const denom =
      1.29579 -
      0.35004 * Math.log10(sumMinusNeck) +
      0.221 * Math.log10(heightCm);
    if (denom <= 0) return null;
    bodyFat = 495 / denom - 450;
  } else {
    const waistMinusNeck = waistCm - neckCm;
    if (waistMinusNeck <= 0) return null;
    const denom =
      1.0324 -
      0.19077 * Math.log10(waistMinusNeck) +
      0.15456 * Math.log10(heightCm);
    if (denom <= 0) return null;
    bodyFat = 495 / denom - 450;
  }

  if (!Number.isFinite(bodyFat) || bodyFat < 3 || bodyFat > 70) return null;
  return Math.round(bodyFat * 10) / 10;
}

export interface WeightGoalProgress {
  lostKg: number;
  remainingKg: number;
  progressPct: number;
  isGainGoal: boolean;
}

export function computeWeightGoalProgress(
  startWeightKg: number,
  currentWeightKg: number,
  targetWeightKg: number
): WeightGoalProgress {
  if (targetWeightKg > startWeightKg) {
    const totalToGain = targetWeightKg - startWeightKg;
    const gained = currentWeightKg - startWeightKg;
    return {
      lostKg: Math.round(gained * 10) / 10,
      remainingKg: Math.round(Math.max(0, targetWeightKg - currentWeightKg) * 10) / 10,
      progressPct:
        totalToGain > 0
          ? Math.min(100, Math.max(0, Math.round((gained / totalToGain) * 100)))
          : 0,
      isGainGoal: true,
    };
  }

  if (startWeightKg === targetWeightKg) {
    return {
      lostKg: 0,
      remainingKg: 0,
      progressPct: 100,
      isGainGoal: false,
    };
  }

  const totalToLose = startWeightKg - targetWeightKg;
  const lost = startWeightKg - currentWeightKg;
  return {
    lostKg: Math.round(lost * 10) / 10,
    remainingKg: Math.round(Math.max(0, currentWeightKg - targetWeightKg) * 10) / 10,
    progressPct:
      totalToLose > 0
        ? Math.min(100, Math.max(0, Math.round((lost / totalToLose) * 100)))
        : 0,
    isGainGoal: false,
  };
}
