import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { DefinedPanel } from "@/components/DefinedPanel";
import { Pill } from "@/components/Pill";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { buildCoachConfirmationMessage, buildCoachReply } from "@/lib/coach";
import { StatRow } from "@/components/StatRow";
import { localDay } from "@/lib/guest-workout";
import { useAppState } from "@/providers/AppStateProvider";
import { getGoalLabel, getGoalSummary, getHydrationGuidance, getVitalAverages } from "@/lib/coaching";
import { CoachAction, CoachMessage, FitnessGoal } from "@/types/domain";
import { colors, radius, spacing } from "@/theme/theme";

const goalOptions: FitnessGoal[] = [
  "strength",
  "hypertrophy",
  "endurance",
  "fatloss",
  "flexibility",
  "general-health"
];

export default function TodayScreen() {
  const router = useRouter();
  const shortcutSequence = useRef(0);
  function openDashboardTab(path: "/training" | "/nutrition" | "/insights") {
    if (path === "/insights") { router.push(path); return; }
    const day = localDay();
    const visit = `${Date.now()}-${++shortcutSequence.current}`;
    if (path === "/training") router.push({ pathname: path, params: { date: day, visit } });
    else router.push({ pathname: path, params: { day, visit } });
  }
  const {
    profile,
    vitals,
    nutrition,
    preferences,
    setGoal,
    vitalHistory,
    vitalsStatus,
    weeklyPlan,
    dailyMealPlan,
    nutritionTargets,
    moveWorkout,
    addWorkoutExercise,
    removeWorkoutExercise,
    addMealPlanItem,
    removeMealPlanItem,
    coachMemory,
    updateCoachMemory
  } = useAppState();
  const [coachInput, setCoachInput] = useState("");
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([
    {
      id: "coach-welcome",
      role: "assistant",
      text: "Describe the plan change you want to preview. Nothing changes until you confirm.",
      createdAt: new Date().toISOString()
    }
  ]);
  const [pendingAction, setPendingAction] = useState<CoachAction | undefined>();
  const goalSummary = getGoalSummary(profile.goal);
  const waterOzToday = nutrition.waterLoggedOn === localDay() ? nutrition.waterOz : undefined;
  const hydrationGuidance = getHydrationGuidance(
    waterOzToday,
    preferences.hydration.targetOz,
    preferences.hydration.reminderTime
  );
  const averages = getVitalAverages(vitalHistory);
  const liveGarmin = vitalsStatus === "live";

  async function handleCoachSend() {
    if (!coachInput.trim()) {
      return;
    }

    const userMessage: CoachMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: coachInput.trim(),
      createdAt: new Date().toISOString()
    };
    const reply = buildCoachReply({
      message: coachInput,
      profile,
      nutritionTargets,
      weeklyPlan,
      dailyMealPlan
    });
    const assistantMessage: CoachMessage = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      text: reply.text,
      createdAt: new Date().toISOString(),
      pendingAction: reply.pendingAction
    };

    setCoachMessages((current) => [...current, userMessage, assistantMessage]);
    setPendingAction(reply.pendingAction);
    setCoachInput("");
    await updateCoachMemory({
      lastSuggestedAt: new Date().toISOString(),
      recentTopics: Array.from(new Set([...coachMemory.recentTopics, ...reply.topics])).slice(-8)
    });
  }

  async function handleCoachAction(action: CoachAction, accepted: boolean) {
    if (!accepted) {
      setPendingAction(undefined);
      setCoachMessages((current) => [
        ...current,
        {
          id: `assistant-decline-${Date.now()}`,
          role: "assistant",
          text: "No problem. I left everything unchanged.",
          createdAt: new Date().toISOString()
        }
      ]);
      await updateCoachMemory({
        declinedActionCount: coachMemory.declinedActionCount + 1
      });
      return;
    }

    if (action.type === "move-workout") {
      setPendingAction(undefined);
      const { sourceId, targetLabel, expected } = action.payload;
      const moved = await moveWorkout(sourceId, targetLabel, expected).catch(() => false);
      if (!moved) {
        setCoachMessages(current => [...current, {
          id: `assistant-move-failed-${Date.now()}`, role: "assistant",
          text: "That move was not saved. Your plan may have changed since the preview. Reopen the preview and try again.",
          createdAt: new Date().toISOString()
        }]);
        return;
      }
    }

    if (action.type === "add-workout-exercise") {
      await addWorkoutExercise(action.payload.dayId, action.payload.exerciseName, action.payload.category);
    }

    if (action.type === "remove-workout-exercise") {
      const day = weeklyPlan.find((entry) => entry.id === action.payload.dayId);
      const match = day?.exercises.find(
        (exercise) => exercise.exerciseName.toLowerCase() === action.payload.exerciseName.toLowerCase()
      );
      if (match) {
        await removeWorkoutExercise(action.payload.dayId, match.id);
      }
    }

    if (action.type === "change-goal") {
      await setGoal(action.payload.goal as FitnessGoal);
    }

    if (action.type === "add-meal-plan-item") {
      await addMealPlanItem(action.payload.dayLabel, action.payload.meal);
    }

    if (action.type === "remove-meal-plan-item") {
      await removeMealPlanItem(action.payload.dayLabel, action.payload.meal);
    }

    setPendingAction(undefined);
    setCoachMessages((current) => [
      ...current,
      {
        id: `assistant-confirm-${Date.now()}`,
        role: "assistant",
        text: buildCoachConfirmationMessage(action.label),
        createdAt: new Date().toISOString()
      }
    ]);
    await updateCoachMemory({
      acceptedActionCount: coachMemory.acceptedActionCount + 1
    });
  }

  return (
    <ScreenContainer>
      <SectionHeader
        eyebrow="Today"
        title="Your daily dashboard"
        description="Pick up your workout, food diary, or progress from here."
      />

      <DefinedPanel>
        <View style={styles.goalRow}>
          {([{label:"Open training",path:"/training"},{label:"Open food diary",path:"/nutrition"},{label:"View progress",path:"/insights"}] as const).map(item =>
            <Pressable key={item.path} accessibilityRole="button" onPress={() => openDashboardTab(item.path)} style={styles.goalButton}>
              <Text style={styles.goalButtonText}>{item.label}</Text>
            </Pressable>)}
        </View>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Device data</Text>
        <Text style={styles.body}>
          {liveGarmin
            ? "PulsePilot is showing your latest saved Garmin snapshot."
            : "No device readings are available. Live device sync is not available here."}
        </Text>
        <View style={styles.pillRow}>
          <Pill label={liveGarmin ? "Saved Garmin data" : "Live sync unavailable"} tone={liveGarmin ? "success" : "accent"} />
          <Pill label={`Goal: ${getGoalLabel(profile.goal)}`} />
        </View>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.scoreLabel}>Readiness</Text>
        <Text style={styles.scoreValue}>{liveGarmin ? vitals.bodyBattery : "--"}</Text>
        <View style={styles.pillRow}>
          {liveGarmin ? <Pill label={`${vitals.sleepHours}h sleep`} tone="success" /> : null}
          <Pill label={waterOzToday !== undefined ? `${waterOzToday} / ${preferences.hydration.targetOz} oz water` : "No water logged"} tone="accent" />
          {liveGarmin ? <Pill label={`${vitals.steps.toLocaleString()} steps`} /> : null}
        </View>
        {!liveGarmin ? <Text style={styles.helper}>No recovery score is shown without recorded device data.</Text> : null}
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Goal engine</Text>
        <Text style={styles.body}>{goalSummary.summary}</Text>
        <View style={styles.pillRow}>
          {goalSummary.bullets.map((bullet) => (
            <Pill key={bullet} label={bullet} />
          ))}
        </View>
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

      <DefinedPanel>
        <Text style={styles.cardTitle}>Latest recovery read</Text>
        <StatRow label="Heart rate" value={liveGarmin ? `${vitals.restingHeartRate} bpm` : "No device data"} />
        <StatRow label="Stress" value={liveGarmin ? vitals.stressLevel : "No device data"} />
        <StatRow label="Pulse ox" value={liveGarmin ? `${vitals.pulseOx}%` : "No device data"} />
        <StatRow label="Calories burned" value={liveGarmin ? `${vitals.caloriesBurned}` : "No device data"} />
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Daily + weekly averages</Text>
        {liveGarmin && averages ? (
          <>
            <StatRow label="Daily average heart rate" value={`${averages.daily.restingHeartRate} bpm`} />
            <StatRow label="Weekly average heart rate" value={`${averages.weekly.restingHeartRate} bpm`} />
            <StatRow label="Weekly average sleep" value={`${averages.weekly.sleepHours} h`} />
            <StatRow label="Weekly average steps" value={averages.weekly.steps.toLocaleString()} />
          </>
        ) : (
          <Text style={styles.body}>No device history is available. Live device sync is not available here.</Text>
        )}
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Hydration coach</Text>
        <Text style={styles.body}>{hydrationGuidance}</Text>
        <Text style={styles.smallText}>
          Prompt mode: {preferences.hydration.enabled ? preferences.hydration.mode : "off"}.
        </Text>
      </DefinedPanel>

      <DefinedPanel>
        <Text style={styles.cardTitle}>Plan editor</Text>
        <Text style={styles.body}>
          Preview a workout or meal-plan change before saving it. For separate coaching questions, tap Coach in the center of the bottom bar.
        </Text>
        <View style={styles.pillRow}>
          <Pill label={`Accepted changes: ${coachMemory.acceptedActionCount}`} />
          <Pill label={`Declined changes: ${coachMemory.declinedActionCount}`} />
        </View>
        <View style={styles.coachThread}>
          {coachMessages.slice(-6).map((message) => (
            <View
              key={message.id}
              style={[styles.chatBubble, message.role === "assistant" ? styles.assistantBubble : styles.userBubble]}
            >
              <Text style={[styles.chatText, message.role === "user" && styles.userChatText]}>{message.text}</Text>
            </View>
          ))}
        </View>
        {pendingAction ? (
          <View style={styles.actionRow}>
            <Pressable onPress={() => handleCoachAction(pendingAction, true)} style={styles.actionButton}>
              <Text style={styles.actionButtonText}>Make this change now</Text>
            </Pressable>
            <Pressable onPress={() => handleCoachAction(pendingAction, false)} style={styles.secondaryActionButton}>
              <Text style={styles.secondaryActionText}>Not now</Text>
            </Pressable>
          </View>
        ) : null}
        <TextInput
          onChangeText={setCoachInput}
          placeholder="Ask a question or request a change..."
          placeholderTextColor={colors.muted}
          style={styles.coachInput}
          value={coachInput}
        />
        <Pressable onPress={handleCoachSend} style={styles.coachSend}>
          <Text style={styles.coachSendText}>Preview plan change</Text>
        </Pressable>
      </DefinedPanel>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scoreLabel: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: "700"
  },
  scoreValue: {
    color: colors.text,
    fontSize: 56,
    fontWeight: "900"
  },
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
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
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
    fontSize: 13,
    fontWeight: "700"
  },
  goalButtonTextActive: {
    color: "#FFFFFF"
  },
  smallText: {
    color: colors.muted,
    fontSize: 13
  },
  helper: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700"
  },
  coachThread: {
    gap: spacing.sm
  },
  chatBubble: {
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  assistantBubble: {
    backgroundColor: colors.surfaceMuted
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.accent
  },
  chatText: {
    color: colors.text,
    lineHeight: 20
  },
  userChatText: {
    color: "#FFFFFF"
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  actionButton: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontWeight: "800"
  },
  secondaryActionButton: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  secondaryActionText: {
    color: colors.text,
    fontWeight: "800"
  },
  coachInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  coachSend: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 14
  },
  coachSendText: {
    color: "#FFFFFF",
    fontWeight: "800"
  }
});
