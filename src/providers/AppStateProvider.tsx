import { AppState as NativeAppState } from "react-native";
import { unavailableVitals } from "@/lib/garmin";
import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from "react";

import {
  defaultPreferences,
  defaultGoalSettings,
  mockCheckIns,
  mockDailyMealPlan,
  defaultNutritionTargets,
  defaultWeightHistory,
  barcodeLibrary,
  mockProfile,
  mockSuggestions,
  mockWeeklyPlan
} from "@/data/mock-data";
import { blendSuggestions, buildDailyMealPlan, getNutritionTargetsForGoal } from "@/lib/coaching";
import {
  ensureUserProfile,
  FitNotesImportRecord,
  loadFitNotesImports,
  loadVitalHistory,
  loadNutrition,
  loadPreferences,
  loadWeeklyCheckIns,
  savePreferences as persistPreferences,
  saveUserProfile,
  saveWeeklyCheckIn
} from "@/lib/database";
import { fitNotesStorageKey, summarizeFitNotesCsv } from "@/lib/fitnotes";
import { appStorage, getJson, setJson } from "@/lib/storage";
import { decodeFoodLedger, emptyFoodLedger, foodDayRefreshDelay, foodLedgerKey, localFoodDay, partitionFoodDiary, summarizeFoodLog, updateFoodLedger } from "@/lib/food-ledger";
import type { FoodLedger } from "@/lib/food-ledger";
import { useAuth } from "@/providers/AuthProvider";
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
  foodLedgerReady: boolean;
  foodDay: string;
  foodOtherDays: Array<{ date: string; foods: NutritionFoodEntry[] }>;
  foodUndated: NutritionFoodEntry[];
  foodLedgerNotice: string | null;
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
  updateProfile: (next: UserProfile) => Promise<void>;
  updatePreferences: (next: AppPreferences) => Promise<void>;
  submitWeeklyCheckIn: (feeling: WeeklyStrengthFeeling, phase: "start" | "end", notes?: string) => Promise<void>;
  markIntegrationConnected: (key: keyof AppPreferences["integrations"], detail: string) => Promise<void>;
  recordFitNotesImport: (fileName: string, text: string) => Promise<FitNotesImportSummary>;
  addWorkoutExercise: (dayId: string, exerciseName: string, category?: string) => Promise<void>;
  addWorkoutExercises: (dayId: string, exercises: Array<{ exerciseName: string; category?: string }>) => Promise<void>;
  updateWorkoutExercise: (dayId: string, exerciseId: string, next: Partial<WorkoutDay["exercises"][number]>) => Promise<void>;
  removeWorkoutExercise: (dayId: string, exerciseId: string) => Promise<void>;
  reorderWorkoutExercise: (dayId: string, exerciseId: string, direction: "up" | "down") => Promise<void>;
  addFoodLogEntry: (entry: Omit<NutritionFoodEntry, "id" | "loggedOn">) => Promise<boolean>;
  removeFoodLogEntry: (entryId: string) => Promise<void>;
  saveCurrentFoodAsFavorite: (entryId: string) => Promise<void>;
  quickAddSavedFood: (foodId: string) => Promise<void>;
  quickAddSavedMeal: (mealId: string) => Promise<void>;
  saveMealFromCurrentFoods: (name: string, meal: NutritionFoodEntry["meal"]) => Promise<void>;
  updateSavedMeal: (mealId: string, name: string) => Promise<void>;
  removeSavedMeal: (mealId: string) => Promise<void>;
  quickAddRecipe: (recipeId: string, meal?: NutritionFoodEntry["meal"]) => Promise<void>;
  saveRecipeFromFoods: (name: string, servings: number, itemIds: string[]) => Promise<boolean>;
  scanBarcode: (barcode: string) => Promise<{ matched: boolean; foodName?: string; saved?: boolean }>;
  updateNutritionTargets: (next: NutritionTargets) => Promise<void>;
  logWeight: (weightLb: number, note?: string) => Promise<void>;
  addMealPlanItem: (dayLabel: string, meal: string) => Promise<void>;
  removeMealPlanItem: (dayLabel: string, meal: string) => Promise<void>;
  updateCoachMemory: (next: Partial<CoachMemory>) => Promise<void>;
};

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

const PREFERENCES_KEY = "pulsepilot.preferences";
const CHECK_INS_KEY = "pulsepilot.check-ins";
const PROFILE_KEY = "pulsepilot.profile";
const GOAL_SETTINGS_KEY = "pulsepilot.goal-settings";
const WEEKLY_PLAN_KEY = "pulsepilot.weekly-plan";
const NUTRITION_TARGETS_KEY = "pulsepilot.nutrition-targets";
const WEIGHT_HISTORY_KEY = "pulsepilot.weight-history";
const DAILY_MEAL_PLAN_KEY = "pulsepilot.daily-meal-plan";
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
  const [profile, setProfile] = useState<UserProfile>(mockProfile);
  const [goalSettings, setGoalSettings] = useState<GoalSettingsMap>(defaultGoalSettings);
  const [weeklyPlan, setWeeklyPlan] = useState<WorkoutDay[]>(mockWeeklyPlan);
  const [dailyMealPlan, setDailyMealPlan] = useState<NutritionDayPlan[]>(mockDailyMealPlan);
  const [nutritionTargets, setNutritionTargets] = useState<NutritionTargets>(defaultNutritionTargets);
  const [weightHistory, setWeightHistory] = useState<WeightLogEntry[]>(defaultWeightHistory);
  const [coachMemory, setCoachMemory] = useState<CoachMemory>({
    acceptedActionCount: 0,
    declinedActionCount: 0,
    recentTopics: []
  });
  const [preferences, setPreferences] = useState<AppPreferences>(defaultPreferences);
  const [checkIns, setCheckIns] = useState<WeeklyCheckIn[]>(mockCheckIns);
  const accountId = session?.user?.id;
  const [foodRecord, setFoodRecord] = useState<{ ownerId: string; ledger: FoodLedger; ready: boolean; notice: string | null } | null>(null);
  const [waterRecord, setWaterRecord] = useState<{ ownerId: string; waterOz: number } | null>(null);
  const ownFoodRecord = foodRecord?.ownerId === accountId ? foodRecord : null;
  const ledger = ownFoodRecord?.ledger ?? emptyFoodLedger;
  const { savedFoods, savedMeals, recipes } = ledger;
  const [foodDay, setFoodDay] = useState(() => localFoodDay());
  const diary = useMemo(() => partitionFoodDiary(ledger.foodLog, foodDay), [ledger.foodLog, foodDay]);
  const foodLog = diary.current;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setFoodDay(localFoodDay(now));
      timer = setTimeout(refresh, foodDayRefreshDelay(now));
    }
    refresh();
    const subscription = NativeAppState.addEventListener("change", (visibility) => {
      if (visibility === "active") refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  const foodLedgerReady = ownFoodRecord?.ready ?? false;
  const foodLedgerNotice = ownFoodRecord ? ownFoodRecord.notice : "Loading food history for this account…";
  const nutrition: NutritionSnapshot = {
    ...summarizeFoodLog(foodLog),
    caloriesTarget: nutritionTargets.calories,
    waterOz: waterRecord && waterRecord.ownerId === accountId ? waterRecord.waterOz : 0,
  };

  useEffect(() => {
    if (!accountId) return;
    let active = true;
    // Legacy unscoped diary and library entries have no owner ID. They are
    // left untouched and are not loaded or migrated on account sign-in.
    appStorage.getItem(foodLedgerKey(accountId))
      .then(decodeFoodLedger)
      .then((ledger) => {
        if (active) setFoodRecord({ ownerId: accountId, ledger, ready: true, notice: null });
      })
      .catch(() => {
        if (active) setFoodRecord({ ownerId: accountId, ledger: emptyFoodLedger, ready: false, notice: "Could not open your saved food history. No data was changed; reload to try again." });
      });
    return () => { active = false; };
  }, [accountId]);
  const [vitalRecord, setVitalRecord] = useState<{ ownerId: string; history: VitalHistoryPoint[] } | null>(null);
  const vitalHistory = vitalRecord && vitalRecord.ownerId === accountId ? vitalRecord.history : [];
  const vitals = vitalHistory[0] ?? unavailableVitals;
  const vitalsStatus: VitalSyncStatus = vitalHistory.length ? "recorded" : "unavailable";
  const [fitNotesRecord, setFitNotesRecord] = useState<{
    ownerId: string;
    summary: FitNotesImportSummary | null;
    imports: FitNotesImportRecord[];
  } | null>(null);
  const fitNotesSummary = fitNotesRecord && fitNotesRecord.ownerId === accountId ? fitNotesRecord.summary : null;
  const fitNotesImports = fitNotesRecord && fitNotesRecord.ownerId === accountId ? fitNotesRecord.imports : [];

  const [currentFeeling, setCurrentFeeling] = useState<WeeklyStrengthFeeling | undefined>(mockCheckIns.at(-1)?.feeling);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const storedProfile = await getJson(PROFILE_KEY, mockProfile);
      const storedGoalSettings = await getJson(GOAL_SETTINGS_KEY, defaultGoalSettings);
      const storedPrefs = await getJson(PREFERENCES_KEY, defaultPreferences);
      const storedCheckIns = await getJson(CHECK_INS_KEY, mockCheckIns);
      const storedFitNotesSummary = accountId
        ? await getJson<FitNotesImportSummary | null>(fitNotesStorageKey(accountId), null)
        : null;
      const storedWeeklyPlan = await getJson(WEEKLY_PLAN_KEY, mockWeeklyPlan);
      const storedNutritionTargets = await getJson(NUTRITION_TARGETS_KEY, defaultNutritionTargets);
      const storedWeightHistory = await getJson(WEIGHT_HISTORY_KEY, defaultWeightHistory);
      const storedDailyMealPlan = await getJson(DAILY_MEAL_PLAN_KEY, mockDailyMealPlan);
      const storedCoachMemory = await getJson<CoachMemory>(COACH_MEMORY_KEY, {
        acceptedActionCount: 0,
        declinedActionCount: 0,
        recentTopics: []
      });
      let nextProfile = storedProfile;
      let nextGoalSettings = storedGoalSettings;
      let nextWaterOz = 0;
      let nextWeeklyPlan = storedWeeklyPlan;
      let nextDailyMealPlan = storedDailyMealPlan;
      let nextNutritionTargets = storedNutritionTargets;
      let nextWeightHistory = storedWeightHistory;
      let nextVitalHistory: VitalHistoryPoint[] = [];
      let nextPreferences = storedPrefs;
      let nextCheckIns = storedCheckIns;
      let nextFitNotesImports: FitNotesImportRecord[] = [];

      if (isLegacyDemoWeightHistory(storedWeightHistory)) {
        nextWeightHistory = [];
        await setJson(WEIGHT_HISTORY_KEY, []);
      }

      if (session?.user) {
        nextProfile = await ensureUserProfile({
          id: session.user.id,
          email: session.user.email
        });
        // A provider failure must not turn missing health values into demo numbers.
        nextVitalHistory = await loadVitalHistory(session.user.id).catch(() => []);
        nextWaterOz = (await loadNutrition(session.user.id)).waterOz;
        nextPreferences = {
          ...(await loadPreferences(session.user.id)),
          integrations: storedPrefs.integrations
        };
        nextCheckIns = await loadWeeklyCheckIns(session.user.id);
        nextFitNotesImports = await loadFitNotesImports(session.user.id);
      }

      if (!nextDailyMealPlan.length) {
        nextDailyMealPlan = buildDailyMealPlan(nextProfile.goal);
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
      nextDailyMealPlan = buildDailyMealPlan(nextProfile.goal);

      if (cancelled) return;
      setProfile(nextProfile);
      setGoalSettings(nextGoalSettings);
      setWaterRecord(accountId ? { ownerId: accountId, waterOz: nextWaterOz } : null);
      setWeeklyPlan(nextWeeklyPlan);
      setDailyMealPlan(nextDailyMealPlan);
      setNutritionTargets(macroTargets);
      setWeightHistory(nextWeightHistory);
      setCoachMemory(storedCoachMemory);
      setVitalRecord(accountId ? { ownerId: accountId, history: nextVitalHistory } : null);
      setPreferences(nextPreferences);
      setCheckIns(nextCheckIns);
      setFitNotesRecord(accountId ? { ownerId: accountId, summary: storedFitNotesSummary, imports: nextFitNotesImports } : null);
      setCurrentFeeling(nextCheckIns.at(-1)?.feeling);
      setLoading(false);
    }

    bootstrap().catch(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  async function updatePreferences(next: AppPreferences) {
    setPreferences(next);
    await setJson(PREFERENCES_KEY, next);
    if (session?.user) {
      await persistPreferences(session.user.id, next);
    }
  }

  async function updateProfile(next: UserProfile) {
    setProfile(next);
    await setJson(PROFILE_KEY, next);
    const macroTargets = getNutritionTargetsForGoal(
      next.goal,
      next.currentWeightLb,
      next.age,
      goalSettings[next.goal],
      next.heightInches,
      next.biologicalSex
    );
    const nextDailyPlan = buildDailyMealPlan(next.goal);
    setNutritionTargets(macroTargets);
    await setJson(NUTRITION_TARGETS_KEY, macroTargets);
    setDailyMealPlan(nextDailyPlan);
    await setJson(DAILY_MEAL_PLAN_KEY, nextDailyPlan);
    if (session?.user) {
      await saveUserProfile(session.user.id, next);
    }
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
      setNutritionTargets(macroTargets);
      const nextDailyPlan = buildDailyMealPlan(goal);
      setDailyMealPlan(nextDailyPlan);
      await setJson(DAILY_MEAL_PLAN_KEY, nextDailyPlan);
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
    if (!accountId) throw new Error("Sign in before importing FitNotes history.");
    const summary = summarizeFitNotesCsv(fileName, text);
    // Detailed workout data and the current import receipt stay on this device.
    // Replace only this account's snapshot; a retry cannot add a duplicate server event.
    await setJson(fitNotesStorageKey(accountId), summary);
    setFitNotesRecord((current) => ({
      ownerId: accountId,
      summary,
      imports: current?.ownerId === accountId ? current.imports : []
    }));
    return summary;
  }

  async function persistWeeklyPlan(next: WorkoutDay[]) {
    setWeeklyPlan(next);
    await setJson(WEEKLY_PLAN_KEY, next);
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

  async function saveFoodChange(transform: (ledger: FoodLedger) => FoodLedger) {
    if (!accountId || !foodLedgerReady) return false;
    try {
      const ledger = await updateFoodLedger(appStorage, accountId, transform);
      setFoodRecord((previous) => previous?.ownerId === accountId
        ? { ...previous, ledger, ready: true, notice: "Saved to this account on this device." }
        : previous);
      return true;
    } catch {
      setFoodRecord((previous) => previous?.ownerId === accountId
        ? { ...previous, notice: "This change was not saved. Your saved food history was left unchanged." }
        : previous);
      return false;
    }
  }

  function newFoodId(prefix: string) {
    return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  }

  function addFoodEntries(entries: Array<Omit<NutritionFoodEntry, "id" | "loggedOn">>) {
    const loggedOn = localFoodDay();
    const added = entries.map((entry) => ({ ...entry, id: newFoodId("food"), loggedOn }));
    setFoodDay(loggedOn);
    return saveFoodChange((ledger) => ({ ...ledger, foodLog: [...added, ...ledger.foodLog] }));
  }

  async function addFoodLogEntry(entry: Omit<NutritionFoodEntry, "id" | "loggedOn">) {
    return addFoodEntries([entry]);
  }

  async function removeFoodLogEntry(entryId: string) {
    await saveFoodChange((ledger) => ({ ...ledger, foodLog: ledger.foodLog.filter((entry) => entry.id !== entryId) }));
  }

  async function saveCurrentFoodAsFavorite(entryId: string) {
    await saveFoodChange((ledger) => {
      const entry = ledger.foodLog.find((item) => item.id === entryId);
      if (!entry) return ledger;
      const { id, meal, loggedOn, ...amounts } = entry;
      return { ...ledger, savedFoods: [{ ...amounts, id: newFoodId("saved-food"), defaultMeal: meal }, ...ledger.savedFoods] };
    });
  }

  async function quickAddSavedFood(foodId: string) {
    const food = savedFoods.find((item) => item.id === foodId);
    if (!food) return;
    const { id, defaultMeal, ...amounts } = food;
    await addFoodLogEntry({ ...amounts, meal: defaultMeal });
  }

  async function quickAddSavedMeal(mealId: string) {
    const meal = savedMeals.find((item) => item.id === mealId);
    if (!meal) return;
    await addFoodEntries(meal.items.map(({ id, loggedOn, ...item }) => ({ ...item, meal: meal.meal })));
  }

  async function saveMealFromCurrentFoods(name: string, meal: NutritionFoodEntry["meal"]) {
    if (!name.trim()) return;
    await saveFoodChange((ledger) => {
      const today = localFoodDay();
      const items = ledger.foodLog.filter((entry) => entry.loggedOn === today && entry.meal === meal)
        .map(({ loggedOn, ...item }) => item);
      return items.length ? {
        ...ledger,
        savedMeals: [{ id: newFoodId("saved-meal"), name: name.trim(), meal, items }, ...ledger.savedMeals]
      } : ledger;
    });
  }

  async function updateSavedMeal(mealId: string, name: string) {
    await saveFoodChange((ledger) => ({
      ...ledger,
      savedMeals: ledger.savedMeals.map((meal) => (meal.id === mealId ? { ...meal, name: name.trim() || meal.name } : meal))
    }));
  }

  async function removeSavedMeal(mealId: string) {
    await saveFoodChange((ledger) => ({ ...ledger, savedMeals: ledger.savedMeals.filter((meal) => meal.id !== mealId) }));
  }

  async function quickAddRecipe(recipeId: string, meal?: NutritionFoodEntry["meal"]) {
    const recipe = recipes.find((item) => item.id === recipeId);
    if (!recipe) return;
    await addFoodEntries(recipe.items.map((item) => ({
      name: item.name,
      meal: meal ?? item.meal,
      calories: Math.round(item.calories / recipe.servings),
      proteinGrams: Math.round(item.proteinGrams / recipe.servings),
      carbsGrams: Math.round(item.carbsGrams / recipe.servings),
      fatGrams: Math.round(item.fatGrams / recipe.servings)
    })));
  }

  async function saveRecipeFromFoods(name: string, servings: number, itemIds: string[]) {
    if (!name.trim() || !itemIds.length) return false;
    return saveFoodChange((ledger) => {
      const today = localFoodDay();
      const items = ledger.foodLog.filter((entry) => entry.loggedOn === today && itemIds.includes(entry.id))
        .map(({ loggedOn, ...item }) => item);
      return items.length ? {
        ...ledger,
        recipes: [{ id: newFoodId("recipe"), name: name.trim(), servings: Math.max(servings, 1), items }, ...ledger.recipes]
      } : ledger;
    });
  }

  async function scanBarcode(barcode: string) {
    const found = barcodeLibrary.find((entry) => entry.barcode === barcode.trim());
    if (!found) return { matched: false };
    const saved = await addFoodLogEntry(found.food);
    return { matched: true, foodName: found.food.name, saved };
  }

  async function updateNutritionTargets(next: NutritionTargets) {
    setNutritionTargets(next);
    await setJson(NUTRITION_TARGETS_KEY, next);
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

  async function addMealPlanItem(dayLabel: string, meal: string) {
    const next = dailyMealPlan.map((day) =>
      day.dayLabel === dayLabel ? { ...day, meals: [...day.meals, meal] } : day
    );
    setDailyMealPlan(next);
    await setJson(DAILY_MEAL_PLAN_KEY, next);
  }

  async function removeMealPlanItem(dayLabel: string, meal: string) {
    const next = dailyMealPlan.map((day) =>
      day.dayLabel === dayLabel ? { ...day, meals: day.meals.filter((entry) => entry !== meal) } : day
    );
    setDailyMealPlan(next);
    await setJson(DAILY_MEAL_PLAN_KEY, next);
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
        foodLedgerReady,
        foodDay,
        foodOtherDays: diary.otherDays,
        foodUndated: diary.undated,
        foodLedgerNotice,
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
        addWorkoutExercise,
        addWorkoutExercises,
      updateWorkoutExercise,
      removeWorkoutExercise,
      reorderWorkoutExercise,
        addFoodLogEntry,
        removeFoodLogEntry,
        saveCurrentFoodAsFavorite,
        quickAddSavedFood,
        quickAddSavedMeal,
        saveMealFromCurrentFoods,
        updateSavedMeal,
        removeSavedMeal,
        quickAddRecipe,
        saveRecipeFromFoods,
        scanBarcode,
        updateNutritionTargets,
        logWeight,
        addMealPlanItem,
        removeMealPlanItem,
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
