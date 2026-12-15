import { StyleSheet, Text, View } from "react-native";
import type { GuestColors } from "@/theme/guest-theme";

export function AccountHelp({ colors }: { colors: GuestColors }) {
  return <View style={s.layout}>
    {[
      ["Where do I import my history?", "Open the account menu and choose Import history. Review the file’s dates and what it contains before you confirm."],
      ["Why are my workouts missing on another device?", "Workout backups and other imported history are stored in the browser where you imported them. Signing into the same account does not sync this history."],
      ["Where do I find past workouts?", "In Training, open Calendar to review a day. Use Copy Previous Workout if you want to reuse a past workout as a plan."],
      ["Where is the coach?", "Coach is in the center of the bottom bar. Sign in to use the AI coach with your account."]
    ].map(([title, description]) => <View key={title} style={s.entry}>
      <Text accessibilityRole="header" style={[s.question, { color: colors.text }]}>{title}</Text>
      <Text style={[s.answer, { color: colors.muted }]}>{description}</Text>
    </View>)}
  </View>;
}

const s = StyleSheet.create({
  layout: { gap: 16 },
  entry: { gap: 5 },
  question: { fontSize: 16, fontWeight: "800" },
  answer: { fontSize: 15, lineHeight: 21 }
});
