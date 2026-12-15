import { useRouter } from "expo-router";
import { Pressable } from "react-native";
import { GuestFrame, GuestCard, GuestText } from "@/components/GuestFrame";
import { GuestAppearance } from "@/components/GuestAppearance";
import { HealthHistoryImport } from "@/components/HealthHistoryImport";

export default function GuestSettings() {
  const router = useRouter();
  return <GuestAppearance><GuestFrame tab="training" title="Settings" subtitle="Guest · this browser only">
    <GuestCard><HealthHistoryImport /></GuestCard>
    <Pressable accessibilityRole="button" style={{ padding: 12 }} onPress={() => router.replace("/guest")}>
      <GuestText>View logged workouts in Training</GuestText>
    </Pressable>
  </GuestFrame></GuestAppearance>;
}
