import { savedMealChanged, savedMealUnsafeBrowser } from "@/lib/reviewed-saved-meal";
import { DiaryTotalsEditor } from "@/components/DiaryTotalsEditor";
import { hasImportedMealTotal } from "@/lib/meal-history-import";
import { CopyDiaryMeal } from "@/components/CopyDiaryMeal";
import { accountCopyRow, isCopyMealError, type CopyMealReview, type CopyMealAnchor, canCopyMealTo, reviewMatchesMealAnchor } from "@/lib/copy-diary-meal";
import { FitSwipeDay } from "@/components/FitTrainingShell";
import { validWorkoutDate } from "@/lib/account-training-days";
import { workoutTableColors } from "@/theme/guest-theme";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { DiaryPortionEditor } from "@/components/DiaryPortionEditor";
import { readFoodPortion, type FoodPortion } from "@/lib/branded-food-label";
import { FoodPicker } from "@/components/FoodPicker";
import { BrandedFoodLookup } from "@/components/BrandedFoodLookup";
import { DefinedPanel } from "@/components/DefinedPanel";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { accountFoodsForDay, diaryMeals, firstDiaryDay, isDiaryDay, isDiaryMeal, mealLabel } from "@/lib/diary-meals";
import { labelGuestDay, localDay, stepGuestDay } from "@/lib/guest-workout";
import { parseFoodFields, type FoodStrings } from "@/lib/guest-food";
import { getFatLossGoalDetails, getGoalLabel, getNutritionTargetsForGoal } from "@/lib/coaching";
import { useAppState } from "@/providers/AppStateProvider";
import { colors, radius, spacing } from "@/theme/theme";
import { ActivityLevel, FitnessGoal, GoalTimeUnit, NutritionFoodEntry } from "@/types/domain";

const goalOptions: FitnessGoal[] = [
  "strength",
  "hypertrophy",
  "endurance",
  "fatloss",
  "flexibility",
  "general-health"
];

const activityOptions: Array<{ value: ActivityLevel; label: string }> = [
  { value: "stationary", label: "Stationary" },
  { value: "some-movement", label: "Some movement" },
  { value: "moderate-movement", label: "Moderate movement" },
  { value: "steady-moving", label: "Steady moving" },
  { value: "moving-all-day", label: "Moving all day" },
  { value: "very-active", label: "Very active" }
];

type FoodForm = {
  name: string;
  meal: NutritionFoodEntry["meal"];
  calories: string;
  proteinGrams: string;
  carbsGrams: string;
  fatGrams: string;
};

function toPickerFood(row: Pick<NutritionFoodEntry,"id"|"name"|"calories"|"proteinGrams"|"carbsGrams"|"fatGrams">) {
  return {id:row.id,name:row.name,amounts:{calories:row.calories,protein:row.proteinGrams,carbohydrates:row.carbsGrams,fat:row.fatGrams}};
}

const emptyForm: FoodForm = {
  name: "",
  meal: "breakfast",
  calories: "",
  proteinGrams: "",
  carbsGrams: "",
  fatGrams: ""
};

export default function NutritionScreen() {
  const router = useRouter();
  const { quick, day, visit } = useLocalSearchParams<{quick?:string; day?:string;visit?:string}>();
  const handledVisit = useRef<string | undefined>(undefined);
  const quickHandled = useRef<string | undefined>(undefined);
  const nameInput = useRef<TextInput>(null);
  const [showFoodForm, setShowFoodForm] = useState(Boolean(quick));
  const [logAnchor, setLogAnchor] = useState<FoodForm["meal"]>();
  useEffect(() => {
    if (typeof quick === "string" && quickHandled.current !== quick) {
      quickHandled.current = quick;
      setShowFoodForm(true);
    }
  }, [quick]);
  useEffect(() => {
    if (showFoodForm && quick && !logAnchor) nameInput.current?.focus();
  }, [showFoodForm, quick, logAnchor]);
  const {
    loading,
    profile,
    foodLog,
    dailyMealPlan,
    nutritionTargets,
    goalSettings,
    savedFoods,
    savedMeals,
    recipes,
    weightHistory,
    setGoal,
    updateGoalSettings,
    addFoodLogEntry,
    copyFoodLogMeal,
    editFoodLogPortion,
    editFoodLogTotals,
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
    updateProfile
  } = useAppState();
  const [form, setForm] = useState<FoodForm>(emptyForm);
  const [today, setToday] = useState(localDay);
  const [selectedDay, setSelectedDay] = useState(() => isDiaryDay(day, localDay()) ? day : "");
  const [draftDay, setDraftDay] = useState("");
  const [copyAnchor,setCopyAnchor]=useState<CopyMealAnchor>();
  const copyLive=useRef<CopyMealAnchor|undefined>(undefined);
  const pickerLive=useRef<{recordedOn:string;meal:FoodForm["meal"]}|undefined>(undefined);
  const [editingTotals,setEditingTotals]=useState<NutritionFoodEntry>();
  const totalsLive=useRef<NutritionFoodEntry|undefined>(undefined);
  const [editingPortion, setEditingPortion] = useState<NutritionFoodEntry>();
  const [manualFoodDraft,setManualFoodDraft]=useState(false);
  const [saving, setSaving] = useState(false);
  const [foodNotice, setFoodNotice] = useState("");
  const [showUndated, setShowUndated] = useState(false);
  const [diaryTools, setDiaryTools] = useState<"saved" | "targets" | "progress" | "plan">();
  const [lookupKey, setLookupKey] = useState(0);
  const pendingWrite = useRef(false);
  const date = draftDay || selectedDay || today;
  const dateLocked = Boolean(draftDay || editingPortion || editingTotals || copyAnchor) || saving;
  const future = date > today;
  const mealOnlyRef=useRef(false);
  mealOnlyRef.current=!!draftDay&&!manualFoodDraft;
  useFocusEffect(useCallback(()=>()=> {
    copyLive.current=undefined;setCopyAnchor(undefined);
    pickerLive.current=undefined;
    totalsLive.current=undefined;setEditingTotals(undefined);
    if(pendingWrite.current)return;
    setEditingPortion(undefined);
    if(!mealOnlyRef.current)return;
    setForm(emptyForm);setDraftDay("");setShowFoodForm(false);setLogAnchor(undefined);
  },[]));
  useFocusEffect(useCallback(() => {
    if (!visit || handledVisit.current === visit || dateLocked) return;
    const current = localDay();
    if (!isDiaryDay(day, current)) return;
    handledVisit.current = visit;
    setToday(current);
    setSelectedDay(day === current ? "" : day);
    setForm(emptyForm);
    setFoodNotice("");
    setBarcodeMessage(null);
  }, [day, visit, dateLocked]));

  const dayFoods = useMemo(() => accountFoodsForDay(foodLog, date), [foodLog, date]);
  const undatedFoods = useMemo(() => foodLog.filter((item) => !isDiaryDay(item.recordedOn, today)), [foodLog, today]);
  const dayTotals = useMemo(() => dayFoods.reduce((sum, item) => ({
    calories: sum.calories + item.calories, protein: sum.protein + item.proteinGrams,
    carbs: sum.carbs + item.carbsGrams, fat: sum.fat + item.fatGrams
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 }), [dayFoods, date]);
  const destination = { recordedOn: date, meal: form.meal };

  useEffect(() => {
    const refresh = () => setToday(localDay());
    const interval = setInterval(refresh, 15_000);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function selectDate(next: string) {
    const current = localDay();
    if (dateLocked || pendingWrite.current || !validWorkoutDate(next)) return;
    setToday(current);
    setSelectedDay(next === current ? "" : next);
    if(next!==date)setForm(emptyForm);
    setFoodNotice("");
    setBarcodeMessage(null);
  }

  function lockDraft() {
    setManualFoodDraft(true);
    if (!draftDay) setDraftDay(selectedDay || localDay());
  }

  function chooseDraftMeal(meal:FoodForm["meal"]) {
    if(pendingWrite.current)return;
    setDraftDay(current=>current||date);
    setForm(current=>({...current,meal}));
  }

  function reviseFood(patch: Partial<Omit<FoodForm, "meal">>) {
    lockDraft();
    setForm((current) => ({ ...current, ...patch }));
  }

  function openMealLog(meal: FoodForm["meal"]) {
    if (dateLocked || loading || pendingWrite.current) return;
    pickerLive.current={recordedOn:date,meal};
    setLogAnchor(meal);
    chooseDraftMeal(meal);
    setFoodNotice("");
    setBarcodeMessage(null);
    setShowFoodForm(true);
  }

  function openMealCopy(meal:FoodForm["meal"],direction:CopyMealAnchor["direction"]="from") {
    if(dateLocked||loading||showFoodForm||pendingWrite.current||copyLive.current)return;
    const anchor={direction,slot:{date,meal}};copyLive.current=anchor;setCopyAnchor(anchor);setFoodNotice("");
  }

  function closeMealCopy() {copyLive.current=undefined;setCopyAnchor(undefined);setFoodNotice("");}

  async function copyMeal(review:CopyMealReview,operation:string) {
    const anchor=copyLive.current;
    if(!anchor||!reviewMatchesMealAnchor(review,anchor))return false;
    const saved=await writeDiary(()=>copyFoodLogMeal(review,operation,()=>copyLive.current===anchor));
    if(saved&&copyLive.current===anchor) {closeMealCopy();setFoodNotice(anchor.direction==="from"?"Meal copied to this date.":`Meal copied to ${mealLabel(review.target.meal)} on ${labelGuestDay(review.target.date)}.`);}
    return saved;
  }

  function clearFood() {
    pickerLive.current=undefined;
    setShowFoodForm(false);
    setLogAnchor(undefined);
    setForm(emptyForm);
    setDraftDay("");
    setManualFoodDraft(false);
    setLookupKey((value) => value + 1);
  }

  async function writeDiary(action: () => Promise<void>, success?: string) {
    if (loading || pendingWrite.current) return false;
    pendingWrite.current = true;
    setSaving(true);
    setFoodNotice("");
    try {
      await action();
      if (success) setFoodNotice(success);
      return true;
    } catch (error) {
      if (error instanceof Error && (error.message.startsWith("That meal already has an imported total.") ||
          error.message === "That entry changed elsewhere. Reopen it before editing." || error.message==="This browser cannot safely edit a food entry. Nothing was changed." || error.message===savedMealChanged || error.message===savedMealUnsafeBrowser || isCopyMealError(error))) {
        setFoodNotice(error.message);
        return false;
      }
      setFoodNotice("Couldn’t save the change. Your diary and current inputs haven’t been changed.");
      return false;
    } finally {
      pendingWrite.current = false;
      setSaving(false);
    }
  }
  const [mealName, setMealName] = useState("");
  const [mealEditDrafts, setMealEditDrafts] = useState<Record<string, string>>({});
  const [targetDraft, setTargetDraft] = useState({
    calories: String(nutritionTargets.calories),
    proteinGrams: String(nutritionTargets.proteinGrams),
    carbsGrams: String(nutritionTargets.carbsGrams),
    fatGrams: String(nutritionTargets.fatGrams)
  });
  const [weightDraft, setWeightDraft] = useState(String(profile.currentWeightLb));
  const [barcodeDraft, setBarcodeDraft] = useState("");
  const [barcodeMessage, setBarcodeMessage] = useState<string | null>(null);
  const [recipeName, setRecipeName] = useState("");
  const [recipeServings, setRecipeServings] = useState("4");

  const fatLossSettings = goalSettings.fatloss.fatloss ?? {
    goalWeightLb: undefined,
    timeframeValue: undefined,
    timeframeUnit: "weeks" as GoalTimeUnit,
    activityLevel: "moderate-movement" as ActivityLevel
  };

  const autoTargets = useMemo(
    () =>
      getNutritionTargetsForGoal(
        profile.goal,
        profile.currentWeightLb,
        profile.age,
        goalSettings[profile.goal],
        profile.heightInches,
        profile.biologicalSex
      ),
    [goalSettings, profile.age, profile.currentWeightLb, profile.goal, profile.heightInches, profile.biologicalSex]
  );
  const fatLossDetails = useMemo(
    () =>
      getFatLossGoalDetails(
        profile.currentWeightLb,
        profile.age,
        goalSettings.fatloss,
        profile.heightInches,
        profile.biologicalSex
      ),
    [goalSettings.fatloss, profile.currentWeightLb, profile.age, profile.heightInches, profile.biologicalSex]
  );
  const selectedRecipeIds = useMemo(() => dayFoods.filter((item) => !item.id.startsWith("meal-total:")).slice(0, 4).map((item) => item.id), [dayFoods]);
  const trendRange = useMemo(() => {
    if (!weightHistory.length) {
      return { min: 0, max: 0 };
    }
    const values = weightHistory.map((entry) => entry.weightLb);
    return {
      min: Math.min(...values),
      max: Math.max(...values)
    };
  }, [weightHistory]);

  useEffect(() => {
    setTargetDraft({
      calories: String(nutritionTargets.calories),
      proteinGrams: String(nutritionTargets.proteinGrams),
      carbsGrams: String(nutritionTargets.carbsGrams),
      fatGrams: String(nutritionTargets.fatGrams)
    });
  }, [nutritionTargets]);

  useEffect(() => {
    setWeightDraft(String(profile.currentWeightLb));
  }, [profile.currentWeightLb]);

  async function handleAddFood(picked?: {name: string; fields: FoodStrings; portion?: FoodPortion}) {
    const name = (picked?.name ?? form.name).trim();
    const amounts = parseFoodFields(picked?.fields ?? {
      calories: form.calories, protein: form.proteinGrams, carbohydrates: form.carbsGrams, fat: form.fatGrams
    });
    if (!name || !amounts) {
      setFoodNotice("Enter a name and all four amounts. Enter 0 only for an actual zero.");
      return;
    }
    const recordedOn = draftDay || selectedDay || localDay();
    const saved = await writeDiary(() => addFoodLogEntry({
      name, meal: form.meal, recordedOn, calories: amounts.calories, proteinGrams: amounts.protein,
      carbsGrams: amounts.carbohydrates, fatGrams: amounts.fat,
      ...(picked?.portion ? {portion: picked.portion} : {})
    }), `Saved to ${mealLabel(form.meal)} on ${labelGuestDay(recordedOn)}.`);
    if (saved) {
      const current = localDay();
      setToday(current);
      setSelectedDay(recordedOn === current ? "" : recordedOn);
      clearFood();
    }
  }

  async function handleSaveTargets() {
    await updateNutritionTargets({
      calories: Number(targetDraft.calories) || autoTargets.calories,
      proteinGrams: Number(targetDraft.proteinGrams) || autoTargets.proteinGrams,
      carbsGrams: Number(targetDraft.carbsGrams) || autoTargets.carbsGrams,
      fatGrams: Number(targetDraft.fatGrams) || autoTargets.fatGrams
    });
  }

  async function handleLogWeight() {
    const nextWeight = Number(weightDraft);
    if (!Number.isFinite(nextWeight)) {
      return;
    }

    await logWeight(nextWeight, "Logged from nutrition tab");
  }

  async function writeQuickFood(action:()=>Promise<void>,success:string) {
    if(await writeDiary(action,success)&&draftDay&&!manualFoodDraft)clearFood();
  }

  async function handleBarcodeLookup() {
    if (!barcodeDraft.trim()) {
      return;
    }
    await writeDiary(async () => {
      const result = await scanBarcode(barcodeDraft, destination);
      setBarcodeMessage(result.matched
        ? `Added "${result.foodName}" to ${mealLabel(form.meal)} on ${labelGuestDay(date)}.`
        : "Barcode not found. Add the food from its label instead.");
      if (result.matched) {
        setBarcodeDraft("");
        if(draftDay&&!manualFoodDraft)clearFood();
      }
    });
  }

  async function handleSaveRecipe() {
    if (!recipeName.trim()) {
      return;
    }
    await saveRecipeFromFoods(recipeName, Number(recipeServings) || 1, selectedRecipeIds);
    setRecipeName("");
  }

  useEffect(() => {
    if (editingPortion && !dayFoods.some(entry => JSON.stringify(entry) === JSON.stringify(editingPortion))) {
      setEditingPortion(undefined);
    }
  }, [editingPortion, dayFoods]);

  useEffect(()=>{
    if(editingTotals&&(!dayFoods.some(entry=>JSON.stringify(entry)===JSON.stringify(editingTotals))||
        hasImportedMealTotal(dayFoods,editingTotals.meal))){
      totalsLive.current=undefined;setEditingTotals(undefined);
    }
  },[editingTotals,dayFoods]);

  const unassignedRows = dayFoods.filter((entry) => !diaryMeals.some(({value}) => value === entry.meal));
  const renderFoodRow = (entry: typeof dayFoods[number]) => {
    const portion = entry.id.startsWith("meal-total:") ? undefined : readFoodPortion(entry.portion, toPickerFood(entry).amounts);
    const legacyEditable=!!entry.id&&entry.portion===undefined&&!entry.id.startsWith("meal-total:")&&
      isDiaryMeal(entry.meal)&&!hasImportedMealTotal(dayFoods,entry.meal);
    return <View key={entry.id}>
          <View style={styles.foodRow}>
            <View style={{ flex: 1 }}>
              {portion ? <Pressable accessibilityRole="button" accessibilityLabel={`Edit portion: ${entry.name}`}
                disabled={dateLocked || loading} onPress={() => {setFoodNotice("");setEditingPortion(entry);}}
                style={{minHeight:44,justifyContent:"center"}}>
                <Text style={styles.foodName}>{entry.name}</Text>
                <Text style={styles.foodMeta}>{portion.amount} × {portion.label}</Text>
              </Pressable> : legacyEditable?<Pressable accessibilityRole="button" accessibilityLabel={`Edit food totals: ${entry.name}`}
                disabled={dateLocked||loading||showFoodForm}
                onPress={()=>{if(totalsLive.current||pendingWrite.current)return;setFoodNotice("");totalsLive.current=entry;setEditingTotals(entry);}}
                style={{minHeight:44,justifyContent:"center"}}>
                <Text style={styles.foodName}>{entry.name}</Text>
              </Pressable>:<Text style={styles.foodName}>{entry.name}</Text>}
              <Text style={styles.foodMeta}>
                {entry.meal} · {entry.calories} cal · P {entry.proteinGrams} / C {entry.carbsGrams} / F {entry.fatGrams}
              </Text>
            </View>
            <View style={styles.actionGroup}>
              {!entry.id.startsWith("meal-total:") ? <Pressable disabled={dateLocked || loading} onPress={() => saveCurrentFoodAsFavorite(entry.id)} style={styles.smallAction}>
                <Text style={styles.smallActionText}>Save food</Text>
              </Pressable> : null}
              <Pressable disabled={dateLocked || loading} onPress={() => void writeDiary(() => removeFoodLogEntry(entry.id), "Food removed from this date.")} style={styles.removeButton}>
                <Text style={styles.removeButtonText}>Remove</Text>
              </Pressable>
            </View>
          </View>
          {legacyEditable&&editingTotals?.id===entry.id
            ? <DiaryTotalsEditor name={entry.name} destination={`${mealLabel(entry.meal)} on ${labelGuestDay(date)}`}
                amounts={toPickerFood(editingTotals).amounts} busy={saving||loading}
                onCancel={()=>{totalsLive.current=undefined;setEditingTotals(undefined);setFoodNotice("");}}
                onSave={async values=>{
                  const expected=totalsLive.current;
                  if(!expected||expected!==editingTotals)return;
                  if(await writeDiary(()=>editFoodLogTotals(expected,values,()=>totalsLive.current===expected),"Food totals updated.")){
                    totalsLive.current=undefined;setEditingTotals(undefined);
                  }
                }}/> :null}
          {portion && editingPortion?.id === entry.id
            ? <DiaryPortionEditor name={entry.name} portion={portion} busy={saving || loading}
                onCancel={() => {setEditingPortion(undefined);setFoodNotice("");}}
                onSave={async amount => {
                  if (await writeDiary(() => editFoodLogPortion(editingPortion, amount), "Food portion updated.")) setEditingPortion(undefined);
                }}/> : null}
        </View>;
  };
  const renderFoodForm = (inPicker = false) => <>
        {!inPicker ? <>
          <Text style={styles.cardTitle}>Log food in PulsePilot</Text>
          <Text style={styles.body}>Logging to {mealLabel(form.meal)} on {labelGuestDay(date)}</Text>
        </> : null}
        {!logAnchor ? <View style={styles.segmentRow}>
          {diaryMeals.map(({value, label}) => (
            <Pressable key={value} accessibilityRole="button" accessibilityLabel={label}
              accessibilityState={{ selected: form.meal === value, disabled: saving }} aria-pressed={form.meal === value}
              disabled={saving} onPress={() => chooseDraftMeal(value)}
              style={[styles.segment, form.meal === value && styles.segmentActive]}>
              <Text style={[styles.segmentText, form.meal === value && styles.segmentTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View> : null}
        {!inPicker && Platform.OS === "web" ? <BrandedFoodLookup key={date + lookupKey} disabled={saving || loading} initiallyOpen={Boolean(logAnchor)}
          onOpen={lockDraft} onApply={(name, amounts) => reviseFood({
            name,calories:amounts.calories,proteinGrams:amounts.protein,carbsGrams:amounts.carbohydrates,fatGrams:amounts.fat
          })}/> : null}
        <TextInput
          ref={nameInput}
          maxLength={120}
          editable={!saving && !loading}
          accessibilityLabel="Food name"
          onChangeText={(value) => reviseFood({ name: value })}
          placeholder="Food name"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={form.name}
        />
        <View style={styles.inputRow}>
          <TextInput
            keyboardType="decimal-pad"
            editable={!saving && !loading}
            onChangeText={(value) => reviseFood({ calories: value })}
            accessibilityLabel="Food calories (kcal)"
            placeholder="Calories"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={form.calories}
          />
          <TextInput
            keyboardType="decimal-pad"
            editable={!saving && !loading}
            onChangeText={(value) => reviseFood({ proteinGrams: value })}
            accessibilityLabel="Food protein (g)"
            placeholder="Protein"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={form.proteinGrams}
          />
        </View>
        <View style={styles.inputRow}>
          <TextInput
            keyboardType="decimal-pad"
            editable={!saving && !loading}
            onChangeText={(value) => reviseFood({ carbsGrams: value })}
            accessibilityLabel="Food carbohydrates (g)"
            placeholder="Carbs"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={form.carbsGrams}
          />
          <TextInput
            keyboardType="decimal-pad"
            editable={!saving && !loading}
            onChangeText={(value) => reviseFood({ fatGrams: value })}
            accessibilityLabel="Food fat (g)"
            placeholder="Fat"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={form.fatGrams}
          />
        </View>
        <Pressable accessibilityRole="button" disabled={saving || loading} onPress={() => void handleAddFood()} style={styles.addButton}>
          <Text style={styles.addButtonText}>{saving ? "Saving…" : "Add food entry"}</Text>
        </Pressable>
        {!inPicker ? <Pressable accessibilityRole="button" disabled={saving}
          onPress={() => { clearFood(); setFoodNotice(""); }} style={styles.smallAction}>
          <Text style={styles.smallActionText}>Cancel food entry</Text>
        </Pressable> : null}
        {foodNotice ? <Text accessibilityLiveRegion="polite" style={styles.body}>{foodNotice}</Text> : null}
  </>;

  return (
    <ScreenContainer>
      <FitSwipeDay testID="account-diary-day-swipe" gap={spacing.md} enabled={!dateLocked}
        previous={() => selectDate(stepGuestDay(date, -1))} next={() => selectDate(stepGuestDay(date, 1))}>
      <SectionHeader
        eyebrow="Nutrition"
        title="Food diary"
        description="Choose a day and meal, then log what you ate."
      />

      <DefinedPanel>
        <Text accessibilityRole="header" style={styles.cardTitle}>Diary date</Text>
        <Text accessibilityLiveRegion="polite" style={styles.body}>{date === today ? "Today · " : ""}{labelGuestDay(date)}</Text>
        <View style={styles.segmentRow}>
          {([
            ["Previous day", () => selectDate(stepGuestDay(date, -1)), date <= firstDiaryDay],
            ["Today", () => selectDate(localDay()), date === today],
            ["Next day", () => selectDate(stepGuestDay(date, 1)), date >= "2099-12-31"]
          ] as const).map(([label, action, unavailable]) => (
            <Pressable key={label} accessibilityRole="button" disabled={dateLocked || unavailable} onPress={action}
              style={[styles.smallAction, (dateLocked || unavailable) && styles.disabled]}>
              <Text style={styles.smallActionText}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {Platform.OS === "web" ? createElement("input", {
          type: "date", "aria-label": "Choose diary date", value: date, min: firstDiaryDay, max: "2099-12-31", disabled: dateLocked,
          onChange: (event: { currentTarget: { value: string } }) => selectDate(event.currentTarget.value),
          style: { minHeight: 44, width: "100%", boxSizing: "border-box", padding: 8, color: colors.text,
            background: colors.surface, border: "1px solid " + colors.border, borderRadius: 8, colorScheme: "dark" }
        }) : null}
        {draftDay ? <Text style={styles.body}>Save or cancel your food entry to change dates.</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="View nutrition report" disabled={dateLocked || future}
          onPress={() => router.push({ pathname: "/insights", params: { day: date } })}
          style={[styles.reportLink, dateLocked && styles.disabled]}>
          <Text style={styles.reportLinkText}>View nutrition report</Text>
        </Pressable>
      </DefinedPanel>
      {future ? <DefinedPanel><Text style={styles.body}>Future date. Food can be logged on today or a past date.</Text></DefinedPanel> : <>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Logged intake vs current targets</Text>
        {!dayFoods.length ? <Text style={styles.helper}>{loading ? "Loading the diary…" : "No entries for this date. Unlogged intake is unknown."}</Text> : <>
        <MacroBar label="Calories" current={dayTotals.calories} target={nutritionTargets.calories} suffix="" />
        <MacroBar label="Protein" current={dayTotals.protein} target={nutritionTargets.proteinGrams} suffix=" g" />
        <MacroBar label="Carbs" current={dayTotals.carbs} target={nutritionTargets.carbsGrams} suffix=" g" />
        <MacroBar label="Fat" current={dayTotals.fat} target={nutritionTargets.fatGrams} suffix=" g" />
        </>}
      </DefinedPanel>

      {!showFoodForm && !copyAnchor && foodNotice ? <Text accessibilityLiveRegion="polite" style={styles.body}>{foodNotice}</Text> : null}
      {showFoodForm && !logAnchor ? <DefinedPanel>{renderFoodForm()}</DefinedPanel> : null}

      {diaryMeals.map(({value, label}) => {
        const mealName = value === "snack" ? "Snacks" : label;
        const rows = dayFoods.filter((entry) => entry.meal === value);
        const composing = showFoodForm && logAnchor === value;
        return <DefinedPanel key={value}>
          <View style={[styles.segmentRow, { justifyContent: "space-between" }]}>
            <Text accessibilityRole="header" style={styles.cardTitle}>{mealName}</Text>
            {composing ? null : <Pressable accessibilityRole="button" accessibilityLabel={`Log food for ${mealName}`}
              disabled={dateLocked || loading} onPress={() => openMealLog(value)}
              style={[styles.smallAction, (dateLocked || loading) && styles.disabled]}>
              <Text style={styles.smallActionText}>Log food</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel={`Copy from another day for ${mealName}`}
              disabled={dateLocked||loading||showFoodForm} onPress={()=>openMealCopy(value)}
              style={[styles.smallAction,(dateLocked||loading||showFoodForm)&&styles.disabled]}>
              <Text style={styles.smallActionText}>Copy from</Text>
            </Pressable>
            {canCopyMealTo(rows.map(accountCopyRow))?<Pressable accessibilityRole="button" accessibilityLabel={`Copy ${mealName} to another day`}
              disabled={dateLocked||loading||showFoodForm} onPress={()=>openMealCopy(value,"to")}
              style={[styles.smallAction,(dateLocked||loading||showFoodForm)&&styles.disabled]}>
              <Text style={styles.smallActionText}>Copy to</Text>
            </Pressable>:null}
          </View>
          {rows.map(renderFoodRow)}
        </DefinedPanel>;
      })}
      {unassignedRows.length ? <DefinedPanel>
        <Text accessibilityRole="header" style={styles.cardTitle}>Unassigned foods</Text>
        {unassignedRows.map(renderFoodRow)}
      </DefinedPanel> : null}

      {Platform.OS !== "web" ? (
      <DefinedPanel>
        <Text style={styles.cardTitle}>Barcode quick add</Text>
        <Text style={styles.body}>
          This is the first built-in barcode flow. For now, PulsePilot matches against its own barcode library and can
          learn new foods through manual logging plus saved favorites.
        </Text>
        <TextInput
          onChangeText={setBarcodeDraft}
          placeholder="Enter barcode number"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={barcodeDraft}
        />
        <Pressable onPress={handleBarcodeLookup} disabled={manualFoodDraft || saving || loading} style={styles.addButton}>
          <Text style={styles.addButtonText}>Lookup barcode</Text>
        </Pressable>
        {barcodeMessage ? <Text style={styles.helper}>{barcodeMessage}</Text> : null}
      </DefinedPanel>
      ) : null}

      {undatedFoods.length && !loading ? <DefinedPanel>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showUndated }} aria-expanded={showUndated}
          onPress={() => setShowUndated(!showUndated)} style={styles.smallAction}>
          <Text style={styles.smallActionText}>{showUndated ? "Hide" : "Show"} entries without a usable date ({undatedFoods.length})</Text>
        </Pressable>
        {showUndated ? <>
          <Text style={styles.body}>These entries are still saved but aren’t counted toward any date.</Text>
          {undatedFoods.map((item) => <View key={item.id} style={styles.foodRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.foodName}>{item.name}</Text>
              <Text style={styles.foodMeta}>{item.calories} kcal · {mealLabel(item.meal)}</Text>
            </View>
          </View>)}
        </> : null}
      </DefinedPanel> : null}

      <DefinedPanel>
        <Text accessibilityRole="header" style={styles.cardTitle}>More diary tools</Text>
        <View style={styles.goalRow}>
          {([
            ["saved", "Saved foods, meals & recipes"],
            ["targets", "Goals & nutrition targets"],
            ["progress", "Weight log"],
            ["plan", "Meal plan"]
          ] as const).map(([key, label]) => (
            <Pressable key={key} accessibilityRole="button" accessibilityState={{ expanded: diaryTools === key }}
              style={styles.smallAction} onPress={() => setDiaryTools((current) => current === key ? undefined : key)}>
              <Text style={styles.smallActionText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </DefinedPanel>

      {diaryTools === "targets" ? <>
      <DefinedPanel>
        <Text style={styles.cardTitle}>Goal selection</Text>
        <Text style={styles.body}>
          This goal now drives both nutrition suggestions and training recommendations inside PulsePilot.
        </Text>
        <View style={styles.goalRow}>
          {goalOptions.map((goal) => (
            <Pressable
              key={goal}
              onPress={() => setGoal(goal)}
              style={[styles.goalButton, profile.goal === goal && styles.goalButtonActive]}
            >
              <Text style={[styles.goalButtonText, profile.goal === goal && styles.goalButtonTextActive]}>
                {getGoalLabel(goal)}
              </Text>
            </Pressable>
          ))}
        </View>
      </DefinedPanel>

      {profile.goal === "fatloss" ? (
        <DefinedPanel>
          <Text style={styles.cardTitle}>Cutting / weight-loss planner</Text>
          <Text style={styles.body}>
            Current weight is tracked in PulsePilot automatically. Goal weight and timeframe are optional. If you fill
            them in, PulsePilot tightens the target calories based on how aggressive the cut is. If you leave them
            blank, it stays on the general cutting target.
          </Text>
          <View style={styles.summaryRow}>
            <Text style={styles.label}>Current weight</Text>
            <Text style={styles.value}>{profile.currentWeightLb.toFixed(1)} lb</Text>
          </View>
          <Text style={styles.label}>Goal weight</Text>
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) =>
              updateGoalSettings("fatloss", {
                fatloss: {
                  ...fatLossSettings,
                  goalWeightLb: value.trim() ? Number(value) : undefined
                }
              })
            }
            placeholder="Optional goal weight"
            placeholderTextColor={colors.muted}
            style={styles.fullInput}
            value={fatLossSettings.goalWeightLb ? String(fatLossSettings.goalWeightLb) : ""}
          />
          <Text style={styles.label}>Height</Text>
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) =>
              updateProfile({
                ...profile,
                heightInches: value.trim() ? Number(value) : undefined
              })
            }
            placeholder="Optional height in inches"
            placeholderTextColor={colors.muted}
            style={styles.fullInput}
            value={profile.heightInches ? String(profile.heightInches) : ""}
          />
          <Text style={styles.label}>Sex</Text>
          <View style={styles.goalRow}>
            {(["male", "female"] as const).map((sex) => (
              <Pressable
                key={sex}
                onPress={() =>
                  updateProfile({
                    ...profile,
                    biologicalSex: sex
                  })
                }
                style={[styles.goalButton, profile.biologicalSex === sex && styles.goalButtonActive]}
              >
                <Text style={[styles.goalButtonText, profile.biologicalSex === sex && styles.goalButtonTextActive]}>
                  {sex === "male" ? "Male" : "Female"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Activity level</Text>
          <View style={styles.goalRow}>
            {activityOptions.map((option) => (
              <Pressable
                key={option.value}
                onPress={() =>
                  updateGoalSettings("fatloss", {
                    fatloss: {
                      ...fatLossSettings,
                      activityLevel: option.value
                    }
                  })
                }
                style={[styles.goalButton, fatLossSettings.activityLevel === option.value && styles.goalButtonActive]}
              >
                <Text
                  style={[
                    styles.goalButtonText,
                    fatLossSettings.activityLevel === option.value && styles.goalButtonTextActive
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <TextInput
              keyboardType="numeric"
              onChangeText={(value) =>
                updateGoalSettings("fatloss", {
                  fatloss: {
                    ...fatLossSettings,
                    timeframeValue: value.trim() ? Number(value) : undefined
                  }
                })
              }
              placeholder="Timeframe number"
              placeholderTextColor={colors.muted}
              style={styles.miniInput}
              value={fatLossSettings.timeframeValue ? String(fatLossSettings.timeframeValue) : ""}
            />
            <View style={styles.unitRow}>
              {(["days", "weeks", "months"] as GoalTimeUnit[]).map((unit) => (
                <Pressable
                  key={unit}
                  onPress={() =>
                    updateGoalSettings("fatloss", {
                      fatloss: {
                        ...fatLossSettings,
                        timeframeUnit: unit
                      }
                    })
                  }
                  style={[styles.unitButton, fatLossSettings.timeframeUnit === unit && styles.unitButtonActive]}
                >
                  <Text style={[styles.unitButtonText, fatLossSettings.timeframeUnit === unit && styles.unitButtonTextActive]}>
                    {unit}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
            {fatLossDetails ? (
              <View style={styles.helperBlock}>
                <Text style={styles.helper}>
                  Goal: lose {fatLossDetails.poundsToLose} lb to reach {fatLossDetails.targetWeight} lb in{" "}
                  {fatLossDetails.timeframeValue} {fatLossDetails.timeframeUnit}. That works out to about{" "}
                  {fatLossDetails.requestedPoundsPerWeek} lb per week.
                </Text>
                <Text style={styles.body}>
                  Estimated maintenance: {fatLossDetails.maintenanceCalories} cal/day using{" "}
                  {fatLossDetails.calculationMethod === "mifflin-st-jeor"
                    ? "Mifflin-St Jeor + activity multiplier"
                    : "weight / age / activity estimate"}
                  .
                </Text>
                <Text style={styles.body}>
                  Requested target: {fatLossDetails.requestedCalories} cal/day. Conservative reference target:{" "}
                  {fatLossDetails.recommendedCalories} cal/day.
                </Text>
                {fatLossDetails.warningMessages.map((warning) => (
                  <Text key={warning} style={styles.warningText}>
                    {warning}
                  </Text>
                ))}
              </View>
            ) : (
            <Text style={styles.helper}>
              Leave goal weight or timeframe blank if you want the general cutting target instead of a timed weight-loss
              target.
            </Text>
          )}
        </DefinedPanel>
      ) : null}

      <DefinedPanel>
        <Text style={styles.cardTitle}>Custom targets</Text>
        <Text style={styles.helper}>
          Auto target suggestion for {getGoalLabel(profile.goal)} at {profile.currentWeightLb} lb: {autoTargets.calories} cal /
          P {autoTargets.proteinGrams} / C {autoTargets.carbsGrams} / F {autoTargets.fatGrams}
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) => setTargetDraft((current) => ({ ...current, calories: value }))}
            placeholder="Calories"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={targetDraft.calories}
          />
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) => setTargetDraft((current) => ({ ...current, proteinGrams: value }))}
            placeholder="Protein"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={targetDraft.proteinGrams}
          />
        </View>
        <View style={styles.inputRow}>
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) => setTargetDraft((current) => ({ ...current, carbsGrams: value }))}
            placeholder="Carbs"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={targetDraft.carbsGrams}
          />
          <TextInput
            keyboardType="numeric"
            onChangeText={(value) => setTargetDraft((current) => ({ ...current, fatGrams: value }))}
            placeholder="Fat"
            placeholderTextColor={colors.muted}
            style={styles.miniInput}
            value={targetDraft.fatGrams}
          />
        </View>
        <Pressable onPress={handleSaveTargets} style={styles.addButton}>
          <Text style={styles.addButtonText}>Save nutrition targets</Text>
        </Pressable>
      </DefinedPanel>

      </> : null}

      {diaryTools === "saved" ? <>
      <DefinedPanel>
        <Text style={styles.cardTitle}>Saved foods</Text>
        <Text style={styles.body}>Adds go to {mealLabel(form.meal)} on {labelGuestDay(date)}.</Text>
        {savedFoods.map((food) => (
          <View key={food.id} style={styles.foodRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.foodName}>{food.name}</Text>
              <Text style={styles.foodMeta}>
                {food.defaultMeal} · {food.calories} cal · P {food.proteinGrams} / C {food.carbsGrams} / F {food.fatGrams}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Add saved food: ${food.name}`} disabled={manualFoodDraft || saving || loading} onPress={() => void writeQuickFood(() => quickAddSavedFood(food.id, destination), `Saved to ${mealLabel(form.meal)} on ${labelGuestDay(date)}.`)} style={styles.smallAction}>
              <Text style={styles.smallActionText}>Quick add</Text>
            </Pressable>
          </View>
        ))}
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Saved meals</Text>
        <Text style={styles.body}>Adds go to {mealLabel(form.meal)} on {labelGuestDay(date)}.</Text>
        <TextInput
          onChangeText={setMealName}
          placeholder="Name this meal to save it"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={mealName}
        />
        <Pressable disabled={!dayFoods.some((item) => item.meal === form.meal && !item.id.startsWith("meal-total:")) || loading} onPress={() => saveMealFromCurrentFoods(mealName, form.meal, date)} style={styles.smallAction}>
          <Text style={styles.smallActionText}>Save this {mealLabel(form.meal).toLowerCase()} as a meal</Text>
        </Pressable>
        {savedMeals.map((meal) => (
          <View key={meal.id} style={styles.savedMealCard}>
            <TextInput
              onChangeText={(value) => setMealEditDrafts((current) => ({ ...current, [meal.id]: value }))}
              placeholder={meal.name}
              placeholderTextColor={colors.muted}
              style={styles.fullInput}
              value={mealEditDrafts[meal.id] ?? meal.name}
            />
            <Text style={styles.foodMeta}>
              {meal.meal} · {meal.items.length} items
            </Text>
            <View style={styles.actionGroup}>
              <Pressable onPress={() => updateSavedMeal(meal.id, mealEditDrafts[meal.id] ?? meal.name)} style={styles.smallAction}>
                <Text style={styles.smallActionText}>Save name</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add saved meal: ${meal.name}`} disabled={manualFoodDraft || saving || loading || !meal.items.length} onPress={() => void writeQuickFood(() => quickAddSavedMeal(meal.id, destination), `Saved to ${mealLabel(form.meal)} on ${labelGuestDay(date)}.`)} style={styles.smallAction}>
                <Text style={styles.smallActionText}>Quick add</Text>
              </Pressable>
              <Pressable onPress={() => removeSavedMeal(meal.id)} style={styles.removeButton}>
                <Text style={styles.removeButtonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Recipe builder</Text>
        <Text style={styles.body}>Adds go to {mealLabel(form.meal)} on {labelGuestDay(date)}.</Text>
        <Text style={styles.body}>
          This builds the first built-in recipe system. Right now it uses up to four foods from the selected diary date as ingredients,
          then saves the recipe for quick add later.
        </Text>
        <TextInput
          onChangeText={setRecipeName}
          placeholder="Recipe name"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={recipeName}
        />
        <TextInput
          keyboardType="numeric"
          onChangeText={setRecipeServings}
          placeholder="Servings"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={recipeServings}
        />
        <Text style={styles.helper}>
          Recipe source items: {dayFoods.filter((item) => !item.id.startsWith("meal-total:")).slice(0, 4).map((item) => item.name).join(", ") || "Log foods first"}
        </Text>
        <Pressable onPress={handleSaveRecipe} style={styles.addButton}>
          <Text style={styles.addButtonText}>Save recipe from this date</Text>
        </Pressable>
        {recipes.map((recipe) => (
          <View key={recipe.id} style={styles.foodRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.foodName}>{recipe.name}</Text>
              <Text style={styles.foodMeta}>
                {recipe.items.length} ingredients · {recipe.servings} servings
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Add recipe serving: ${recipe.name}`} disabled={manualFoodDraft || saving || loading || !recipe.items.length} onPress={() => void writeQuickFood(() => quickAddRecipe(recipe.id, form.meal, date), `Saved to ${mealLabel(form.meal)} on ${labelGuestDay(date)}.`)} style={styles.smallAction}>
              <Text style={styles.smallActionText}>Add serving</Text>
            </Pressable>
          </View>
        ))}
      </DefinedPanel>

      </> : null}

      {diaryTools === "progress" ? <>
      <DefinedPanel>
        <Text style={styles.cardTitle}>Weight logging and trend</Text>
        <Text style={styles.body}>PulsePilot now owns the weight log directly and uses it for nutrition coaching.</Text>
        <TextInput
          keyboardType="numeric"
          onChangeText={setWeightDraft}
          placeholder="Current weight"
          placeholderTextColor={colors.muted}
          style={styles.fullInput}
          value={weightDraft}
        />
        <Pressable onPress={handleLogWeight} style={styles.addButton}>
          <Text style={styles.addButtonText}>Log weight</Text>
        </Pressable>
        <View style={styles.weightTrend}>
          {weightHistory.slice(0, 6).reverse().map((entry) => {
            const spread = Math.max(trendRange.max - trendRange.min, 1);
            const percent = ((entry.weightLb - trendRange.min) / spread) * 100;
            return (
              <View key={entry.id} style={styles.trendRow}>
                <Text style={styles.label}>{new Date(entry.loggedAt).toLocaleDateString()}</Text>
                <View style={styles.trendTrack}>
                  <View style={[styles.trendFill, { width: `${Math.max(percent, 6)}%` }]} />
                </View>
                <Text style={styles.value}>{entry.weightLb.toFixed(1)} lb</Text>
              </View>
            );
          })}
        </View>
      </DefinedPanel>

      </> : null}

      {diaryTools === "plan" ? <>
      <DefinedPanel>
        <Text style={styles.cardTitle}>Day-by-day meal plan</Text>
        {dailyMealPlan.map((day) => (
          <View key={day.dayLabel} style={styles.dayRow}>
            <Text style={styles.dayLabel}>
              {day.dayLabel} · {day.focus}
            </Text>
            {day.meals.map((meal) => (
              <Text key={`${day.dayLabel}-${meal}`} style={styles.body}>
                {meal}
              </Text>
            ))}
          </View>
        ))}
      </DefinedPanel>
      </> : null}
      </>}
      </FitSwipeDay>
      {copyAnchor?<CopyDiaryMeal anchor={copyAnchor} today={today} rows={foodLog.map(accountCopyRow)}
        busy={saving} error={foodNotice} onReview={()=>setFoodNotice("")} onClose={closeMealCopy} onConfirm={copyMeal}/>:null}
      {showFoodForm && logAnchor && draftDay ? <FoodPicker key={draftDay + ":" + logAnchor + ":" + lookupKey}
        busy={saving} disabled={loading} destination={`Logging to ${mealLabel(logAnchor)} on ${labelGuestDay(draftDay)}`}
        throughDay={draftDay}
        recent={foodLog.map(row=>({...toPickerFood(row),date:row.recordedOn,portion:row.portion}))}
        saved={savedFoods.map(toPickerFood)} savedMeals={savedMeals} error={foodNotice}
        onReviewMeal={()=>setFoodNotice("")}
        onSaveMeal={async reviewed=>{
          const session=pickerLive.current;
          if(!session||session.recordedOn!==draftDay||session.meal!==logAnchor||form.meal!==logAnchor)return false;
          const ok=await writeDiary(()=>logReviewedSavedMeal(reviewed,session,()=>pickerLive.current===session),
            `Saved to ${mealLabel(session.meal)} on ${labelGuestDay(session.recordedOn)}.`);
          if(ok&&pickerLive.current===session)clearFood();
          return ok;
        }}
        manual={renderFoodForm(true)} onManual={lockDraft}
        onClose={() => { clearFood(); setFoodNotice(""); }}
        onSave={(name,fields,portion) => handleAddFood({name,fields,portion})}/> : null}
    </ScreenContainer>
  );
}

function MacroBar({
  label,
  current,
  target,
  suffix
}: {
  label: string;
  current: number;
  target: number;
  suffix: string;
}) {
  const progress = Math.max(0, Math.min(current / Math.max(target, 1), 1));

  return (
    <View style={styles.macroBlock}>
      <View style={styles.macroHeader}>
        <Text style={styles.foodName}>{label}</Text>
        <Text style={styles.value}>
          {current} / {target}
          {suffix}
        </Text>
      </View>
      <View style={styles.barTrack}>
        {progress > 0 ? <View style={[styles.barFill, { width: `${progress * 100}%` }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.55 },
  reportLink: { borderColor: "#435477", borderWidth: 1, borderRadius: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, justifyContent: "center", backgroundColor: "#1B2A49" },
  reportLinkText: { color: "#EEF3FF", fontWeight: "800", fontSize: 14 },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800"
  },
  body: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20
  },
  helper: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700"
  },
  helperBlock: {
    gap: spacing.xs
  },
  warningText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "800"
  },
  goalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  goalButton: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  goalButtonActive: {
    backgroundColor: colors.accent
  },
  goalButtonText: {
    color: colors.text,
    fontWeight: "700"
  },
  goalButtonTextActive: {
    color: "#FFFFFF"
  },
  macroBlock: {
    gap: 8
  },
  macroHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  barTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    height: 12,
    overflow: "hidden"
  },
  barFill: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    height: "100%"
  },
  segmentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  segment: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  segmentActive: {
    backgroundColor: colors.accent
  },
  segmentText: {
    color: colors.text,
    fontWeight: "700"
  },
  segmentTextActive: {
    color: "#FFFFFF"
  },
  inputRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  summaryRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  miniInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    flexBasis: 96,
    // The web input’s intrinsic default width otherwise prevents either column from shrinking.
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  fullInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  unitRow: {
    flex: 1,
    flexBasis: 84,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs
  },
  unitButton: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    minWidth: 72,
    paddingHorizontal: 12,
    paddingVertical: 12
  },
  unitButtonActive: {
    backgroundColor: colors.accent
  },
  unitButtonText: {
    color: colors.text,
    fontWeight: "700",
    textAlign: "center"
  },
  unitButtonTextActive: {
    color: "#FFFFFF"
  },
  addButton: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 14
  },
  addButtonText: {
    color: "#FFFFFF",
    fontWeight: "800"
  },
  foodRow: {
    alignItems: "center",
    borderTopColor: workoutTableColors(colors).rule,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.sm
  },
  savedMealCard: {
    borderTopColor: workoutTableColors(colors).rule,
    borderTopWidth: 1,
    gap: spacing.sm,
    paddingTop: spacing.sm
  },
  foodName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800"
  },
  foodMeta: {
    color: colors.muted,
    fontSize: 13
  },
  actionGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    justifyContent: "flex-end"
  },
  smallAction: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  smallActionText: {
    color: colors.text,
    fontWeight: "800"
  },
  removeButton: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  removeButtonText: {
    color: colors.accent,
    fontWeight: "800"
  },
  weightTrend: {
    gap: spacing.sm
  },
  trendRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm
  },
  trendTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    flex: 1,
    height: 10,
    overflow: "hidden"
  },
  trendFill: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    height: "100%"
  },
  dayRow: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: 6,
    paddingTop: spacing.sm
  },
  dayLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800"
  },
  label: {
    color: colors.muted,
    fontSize: 14,
    minWidth: 88
  },
  value: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700"
  }
});
