import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, Text } from "react-native";

import { ImportedWeightHistory } from "@/components/WeightHistoryImport";
import { useAuth } from "@/providers/AuthProvider";
import { NutritionReport } from "@/components/NutritionReport";
import { accountReportRows } from "@/lib/nutrition-report";
import { darkGuestColors } from "@/theme/guest-theme";
import { DefinedPanel } from "@/components/DefinedPanel";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { StatRow } from "@/components/StatRow";
import { useAppState } from "@/providers/AppStateProvider";
import { colors } from "@/theme/theme";
import { getGoalLabel, getVitalAverages } from "@/lib/coaching";

export default function InsightsScreen() {
  const { session } = useAuth();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const { vitals, foodLog, loading, currentFeeling, preferences, fitNotesSummary, vitalHistory, vitalsStatus, profile } = useAppState();
  const reportRows = useMemo(() => loading ? undefined : accountReportRows(foodLog),[foodLog,loading]);
  const averages = getVitalAverages(vitalHistory);

  return (
    <ScreenContainer>
      <SectionHeader
        eyebrow="Progress"
        title="Your trends"
        description="See your logged progress and where each reading comes from."
      />

      {session ? <ImportedWeightHistory key={session.user.id} owner={session.user.id}/> : null}
      <NutritionReport key={day} initialDay={day} rows={reportRows} colors={darkGuestColors} />

      <DefinedPanel>
        <Text style={styles.cardTitle}>Vital averages</Text>
        {vitalsStatus === "live" && averages ? (
          <>
            <StatRow label="Daily avg resting heart rate" value={`${averages.daily.restingHeartRate} bpm`} />
            <StatRow label="Weekly avg resting heart rate" value={`${averages.weekly.restingHeartRate} bpm`} />
            <StatRow label="Weekly avg body battery" value={`${averages.weekly.bodyBattery}`} />
            <StatRow label="Weekly avg steps" value={averages.weekly.steps.toLocaleString()} />
            <StatRow label="Weekly avg sleep" value={`${averages.weekly.sleepHours} h`} />
          </>
        ) : (
          <Text style={styles.body}>No device history is available.</Text>
        )}
        <Text style={styles.helper}>
          Source status: {vitalsStatus === "live" ? "Saved Garmin snapshot" : "Live sync unavailable"}.
        </Text>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Recovery summary</Text>
        <Text style={styles.body}>
          Goal: {getGoalLabel(profile.goal)}. {vitalsStatus === "live" ? `Latest Garmin reading: ${vitals.sleepHours}h sleep, body battery ${vitals.bodyBattery}.` : "No current Garmin readings."}
        </Text>
        <Text style={styles.body}>Current weekly strength feeling: {currentFeeling ?? "not answered yet"}.</Text>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Decision model</Text>
        <Text style={styles.body}>1. Recovery metrics are shown only when device data is available.</Text>
        <Text style={styles.body}>2. Food intake, macro targets, saved meals, and weight logs entered directly in PulsePilot.</Text>
        <Text style={styles.body}>3. FitNotes workout history and the edits you make directly in PulsePilot.</Text>
        <Text style={styles.body}>4. Your weekly check-ins about getting stronger, staying the same, or getting weaker.</Text>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>PulsePilot hub rules</Text>
        {preferences.syncRules.map((rule) => (
          <Text key={rule.id} style={styles.body}>
            {rule.fieldLabel}: {rule.authority === "pulsepilot" ? "PulsePilot owns edits." : rule.authority === "provider" ? "Provider owns the source data." : rule.authority === "two-way" ? "PulsePilot and provider should stay in sync both ways." : "Import-first workflow."}
          </Text>
        ))}
      </DefinedPanel>

      {fitNotesSummary ? (
        <DefinedPanel>
          <Text style={styles.cardTitle}>Imported workout insight</Text>
          <Text style={styles.body}>
            Latest FitNotes import found {fitNotesSummary.totalSessions} sessions and shows the heaviest concentration in {fitNotesSummary.topCategories[0]?.category ?? "mixed categories"}.
          </Text>
          <Text style={styles.body}>
            PulsePilot can now use imported exercises plus your own edits in the Training tab as the basis for split analysis and future swaps.
          </Text>
        </DefinedPanel>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800"
  },
  body: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22
  },
  helper: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700"
  }
});
