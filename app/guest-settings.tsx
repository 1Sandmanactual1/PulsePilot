import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable } from "react-native";
import { GuestFrame, GuestCard, GuestText } from "@/components/GuestFrame";
import { AccountHelp } from "@/components/AccountHelp";
import { GuestAppearance, useGuestAppearance } from "@/components/GuestAppearance";
import { HealthHistoryImport } from "@/components/HealthHistoryImport";

export default function GuestSettings() {
  return <GuestAppearance><GuestSettingsBody /></GuestAppearance>;
}

function GuestSettingsBody() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{section?: string}>();
  const { colors } = useGuestAppearance();
  if (section === "help") return <GuestFrame tab="training" title="PulsePilot help" subtitle="Guest">
    <GuestCard><AccountHelp colors={colors}/></GuestCard>
  </GuestFrame>;
  return <GuestFrame tab="training" title="Settings" subtitle="Guest · this browser only">
    <GuestCard><GuestText>Live device sync is unavailable. You can import supported files below without connecting a device or app.</GuestText></GuestCard>
    <GuestCard><HealthHistoryImport /></GuestCard>
    <Pressable accessibilityRole="button" style={{ padding: 12 }} onPress={() => router.replace("/guest")}>
      <GuestText>View logged workouts in Training</GuestText>
    </Pressable>
  </GuestFrame>;
}
