import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useRef, useState, type ComponentProps, type PropsWithChildren } from "react";
import { Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View, type TextProps, type ViewStyle } from "react-native";
import { StatusBar } from "expo-status-bar";

import { AccountMenu, type AccountMenuLink } from "@/components/AccountMenu";
import { getAccountClient } from "@/lib/supabase";
import { useGuestAppearance } from "@/components/GuestAppearance";
import { radius, type GuestColors } from "@/theme/guest-theme";

type Icon = ComponentProps<typeof Ionicons>["name"];
export type GuestTab = "today" | "diary" | "training" | "progress";

const tabs = [
  { id: "today", title: "Today", href: "/guest-today", icon: "sunny-outline", active: "sunny" },
  { id: "diary", title: "Diary", href: "/food-log", icon: "book-outline", active: "book" },
  { id: "training", title: "Training", href: "/guest", icon: "barbell-outline", active: "barbell" },
  { id: "progress", title: "Progress", href: "/progress", icon: "stats-chart-outline", active: "stats-chart" }
] as const;

export function GuestFrame({ tab, title, subtitle, locked, compactHeader, children }: PropsWithChildren<{
  tab: GuestTab; title: string; subtitle: string; locked?: boolean; compactHeader?:boolean; entryDate?: string;
}>) {
  const router = useRouter();
  const { colors, appearance, toggle } = useGuestAppearance();
  const styles = makeStyles(colors);
  const [openCoach, setOpenCoach] = useState(false);
  const [menuSignedIn, setMenuSignedIn] = useState(false);
  const [menuChecking, setMenuChecking] = useState(false);
  const menuRequest = useRef(0);
  async function checkMenuSession() {
    const request = ++menuRequest.current;
    setMenuChecking(true);
    try {
      const result = await getAccountClient()?.auth.getSession();
      if (request === menuRequest.current) setMenuSignedIn(Boolean(!result?.error && result?.data.session));
    } catch {
      if (request === menuRequest.current) setMenuSignedIn(false);
    } finally {
      if (request === menuRequest.current) setMenuChecking(false);
    }
  }

  const accountItems: AccountMenuLink[] = menuSignedIn ? [
    { label: "Profile", icon: "person-outline", onPress: () => router.push({pathname:"/settings", params:{section:"profile"}}) },
    { label: "Account", icon: "shield-checkmark-outline", onPress: () => router.push({pathname:"/settings", params:{section:"account"}}) },
    { label: "Settings", icon: "settings-outline", onPress: () => router.push({pathname:"/settings",params:{section:"all"}}) },
    { label: "Import history", icon: "download-outline", onPress: () => router.push({pathname:"/settings", params:{section:"import"}}) },
    { label: "Help", icon: "help-circle-outline", onPress: () => router.push({pathname:"/settings", params:{section:"help"}}) }
  ] : [
    { label: "Sign in", icon: "person-outline", onPress: () => router.push("/sign-in") },
    { label: "Settings", icon: "settings-outline", onPress: () => router.push({pathname:"/guest-settings",params:{section:"all"}}) },
    { label: "Import history", icon: "download-outline", onPress: () => router.push({pathname:"/guest-settings",params:{section:"all"}}) },
    { label: "Help", icon: "help-circle-outline", onPress: () => router.push({pathname:"/guest-settings", params:{section:"help"}}) }
  ];


  function renderTab(item: typeof tabs[number]) {
    const selected = tab === item.id;
    return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.title}
      accessibilityState={{ selected, disabled: locked && !selected }} aria-selected={selected} aria-disabled={Boolean(locked && !selected)}
      disabled={locked && !selected} onPress={() => { if (!selected) router.replace(item.href); }}
      style={[styles.tab, selected && styles.selectedTab, locked && !selected && styles.disabled]}>
      <Ionicons name={selected ? item.active : item.icon} color={selected ? colors.accent : colors.muted} size={21} />
      <Text style={[styles.tabText, selected && styles.activeTabText]}>{item.title}</Text>
    </Pressable>;
  }

  return <SafeAreaView style={styles.safe}>
    <StatusBar style={appearance === "dark" ? "light" : "dark"} />
    <View style={styles.topBar}>
      <View style={styles.topInner}>
        <View style={styles.brand}>
          <View style={styles.brandIcon}><Ionicons name="pulse" size={22} color="#fff" /></View>
          <Text style={styles.wordmark}>PulsePilot</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={appearance === "dark" ? "Use light theme" : "Use dark theme"}
            onPress={toggle} style={styles.account}>
            <Ionicons name={appearance === "dark" ? "sunny-outline" : "moon-outline"} size={22} color={colors.accent} />
          </Pressable>
          <AccountMenu colors={colors} disabled={locked} links={accountItems} loading={menuChecking} onOpen={()=>void checkMenuSession()} />
        </View>
      </View>
    </View>

    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        {!compactHeader?<View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>:null}
        {children}
      </View>
    </ScrollView>

    <View style={styles.tabBar}>
      <View accessibilityRole="tablist" style={styles.tabInner}>
        {tabs.slice(0, 2).map(renderTab)}
        <Pressable accessibilityRole="button" accessibilityLabel="Coach" accessibilityState={{ disabled: locked, expanded: openCoach }}
          aria-disabled={Boolean(locked)} disabled={locked} onPress={() => setOpenCoach(true)} style={[styles.quickTab, locked && styles.disabled]}>
          <View style={styles.quickIcon}><Ionicons name="chatbubble-ellipses" size={23} color="white" /></View>
          <Text style={styles.tabText}>Coach</Text>
        </Pressable>
        {tabs.slice(2).map(renderTab)}
      </View>
    </View>

    <Modal visible={openCoach} animationType="none" transparent onRequestClose={() => setOpenCoach(false)}>
      <View style={styles.modalBackdrop}>
        <View accessibilityViewIsModal style={styles.modalCard}>
          <View style={styles.topActions}>
            <Text accessibilityRole="header" style={[styles.modalTitle, styles.grow]}>Coach</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close Coach" style={styles.account} onPress={() => setOpenCoach(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>Sign in to use the AI coach with your PulsePilot account. You can keep logging food and workouts as a guest.</Text>
          <GuestAction label="Sign in to use Coach" icon="person-circle-outline" onPress={() => { setOpenCoach(false); router.push("/sign-in"); }} />
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

export function GuestText({ style, ...props }: TextProps) {
  const { colors } = useGuestAppearance();
  return <Text {...props} style={[{ color: colors.text }, style]} />;
}

export function GuestCard({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const { colors } = useGuestAppearance();
  return <View style={[makeStyles(colors).card, style]}>{children}</View>;
}

export function GuestAction({ label, icon, onPress, secondary = false }: { label: string; icon: Icon; onPress: () => void; secondary?: boolean }) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, secondary && styles.secondary]}>
    <Ionicons name={icon} size={21} color={secondary ? colors.accentDark : "#fff"} />
    <Text style={[styles.actionText, secondary && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}

const makeStyles = (colors: GuestColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: { backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border },
  topInner: { width: "100%", maxWidth: 788, alignSelf: "center", paddingHorizontal: 16, minHeight: 60, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", gap: 9, alignItems: "center" },
  brandIcon: { width: 34, height: 34, justifyContent: "center", alignItems: "center", borderRadius: 11, backgroundColor: colors.action },
  wordmark: { color: colors.text, fontWeight: "900", fontSize: 21, letterSpacing: -0.7 },
  account: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  topActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  scroll: { flex: 1 },
  scrollContent: { width: "100%" },
  content: { maxWidth: 788, width: "100%", padding: 16, paddingBottom: 30, alignSelf: "center", gap: 14 },
  heading: { gap: 2 },
  title: { color: colors.text, fontSize: 32, fontWeight: "900", letterSpacing: -1.1 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 16, gap: 10 },
  tabBar: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  tabInner: { maxWidth: 788, width: "100%", alignSelf: "center", paddingHorizontal: 8, paddingVertical: 5, gap: 2, flexDirection: "row", alignItems: "center" },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 55, gap: 4, borderRadius: radius.sm },
  quickTab: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 57, gap: 2 },
  quickIcon: { width: 41, height: 41, borderRadius: 20.5, alignItems: "center", justifyContent: "center", backgroundColor: colors.action },
  selectedTab: { backgroundColor: colors.accentSoft },
  tabText: { color: colors.muted, fontWeight: "700", fontSize: 11 },
  activeTabText: { color: colors.accentDark, fontWeight: "900" },
  disabled: { opacity: 0.55 },
  action: { backgroundColor: colors.action, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, flexDirection: "row", alignItems: "center", gap: 8, flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  actionText: { color: "white", fontSize: 14, fontWeight: "800", flexShrink: 1 },
  secondary: { backgroundColor: colors.accentSoft },
  secondaryText: { color: colors.accentDark },
  modalBackdrop: { flex: 1, backgroundColor: "#0009", justifyContent: "flex-end", alignItems: "center" },
  modalCard: { backgroundColor: colors.card, padding: 20, gap: 10, width: "100%", maxWidth: 788, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  modalTitle: { color: colors.text, fontSize: 24, fontWeight: "900" },
  grow: { flex: 1 }
});
