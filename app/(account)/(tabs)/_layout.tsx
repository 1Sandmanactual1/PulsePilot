import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { AccountMenu } from "@/components/AccountMenu";
import { OwnerCoachLauncher } from "@/components/OwnerCoachLauncher";
import { useAuth } from "@/providers/AuthProvider";
import { darkGuestColors as ui, radius } from "@/theme/guest-theme";

const items = [
  { id: "today", title: "Today", path: "/today", icon: "sunny-outline", active: "sunny" },
  { id: "nutrition", title: "Diary", path: "/nutrition", icon: "book-outline", active: "book" },
  { id: "training", title: "Training", path: "/training", icon: "barbell-outline", active: "barbell" },
  { id: "insights", title: "Progress", path: "/insights", icon: "stats-chart-outline", active: "stats-chart" }
] as const;

function AccountTabBar({ selected }: { selected: string }) {
  const router = useRouter();
  const render = (item: typeof items[number]) => {
    const active = selected === item.id;
    return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.title}
      accessibilityState={{ selected: active }} aria-selected={active} onPress={() => { if (!active) router.replace(item.path); }}
      style={[styles.tab, active && styles.selected]}>
      <Ionicons name={active ? item.active : item.icon} size={21} color={active ? ui.accent : ui.muted} />
      <Text style={[styles.label, active && styles.labelSelected]}>{item.title}</Text>
    </Pressable>;
  };
  return <View style={styles.tabsShell}>
    <View style={styles.tabs} accessibilityRole="tablist">
      {items.slice(0,2).map(render)}
      <OwnerCoachLauncher />
      {items.slice(2).map(render)}
    </View>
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
        <AccountMenu colors={ui} links={[
          {label:"Profile", icon:"person-outline", onPress:()=>router.push({pathname:"/settings",params:{section:"profile"}})},
          {label:"Account", icon:"shield-checkmark-outline", onPress:()=>router.push({pathname:"/settings",params:{section:"account"}})},
          {label:"Settings", icon:"settings-outline", onPress:()=>router.push({pathname:"/settings",params:{section:"all"}})},
          {label:"Import history", icon:"download-outline", onPress:()=>router.push({pathname:"/settings",params:{section:"import"}})},
          {label:"Help", icon:"help-circle-outline", onPress:()=>router.push({pathname:"/settings",params:{section:"help"}})},
        ]}/>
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
  tabsShell:{backgroundColor:ui.card,borderTopWidth:1,borderTopColor:ui.border},
  tabs:{alignSelf:"center",width:"100%",maxWidth:788,paddingHorizontal:8,paddingVertical:5,flexDirection:"row",alignItems:"center",gap:2},
  tab:{flex:1,minWidth:0,minHeight:55,alignItems:"center",justifyContent:"center",borderRadius:radius.sm,gap:4},
  selected:{backgroundColor:ui.accentSoft},
  label:{color:ui.muted,fontWeight:"700",fontSize:11},
  labelSelected:{color:ui.accentDark,fontWeight:"900"},

});
