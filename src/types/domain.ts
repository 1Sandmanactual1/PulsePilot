import type { FoodPortion } from "../lib/branded-food-label";

export type FitnessGoal =
  | "strength"
  | "hypertrophy"
  | "endurance"
  | "fatloss"
  | "flexibility"
  | "general-health";

export type GoalTimeUnit = "days" | "weeks" | "months";
export type ActivityLevel =
  | "stationary"
  | "some-movement"
  | "moderate-movement"
  | "steady-moving"
  | "moving-all-day"
  | "very-active";
export type BiologicalSex = "female" | "male";

export type NotificationMode = "off" | "in-app" | "push";

export type WeeklyStrengthFeeling = "stronger" | "same" | "weaker";
export type IntegrationKey = "garmin" | "myfitnesspal" | "fitnotes";

export type IntegrationStatus = "not-connected" | "needs-import" | "connected" | "partner-required";

export type IntegrationConfig = {
  key: IntegrationKey;
  label: string;
  description: string;
  status: IntegrationStatus;
  detail: string;
};

export type SyncAuthority = "pulsepilot" | "provider" | "two-way" | "import-only";
export type SyncWriteback = "supported" | "planned" | "not-supported";

export type SyncRule = {
  id: string;
  fieldLabel: string;
  provider: IntegrationKey | "pulsepilot";
  authority: SyncAuthority;
  writeback: SyncWriteback;
  pulsePilotBehavior: string;
  providerBehavior: string;
};

export type PromptSetting = {
  enabled: boolean;
  mode: NotificationMode;
};

export type HydrationSettings = PromptSetting & {
  reminderTime: string;
  targetOz: number;
};

export type WeeklyCheckInSettings = PromptSetting & {
  startDay: string;
  endDay: string;
};

export type UserProfile = {
  fullName: string;
  email: string;
  age: number;
  currentWeightLb: number;
  heightInches?: number;
  biologicalSex?: BiologicalSex;
  goal: FitnessGoal;
};

export type FatLossGoalSettings = {
  goalWeightLb?: number;
  timeframeValue?: number;
  timeframeUnit: GoalTimeUnit;
  activityLevel: ActivityLevel;
};

export type FatLossGoalDetails = {
  targetWeight: number;
  timeframeValue: number;
  timeframeUnit: GoalTimeUnit;
  poundsToLose: number;
  requestedPoundsPerWeek: number;
  recommendedPoundsPerWeek: number;
  maintenanceCalories: number;
  requestedCalories: number;
  recommendedCalories: number;
  requestedDailyDeficit: number;
  recommendedDailyDeficit: number;
  warningMessages: string[];
  activityLevel: ActivityLevel;
  calculationMethod: "mifflin-st-jeor" | "weight-activity-estimate";
};

export type CoachRole = "user" | "assistant";

export type CoachActionType =
  | "move-workout"
  | "add-workout-exercise"
  | "remove-workout-exercise"
  | "change-goal"
  | "add-meal-plan-item"
  | "remove-meal-plan-item";

export type CoachAction = {
  id: string;
  type: CoachActionType;
  label: string;
  payload: Record<string, string>;
};

export type CoachMessage = {
  id: string;
  role: CoachRole;
  text: string;
  createdAt: string;
  pendingAction?: CoachAction;
};

export type CoachMemory = {
  acceptedActionCount: number;
  declinedActionCount: number;
  recentTopics: string[];
  lastSuggestedAt?: string;
};

export type GoalSettingsMap = Record<
  FitnessGoal,
  {
    fatloss?: FatLossGoalSettings;
  }
>;

export type DailyVitals = {
  sleepHours: number;
  restingHeartRate: number;
  bodyBattery: number;
  stressLevel: "low" | "moderate" | "high";
  pulseOx: number;
  caloriesBurned: number;
  steps: number;
};

export type VitalSyncStatus = "live" | "demo";

export type VitalHistoryPoint = {
  date: string;
  restingHeartRate: number;
  bodyBattery: number;
  steps: number;
  sleepHours: number;
  pulseOx: number;
  caloriesBurned: number;
  stressLevel: DailyVitals["stressLevel"];
  source: VitalSyncStatus;
};

export type NutritionSnapshot = {
  caloriesTarget: number;
  caloriesConsumed: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  waterOz?: number;
  waterLoggedOn?: string;
};

export type NutritionFoodEntry = {
  portion?: FoodPortion;
  id: string;
  recordedOn?: string;
  name: string;
  meal: "breakfast" | "lunch" | "dinner" | "snack";
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
};

export type NutritionDayPlan = {
  dayLabel: string;
  focus: string;
  meals: string[];
};

export type NutritionTargets = {
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
};

export type SavedFood = {
  id: string;
  name: string;
  defaultMeal: NutritionFoodEntry["meal"];
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
};

export type SavedMealTemplate = {
  id: string;
  name: string;
  meal: NutritionFoodEntry["meal"];
  items: NutritionFoodEntry[];
};

export type WeightLogEntry = {
  id: string;
  loggedAt: string;
  weightLb: number;
  note?: string;
};

export type BarcodeFoodEntry = {
  barcode: string;
  food: Omit<NutritionFoodEntry, "id">;
};

export type SavedRecipe = {
  id: string;
  name: string;
  servings: number;
  items: NutritionFoodEntry[];
};

export type ExerciseCategory =
  | "Abs"
  | "Back"
  | "Biceps"
  | "Cardio"
  | "Chest"
  | "Forearms"
  | "Legs"
  | "Shoulders"
  | "Triceps";

export type ExerciseMuscleTarget = {
  muscle: string;
  percent: number;
};

export type ExerciseDefinition = {
  id: string;
  name: string;
  aliases: string[];
  category: ExerciseCategory;
  movementPattern: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  targetChart: ExerciseMuscleTarget[];
  whyItWorks: string;
  substitutions: string[];
};

export type WorkoutExercise = {
  id: string;
  exerciseId?: string;
  exerciseName: string;
  category: string;
  sets: number;
  reps: string;
  weightLb: number;
};

export type WorkoutDay = {
  id: string;
  dayLabel: string;
  focus: string;
  exercises: WorkoutExercise[];
};

export type FitNotesWorkoutExerciseSummary = {
  exerciseName: string;
  category: string;
  setCount: number;
  totalReps: number;
  topWeightLb: number;
};

export type FitNotesWorkoutSession = {
  id: string;
  date: string;
  weekday: string;
  exerciseCount: number;
  topCategory: string;
  exercises: FitNotesWorkoutExerciseSummary[];
};

export type FitNotesImportSummary = {
  importedFileName: string;
  importedAt: string;
  totalRows: number;
  totalSessions: number;
  topCategories: Array<{ category: string; count: number }>;
  weekdayDistribution: Array<{ weekday: string; count: number }>;
  recentSessions: FitNotesWorkoutSession[];
};

export type CoachingSuggestion = {
  id: string;
  title: string;
  reason: string;
  impact: string;
};

export type AppPreferences = {
  rememberEmail: boolean;
  staySignedIn: boolean;
  hydration: HydrationSettings;
  weeklyCheckIns: WeeklyCheckInSettings;
  integrations: Record<IntegrationKey, IntegrationConfig>;
  syncRules: SyncRule[];
};

export type WeeklyCheckIn = {
  weekOf: string;
  phase: "start" | "end";
  feeling: WeeklyStrengthFeeling;
  notes?: string;
};
