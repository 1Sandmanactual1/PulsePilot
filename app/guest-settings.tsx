import {GuestApple} from "@/components/GuestApple";
import {GuestFit} from "@/components/GuestFit";
import {createElement,useCallback,useState} from "react";
import {GuestTcx} from "@/components/GuestTcx";
import {useRouter} from "expo-router";
import {Platform,Pressable,View} from "react-native";
import {GuestFrame,GuestCard,GuestText} from "@/components/GuestFrame";
import {GuestAppearance} from "@/components/GuestAppearance";
import {NativeFitNotes} from "@/components/NativeFitNotes";
import {guestNativeStore} from "@/lib/fitnotes-native-browser";
import {passGuestCsv} from "@/lib/guest-csv-selection";

export default function GuestSettings(){
 const router=useRouter();
 const [selected,setSelected]=useState<{file?:File;kind:"tcx"|"fitnotes"|"fit"|"apple";revision:number}|null>(null);
 const [error,setError]=useState("");
 const releaseAppleFile=useCallback((file:File)=>setSelected(old=>old?.file===file?{...old,file:undefined}:old),[]);
 function select(file:File){
  setError("");
  if(/\.csv$/i.test(file.name)){
   setSelected(null);
   if(!file.size||file.size>5000000){setError("Choose a nonempty CSV under 5 MB.");return;}
   router.push({pathname:"/guest",params:{start:"workout-file",ticket:passGuestCsv(file)}});
   return;
  }
  const kind=/\.tcx$/i.test(file.name)?"tcx":/\.fitnotes$/i.test(file.name)?"fitnotes":/\.fit$/i.test(file.name)?"fit":/\.(xml|zip)$/i.test(file.name)?"apple":null;
  if(!kind){setSelected(null);setError("That file format isn’t supported yet. Choose one of the supported workout history formats listed above.");return;}
  setSelected(prev=>({file,kind,revision:(prev?.revision??0)+1}));
 }
 return <GuestAppearance><GuestFrame tab="training" title="Settings" subtitle="Guest · this browser only">
 <GuestCard>
  <GuestText accessibilityRole="header">Import workout history</GuestText>
  <GuestText>Export your completed workouts from your other app, then choose the file here. You’ll review what PulsePilot found before adding it to your log.</GuestText>
  <GuestText>Supported files: strength workouts (.csv), completed activities (.tcx or .fit), FitNotes backups (.fitnotes), and Apple Health export ZIP (up to 30 MB) or export.xml (up to 12 MB, including inside ZIP). Your file stays in this browser.</GuestText>
  {Platform.OS==="web"?createElement("input",{type:"file",accept:".csv,.tcx,.fitnotes,.fit,.xml,.zip",style:{maxWidth:"100%"},"aria-label":"Choose workout history file",onChange:(e:{currentTarget:HTMLInputElement})=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)select(f);}}):<GuestText>Open PulsePilot in a web browser to import workout history.</GuestText>}
  {error?<GuestText accessibilityLiveRegion="polite">{error}</GuestText>:null}
  {selected?.kind==="fitnotes"?<NativeFitNotes key={selected.revision} accountId="guest" mode="import" store={guestNativeStore} sourceFile={selected.file}/>:null}
  {selected?.kind==="tcx"?<GuestTcx key={selected.revision} mode="import" sourceFile={selected.file}/>:null}
  {selected?.kind==="fit"?<GuestFit key={selected.revision} mode="import" sourceFile={selected.file}/>:null}
  {selected?.kind==="apple"?<GuestApple key={selected.revision} mode="import" sourceFile={selected.file} onFileRead={releaseAppleFile}/>:null}
  <View style={{gap:8}}>
   <Pressable accessibilityRole="button" style={{padding:12}} onPress={()=>router.replace("/guest")}><GuestText>View imported history in Training</GuestText></Pressable>
  </View>
 </GuestCard>
 </GuestFrame></GuestAppearance>;
}
