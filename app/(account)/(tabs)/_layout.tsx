import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs, useRouter } from "expo-router";
import { useRef, useState, type ComponentProps } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useAuth } from "@/providers/AuthProvider";
import { darkGuestColors as ui, radius } from "@/theme/guest-theme";

type Icon = ComponentProps<typeof Ionicons>["name"];
const items = [
  { id: "today", title: "Today", path: "/today", icon: "sunny-outline", active: "sunny" },
  { id: "nutrition", title: "Diary", path: "/nutrition", icon: "book-outline", active: "book" },
  { id: "training", title: "Training", path: "/training", icon: "barbell-outline", active: "barbell" },
  { id: "insights", title: "Progress", path: "/insights", icon: "stats-chart-outline", active: "stats-chart" }
] as const;

function AccountTabBar({ selected }: { selected: string }) {
  const router = useRouter();
  const [quick, setQuick] = useState(false);
  const taps = useRef(0);
  const render = (item: typeof items[number]) => {
    const active = selected === item.id;
    return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.title}
      accessibilityState={{ selected: active }} onPress={() => { if (!active) router.replace(item.path); }}
      style={[styles.tab, active && styles.selected]}>
      <Ionicons name={active ? item.active : item.icon} size={21} color={active ? ui.accent : ui.muted} />
      <Text style={[styles.label, active && styles.labelSelected]}>{item.title}</Text>
    </Pressable>;
  };
  function add(kind: "food" | "exercise") {
    setQuick(false);
    const params = { quick: String(Date.now()) + "-" + String(++taps.current) };
    if (kind === "food") router.push({ pathname: "/nutrition", params });
    else router.push({ pathname: "/training", params });
  }
  const action = (title: string, icon: Icon, onPress: () => void) =>
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.action}>
      <Ionicons name={icon} size={21} color={ui.accentDark} /><Text style={styles.actionLabel}>{title}</Text>
    </Pressable>;
  return <View style={styles.tabsShell}>
    <View style={styles.tabs} accessibilityRole="tablist">
      {items.slice(0,2).map(render)}
      <Pressable accessibilityRole="button" accessibilityLabel="Quick add" accessibilityState={{ expanded: quick }}
        onPress={() => setQuick(true)} style={styles.tab}>
        <View style={styles.plus}><Ionicons name="add" size={25} color="white" /></View>
        <Text style={styles.label}>Add</Text>
      </Pressable>
      {items.slice(2).map(render)}
    </View>
    <Modal visible={quick} animationType="none" transparent onRequestClose={() => setQuick(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modal} accessibilityViewIsModal>
          <View style={styles.modalHeader}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Quick add</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close quick add" onPress={() => setQuick(false)} style={styles.hit}>
              <Ionicons name="close" size={24} color={ui.text}/>
            </Pressable>
          </View>
          <Text style={styles.hint}>Add to this account’s food or workout log.</Text>
          {action("Add food entry", "restaurant-outline", () => add("food"))}
          {action("Add workout exercise", "barbell-outline", () => add("exercise"))}
        </View>
      </View>
    </Modal>
  </View>;
}

export default function TabsLayout() {
  const { session } = useAuth();
  const router = useRouter();
  if (!session) return <Redirect href="/sign-in" />;
  return <View style={styles.shell}>
    <StatusBar style="light"/>
    <View style={styles.topShell}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <View style={styles.brandIcon}><Ionicons name="pulse" color="#fff" size={22}/></View>
          <Text style={styles.wordmark}>PulsePilot</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Account settings" onPress={() => router.push("/settings")} style={styles.hit}>
          <Ionicons name="person-circle-outline" color={ui.accent} size={26}/>
        </Pressable>
      </View>
    </View>
    <Tabs screenOptions={{headerShown:false,sceneStyle:{backgroundColor:ui.background}}}
      tabBar={({state}) => <AccountTabBar selected={state.routes[state.index].name}/>}>
      <Tabs.Screen name="today" options={{ title:"Today" }}/>
      <Tabs.Screen name="nutrition" options={{ title:"Diary" }}/>
      <Tabs.Screen name="training" options={{ title:"Training" }}/>
      <Tabs.Screen name="insights" options={{ title:"Progress" }}/>
      <Tabs.Screen name="check-ins" options={{ title:"Check-ins" }}/>
      <Tabs.Screen name="settings" options={{ title:"Account" }}/>
    </Tabs>
  </View>;
}

const styles = StyleSheet.create({
  shell:{flex:1,backgroundColor:ui.background},
  topShell:{backgroundColor:ui.card,borderBottomWidth:1,borderBottomColor:ui.border},
  top:{minHeight:60,paddingHorizontal:16,alignSelf:"center",width:"100%",maxWidth:788,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
  brand:{flexDirection:"row",alignItems:"center",gap:9},
  brandIcon:{width:34,height:34,borderRadius:11,alignItems:"center",justifyContent:"center",backgroundColor:ui.action},
  wordmark:{fontWeight:"900",fontSize:21,color:ui.text,letterSpacing:-0.7},
  hit:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},
  tabsShell:{backgroundColor:ui.card,borderTopWidth:1,borderTopColor:ui.border},
  tabs:{alignSelf:"center",width:"100%",maxWidth:788,paddingHorizontal:8,paddingVertical:5,flexDirection:"row",alignItems:"center",gap:2},
  tab:{flex:1,minWidth:0,minHeight:55,alignItems:"center",justifyContent:"center",borderRadius:radius.sm,gap:4},
  selected:{backgroundColor:ui.accentSoft},
  label:{color:ui.muted,fontWeight:"700",fontSize:11},
  labelSelected:{color:ui.accentDark,fontWeight:"900"},
  plus:{height:40,width:40,borderRadius:20,backgroundColor:ui.action,alignItems:"center",justifyContent:"center"},
  modalBackdrop:{flex:1,backgroundColor:"#0009",justifyContent:"flex-end",alignItems:"center"},
  modal:{width:"100%",maxWidth:788,padding:20,gap:10,backgroundColor:ui.card,borderTopLeftRadius:radius.lg,borderTopRightRadius:radius.lg},
  modalHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
  modalTitle:{fontSize:24,fontWeight:"900",color:ui.text},
  hint:{color:ui.muted},
  action:{minHeight:48,paddingHorizontal:14,backgroundColor:ui.accentSoft,borderRadius:radius.sm,flexDirection:"row",alignItems:"center",gap:8},
  actionLabel:{color:ui.text,fontWeight:"800"}
});
