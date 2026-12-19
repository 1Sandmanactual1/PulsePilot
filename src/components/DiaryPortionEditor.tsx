import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { GuestText as Text } from "./GuestFrame";
import { useGuestAppearance } from "./GuestAppearance";
import { portionTotals, type FoodPortion } from "../lib/branded-food-label";

export function DiaryPortionEditor({ name, portion, busy, onCancel, onSave }: {
  name: string; portion: FoodPortion; busy: boolean; onCancel: () => void; onSave: (amount: string) => void;
}) {
  const [amount, setAmount] = useState(String(portion.amount));
  const { colors } = useGuestAppearance();
  const total = portionTotals(portion.perPortion, amount);
  const action = { minHeight: 44, padding: 10, borderRadius: 8, borderColor: colors.border, borderWidth: 1 };
  return <View style={{ gap: 8, borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 10 }}>
    <Text accessibilityRole="header" style={{ fontWeight: "700" }}>Edit portion</Text>
    <Text>{name} · One portion: {portion.label}</Text>
    <TextInput accessibilityLabel="Edited number of portions" keyboardType="decimal-pad"
      editable={!busy} value={amount} onChangeText={setAmount} maxLength={8}
      style={{ ...action, color: colors.text, backgroundColor: colors.surfaceMuted }}/>
    <Text accessibilityLiveRegion="polite">{total
      ? `${total.calories} kcal · ${total.protein} g protein · ${total.carbohydrates} g carbs · ${total.fat} g fat`
      : "Enter a positive amount up to 100, with up to three decimal places."}</Text>
    <View style={{ gap: 8, flexDirection:"row", flexWrap:"wrap" }}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !total }} disabled={busy || !total}
        onPress={() => onSave(amount)} style={[action, { opacity: busy || !total ? 0.45 : 1 }]}>
        <Text>{busy ? "Saving…" : "Save portion"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={action}>
        <Text>Cancel portion edit</Text>
      </Pressable>
    </View>
  </View>;
}
