import {decodeAppleZip} from "@/lib/apple-health-zip.mjs";
import {useEffect,useState} from "react";
import {Platform,Pressable,View} from "react-native";
import {GuestText as Text} from "@/components/GuestFrame";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {activityStorageKey} from "@/lib/account-activity-history";
import {appStorage} from "@/lib/storage";
import {guestAppleKey,planGuestApple,parseGuestApple,readGuestApple,appleBytes,type AppleWorkout} from "@/lib/guest-apple";
const num=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const info=(a:AppleWorkout)=>`${a.sport.replace(/([a-z])([A-Z])/g,"$1 $2")} · ${num.format(a.seconds/60)} min reported duration · ${a.meters===null?"Distance not reported":num.format(a.meters/1000)+" km"} · ${a.sourceTime.slice(11,19)} UTC${a.sourceOffset}`;
function Button({name,run,disabled=false}:{name:string;run:()=>void;disabled?:boolean}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:10,borderWidth:1,borderRadius:10,borderColor:colors.text,opacity:disabled?0.5:1}}><Text>{name}</Text></Pressable>;
}
export function GuestApple({mode,sourceFile,onFileRead,ownerId}:{ownerId?:string;mode:"import"|"history";sourceFile?:File;onFileRead?:(file:File)=>void}){
 const storageKey=activityStorageKey(ownerId,guestAppleKey);
 const [saved,setSaved]=useState<AppleWorkout[]|null>(null);
 const [incoming,setIncoming]=useState<AppleWorkout[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [datePage,setDatePage]=useState(0);
 const [page,setPage]=useState(0);
 useEffect(()=>{
  let active=true;
  if(Platform.OS==="web")void appStorage.getItem(storageKey).then(readGuestApple).then(r=>{if(active)setSaved(r);}).catch(()=>{if(active)setMessage("Existing Apple Health history could not be read. No changes were made.");});
  return()=>{active=false;};
 },[storageKey]);
 useEffect(()=>{
  let active=true;
  if(Platform.OS==="web"&&mode==="import"&&sourceFile){
   setBusy(true);setIncoming(null);setMessage("");
   void (async()=>{
    if(/\.zip$/i.test(sourceFile.name)){
     if(sourceFile.size>30_000_000)throw Error("Apple Health ZIP exceeds 30 MB. Extract export.xml; the XML must be no larger than 12 MB.");
     return parseGuestApple(await decodeAppleZip(sourceFile));
    }
    if(!/\.xml$/i.test(sourceFile.name)||!sourceFile.size||sourceFile.size>appleBytes)throw Error("Choose Apple Health export.xml up to 12 MB.");
    return parseGuestApple(await sourceFile.text());
   })().then(r=>{if(active)setIncoming(r);}).catch(e=>{if(active)setMessage(e instanceof Error?e.message:"Could not read this Apple Health file.");}).finally(()=>{if(active){setBusy(false);onFileRead?.(sourceFile);}});
  }
  return()=>{active=false;};
 },[mode,sourceFile,onFileRead]);
 const preview=saved&&incoming?planGuestApple(incoming,saved):null;
 async function commit(){
  if(!preview?.added.length||preview.conflicts||!incoming||busy)return;
  setBusy(true);setMessage("");
  try{
   if(!navigator.locks)throw Error("Secure browser storage locking is unavailable. No changes were made.");
   await navigator.locks.request(storageKey,async()=>{
    const old=readGuestApple(await appStorage.getItem(storageKey)), now=planGuestApple(incoming,old);
    if(now.conflicts)throw Error("A saved Apple Health summary conflicts; nothing overwritten.");
    if(!now.added.length){setIncoming(null);setSaved(old);setMessage("Apple Health activities already imported. Nothing changed.");return;}
    if(now.added.length!==preview.added.length)throw Error("Local history changed. Select the file again to preview it.");
    const next=[...old,...now.added];
    if(next.length>10000)throw Error("Browser-local Apple Health history limit reached.");
    await appStorage.setItem(storageKey,JSON.stringify(next));setIncoming(null);setSaved(next);
    setMessage(`Imported ${now.added.length} completed Apple Health ${now.added.length===1?"session":"sessions"}.`);
   });
  }catch(e){setMessage(e instanceof Error?e.message:"Could not save Apple Health history.");}
  finally{setBusy(false);}
 }
 if(Platform.OS!=="web")return null;
 if(mode==="history"){
  const days=Array.from(new Set((saved??[]).map(r=>r.date))).sort().reverse(),day=days[datePage];
  if(!day)return null;
  const dayRows=saved!.filter(r=>r.date===day);
  return <View style={{gap:8}}><Text accessibilityRole="header">Apple Health workout history</Text>
    <Text>Apple Health workout summaries stay separate from other workout totals. Dates use the explicit source offset.</Text>
    <Text>{day}</Text>{dayRows.slice(page*20,(page+1)*20).map(r=><Text key={r.key}>{info(r)}</Text>)}
    <Button name="Older Apple Health date" disabled={datePage>=days.length-1} run={()=>{setDatePage(datePage+1);setPage(0);}}/>
    <Button name="Newer Apple Health date" disabled={!datePage} run={()=>{setDatePage(datePage-1);setPage(0);}}/>
    <Button name="Next Apple Health sessions" disabled={(page+1)*20>=dayRows.length} run={()=>setPage(page+1)}/>
    <Button name="Previous Apple Health sessions" disabled={!page} run={()=>setPage(page-1)}/>
  </View>;
 }
 return <View style={{gap:8}}>
  <Text accessibilityRole="header">Apple Health workout preview</Text>
  <Text>Your file is checked locally. Only completed workout summaries are saved. Full Health records, routes, notes and the original export are not saved or uploaded.</Text>
  {busy?<Text>Reading or saving Apple Health activity…</Text>:null}{message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
  {preview?<><Text>{preview.added.length} new Apple Health sessions; {preview.repeats} already imported; {preview.conflicts} conflicting matches.</Text>
   {preview.added.slice(0,5).map(r=><Text key={r.key}>{r.date} · {info(r)}</Text>)}
   {preview.conflicts?<Text>The same sport and start instant has different totals. Nothing will be overwritten.</Text>:null}
   <Button name="Import completed Apple Health sessions" disabled={busy||!preview.added.length||preview.conflicts>0} run={()=>void commit()}/>
  </>:null}
 </View>;
}
