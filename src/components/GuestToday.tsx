import { FitSwipeDay } from "@/components/FitTrainingShell";
import { validWorkoutDate } from "@/lib/account-training-days";
import { useTodayWeight } from "@/lib/today-weight";
import { useDayWater, waterQuickAddOz } from "@/lib/day-water";
import { GuestDefinedPanel } from "@/components/DefinedPanel";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View, type DimensionValue } from "react-native";

import { GuestAction, GuestFrame, GuestText as Text } from "@/components/GuestFrame";
import { useGuestAppearance } from "@/components/GuestAppearance";
import { foodForDay } from "@/lib/guest-food";
import { guestNumber, useGuestOverview } from "@/lib/guest-overview";
import { labelGuestDay, localDay, stepGuestDay } from "@/lib/guest-workout";
import { radius, workoutTableColors, type GuestColors } from "@/theme/guest-theme";

function weekday(day: string) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}
function offset(day: string, amount: number) {
  let result = day;
  for (let index = 0; index < Math.abs(amount); index++) result = stepGuestDay(result, amount < 0 ? -1 : 1);
  return result;
}
const weekStart = (day: string) => offset(day, -((weekday(day) + 6) % 7));
const weekdayText = (day: string) => new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const monthText = (day: string) => new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

export function GuestToday() {
  const router = useRouter();
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const { date: today, food, workouts } = useGuestOverview();
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [week, setWeek] = useState<string | null>(null);
  const date = chosenDay ?? today;
  const future = date > today;
  const bodyWeight = useTodayWeight({ kind: "guest" }, date, today);
  const waterLog = useDayWater({kind:"guest"}, date, !future && date === today);
  function selectDay(day: string) {
    if (!validWorkoutDate(day) || waterLog.saving) return;
    setChosenDay(day === localDay() ? null : day);
    setWeek(null);
  }
  const showingWeek = week ?? weekStart(date);
  const dates = Array.from({ length: 7 }, (_, index) => offset(showingWeek, index));
  const servingLog = !future && food ? foodForDay(food.entries, date) : null;
  const target = food?.targets.calories ?? null;
  const completed = !future ? workouts?.filter((row) => row.date === date && row.completed !== false) : undefined;
  const logged = servingLog && servingLog.rows.length > 0;
  const periodLabel = date === today ? "today" : "on this date";
  const foodLabel = food === undefined ? "Loading diary…" : food === null ? "Food diary unavailable" : logged ? `Calories logged ${periodLabel}` : `No food logged ${periodLabel}`;
  const loggedAmount = servingLog?.total.calories ?? 0;
  const remaining = date !== today || !logged || target === null ? null : target - loggedAmount;
  const rate = target && target > 0 ? Math.min(100, 100 * loggedAmount / target) : 0;
  return <GuestFrame tab="today" title="Today" subtitle={labelGuestDay(date)} entryDate={future ? today : date}>
    <FitSwipeDay testID="guest-today-day-swipe" gap={14} enabled={!waterLog.saving}
      previous={() => selectDay(stepGuestDay(date, -1))} next={() => selectDay(stepGuestDay(date, 1))}>
    <GuestDefinedPanel style={styles.weekCard}>
      <View style={styles.weekHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => setWeek(offset(showingWeek, -7))} style={styles.weekArrow}>
          <Ionicons name="chevron-back" size={18} color={colors.accent} />
        </Pressable>
        <Text style={styles.weekTitle}>{monthText(offset(showingWeek, 3))}</Text>
        {chosenDay ? <Pressable accessibilityRole="button" accessibilityLabel="Return to today" style={styles.todayJump}
          onPress={() => { setChosenDay(null); setWeek(null); }}><Text style={styles.jumpText}>Today</Text></Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={showingWeek >= weekStart(today)}
          aria-disabled={showingWeek >= weekStart(today)} onPress={() => setWeek(offset(showingWeek, 7))}
          style={[styles.weekArrow, showingWeek >= weekStart(today) && styles.unavailable]}>
          <Ionicons name="chevron-forward" size={18} color={colors.accent} />
        </Pressable>
      </View>
      <View style={styles.weekStrip}>
        {dates.map((day) => <Pressable key={day} accessibilityRole="button" accessibilityLabel={`View ${labelGuestDay(day)}`}
          accessibilityState={{ selected: day === date, disabled: !validWorkoutDate(day) || waterLog.saving }}
          aria-pressed={day === date} disabled={!validWorkoutDate(day) || waterLog.saving}
          onPress={() => selectDay(day)}
          style={[styles.weekDay, day === date && styles.weekSelected, !validWorkoutDate(day) && styles.unavailable]}>
          <Text style={[styles.weekName, day === date && styles.weekSelectedText]}>{weekdayText(day)}</Text>
          <Text style={[styles.weekNumeric, day === date && styles.weekSelectedText]}>{Number(day.slice(8))}</Text>
        </Pressable>)}
      </View>
    </GuestDefinedPanel>
    <GuestDefinedPanel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 }}>
        <Text accessibilityRole="header" style={styles.sectionLabel}>Body weight</Text>
        {bodyWeight.value ? <Text style={styles.macroValue}>{bodyWeight.value}</Text> : null}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.support}>{bodyWeight.detail}</Text>
    </GuestDefinedPanel>
    {future ? <GuestDefinedPanel><Text style={styles.support}>Future date. Food, water and completed workouts aren’t shown for future dates.</Text></GuestDefinedPanel> : <>
    <View style={styles.hero}>
      <View style={styles.heroBadge}><Ionicons name="nutrition-outline" color={colors.heroMuted} size={18} /><Text style={styles.heroEyebrow}>YOUR DAILY DIARY</Text></View>
      <Text style={styles.heroValue}>{logged ? guestNumber.format(loggedAmount) : "–"} <Text style={styles.heroUnit}>kcal</Text></Text>
      <Text style={styles.heroText}>{foodLabel}</Text>
      <Text style={styles.heroDetail}>{food === null ? "Targets unavailable" : food === undefined ? "Loading targets…" : target === null ? "No calorie target set" : `${date === today ? "Your target" : "Current target"} · ${guestNumber.format(target)} kcal`}</Text>
      {target !== null && remaining !== null ? <>
        {target > 0 ? <View style={styles.heroTrack}><View style={[styles.heroFill, { width: `${rate}%` as DimensionValue }]} /></View> : null}
        <Text style={styles.heroText}>{remaining < 0 ? `Above target · ${guestNumber.format(-remaining)} kcal` :
          `Remaining based on your log · ${guestNumber.format(remaining)} kcal`}</Text>
      </> : null}
    </View>
    <View style={styles.quick}>
      <GuestAction label="Log food" icon="add-circle-outline" onPress={() => router.push({ pathname: "/food-log", params: { entry: "food", day: chosenDay ?? localDay(), visit: String(Date.now()) } })} />
      <GuestAction label="Log exercise" icon="barbell-outline" secondary onPress={() => router.push({ pathname: "/guest", params: { start: "exercise", day: chosenDay ?? localDay(), visit: String(Date.now()) } })} />
    </View>
    <GuestDefinedPanel>
      <View style={styles.sectionTitle}>
        <View style={styles.smallIcon}><Ionicons name="restaurant-outline" size={22} color={colors.accentDark} /></View>
        <View><Text style={styles.sectionLabel}>{date === today ? "Food today" : "Food on this date"}</Text><Text style={styles.support}>Protein, carbs & fat</Text></View>
      </View>
      {logged ? <View style={styles.macros}>
        {[
          ["Protein", servingLog.total.protein],
          ["Carbs", servingLog.total.carbohydrates],
          ["Fat", servingLog.total.fat]
        ].map(([label, amount]) => <View key={label} style={styles.macro}>
          <Text style={styles.support}>{label}</Text><Text style={styles.macroValue}>{guestNumber.format(Number(amount))} g</Text>
        </View>)}
      </View> : <Text style={styles.support}>{food === null ? "Your saved diary couldn’t be read." : food === undefined ? "Loading…" : "Your entries will show here after you log food."}</Text>}
    </GuestDefinedPanel>
    <GuestDefinedPanel>
      <View style={styles.sectionTitle}>
        <View style={styles.smallIcon}><Ionicons name="barbell-outline" size={22} color={colors.accentDark} /></View>
        <View><Text style={styles.sectionLabel}>{date === today ? "Training today" : "Training on this date"}</Text>
        <Text style={styles.support}>{completed === undefined ? workouts === null ? "Workout log unavailable" : "Loading…" :
          `${completed.length} completed ${completed.length === 1 ? "set" : "sets"}`}</Text></View>
      </View>
    </GuestDefinedPanel>
    <GuestDefinedPanel>
      <Text accessibilityRole="header" style={styles.sectionLabel}>Water log</Text>
      <Text style={styles.support}>{waterLog.failed ? "Couldn’t read the water saved on this device." : waterLog.missing ? "Checking the water log." :
        waterLog.amount !== undefined ? waterLog.amount + " fl oz logged on this device." : "No water logged for this date."}</Text>
      {date === today ? <Pressable accessibilityRole="button" disabled={!waterLog.writable}
        style={[styles.waterButton, !waterLog.writable && styles.unavailable]} onPress={() => void waterLog.add()}>
        <Text style={styles.waterButtonLabel}>{waterLog.saving ? "Adding…" : "Quick add " + waterQuickAddOz + " fl oz"}</Text>
      </Pressable> : null}
      {waterLog.notice ? <Text accessibilityLiveRegion="polite" style={styles.support}>{waterLog.notice}</Text> : null}
    </GuestDefinedPanel>
    </>}
    <Text style={styles.footer}><Ionicons name="lock-closed-outline" size={13} />  Guest logs stay in this browser or app. They don’t sync.</Text>
    </FitSwipeDay>
  </GuestFrame>;
}

const makeStyles = (colors: GuestColors) => StyleSheet.create({
  weekCard: { padding: 8, gap: 5 },
  weekHeader: { flexDirection: "row", alignItems: "center", gap: 5 },
  weekTitle: { flex: 1, fontSize: 14, fontWeight: "900" },
  weekArrow: { width: 44, height: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  todayJump: { height: 44, paddingHorizontal: 7, justifyContent: "center" },
  jumpText: { color: colors.accent, fontWeight: "800", fontSize: 12 },
  weekStrip: { flexDirection: "row", gap: 3 },
  weekDay: { flex: 1, minHeight: 48, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", gap: 1 },
  weekSelected: { backgroundColor: colors.action },
  weekSelectedText: { color: "white" },
  weekName: { color: colors.muted, fontWeight: "700", fontSize: 10 },
  weekNumeric: { fontWeight: "900", fontSize: 16 },
  unavailable: { opacity: 0.55 },
  hero: { backgroundColor: colors.hero, padding: 18, borderRadius: radius.lg, gap: 4 },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 7 },
  heroEyebrow: { color: colors.heroMuted, fontSize: 11, fontWeight: "900", letterSpacing: 1.4 },
  heroValue: { color: "white", fontWeight: "900", fontSize: 42, letterSpacing: -1.6, marginTop: 3 },
  heroUnit: { color: colors.heroMuted, fontSize: 16, fontWeight: "800", letterSpacing: 0 },
  heroText: { color: "white", fontSize: 14, fontWeight: "800" },
  heroDetail: { color: colors.heroMuted, marginTop: 5, fontSize: 13 },
  heroTrack: { height: 6, borderRadius: radius.pill, backgroundColor: "#FFFFFF40", marginVertical: 5 },
  heroFill: { backgroundColor: "#A8C0FF", borderRadius: radius.pill, height: 6 },
  quick: { flexDirection: "row", gap: 8 },
  sectionTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  smallIcon: { backgroundColor: colors.accentSoft, padding: 9, borderRadius: radius.sm },
  sectionLabel: { color: colors.text, fontSize: 17, fontWeight: "900" },
  support: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  macros: { flexDirection: "row", flexWrap: "wrap", gap: 6, borderTopWidth: 1, borderTopColor: workoutTableColors(colors).rule, paddingTop: 6 },
  macro: { flex: 1, minWidth: 77, paddingVertical: 4, gap: 3 },
  macroValue: { color: colors.text, fontSize: 19, fontWeight: "900" },
  waterButton: {minHeight:44,justifyContent:"center",alignItems:"center",backgroundColor:colors.action,borderRadius:radius.sm,padding:8},
  waterButtonLabel:{color:"#fff",fontWeight:"800"},
  footer: { color: colors.muted, fontSize: 12, textAlign: "center" }
});
