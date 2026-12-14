import {useEffect,useState} from "react";
import {Platform,Pressable,View} from "react-native";
import {GuestText as Text} from "@/components/GuestFrame";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {activityStorageKey} from "@/lib/account-activity-history";
import {appStorage} from "@/lib/storage";
import {guestFitKey,planGuestFit,previewGuestFit,readGuestFit,type FitActivity} from "@/lib/guest-fit";
const num=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
function offset(m:number|null){
 if(m===null)return "UTC (no offset in file)";
 return "UTC"+(m<0?"−":"+")+String(Math.floor(Math.abs(m)/60)).padStart(2,"0")+":"+String(Math.abs(m)%60).padStart(2,"0")+" (file offset)";
}
const info=(a:FitActivity)=>`${a.sport.replace(/([a-z])([A-Z])/g,"$1 $2")} · ${num.format(a.seconds/60)} min timer time · ${a.meters===null?"Distance not reported":num.format(a.meters/1000)+" km"} · ${offset(a.offsetMinutes)}`;
function Button({name,run,disabled=false}:{name:string;run:()=>void;disabled?:boolean}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:10,borderWidth:1,borderRadius:10,borderColor:colors.text,opacity:disabled?0.5:1}}><Text>{name}</Text></Pressable>;
}
export function GuestFit({mode,sourceFile,ownerId}:{ownerId?:string;mode:"import"|"history";sourceFile?:File}){
 const storageKey=activityStorageKey(ownerId,guestFitKey);
 const [saved,setSaved]=useState<FitActivity[]|null>(null);
 const [incoming,setIncoming]=useState<FitActivity[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [datePage,setDatePage]=useState(0);
 const [page,setPage]=useState(0);
 useEffect(()=>{
  let active=true;
  if(Platform.OS==="web")void appStorage.getItem(storageKey).then(readGuestFit).then(r=>{if(active)setSaved(r);}).catch(()=>{if(active)setMessage("Existing FIT history could not be read. No changes were made.");});
  return()=>{active=false;};
 },[storageKey]);
 useEffect(()=>{
  let active=true;
  if(Platform.OS==="web"&&mode==="import"&&sourceFile){
   setBusy(true);setIncoming(null);setMessage("");
   void previewGuestFit(sourceFile).then(r=>{if(active)setIncoming(r);}).catch(e=>{if(active)setMessage(e.message);}).finally(()=>{if(active)setBusy(false);});
  }
  return()=>{active=false;};
 },[mode,sourceFile]);
 const preview=saved&&incoming?planGuestFit(incoming,saved):null;
 async function commit(){
  if(!preview?.added.length||preview.conflicts||!incoming||busy)return;
  setBusy(true);setMessage("");
  try{
   if(!navigator.locks)throw Error("Secure browser storage locking is unavailable. No changes were made.");
   await navigator.locks.request(storageKey,async()=>{
    const old=readGuestFit(await appStorage.getItem(storageKey)), now=planGuestFit(incoming,old);
    if(now.conflicts)throw Error("A saved FIT summary conflicts; nothing overwritten.");
    if(!now.added.length){setIncoming(null);setSaved(old);setMessage("FIT activities already imported. Nothing changed.");return;}
    if(now.added.length!==preview.added.length)throw Error("Local history changed. Select the file again to preview it.");
    const next=[...old,...now.added];
    if(next.length>10000)throw Error("Browser-local FIT history limit reached.");
    await appStorage.setItem(storageKey,JSON.stringify(next));setIncoming(null);setSaved(next);
    setMessage(`Imported ${now.added.length} completed FIT ${now.added.length===1?"session":"sessions"}.`);
   });
  }catch(e){setMessage(e instanceof Error?e.message:"Could not save FIT history.");}
  finally{setBusy(false);}
 }
 if(Platform.OS!=="web")return null;
 if(mode==="history"){
  const days=Array.from(new Set((saved??[]).map(r=>r.date))).sort().reverse(),day=days[datePage];
  if(!day)return null;
  const dayRows=saved!.filter(r=>r.date===day);
  return <View style={{gap:8}}><Text accessibilityRole="header">Completed FIT activity history</Text>
    <Text>FIT summaries stay separate from TCX and other workout totals. Offset is from the file when available, otherwise UTC.</Text>
    <Text>{day}</Text>{dayRows.slice(page*20,(page+1)*20).map(r=><Text key={r.key}>{info(r)}</Text>)}
    <Button name="Older FIT date" disabled={datePage>=days.length-1} run={()=>{setDatePage(datePage+1);setPage(0);}}/>
    <Button name="Newer FIT date" disabled={!datePage} run={()=>{setDatePage(datePage-1);setPage(0);}}/>
    <Button name="Next FIT sessions" disabled={(page+1)*20>=dayRows.length} run={()=>setPage(page+1)}/>
    <Button name="Previous FIT sessions" disabled={!page} run={()=>setPage(page-1)}/>
  </View>;
 }
 return <View style={{gap:8}}>
  <Text accessibilityRole="header">Completed FIT activity preview</Text>
  <Text>Your file is checked locally. PulsePilot keeps only dated sport, timer time, reported distance and the file offset. GPS tracks, heart rate and the original file are not saved or uploaded.</Text>
  {busy?<Text>Reading or saving FIT activity…</Text>:null}{message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
  {preview?<><Text>{preview.added.length} new FIT sessions; {preview.repeats} already imported; {preview.conflicts} conflicting matches.</Text>
   {preview.added.slice(0,5).map(r=><Text key={r.key}>{r.date} · {info(r)}</Text>)}
   {preview.conflicts?<Text>The same sport and start instant has different totals. Nothing will be overwritten.</Text>:null}
   <Button name="Import completed FIT sessions" disabled={busy||!preview.added.length||preview.conflicts>0} run={()=>void commit()}/>
  </>:null}
 </View>;
}
