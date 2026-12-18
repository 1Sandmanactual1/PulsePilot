import { FitSwipeDay } from "@/components/FitTrainingShell";
import { validWorkoutDate } from "@/lib/account-training-days";
import { useTodayWeight } from "@/lib/today-weight";
import { useDayWater, waterQuickAddOz } from "@/lib/day-water";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { DefinedPanel } from "@/components/DefinedPanel";
import { Pill } from "@/components/Pill";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { StatRow } from "@/components/StatRow";
import { getGoalLabel } from "@/lib/coaching";
import { localDay, stepGuestDay } from "@/lib/guest-workout";
import { dashboardDayLabel, loadTodayDashboard, type TodaySnapshot } from "@/lib/today-dashboard";
import { useAuth } from "@/providers/AuthProvider";
import { useAppState } from "@/providers/AppStateProvider";
import { loadWeeklyMealSnapshot, previewWeeklyMeal, type WeeklyMealEdit, type WeeklyMealOperation, type WeeklyMealSnapshot } from "@/lib/weekly-meal-plan";
import { colors, radius, spacing } from "@/theme/theme";

const unavailable = "—";
const number = (n: number, digits = 0) => n.toLocaleString(undefined, { maximumFractionDigits: digits });
const format = (n: number | undefined, suffix = "", digits = 0) =>
  n === undefined ? unavailable : number(n, digits) + suffix;
const average = (measurement: { average: number; days: number } | undefined, suffix = "", digits = 0) =>
  measurement ? format(measurement.average, suffix, digits) + " · " + measurement.days + (measurement.days === 1 ? " day" : " days") : unavailable;

export default function TodayScreen() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const owner = loading ? undefined : session?.user.id;
  // A new account gets a fresh screen state, including the open plan chooser.
  return <TodayDashboard key={owner ?? "pending"} owner={owner} router={router} />;
}

function TodayDashboard({ owner, router }: { owner?: string; router: ReturnType<typeof useRouter> }) {
  const [today, setToday] = useState(localDay);
  const [chosenDay, setChosenDay] = useState<string>();
  const day = chosenDay ?? today;
  const future = day > today;
  const currentDay = day === today;
  const bodyWeight = useTodayWeight(owner ? { kind: "account", owner } : undefined, day, today);
  const localWater = useDayWater(owner ? {kind:"account",owner} : undefined, day, !!owner && currentDay);
  const [snapshot, setSnapshot] = useState<TodaySnapshot>();
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mealPane, setMealPane] = useState(false);
  const [mealSnapshot, setMealSnapshot] = useState<WeeklyMealSnapshot>();
  const [mealPreview, setMealPreview] = useState<WeeklyMealEdit>();
  const [mealInput, setMealInput] = useState("");
  const [mealMessage, setMealMessage] = useState("");
  const [mealLoading, setMealLoading] = useState(false);
  const [savingMeal, setSavingMeal] = useState(false);
  const [reload, setReload] = useState(0);
  const { saveWeeklyMealEdit, loading: planLoading } = useAppState();
  const mealRequest = useRef(0);
  const commitInFlight = useRef(false);
  const visitSequence = useRef(0);
  const navigation = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    navigation.current = false;
    setError(false);
    setSnapshot(undefined);
    setToday(localDay());
    if (owner) void loadTodayDashboard(owner, day).then(
      result => { if (active) setSnapshot(result); },
      () => { if (active) setError(true); }
    );
    const timer = setInterval(() => setToday(old => {
      const current = localDay();
      return old === current ? old : current;
    }), 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [owner, day, today, reload]));

  const view = snapshot?.owner === owner && snapshot?.day === day ? snapshot : undefined;
  const latest = future ? undefined : view?.latest;
  const pending = !view && !error;
  const deviceStatus = future ? "Future date" : pending ? "Loading readings…" : latest ? "Saved Garmin data" :
    error || view?.deviceUnavailable ? "Readings unavailable" : "Live sync unavailable";
  const water = future ? undefined : view?.water;
  const localAmount = future ? undefined : localWater.amount;
  const target = currentDay ? view?.waterTarget : undefined;
  const oneAmount = water !== undefined && localAmount !== undefined ? undefined : water ?? localAmount;
  const hydrationStatus = water === undefined && localAmount === undefined ? "No water logged" : target === undefined || oneAmount === undefined ? "Water logged" :
    oneAmount >= target ? "Target reached" : "In progress";
  const dayChangeEnabled = !editing && !localWater.saving;
  function selectDay(next: string) {
    if (!dayChangeEnabled || !validWorkoutDate(next)) return;
    const now = localDay();
    setToday(now);
    setChosenDay(next === now ? undefined : next);
  }

  function openExistingEditor(path: "/training" | "/nutrition") {
    if (!owner || navigation.current) return;
    navigation.current = true;
    closePlan();
    const current = localDay();
    const visit = Date.now() + "-" + ++visitSequence.current;
    if (path === "/training") router.push({ pathname: path, params: { date: current, visit } });
    else router.push({ pathname: path, params: { day: current, visit } });
  }

  function closePlan() {
    if (commitInFlight.current) return;
    mealRequest.current++;
    setEditing(false);
    setMealPane(false);
    setMealSnapshot(undefined);
    setMealPreview(undefined);
    setMealInput("");
    setMealMessage("");
    setMealLoading(false);
  }

  async function openMeals() {
    if (!owner || !currentDay || localDay() !== day) return;
    const request = ++mealRequest.current;
    setMealPane(true);
    setMealMessage("");
    setMealLoading(true);
    setMealSnapshot(undefined);
    setMealPreview(undefined);
    try {
      const captured = await loadWeeklyMealSnapshot(owner, day);
      if (mealRequest.current === request) setMealSnapshot(captured);
    } catch (reason) {
      if (mealRequest.current === request) setMealMessage(reason instanceof Error ? reason.message : "Couldn’t read the saved plan.");
    } finally {
      if (mealRequest.current === request) setMealLoading(false);
    }
  }

  function previewMealChange(operation: WeeklyMealOperation) {
    if (!mealSnapshot || mealSnapshot.owner !== owner || mealSnapshot.day !== day || commitInFlight.current) return;
    const edit = { snapshot: mealSnapshot, operation };
    try {
      previewWeeklyMeal(edit);
      setMealPreview(edit);
      setMealMessage("");
    } catch (reason) {
      setMealMessage(reason instanceof Error ? reason.message : "Couldn’t preview this change.");
    }
  }

  async function confirmMeal() {
    if (!mealPreview || planLoading || commitInFlight.current) return;
    commitInFlight.current = true;
    setSavingMeal(true);
    try {
      await saveWeeklyMealEdit(mealPreview);
      setMealPreview(undefined);
      setMealSnapshot(undefined);
      setMealInput("");
      setMealMessage("Weekly meal plan saved.");
      setReload(previous => previous + 1);
    } catch (reason) {
      setMealPreview(undefined);
      setMealSnapshot(undefined);
      setMealMessage(reason instanceof Error ? reason.message : "Couldn’t verify the save. Reopen the plan before trying again.");
    } finally {
      commitInFlight.current = false;
      setSavingMeal(false);
    }
  }

  return (
    <ScreenContainer>
      <FitSwipeDay testID="account-today-day-swipe" gap={spacing.md} enabled={dayChangeEnabled}
        previous={() => selectDay(stepGuestDay(day, -1))} next={() => selectDay(stepGuestDay(day, 1))}>
      <SectionHeader eyebrow="Today" title="Your daily dashboard" />
      <View style={styles.headingRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous dashboard day" onPress={() => selectDay(stepGuestDay(day, -1))}
          disabled={day <= "1900-01-01" || !dayChangeEnabled} style={styles.dateButton}><Text style={styles.secondaryText}>‹</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Return dashboard to today" onPress={() => selectDay(localDay())}
          accessibilityHint="Shows the current local date" disabled={currentDay || !dayChangeEnabled} style={styles.dateButton}>
          <Text accessibilityLiveRegion="polite" style={styles.secondaryText}>{dashboardDayLabel(day)}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next dashboard day" onPress={() => selectDay(stepGuestDay(day, 1))}
          disabled={day >= "2099-12-31" || !dayChangeEnabled} style={styles.dateButton}><Text style={styles.secondaryText}>›</Text></Pressable>
      </View>
      <DefinedPanel>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Body weight</Text>
          {bodyWeight.value ? <Text style={styles.cardTitle}>{bodyWeight.value}</Text> : null}
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.body}>{bodyWeight.detail}</Text>
      </DefinedPanel>
      <DefinedPanel>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Device data</Text>
          <Pill label={deviceStatus} tone="accent" />
        </View>
        <Text style={styles.body}>{future ? "No device readings for a future date." : pending ? "Checking for saved device readings." : latest ?
          (currentDay ? "Latest saved reading: " : "Latest reading on or before the selected date: ") + dashboardDayLabel(latest.date) + ". This is not a live reading." :
          error || view?.deviceUnavailable ? "Couldn’t load device readings." :
          "No device readings are available. Live device sync is not available here."}</Text>
        <Text accessibilityRole="header" style={styles.subheading}>Latest recovery read</Text>
        <StatRow label="Body Battery" value={format(latest?.battery)} />
        <StatRow label="Heart rate" value={format(latest?.heart, " bpm")} />
        <StatRow label="Stress" value={latest?.stress ?? unavailable} />
        <StatRow label="Pulse ox" value={format(latest?.oxygen, "%")} />
        <StatRow label="Calories burned" value={format(latest?.calories)} />
        {latest && (latest.sleep !== undefined || latest.steps !== undefined) ? <View style={styles.headingRow}>
          {latest.sleep !== undefined ? <Pill label={format(latest.sleep, " h sleep", 1)} /> : null}
          {latest.steps !== undefined ? <Pill label={format(latest.steps, " steps")} /> : null}
        </View> : null}
        {!pending && latest?.battery === undefined ?
          <Text style={styles.small}>No recovery score is shown without a recorded Body Battery reading.</Text> : null}
      </DefinedPanel>

      <DefinedPanel>
        <Text accessibilityRole="header" style={styles.cardTitle}>Daily + weekly averages</Text>
        {!future && (view?.daily || view?.weeklyHeart || view?.weeklySleep || view?.weeklySteps) ? <>
          <Text style={styles.small}>Weekly values cover 7 calendar days ending on the selected date, using only available readings.</Text>
          <StatRow label={currentDay ? "Today’s resting heart rate" : "Resting heart rate on this date"} value={format(view.daily?.heart, " bpm")} />
          <StatRow label="Weekly avg. resting heart rate" value={average(view.weeklyHeart, " bpm")} />
          <StatRow label="Weekly average sleep" value={average(view.weeklySleep, " h", 1)} />
          <StatRow label="Weekly average steps" value={average(view.weeklySteps)} />
        </> : <Text style={styles.body}>{future ? "Averages aren’t shown for future dates." : pending ? "Checking recent device history." :
          view?.deviceUnavailable || error ? "Couldn’t load device history." :
          "No device history is available for the last 7 days."}</Text>}
      </DefinedPanel>

      <DefinedPanel>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Hydration Readiness</Text>
          {!pending && !future ? <Pill label={error || view?.waterUnavailable ? "Saved log unavailable" : hydrationStatus}
            tone="accent" /> : null}
        </View>
        <Text style={styles.body}>{future ? "Water can only be quick-added on today’s date." :
          pending ? "Checking the saved water log for this date." :
          error || view?.waterUnavailable ? "Couldn’t load the saved water log for this date." :
          water === undefined ? "No synced water log for this date." : format(water, " fl oz", 1) + " in the saved water snapshot."}</Text>
        {!future ? <Text style={styles.body}>{localWater.failed ? "Couldn’t read water logged on this device." :
          localWater.missing ? "Checking water logged on this device." : localAmount === undefined ?
            "No water logged on this device for this date." : format(localAmount, " fl oz", 1) + " logged on this device."}</Text> : null}
        {!future && !pending && currentDay ? <Text style={styles.small}>{target !== undefined ? "Saved water target: " + format(target, " fl oz", 1) :
          error || view?.targetUnavailable ? "Couldn’t load your water target." : "No confirmed water target saved."}
          {" "}{localAmount !== undefined && water !== undefined ? "Sources are shown separately so water isn’t double-counted." :
            "This is a water log, not a measure of hydration."}</Text> : null}
        {currentDay ? <Pressable accessibilityRole="button" disabled={!localWater.writable}
          style={[styles.action, !localWater.writable && styles.disabled]} onPress={() => void localWater.add()}>
          <Text style={styles.actionText}>{localWater.saving ? "Adding…" : "Quick add " + waterQuickAddOz + " fl oz"}</Text>
        </Pressable> : null}
        {localWater.notice ? <Text accessibilityLiveRegion="polite" style={styles.small}>{localWater.notice}</Text> : null}
      </DefinedPanel>

      <DefinedPanel>
        <Text accessibilityRole="header" style={styles.cardTitle}>Current Plan</Text>
        <Text style={styles.small}>{currentDay ? "Today’s scheduled plan" : "Schedule for " + dashboardDayLabel(day)}</Text>
        {pending ? <Text style={styles.body}>Checking your saved plan.</Text> : error ?
          <Text style={styles.body}>Couldn’t load your saved plan.</Text> : <>
          <Text style={styles.body}>{view?.goal ? (currentDay ? "Goal: " : "Current goal: ") + getGoalLabel(view.goal) :
            view?.goalUnavailable ? "Couldn’t load your goal." : "No confirmed goal saved."}</Text>
          <Text style={styles.subheading}>{currentDay ? "Today’s workout" : "Workout scheduled for this date"}</Text>
          {view?.workout?.length ? view.workout.map(item => <View key={item.name} style={styles.exercisePlan}>
            <Text style={styles.body}>{item.name}</Text>
            {item.detail ? <Text style={styles.small}>{item.detail}</Text> : null}
          </View>) :
            <Text style={styles.body}>{!view?.workout ? "Couldn’t load today’s workout plan." :
              view.plannedRest ? (currentDay ? "Planned rest day." : "Rest day in the current weekly plan.") : (currentDay ? "No workout planned for today." : "No workout planned for this date.")}</Text>}
          <Text style={styles.subheading}>{currentDay ? "Today’s meals" : "Current weekly meals for this weekday"}</Text>
          {view?.meals?.length ? view.meals.map(meal => <Text key={meal} style={styles.body}>{meal}</Text>) :
            <Text style={styles.body}>{!view?.meals ? "Couldn’t load today’s meal plan." : (currentDay ? "No confirmed meals planned for today." : "No confirmed weekly meals for this weekday.")}</Text>}
        </>}
        <Pressable accessibilityRole="button" disabled={!owner || !currentDay} onPress={() => setEditing(true)}
          style={[styles.action, (!owner || !currentDay) && styles.disabled]}>
          <Text style={styles.actionText}>Change Current Plan</Text>
        </Pressable>
      </DefinedPanel>

      <Modal visible={editing} transparent animationType="none" onRequestClose={closePlan}>
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalPanel}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
              <Text accessibilityRole="header" style={styles.cardTitle}>{mealPane ? "Edit weekly meals" : "Change Current Plan"}</Text>
              {!mealPane ? <>
                <Text style={styles.body}>Choose where to make changes. Opening an editor won’t change your plan.</Text>
                <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => openExistingEditor("/training")}>
                  <Text style={styles.secondaryText}>Open today’s Training plan</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => openExistingEditor("/nutrition")}>
                  <Text style={styles.secondaryText}>Open Diary’s goals & nutrition targets</Text>
                </Pressable>
                <Text style={styles.small}>In Diary, choose “Goals & nutrition targets” under More diary tools.</Text>
                <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void openMeals()}>
                  <Text style={styles.secondaryText}>Edit weekly meals</Text>
                </Pressable>
              </> : <>
                <Text style={styles.body}>Changes apply every {mealSnapshot?.weekday ?? dashboardDayLabel(day).split(",")[0]}, not just today. Previously logged meals won’t change.</Text>
                {mealLoading ? <Text style={styles.small}>Checking your saved weekly plan.</Text> : null}
                {mealMessage ? <Text accessibilityLiveRegion="polite" style={styles.body}>{mealMessage}</Text> : null}
                {mealPreview ? <>
                  <Text accessibilityRole="header" style={styles.subheading}>Review weekly change</Text>
                  <Text style={styles.body}>{mealPreview.operation.kind === "add" ? "Add " : "Remove "}
                    {mealPreview.operation.text} {mealPreview.operation.kind === "add" ? "to" : "from"} every {mealPreview.snapshot.weekday}.</Text>
                  <Pressable accessibilityRole="button" disabled={savingMeal || planLoading} style={styles.action} onPress={() => void confirmMeal()}>
                    <Text style={styles.actionText}>{savingMeal ? "Saving…" : "Confirm weekly change"}</Text>
                  </Pressable>
                </> : mealSnapshot ? <>
                  {mealSnapshot.entries.map(entry => <View key={entry.index} style={styles.mealRow}>
                    <Text style={[styles.body, styles.mealName]}>{entry.text}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={"Preview removing " + entry.text} style={styles.secondary}
                      onPress={() => previewMealChange({ kind: "remove", ...entry })}>
                      <Text style={styles.secondaryText}>Remove</Text>
                    </Pressable>
                  </View>)}
                  <TextInput accessibilityLabel="Meal to add" placeholder="Meal to add" placeholderTextColor={colors.muted}
                    value={mealInput} maxLength={240} onChangeText={setMealInput} style={styles.mealInput} />
                  <Pressable accessibilityRole="button" disabled={!mealInput.trim()} style={[styles.secondary, !mealInput.trim() && styles.disabled]}
                    onPress={() => previewMealChange({ kind: "add", text: mealInput.trim() })}>
                    <Text style={styles.secondaryText}>Preview adding meal</Text>
                  </Pressable>
                </> : !mealLoading ?
                  <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void openMeals()}>
                    <Text style={styles.secondaryText}>Reopen saved weekday</Text>
                  </Pressable> : null}
              </>}
              <Pressable accessibilityRole="button" disabled={savingMeal} style={styles.secondary} onPress={closePlan}>
                <Text style={styles.secondaryText}>{mealMessage === "Weekly meal plan saved." ? "Done" : "Cancel"}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
      </FitSwipeDay>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  dateButton: {minHeight:44,minWidth:44,justifyContent:"center",alignItems:"center",paddingHorizontal:8},
  headingRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 },
  cardTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
  subheading: { fontSize: 14, fontWeight: "800", color: colors.text },
  body: { fontSize: 14, color: colors.muted, lineHeight: 21 },
  small: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  exercisePlan: { gap: 2 },
  action: { minHeight: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent, paddingHorizontal: spacing.md },
  actionText: { fontSize: 14, fontWeight: "800", color: "#fff" },
  disabled: { opacity: 0.45 },
  modalBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.62)", padding: spacing.md },
  modalPanel: { width: "100%", maxWidth: 420, maxHeight: "90%", backgroundColor: colors.card, borderRadius: 5, borderWidth: 1.5, borderColor: colors.border },
  modalContent: { padding: spacing.md, gap: 10 },
  mealRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  mealName: { flex: 1 },
  mealInput: { minHeight: 44, borderColor: colors.border, borderWidth: 1, borderRadius: radius.sm, padding: 8, color: colors.text },
  secondary: { minHeight: 44, borderColor: colors.border, borderWidth: 1, borderRadius: radius.sm, justifyContent: "center", padding: 8 },
  secondaryText: { color: colors.text, fontWeight: "700" }
});
