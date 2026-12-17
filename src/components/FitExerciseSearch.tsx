import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { useGuestAppearance } from "@/components/GuestAppearance";

export function matchesExerciseName(names: readonly string[], query: string) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return names.some((name) => {
    const normalized = name.toLowerCase();
    return tokens.every((token) => normalized.includes(token));
  });
}

export function FitExerciseSearch({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const { colors } = useGuestAppearance();
  return <View style={[styles.frame, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <TextInput accessibilityLabel={label} placeholder={label} value={value} onChangeText={onChange}
      placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text }]} />
    {value.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Clear exercise search"
      onPress={() => onChange("")} style={styles.clear}>
      <Ionicons name="close" size={21} color={colors.text} />
    </Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  frame: { flexDirection: "row", alignItems: "center", minHeight: 44, borderWidth: 1, borderRadius: 6 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 12 },
  clear: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
});
