import {GuestTcx} from "@/components/GuestTcx";
import {useRouter} from "expo-router";
import {Platform,Pressable,View} from "react-native";
import {GuestFrame,GuestCard,GuestText} from "@/components/GuestFrame";
import {GuestAppearance} from "@/components/GuestAppearance";
import {NativeFitNotes} from "@/components/NativeFitNotes";
import {guestNativeStore} from "@/lib/fitnotes-native-browser";
export default function GuestSettings(){
 const router=useRouter();
 return <GuestAppearance><GuestFrame tab="training" title="Settings" subtitle="Guest · this browser only">
 <GuestCard>
  <GuestText accessibilityRole="header">Import workout history</GuestText>
  <GuestText>Use an Android FitNotes backup or a FitNotes strength CSV. Guest histories never move into a signed-in account.</GuestText>
  {Platform.OS==="web"?<NativeFitNotes accountId="guest" mode="import" store={guestNativeStore}/>:<GuestText>Open PulsePilot in a web browser to import a backup.</GuestText>}
  <GuestTcx mode="import"/>
  <View style={{gap:8}}>
   <Pressable accessibilityRole="button" style={{padding:12}} onPress={()=>router.push({pathname:"/guest",params:{start:"import"}})}><GuestText>Import a FitNotes strength CSV</GuestText></Pressable>
   <Pressable accessibilityRole="button" style={{padding:12}} onPress={()=>router.push({pathname:"/guest",params:{start:"map"}})}><GuestText>Map another strength CSV</GuestText></Pressable>
   <Pressable accessibilityRole="button" style={{padding:12}} onPress={()=>router.replace("/guest")}><GuestText>View imported history in Training</GuestText></Pressable>
  </View>
 </GuestCard>
 </GuestFrame></GuestAppearance>;
}
