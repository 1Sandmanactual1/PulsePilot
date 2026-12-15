import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import type { GuestColors } from "@/theme/guest-theme";

export type AccountMenuLink = { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void };

export function AccountMenu({ colors, disabled, links, onOpen, loading }: {
  colors: GuestColors; disabled?: boolean; links: AccountMenuLink[]; onOpen?: () => void; loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Account menu"
      accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => { setOpen(true); onOpen?.(); }} style={[s.avatar, disabled && s.disabled]}>
      <Ionicons name="person-circle-outline" size={26} color={colors.accent} />
    </Pressable>
    <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={s.frame}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss account menu" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <View style={s.align} pointerEvents="box-none">
          <View accessibilityViewIsModal style={[s.menu, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={s.menuHeader}>
              <Text accessibilityRole="header" style={[s.title, { color: colors.text }]}>Account menu</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close account menu" style={s.avatar} onPress={() => setOpen(false)}>
                <Ionicons name="close" size={21} color={colors.muted} />
              </Pressable>
            </View>
            {loading ? <ActivityIndicator accessibilityLabel="Checking account" color={colors.accent} /> :
              links.map(link => <Pressable key={link.label} accessibilityRole="button" accessibilityLabel={link.label}
                style={[s.row, { borderColor: colors.border }]} onPress={() => { setOpen(false); link.onPress(); }}>
                <Ionicons name={link.icon} size={19} color={colors.accent} />
                <Text style={[s.label, { color: colors.text }]}>{link.label}</Text>
              </Pressable>)}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  </>;
}

const s = StyleSheet.create({
  avatar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.5 },
  frame: { flex: 1 },
  align: { alignSelf: "center", alignItems: "flex-end", maxWidth: 788, width: "100%", paddingHorizontal: 16, paddingTop: 56 },
  menu: { width: 230, maxWidth: "100%", borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingBottom: 6, elevation: 8 },
  menuHeader: { flexDirection: "row", alignItems: "center" },
  title: { flex: 1, fontSize: 16, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, gap: 10, minHeight: 44, paddingHorizontal: 6 },
  label: { flexShrink: 1, fontWeight: "700", fontSize: 15 }
});
