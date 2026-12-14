import {createElement,useEffect,useState} from "react";
import {Platform,Pressable,View} from "react-native";
import {GuestText as Text} from "@/components/GuestFrame";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {activityStorageKey} from "@/lib/account-activity-history";
import {appStorage} from "@/lib/storage";
import {decodeGuestTcx,guestTcxKey,parseGuestTcx,planGuestTcx,TCX_BYTES,type TcxActivity} from "@/lib/guest-tcx";
const decimal=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const info=(a:TcxActivity)=>`${a.sport} · ${decimal.format(a.seconds/60)} min lap time · ${a.meters===null?"Distance not reported":decimal.format(a.meters/1000)+" km"} · ${a.sourceTime.slice(11,19)} ${a.sourceOffset==="Z"?"UTC":"UTC"+a.sourceOffset}`;
function Btn({name,disabled=false,fn}:{name:string;disabled?:boolean;fn:()=>void}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={{padding:10,borderWidth:1,borderColor:colors.text,borderRadius:10,opacity:disabled?0.55:1}}><Text>{name}</Text></Pressable>;
}
export function GuestTcx({mode,sourceFile,ownerId}:{ownerId?:string;mode:"import"|"history";sourceFile?:File}){
 const storageKey=activityStorageKey(ownerId,guestTcxKey);
 const [saved,setSaved]=useState<TcxActivity[]|null>(null);
 const [incoming,setIncoming]=useState<TcxActivity[]|null>(null);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [dayAt,setDayAt]=useState(0);
 const [rowAt,setRowAt]=useState(0);
 useEffect(()=>{
  let alive=true;
  if(Platform.OS==="web")void appStorage.getItem(storageKey).then(decodeGuestTcx).then(x=>{if(alive)setSaved(x)}).catch(()=>{if(alive)setMessage("TCX history could not be read. No changes were made.")});
  return()=>{alive=false};
 },[storageKey]);
 async function choose(file:File){
  setBusy(true);setMessage("");setIncoming(null);
  try{
   if(!/\.tcx$/i.test(file.name)||file.size<=0||file.size>TCX_BYTES)throw Error("Choose a completed activity .tcx file up to 4 MB.");
   const parsed=parseGuestTcx(await file.text());setIncoming(parsed);
  }catch(e){setMessage(e instanceof Error?e.message:"Could not read the activity file.");}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(mode==="import"&&sourceFile)void choose(sourceFile);},[mode,sourceFile]);
 const preview=saved&&incoming?planGuestTcx(incoming,saved):null;
 async function save(){
  if(!preview?.adds.length||preview.conflicts||!incoming||busy)return;
  setBusy(true);setMessage("");
  try {
   if(!navigator.locks)throw Error("Secure browser storage locking is unavailable. Nothing was imported.");
   await navigator.locks.request(storageKey,async()=>{
    const latest=decodeGuestTcx(await appStorage.getItem(storageKey));
    const result=planGuestTcx(incoming,latest);
    if(result.conflicts)throw Error("An existing activity has different totals. No changes were made.");
    if(!result.adds.length){setSaved(latest);setIncoming(null);setMessage("Already imported. Nothing changed.");return;}
    if(result.adds.length!==preview.adds.length)throw Error("History changed in another tab. Choose the file again to review it.");
    const all=[...latest,...result.adds];if(all.length>10000)throw Error("Browser-local TCX activity limit reached.");
    await appStorage.setItem(storageKey,JSON.stringify(all));
    setSaved(all);setIncoming(null);setMessage(`Imported ${result.adds.length} completed TCX activities.`);
   });
  }catch(e){setMessage(e instanceof Error?e.message:"Unable to save the import.");}
  finally{setBusy(false);}
 }
 if(Platform.OS!=="web")return null;
 if(!saved)return <Text>{message||"Loading browser-local TCX history…"}</Text>;
 if(mode==="history"){
  const dates=Array.from(new Set(saved.map(a=>a.date))).sort().reverse(), active=dates[dayAt];
  const rows=saved.filter(a=>a.date===active);
  if(!dates.length)return null;
  return <View style={{gap:8}}><Text accessibilityRole="header">Completed TCX activity history</Text>
   <Text>TCX totals are separate from native backup, CSV and manual logs. Dates follow the original file’s offset.</Text>
   <Text>{active}</Text>{rows.slice(rowAt*20,(rowAt+1)*20).map(a=><Text key={a.key}>{info(a)}</Text>)}
   <Btn name="Next activity page" disabled={(rowAt+1)*20>=rows.length} fn={()=>setRowAt(rowAt+1)}/>
   <Btn name="Previous activity page" disabled={!rowAt} fn={()=>setRowAt(rowAt-1)}/>
   <Btn name="Older TCX date" disabled={dayAt>=dates.length-1} fn={()=>{setDayAt(dayAt+1);setRowAt(0)}}/>
   <Btn name="Newer TCX date" disabled={!dayAt} fn={()=>{setDayAt(dayAt-1);setRowAt(0)}}/>
  </View>;
 }
 return <View style={{gap:8}}>
  <Text accessibilityRole="header">Completed activity (.tcx)</Text>
  <Text>Only recorded Garmin TCX v2 activities. The app keeps sport, time, reported distance, and original offset. Your file, route and heart rate do not leave this browser or get stored.</Text>
  {!sourceFile?createElement("input",{type:"file",accept:".tcx","aria-label":"Completed TCX activity file",disabled:busy,onChange:(e:{currentTarget:HTMLInputElement})=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void choose(file);}}):null}
  {message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
  {preview?<><Text>{preview.adds.length} new activities; {preview.repeats} already imported; {preview.conflicts} conflicting matches.</Text>
   {preview.adds.slice(0,5).map(a=><Text key={a.key}>{a.date} · {info(a)}</Text>)}
   {preview.conflicts>0?<Text>Conflicting totals for the same original sport and start instant are not overwritten. Nothing will be imported.</Text>:null}
   <Btn name="Import completed activities" disabled={busy||!preview.adds.length||preview.conflicts>0} fn={()=>void save()}/>
  </>:null}
 </View>;
}
