import { useRouter } from "expo-router";
import { StyleSheet, View, type DimensionValue } from "react-native";

import { GuestAction, GuestCard, GuestFrame, GuestText as Text } from "@/components/GuestFrame";
import { guestNumber, useGuestOverview, weekOverview } from "@/lib/guest-overview";
import { labelGuestDay } from "@/lib/guest-workout";
import { radius, type GuestColors } from "@/theme/guest-theme";
import { GuestAppearance, useGuestAppearance } from "@/components/GuestAppearance";

export default function GuestProgressRoute() {
  return <GuestAppearance><GuestProgress /></GuestAppearance>;
}

function GuestProgress() {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const router = useRouter();
  const { date, food, workouts } = useGuestOverview();
  const days = weekOverview(date, food, workouts);
  const workoutsLogged = days.filter((day) => (day.completed ?? 0) > 0);
  const diaryDays = days.filter((day) => day.calories !== null);
  const totalSets = workoutsLogged.reduce((sum, day) => sum + (day.completed ?? 0), 0);
  const max = Math.max(1, ...workoutsLogged.map((day) => day.completed ?? 0));
  return <GuestFrame tab="progress" title="Progress" subtitle={`Last 7 days · ending ${labelGuestDay(date)}`}>
    <GuestCard>
      <Text accessibilityRole="header" style={styles.heading}>Training activity</Text>
      {workouts === null ? <Text style={styles.muted}>Your saved workouts couldn’t be read.</Text> : workouts === undefined ? <Text style={styles.muted}>Loading workouts…</Text> : <>
        <View style={styles.metrics}>
          <View style={styles.metric}><Text style={styles.value}>{workoutsLogged.length}</Text><Text style={styles.muted}>Days trained</Text></View>
          <View style={styles.metric}><Text style={styles.value}>{totalSets}</Text><Text style={styles.muted}>Completed sets</Text></View>
        </View>
        {workoutsLogged.length ? <>
          <Text style={styles.muted}>Completed sets by day</Text>
          {workoutsLogged.map((item) => <View key={item.date} style={styles.record}>
            <Text>{labelGuestDay(item.date)} · {item.completed} {item.completed === 1 ? "set" : "sets"}</Text>
            <View style={styles.track}><View style={[styles.bar, { width: `${100 * (item.completed ?? 0) / max}%` as DimensionValue }]} /></View>
          </View>)}
        </> : <Text style={styles.muted}>Complete a logged set in Training to see your activity here.</Text>}
      </>}
      <View style={styles.quick}><GuestAction label="Open Training" icon="barbell-outline" secondary onPress={() => router.replace("/guest")} /></View>
    </GuestCard>
    <GuestCard>
      <Text accessibilityRole="header" style={styles.heading}>Food logging</Text>
      {food === null ? <Text style={styles.muted}>Your saved food diary couldn’t be read.</Text> : food === undefined ? <Text style={styles.muted}>Loading diary…</Text> : diaryDays.length ? <>
        <Text style={styles.muted}>Only days with entries are shown. A logged day may be partial.</Text>
        {diaryDays.map((day) => <View key={day.date} style={styles.record}>
          <Text>{labelGuestDay(day.date)} · {guestNumber.format(day.calories ?? 0)} kcal logged</Text>
        </View>)}
      </> : <Text style={styles.muted}>No food entries in this period. Log what you eat in Diary to start a history.</Text>}
      <View style={styles.quick}><GuestAction label="Open Diary" icon="book-outline" secondary onPress={() => router.replace("/food-log")} /></View>
    </GuestCard>
  </GuestFrame>;
}

const makeStyles = (colors: GuestColors) => StyleSheet.create({
  heading: { color: colors.text, fontSize: 18, fontWeight: "900" },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  metrics: { flexDirection: "row", gap: 8 },
  metric: { backgroundColor: colors.accentSoft, padding: 10, flex: 1, borderRadius: radius.sm },
  value: { fontSize: 26, color: colors.accentDark, fontWeight: "900" },
  record: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 8, gap: 6 },
  track: { backgroundColor: colors.surfaceMuted, height: 8, borderRadius: radius.pill },
  bar: { backgroundColor: colors.action, height: 8, borderRadius: radius.pill },
  quick: { flexDirection: "row" }
});
