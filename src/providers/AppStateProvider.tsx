import { reviewableSavedMeal, savedMealChanged, savedMealEntries, savedMealUnsafeBrowser } from "@/lib/reviewed-saved-meal";
import { parseFoodFields, type FoodStrings } from "@/lib/guest-food";
import { accountCopyRow, confirmMealCopy, copiedAccountFood, copyErrors, isCopyMealError, type CopyMealReview } from "@/lib/copy-diary-meal";
import { portionTotals, readFoodPortion } from "../lib/branded-food-label";
import { Platform } from "react-native";
import { movePlannedWorkout } from "@/lib/coach";
import { PropsWithChildren, createContext, useContext, useEffect, useRef, useState } from "react";

import {
  defaultPreferences,
  defaultGoalSettings,
  mockDailyMealPlan,
  defaultNutritionTargets,
  defaultRecipes,
  defaultSavedFoods,
  defaultSavedMeals,
  defaultWeightHistory,
  barcodeLibrary,
  mockFoodLog,
  mockNutrition,
  mockProfile,
  mockSuggestions,
  mockVitalHistory,
  mockVitals,
  mockWeeklyPlan
} from "@/data/mock-data";
import { blendSuggestions, buildDailyMealPlan, buildNutritionFromFoodLog, getNutritionTargetsForGoal } from "@/lib/coaching";
import {
  ensureUserProfile,
  FitNotesImportRecord,
  loadFitNotesImports,
  loadDailyVitals,
  loadVitalHistory,
  loadNutrition,
  loadPreferences,
  loadWeeklyCheckIns,
  saveFitNotesImport,
  savePreferences as persistPreferences,
  saveUserProfile,
  saveWeeklyCheckIn
} from "@/lib/database";
import { summarizeFitNotesCsv } from "@/lib/fitnotes";
import { appStorage, getJson as readJson, setJson as writeJson } from "@/lib/storage";
import { hasImportedMealTotal } from "@/lib/meal-history-import";
import { accountFoodsForDay, isDiaryDay, isDiaryMeal, type DiaryDestination } from "@/lib/diary-meals";
import { localDiaryDay, ownerAppStateKey } from "@/lib/owner-app-state-key";
import { useAuth } from "@/providers/AuthProvider";
import { getAccountClient } from "@/lib/supabase";
import { decodeWeeklyMealPlan, weeklyMealPlanStorageKey, writeWeeklyMealPlan, type WeeklyMealEdit } from "@/lib/weekly-meal-plan";
import {
  AppPreferences,
  CoachMemory,
  CoachingSuggestion,
  DailyVitals,
  FitnessGoal,
  FitNotesImportSummary,
  GoalSettingsMap,
  NutritionDayPlan,
  NutritionFoodEntry,
  NutritionSnapshot,
  NutritionTargets,
  SavedRecipe,
  SavedFood,
  SavedMealTemplate,
  UserProfile,
  VitalHistoryPoint,
  VitalSyncStatus,
  WeeklyCheckIn,
  WeeklyStrengthFeeling,
  WeightLogEntry,
  WorkoutDay
} from "@/types/domain";

type AppStateContextValue = {
  profile: UserProfile;
  goalSettings: GoalSettingsMap;
  vitals: DailyVitals;
  nutrition: NutritionSnapshot;
  weeklyPlan: WorkoutDay[];
  dailyMealPlan: NutritionDayPlan[];
  nutritionTargets: NutritionTargets;
  suggestions: CoachingSuggestion[];
  preferences: AppPreferences;
  checkIns: WeeklyCheckIn[];
  fitNotesImports: FitNotesImportRecord[];
  fitNotesSummary: FitNotesImportSummary | null;
  foodLog: NutritionFoodEntry[];
  savedFoods: SavedFood[];
  savedMeals: SavedMealTemplate[];
  recipes: SavedRecipe[];
  weightHistory: WeightLogEntry[];
  coachMemory: CoachMemory;
  vitalHistory: VitalHistoryPoint[];
  vitalsStatus: VitalSyncStatus;
  currentFeeling?: WeeklyStrengthFeeling;
  loading: boolean;
  setGoal: (goal: FitnessGoal) => Promise<void>;
  updateGoalSettings: (goal: FitnessGoal, next: GoalSettingsMap[FitnessGoal]) => Promise<void>;
  updateProfile: (next: UserProfile, options?: {preserveTargets?: boolean}) => Promise<void>;
  updatePreferences: (next: AppPreferences) => Promise<void>;
  submitWeeklyCheckIn: (feeling: WeeklyStrengthFeeling, phase: "start" | "end", notes?: string) => Promise<void>;
  markIntegrationConnected: (key: keyof AppPreferences["integrations"], detail: string) => Promise<void>;
  recordFitNotesImport: (fileName: string, text: string) => Promise<void>;
  moveWorkout: (sourceId: string, targetLabel: string, expected: string) => Promise<boolean>;
  addWorkoutExercise: (dayId: string, exerciseName: string, category?: string) => Promise<void>;
  addWorkoutExercises: (dayId: string, exercises: Array<{ exerciseName: string; category?: string }>) => Promise<void>;
  updateWorkoutExercise: (dayId: string, exerciseId: string, next: Partial<WorkoutDay["exercises"][number]>) => Promise<void>;
  removeWorkoutExercise: (dayId: string, exerciseId: string) => Promise<void>;
  reorderWorkoutExercise: (dayId: string, exerciseId: string, direction: "up" | "down") => Promise<void>;
  refreshFoodLog: () => Promise<void>;
  addFoodLogEntry: (entry: Omit<NutritionFoodEntry, "id">) => Promise<void>;
  copyFoodLogMeal: (review: CopyMealReview, operation:string, stillCurrent:()=>boolean) => Promise<void>;
  editFoodLogTotals: (expected:NutritionFoodEntry, values:FoodStrings, isCurrent:()=>boolean)=>Promise<void>;
  editFoodLogPortion: (expected: NutritionFoodEntry, amount: string) => Promise<void>;
  removeFoodLogEntry: (entryId: string) => Promise<void>;
  saveCurrentFoodAsFavorite: (entryId: string) => Promise<void>;
  quickAddSavedFood: (foodId: string, destination?: DiaryDestination) => Promise<void>;
  logReviewedSavedMeal: (expected:SavedMealTemplate,destination:Required<DiaryDestination>,isCurrent:()=>boolean)=>Promise<void>;
  quickAddSavedMeal: (mealId: string, destination?: DiaryDestination) => Promise<void>;
  saveMealFromCurrentFoods: (name: string, meal: NutritionFoodEntry["meal"], recordedOn?: string) => Promise<void>;
  updateSavedMeal: (mealId: string, name: string) => Promise<void>;
  removeSavedMeal: (mealId: string) => Promise<void>;
  quickAddRecipe: (recipeId: string, meal?: NutritionFoodEntry["meal"], recordedOn?: string) => Promise<void>;
  saveRecipeFromFoods: (name: string, servings: number, itemIds: string[]) => Promise<void>;
  scanBarcode: (barcode: string, destination?: DiaryDestination) => Promise<{ matched: boolean; foodName?: string }>;
  updateNutritionTargets: (next: NutritionTargets) => Promise<void>;
  logWeight: (weightLb: number, note?: string) => Promise<void>;
  saveWeeklyMealEdit: (edit: WeeklyMealEdit) => Promise<void>;
  updateCoachMemory: (next: Partial<CoachMemory>) => Promise<void>;
};

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

const PREFERENCES_KEY = "pulsepilot.preferences";
const CHECK_INS_KEY = "pulsepilot.check-ins";
const PROFILE_KEY = "pulsepilot.profile";
const GOAL_SETTINGS_KEY = "pulsepilot.goal-settings";
const FITNOTES_SUMMARY_KEY = "pulsepilot.fitnotes-summary";
const WEEKLY_PLAN_KEY = "pulsepilot.weekly-plan";
const FOOD_LOG_KEY = "pulsepilot.food-log";
const NUTRITION_TARGETS_KEY = "pulsepilot.nutrition-targets";
const SAVED_FOODS_KEY = "pulsepilot.saved-foods";
const SAVED_MEALS_KEY = "pulsepilot.saved-meals";
const RECIPES_KEY = "pulsepilot.recipes";
const WEIGHT_HISTORY_KEY = "pulsepilot.weight-history";
const COACH_MEMORY_KEY = "pulsepilot.coach-memory";

const workoutDayLookup = [
  { id: "sun", dayLabel: "Sunday" },
  { id: "mon", dayLabel: "Monday" },
  { id: "tue", dayLabel: "Tuesday" },
  { id: "wed", dayLabel: "Wednesday" },
  { id: "thu", dayLabel: "Thursday" },
  { id: "fri", dayLabel: "Friday" },
  { id: "sat", dayLabel: "Saturday" }
] as const;

function isLegacyDemoFoodLog(entries: NutritionFoodEntry[]) {
  const demoIds = ["food-1", "food-2", "food-3", "food-4"];
  return entries.length === demoIds.length && entries.every((entry, index) => entry.id === demoIds[index]);
}

function isLegacyDemoSavedFoods(entries: SavedFood[]) {
  const demoIds = ["saved-food-eggs", "saved-food-bowl"];
  return entries.length === demoIds.length && entries.every((entry, index) => entry.id === demoIds[index]);
}

function isLegacyDemoSavedMeals(entries: SavedMealTemplate[]) {
  return entries.length === 1 && entries[0]?.id === "saved-meal-breakfast";
}

function isLegacyDemoRecipes(entries: SavedRecipe[]) {
  return entries.length === 1 && entries[0]?.id === "recipe-1";
}

function isLegacyDemoWeightHistory(entries: WeightLogEntry[]) {
  const demoIds = ["weight-1", "weight-2", "weight-3"];
  return entries.length === demoIds.length && entries.every((entry, index) => entry.id === demoIds[index]);
}

function ensureWorkoutDay(plan: WorkoutDay[], dayId: string) {
  if (plan.some((day) => day.id === dayId)) {
    return plan;
  }

  const template = workoutDayLookup.find((day) => day.id === dayId);
  if (!template) {
    return plan;
  }

  return [
    ...plan,
    {
      id: template.id,
      dayLabel: template.dayLabel,
      focus: "Workout Log",
      exercises: []
    }
  ].sort((left, right) => workoutDayLookup.findIndex((day) => day.id === left.id) - workoutDayLookup.findIndex((day) => day.id === right.id));
}

export function AppStateProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const ownerId = session?.user.id;
  const mealActor = useRef(ownerId);
  const mounted = useRef(false);
  mealActor.current = ownerId;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const currentMealOwner = () => mounted.current && mealActor.current === ownerId;
  async function storedMealPlan() {
    if (!ownerId) return null;
    return decodeWeeklyMealPlan(await appStorage.getItem(weeklyMealPlanStorageKey(ownerId)));
  }
  async function updateUnsavedMealSuggestions(goal: FitnessGoal) {
    try {
      if (await storedMealPlan() === null && currentMealOwner()) setDailyMealPlan(buildDailyMealPlan(goal));
    } catch {
      // Invalid or inaccessible stored bytes are not permission to replace user data.
    }
  }
  // The layout remounts this provider at an account change. Captured writes remain
  // pinned to that mount's owner even when an older async operation finishes.
  function getJson<T>(key: string, fallback: T) {
    return ownerId ? readJson(ownerAppStateKey(ownerId, key), fallback) : Promise.resolve(fallback);
  }
  function setJson<T>(key: string, value: T) {
    return ownerId ? writeJson(ownerAppStateKey(ownerId, key), value) : Promise.resolve();
  }
  const [profile, setProfile] = useState<UserProfile>(mockProfile);
  const [goalSettings, setGoalSettings] = useState<GoalSettingsMap>(defaultGoalSettings);
  const [vitals, setVitals] = useState<DailyVitals>(mockVitals);
  const [nutrition, setNutrition] = useState<NutritionSnapshot>(mockNutrition);
  const foodWrite = useRef(Promise.resolve());
  const [foodLog, setFoodLog] = useState<NutritionFoodEntry[]>([]);
  const [weeklyPlan, setWeeklyPlan] = useState<WorkoutDay[]>(mockWeeklyPlan);
  const [dailyMealPlan, setDailyMealPlan] = useState<NutritionDayPlan[]>(mockDailyMealPlan);
  const [nutritionTargets, setNutritionTargets] = useState<NutritionTargets>(defaultNutritionTargets);
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>(defaultSavedFoods);
  const [savedMeals, setSavedMeals] = useState<SavedMealTemplate[]>(defaultSavedMeals);
  const [recipes, setRecipes] = useState<SavedRecipe[]>(defaultRecipes);
  const [weightHistory, setWeightHistory] = useState<WeightLogEntry[]>(defaultWeightHistory);
  const [coachMemory, setCoachMemory] = useState<CoachMemory>({
    acceptedActionCount: 0,
    declinedActionCount: 0,
    recentTopics: []
  });
  const [vitalHistory, setVitalHistory] = useState<VitalHistoryPoint[]>(mockVitalHistory);
  const [vitalsStatus, setVitalsStatus] = useState<VitalSyncStatus>("demo");
  const [preferences, setPreferences] = useState<AppPreferences>(defaultPreferences);
  const [checkIns, setCheckIns] = useState<WeeklyCheckIn[]>([]);
  const [fitNotesImports, setFitNotesImports] = useState<FitNotesImportRecord[]>([]);
  const [fitNotesSummary, setFitNotesSummary] = useState<FitNotesImportSummary | null>(null);
  const [currentFeeling, setCurrentFeeling] = useState<WeeklyStrengthFeeling | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const storedProfile = await getJson(PROFILE_KEY, mockProfile);
      const storedGoalSettings = await getJson(GOAL_SETTINGS_KEY, defaultGoalSettings);
      const storedPrefs = await getJson(PREFERENCES_KEY, defaultPreferences);
      const storedCheckIns = await getJson<WeeklyCheckIn[]>(CHECK_INS_KEY, []);
      const storedFitNotesSummary = await getJson<FitNotesImportSummary | null>(FITNOTES_SUMMARY_KEY, null);
      const storedWeeklyPlan = await getJson(WEEKLY_PLAN_KEY, mockWeeklyPlan);
      const storedFoodLog = await getJson<NutritionFoodEntry[]>(FOOD_LOG_KEY, []);
      const storedNutritionTargets = await getJson(NUTRITION_TARGETS_KEY, defaultNutritionTargets);
      const storedSavedFoods = await getJson(SAVED_FOODS_KEY, defaultSavedFoods);
      const storedSavedMeals = await getJson(SAVED_MEALS_KEY, defaultSavedMeals);
      const storedRecipes = await getJson(RECIPES_KEY, defaultRecipes);
      const storedWeightHistory = await getJson(WEIGHT_HISTORY_KEY, defaultWeightHistory);
      const storedCoachMemory = await getJson<CoachMemory>(COACH_MEMORY_KEY, {
        acceptedActionCount: 0,
        declinedActionCount: 0,
        recentTopics: []
      });
      let nextProfile = storedProfile;
      let nextGoalSettings = storedGoalSettings;
      let nextVitals = mockVitals;
      let nextNutrition = mockNutrition;
      let nextFoodLog = storedFoodLog;
      let nextWeeklyPlan = storedWeeklyPlan;
      let nextNutritionTargets = storedNutritionTargets;
      let nextSavedFoods = storedSavedFoods;
      let nextSavedMeals = storedSavedMeals;
      let nextRecipes = storedRecipes;
      let nextWeightHistory = storedWeightHistory;
      let nextVitalHistory = mockVitalHistory;
      let nextVitalsStatus: VitalSyncStatus = "demo";
      let nextPreferences = storedPrefs;
      let nextCheckIns = storedCheckIns;
      let nextFitNotesImports: FitNotesImportRecord[] = [];
      let nextFitNotesSummary = storedFitNotesSummary;

      if (isLegacyDemoFoodLog(storedFoodLog)) {
        nextFoodLog = [];
        await setJson(FOOD_LOG_KEY, []);
      }

      if (isLegacyDemoSavedFoods(storedSavedFoods)) {
        nextSavedFoods = [];
        await setJson(SAVED_FOODS_KEY, []);
      }

      if (isLegacyDemoSavedMeals(storedSavedMeals)) {
        nextSavedMeals = [];
        await setJson(SAVED_MEALS_KEY, []);
      }

      if (isLegacyDemoRecipes(storedRecipes)) {
        nextRecipes = [];
        await setJson(RECIPES_KEY, []);
      }

      if (isLegacyDemoWeightHistory(storedWeightHistory)) {
        nextWeightHistory = [];
        await setJson(WEIGHT_HISTORY_KEY, []);
      }

      if (session?.user) {
        nextProfile = await ensureUserProfile({
          id: session.user.id,
          email: session.user.email
        });
        if(active)setProfile(nextProfile);
        const liveVitalHistory = await loadVitalHistory(session.user.id);
        nextVitalHistory = liveVitalHistory.length ? liveVitalHistory : mockVitalHistory;
        nextVitalsStatus = liveVitalHistory.length ? "live" : "demo";
        nextVitals = liveVitalHistory[0]
          ? {
              sleepHours: liveVitalHistory[0].sleepHours,
              restingHeartRate: liveVitalHistory[0].restingHeartRate,
              bodyBattery: liveVitalHistory[0].bodyBattery,
              stressLevel: liveVitalHistory[0].stressLevel,
              pulseOx: liveVitalHistory[0].pulseOx,
              caloriesBurned: liveVitalHistory[0].caloriesBurned,
              steps: liveVitalHistory[0].steps
            }
          : await loadDailyVitals(session.user.id);
        nextNutrition = await loadNutrition(session.user.id);
        nextPreferences = {
          ...(await loadPreferences(session.user.id)),
          integrations: storedPrefs.integrations
        };
        nextCheckIns = await loadWeeklyCheckIns(session.user.id);
        nextFitNotesImports = await loadFitNotesImports(session.user.id);
      }

      const autoTargets = getNutritionTargetsForGoal(
        nextProfile.goal,
        nextProfile.currentWeightLb,
        nextProfile.age,
        nextGoalSettings[nextProfile.goal],
        nextProfile.heightInches,
        nextProfile.biologicalSex
      );
      const macroTargets = {
        calories: nextNutritionTargets.calories || autoTargets.calories,
        proteinGrams: nextNutritionTargets.proteinGrams || autoTargets.proteinGrams,
        carbsGrams: nextNutritionTargets.carbsGrams || autoTargets.carbsGrams,
        fatGrams: nextNutritionTargets.fatGrams || autoTargets.fatGrams
      };
      const nutritionWithTargets = {
        ...nextNutrition,
        caloriesTarget: macroTargets.calories,
        proteinGrams: nextNutrition.proteinGrams,
        carbsGrams: nextNutrition.carbsGrams,
        fatGrams: nextNutrition.fatGrams
      };
      const derivedNutrition = buildNutritionFromFoodLog(accountFoodsForDay(nextFoodLog, localDiaryDay(new Date())), nutritionWithTargets);
      let nextDailyMealPlan: NutritionDayPlan[] = [];
      try { nextDailyMealPlan = await storedMealPlan() ?? buildDailyMealPlan(nextProfile.goal); }
      catch { /* Keep ambiguous saved bytes intact, and do not show guesses as the saved plan. */ }

      if (!active) return;
      if(!ownerId)setProfile(nextProfile);
      setGoalSettings(nextGoalSettings);
      setVitals(nextVitals);
      setNutrition({
        ...derivedNutrition,
        caloriesTarget: macroTargets.calories
      });
      setFoodLog(nextFoodLog);
      setWeeklyPlan(nextWeeklyPlan);
      setDailyMealPlan(nextDailyMealPlan);
      setNutritionTargets(macroTargets);
      setSavedFoods(nextSavedFoods);
      setSavedMeals(nextSavedMeals);
      setRecipes(nextRecipes);
      setWeightHistory(nextWeightHistory);
      setCoachMemory(storedCoachMemory);
      setVitalHistory(nextVitalHistory);
      setVitalsStatus(nextVitalsStatus);
      setPreferences(nextPreferences);
      setCheckIns(nextCheckIns);
      setFitNotesImports(nextFitNotesImports);
      setFitNotesSummary(nextFitNotesSummary);
      setCurrentFeeling(nextCheckIns.at(-1)?.feeling);
      setLoading(false);
    }

    bootstrap().catch(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [ownerId]);

  async function updatePreferences(next: AppPreferences) {
    setPreferences(next);
    await setJson(PREFERENCES_KEY, next);
    if (session?.user) {
      await persistPreferences(session.user.id, next);
    }
  }

  async function updateProfile(next: UserProfile, options?: {preserveTargets?: boolean}) {
    if(!ownerId)throw new Error("Sign in to save your profile.");
    await saveUserProfile(ownerId,next);
    setProfile(next);
    if(options?.preserveTargets){await Promise.allSettled([setJson(PROFILE_KEY,next)]);return;}
    const macroTargets = getNutritionTargetsForGoal(
      next.goal,
      next.currentWeightLb,
      next.age,
      goalSettings[next.goal],
      next.heightInches,
      next.biologicalSex
    );
    setNutritionTargets(macroTargets);
    setNutrition((current) => ({
      ...current,
      caloriesTarget: macroTargets.calories
    }));
    await Promise.allSettled([setJson(PROFILE_KEY,next),setJson(NUTRITION_TARGETS_KEY,macroTargets)]);
    await updateUnsavedMealSuggestions(next.goal);
  }

  async function submitWeeklyCheckIn(feeling: WeeklyStrengthFeeling, phase: "start" | "end", notes?: string) {
    const nextEntry: WeeklyCheckIn = {
      weekOf: new Date().toISOString().slice(0, 10),
      phase,
      feeling,
      notes
    };

    const next = [...checkIns, nextEntry];
    setCheckIns(next);
    setCurrentFeeling(feeling);
    await setJson(CHECK_INS_KEY, next);
    if (session?.user) {
      await saveWeeklyCheckIn(session.user.id, nextEntry);
    }
  }

  async function setGoal(goal: FitnessGoal) {
    const next = {
      ...profile,
      goal
    };
    await updateProfile(next);
  }

  async function updateGoalSettings(goal: FitnessGoal, next: GoalSettingsMap[FitnessGoal]) {
    const merged = {
      ...goalSettings,
      [goal]: {
        ...goalSettings[goal],
        ...next
      }
    };
    setGoalSettings(merged);
    await setJson(GOAL_SETTINGS_KEY, merged);
    if (profile.goal === goal) {
      const macroTargets = getNutritionTargetsForGoal(
        goal,
        profile.currentWeightLb,
        profile.age,
        merged[goal],
        profile.heightInches,
        profile.biologicalSex
      );
      setNutrition((current) => ({
        ...current,
        caloriesTarget: macroTargets.calories
      }));
      setNutritionTargets(macroTargets);
      await updateUnsavedMealSuggestions(goal);
    }
  }

  async function markIntegrationConnected(key: keyof AppPreferences["integrations"], detail: string) {
    const status =
      key === "fitnotes" ? "connected" : key === "myfitnesspal" ? "connected" : ("partner-required" as const);
    const next = {
      ...preferences,
      integrations: {
        ...preferences.integrations,
        [key]: {
          ...preferences.integrations[key],
          status,
          detail
        }
      }
    };
    await updatePreferences(next);
  }

  async function recordFitNotesImport(fileName: string, text: string) {
    const summary = summarizeFitNotesCsv(fileName, text);
    const next = {
      ...preferences,
      integrations: {
        ...preferences.integrations,
        fitnotes: {
          ...preferences.integrations.fitnotes,
          status: "connected" as const,
          detail: `Imported ${summary.totalRows} rows across ${summary.totalSessions} workout sessions from ${fileName}.`
        }
      }
    };
    await updatePreferences(next);
    setFitNotesSummary(summary);
    await setJson(FITNOTES_SUMMARY_KEY, summary);
    if (session?.user) {
      await saveFitNotesImport(session.user.id, fileName, summary.totalRows);
      setFitNotesImports(await loadFitNotesImports(session.user.id));
    }
  }

  async function persistWeeklyPlan(next: WorkoutDay[]) {
    setWeeklyPlan(next);
    await setJson(WEEKLY_PLAN_KEY, next);
  }

  async function moveWorkout(sourceId: string, targetLabel: string, expected: string) {
    const stored = await getJson(WEEKLY_PLAN_KEY, weeklyPlan);
    const next = movePlannedWorkout(stored, sourceId, targetLabel, expected);
    if (!next || new Set(next.map(day => day.id)).size !== next.length) return false;
    await setJson(WEEKLY_PLAN_KEY, next);
    setWeeklyPlan(next);
    return true;
  }

  async function addWorkoutExercise(dayId: string, exerciseName: string, category = "Custom") {
    const next = ensureWorkoutDay(weeklyPlan, dayId).map((day) =>
      day.id === dayId
        ? {
            ...day,
            exercises: [
              ...day.exercises,
              {
                id: `${dayId}-${Date.now()}`,
                exerciseName,
                category,
                sets: 3,
                reps: "8-10",
                weightLb: 0
              }
            ]
          }
        : day
    );
    await persistWeeklyPlan(next);
  }

  async function addWorkoutExercises(dayId: string, exercises: Array<{ exerciseName: string; category?: string }>) {
    if (!exercises.length) {
      return;
    }

    const next = ensureWorkoutDay(weeklyPlan, dayId).map((day) =>
      day.id === dayId
        ? {
            ...day,
            exercises: [
              ...day.exercises,
              ...exercises.map((exercise) => ({
                id: `${dayId}-${Date.now()}-${exercise.exerciseName.replace(/\s+/g, "-").toLowerCase()}`,
                exerciseName: exercise.exerciseName,
                category: exercise.category || "Custom",
                sets: 3,
                reps: "8-10",
                weightLb: 0
              }))
            ]
          }
        : day
    );

    await persistWeeklyPlan(next);
  }

  async function updateWorkoutExercise(dayId: string, exerciseId: string, nextUpdate: Partial<WorkoutDay["exercises"][number]>) {
    const next = weeklyPlan.map((day) =>
      day.id === dayId
        ? {
            ...day,
            exercises: day.exercises.map((exercise) =>
              exercise.id === exerciseId ? { ...exercise, ...nextUpdate } : exercise
            )
          }
        : day
    );
    await persistWeeklyPlan(next);
  }

  async function removeWorkoutExercise(dayId: string, exerciseId: string) {
    const next = weeklyPlan.map((day) =>
      day.id === dayId
        ? {
            ...day,
            exercises: day.exercises.filter((exercise) => exercise.id !== exerciseId)
          }
        : day
    );
    await persistWeeklyPlan(next);
  }

  async function reorderWorkoutExercise(dayId: string, exerciseId: string, direction: "up" | "down") {
    const next = weeklyPlan.map((day) => {
      if (day.id !== dayId) {
        return day;
      }

      const index = day.exercises.findIndex((exercise) => exercise.id === exerciseId);
      if (index === -1) {
        return day;
      }

      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= day.exercises.length) {
        return day;
      }

      const nextExercises = [...day.exercises];
      const [moved] = nextExercises.splice(index, 1);
      nextExercises.splice(targetIndex, 0, moved);

      return {
        ...day,
        exercises: nextExercises
      };
    });

    await persistWeeklyPlan(next);
  }

  async function refreshFoodLog() {
    if (!ownerId) return;
    const rows = await getJson<NutritionFoodEntry[]>(FOOD_LOG_KEY, []);
    if (!Array.isArray(rows)) return;
    setFoodLog(rows);
    setNutrition((current) => buildNutritionFromFoodLog(accountFoodsForDay(rows, localDiaryDay(new Date())), {
      ...current, caloriesConsumed: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0
    }));
  }

  function writeFoodLog(change: (latest: NutritionFoodEntry[]) => NutritionFoodEntry[], guard?:()=>boolean, beforeWrite?:()=>Promise<void>) {
    if (!ownerId || loading) return Promise.reject(new Error("Nutrition diary unavailable"));
    const key = ownerAppStateKey(ownerId, FOOD_LOG_KEY);
    async function apply() {
      const raw = await appStorage.getItem(key);
      const latest: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(latest) || latest.some((row) => !row || typeof row.id !== "string"))
        throw new Error("Could not read existing food entries");
      if(beforeWrite)await beforeWrite();
      if(guard&&!guard())throw Error(copyErrors.session);
      const next = change(latest);
      await appStorage.setItem(key, JSON.stringify(next));
      if(guard&&!guard())return;
      setFoodLog(next);
      setNutrition((current) => buildNutritionFromFoodLog(accountFoodsForDay(next, localDiaryDay(new Date())), {
        ...current, caloriesConsumed: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0
      }));
    }
    const result = foodWrite.current.then(async () => {
      if (typeof navigator !== "undefined" && navigator.locks) await navigator.locks.request(key, apply);
      else await apply();
    });
    foodWrite.current = result.catch(() => {});
    return result;
  }

  async function addFoodLogEntries(entries: Omit<NutritionFoodEntry, "id">[], guard?:()=>boolean, beforeWrite?:()=>Promise<void>) {
    if (!entries.length) return;
    const today = localDiaryDay(new Date());
    const added = entries.map((entry) => {
      const recordedOn = entry.recordedOn ?? today;
      if (!isDiaryDay(recordedOn, today) || !isDiaryMeal(entry.meal)) throw new Error("Invalid food destination");
      if (!entry.name.trim() || [entry.calories, entry.proteinGrams, entry.carbsGrams, entry.fatGrams]
        .some((n) => !Number.isFinite(n) || n < 0 || n > 1_000_000)) throw new Error("Invalid food amounts");
      return { ...entry, recordedOn, id: globalThis.crypto?.randomUUID?.() ?? `food-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    });
    await writeFoodLog((latest) => {
      if (added.some((entry) => hasImportedMealTotal(accountFoodsForDay(latest, entry.recordedOn), entry.meal)))
        throw new Error("That meal already has an imported total. Remove the total before replacing it with individual foods.");
      return [...added, ...latest];
    },guard,beforeWrite);
  }

  async function addFoodLogEntry(entry: Omit<NutritionFoodEntry, "id">) {
    await addFoodLogEntries([entry]);
  }

  async function copyFoodLogMeal(review:CopyMealReview,operation:string,stillCurrent:()=>boolean) {
    if(Platform.OS==="web"&&(typeof navigator==="undefined"||!navigator.locks))throw Error(copyErrors.lock);
    const guard=()=>currentMealOwner()&&stillCurrent();
    try {
      await writeFoodLog(latest=>[
        ...confirmMealCopy(latest.map(accountCopyRow),review,localDiaryDay(new Date()),operation).map(copiedAccountFood),...latest
      ],guard);
    } catch(error) {
      if(guard()&&isCopyMealError(error))await refreshFoodLog().catch(()=>{});
      throw error;
    }
  }

  async function editFoodLogTotals(expected:NutritionFoodEntry, values:FoodStrings, isCurrent:()=>boolean) {
    if(Platform.OS==="web"&&(typeof navigator==="undefined"||!navigator.locks))
      throw Error("This browser cannot safely edit a food entry. Nothing was changed.");
    const parsed=parseFoodFields(values);
    if(!parsed)throw Error("Invalid food totals");
    const guard=()=>currentMealOwner()&&isCurrent();
    try {await writeFoodLog(latest=>{
      const sameId=latest.filter(entry=>entry.id===expected.id);
      const row=sameId[0];
      if(sameId.length!==1||!row||JSON.stringify(row)!==JSON.stringify(expected)||!row.id||
          row.id.startsWith("meal-total:")||row.portion!==undefined||!isDiaryDay(row.recordedOn,localDiaryDay(new Date()))||!isDiaryMeal(row.meal))
        throw Error("That entry changed elsewhere. Reopen it before editing.");
      if(hasImportedMealTotal(accountFoodsForDay(latest,row.recordedOn),row.meal))
        throw Error("That meal already has an imported total. Remove the total before replacing it with individual foods.");
      return latest.map(entry=>entry.id===row.id?{...row,calories:parsed.calories,proteinGrams:parsed.protein,
        carbsGrams:parsed.carbohydrates,fatGrams:parsed.fat}:entry);
    },guard);} catch(error) {
      if(guard()&&error instanceof Error&&(error.message==="That entry changed elsewhere. Reopen it before editing."||
          error.message.startsWith("That meal already has an imported total.")))await refreshFoodLog().catch(()=>{});
      throw error;
    }
  }

  async function editFoodLogPortion(expected: NutritionFoodEntry, amount: string) {
    try { await writeFoodLog(latest => {
      const row = latest.find(entry => entry.id === expected.id);
      if (!row || JSON.stringify(row) !== JSON.stringify(expected) || row.id.startsWith("meal-total:") || !isDiaryDay(row.recordedOn, localDiaryDay(new Date())))
        throw new Error("That entry changed elsewhere. Reopen it before editing.");
      if (hasImportedMealTotal(accountFoodsForDay(latest, row.recordedOn), row.meal))
        throw new Error("That meal already has an imported total. Remove the total before replacing it with individual foods.");
      const portion = readFoodPortion(row.portion, {
        calories: row.calories, protein: row.proteinGrams, carbohydrates: row.carbsGrams, fat: row.fatGrams
      });
      const totals = portion && portionTotals(portion.perPortion, amount);
      if (!portion || !totals) throw new Error("Invalid food portion");
      return latest.map(entry => entry.id === row.id ? { ...row, portion: { ...portion, amount:Number(amount) },
        calories:Number(totals.calories), proteinGrams:Number(totals.protein),
        carbsGrams:Number(totals.carbohydrates), fatGrams:Number(totals.fat) } : entry);
    }); } catch (error) {
      if (error instanceof Error && error.message === "That entry changed elsewhere. Reopen it before editing.") {
        await refreshFoodLog().catch(() => {});
      }
      throw error;
    }
  }

  async function removeFoodLogEntry(entryId: string) {
    await writeFoodLog((latest) => latest.filter((entry) => entry.id !== entryId));
  }

  async function saveCurrentFoodAsFavorite(entryId: string) {
    const entry = foodLog.find((item) => item.id === entryId);
    if (!entry || entry.id.startsWith("meal-total:")) {
      return;
    }

    const next = [
      {
        id: `saved-food-${Date.now()}`,
        name: entry.name,
        defaultMeal: entry.meal,
        calories: entry.calories,
        proteinGrams: entry.proteinGrams,
        carbsGrams: entry.carbsGrams,
        fatGrams: entry.fatGrams
      },
      ...savedFoods
    ];
    setSavedFoods(next);
    await setJson(SAVED_FOODS_KEY, next);
  }

  async function quickAddSavedFood(foodId: string, destination?: DiaryDestination) {
    const food = savedFoods.find((item) => item.id === foodId);
    if (!food) {
      return;
    }

    await addFoodLogEntry({
      name: food.name,
      meal: destination?.meal ?? food.defaultMeal,
      recordedOn: destination?.recordedOn,
      calories: food.calories,
      proteinGrams: food.proteinGrams,
      carbsGrams: food.carbsGrams,
      fatGrams: food.fatGrams
    });
  }

  async function quickAddSavedMeal(mealId: string, destination?: DiaryDestination) {
    const meal = savedMeals.find((item) => item.id === mealId);
    if (!meal) {
      return;
    }

    await addFoodLogEntries(savedMealEntries(meal,destination));
  }

  async function logReviewedSavedMeal(expected:SavedMealTemplate,destination:Required<DiaryDestination>,stillCurrent:()=>boolean) {
    if(Platform.OS==="web"&&(typeof navigator==="undefined"||!navigator.locks))throw Error(savedMealUnsafeBrowser);
    if(!reviewableSavedMeal(expected))throw Error(savedMealChanged);
    const guard=()=>currentMealOwner()&&stillCurrent();
    await addFoodLogEntries(savedMealEntries(expected,destination),guard,async()=>{
      if(!guard())throw Error(copyErrors.session);
      const actual=await getJson<SavedMealTemplate[]>(SAVED_MEALS_KEY,[]);
      const matches=Array.isArray(actual)?actual.filter(meal=>meal?.id===expected.id):[];
      if(matches.length!==1||!reviewableSavedMeal(matches[0])||JSON.stringify(matches[0])!==JSON.stringify(expected)){
        // Refresh the visible list, without writing or dropping older templates
        // just because this stricter picker cannot log them.
        if(guard()&&Array.isArray(actual)&&actual.every(meal=>meal&&typeof meal.id==="string"&&
            typeof meal.name==="string"&&Array.isArray(meal.items)))setSavedMeals(actual);
        throw Error(savedMealChanged);
      }
    });
  }

  async function saveMealFromCurrentFoods(name: string, meal: NutritionFoodEntry["meal"], recordedOn = localDiaryDay(new Date())) {
    const items = accountFoodsForDay(foodLog, recordedOn).filter((entry) => entry.meal === meal && !entry.id.startsWith("meal-total:"));
    if (!items.length || !name.trim()) {
      return;
    }

    const next = [
      {
        id: `saved-meal-${Date.now()}`,
        name: name.trim(),
        meal,
        items: items.map((item) => ({ ...item, id: `${item.id}-template` }))
      },
      ...savedMeals
    ];
    setSavedMeals(next);
    await setJson(SAVED_MEALS_KEY, next);
  }

  async function updateSavedMeal(mealId: string, name: string) {
    const next = savedMeals.map((meal) => (meal.id === mealId ? { ...meal, name: name.trim() || meal.name } : meal));
    setSavedMeals(next);
    await setJson(SAVED_MEALS_KEY, next);
  }

  async function removeSavedMeal(mealId: string) {
    const next = savedMeals.filter((meal) => meal.id !== mealId);
    setSavedMeals(next);
    await setJson(SAVED_MEALS_KEY, next);
  }

  async function quickAddRecipe(recipeId: string, meal?: NutritionFoodEntry["meal"], recordedOn?: string) {
    const recipe = recipes.find((item) => item.id === recipeId);
    if (!recipe) {
      return;
    }

    await addFoodLogEntries(recipe.items.map((item) => ({
      name: item.name,
      meal: meal ?? item.meal,
      recordedOn,
      calories: Math.round(item.calories / Math.max(recipe.servings, 1)),
      proteinGrams: Math.round(item.proteinGrams / Math.max(recipe.servings, 1)),
      carbsGrams: Math.round(item.carbsGrams / Math.max(recipe.servings, 1)),
      fatGrams: Math.round(item.fatGrams / Math.max(recipe.servings, 1))
    })));
  }

  async function saveRecipeFromFoods(name: string, servings: number, itemIds: string[]) {
    const items = foodLog.filter((entry) => itemIds.includes(entry.id) && !entry.id.startsWith("meal-total:"));
    if (!items.length || !name.trim()) {
      return;
    }

    const next = [
      {
        id: `recipe-${Date.now()}`,
        name: name.trim(),
        servings: Math.max(servings, 1),
        items: items.map((item) => ({ ...item, id: `${item.id}-recipe` }))
      },
      ...recipes
    ];
    setRecipes(next);
    await setJson(RECIPES_KEY, next);
  }

  async function scanBarcode(barcode: string, destination?: DiaryDestination) {
    const found = barcodeLibrary.find((entry) => entry.barcode === barcode.trim());
    if (!found) {
      return { matched: false };
    }

    await addFoodLogEntry({ ...found.food, recordedOn: destination?.recordedOn, meal: destination?.meal ?? found.food.meal });
    return { matched: true, foodName: found.food.name };
  }

  async function updateNutritionTargets(next: NutritionTargets) {
    setNutritionTargets(next);
    await setJson(NUTRITION_TARGETS_KEY, next);
    setNutrition((current) => ({
      ...current,
      caloriesTarget: next.calories
    }));
  }

  async function logWeight(weightLb: number, note?: string) {
    const entry: WeightLogEntry = {
      id: `weight-${Date.now()}`,
      loggedAt: new Date().toISOString(),
      weightLb,
      note
    };
    const next = [entry, ...weightHistory];
    setWeightHistory(next);
    await setJson(WEIGHT_HISTORY_KEY, next);
    await updateProfile({
      ...profile,
      currentWeightLb: weightLb
    });
  }

  async function saveWeeklyMealEdit(edit: WeeklyMealEdit) {
    if (loading || !ownerId || edit.snapshot.owner !== ownerId || !currentMealOwner()) {
      throw new Error("Sign in to the original account before saving.");
    }
    const committed = await writeWeeklyMealPlan(edit, {
      isCurrent: currentMealOwner,
      verifyOwner: async () => {
        const actor = await getAccountClient()?.auth.getUser();
        return !actor?.error && actor?.data.user?.id === ownerId;
      }
    });
    if (currentMealOwner()) setDailyMealPlan(committed);
  }

  async function updateCoachMemory(next: Partial<CoachMemory>) {
    const merged = {
      ...coachMemory,
      ...next,
      recentTopics: next.recentTopics ?? coachMemory.recentTopics
    };
    setCoachMemory(merged);
    await setJson(COACH_MEMORY_KEY, merged);
  }

  return (
    <AppStateContext.Provider
      value={{
        profile,
        goalSettings,
        vitals,
        nutrition,
        weeklyPlan,
        dailyMealPlan,
        nutritionTargets,
        suggestions: blendSuggestions(mockSuggestions, currentFeeling),
        preferences,
        checkIns,
        fitNotesImports,
        fitNotesSummary,
        foodLog,
        savedFoods,
        savedMeals,
        recipes,
        weightHistory,
        coachMemory,
        vitalHistory,
        vitalsStatus,
        currentFeeling,
        loading,
        setGoal,
        updateGoalSettings,
        updateProfile,
        updatePreferences,
        submitWeeklyCheckIn,
        markIntegrationConnected,
        recordFitNotesImport,
        moveWorkout,
        addWorkoutExercise,
        addWorkoutExercises,
      updateWorkoutExercise,
      removeWorkoutExercise,
      reorderWorkoutExercise,
        refreshFoodLog,
        addFoodLogEntry,
        copyFoodLogMeal,
        editFoodLogTotals,
        editFoodLogPortion,
        removeFoodLogEntry,
        saveCurrentFoodAsFavorite,
        quickAddSavedFood,
        quickAddSavedMeal,
        logReviewedSavedMeal,
        saveMealFromCurrentFoods,
        updateSavedMeal,
        removeSavedMeal,
        quickAddRecipe,
        saveRecipeFromFoods,
        scanBarcode,
        updateNutritionTargets,
        logWeight,
        saveWeeklyMealEdit,
        updateCoachMemory
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }

  return value;
}
