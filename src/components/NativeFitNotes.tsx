import {createElement,useEffect,useMemo,useRef,useState} from "react";
import {Pressable,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {displayLoad,previewNativeBackup,type NativeJournal,type NativePreview,type NativeRow,type NativeStore} from "@/lib/fitnotes-native-browser";
function B({label,disabled=false,act}:{label:string;disabled?:boolean;act:()=>void}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={act} style={{padding:10,borderWidth:1,borderColor:colors.border,borderRadius:10,opacity:disabled?0.5:1}}><Text style={{color:colors.text}}>{label}</Text></Pressable>;
}
function rowText(r:NativeRow,unit:"kg"|"lb"){
 if(r.kind==="strength")return `${displayLoad(r.storedKg,unit)} ${unit} × ${r.reps} reps`;
 if(r.kind==="timed")return `${r.durationSeconds} seconds`;
 if(r.kind==="distance-time-review")return `${r.durationSeconds} seconds · distance needs unit review (source value ${r.unverifiedDistance.raw}, code ${r.unverifiedDistance.unitCode})`;
 return "Unrecognized set format · needs review";
}
export function NativeFitNotes({accountId,mode,store,sourceFile}:{accountId:string;mode:"import"|"history";store:NativeStore;sourceFile?:File}){
 const {colors}=useGuestAppearance();
 const ink={color:colors.text} as const;
 const alive=useRef(false);
 const [unit,setUnit]=useState<"kg"|"lb">("kg");
 const [journal,setJournal]=useState<NativeJournal|null>(null);
 const [preview,setPreview]=useState<NativePreview|null>(null);
 const [dateIndex,setDateIndex]=useState(0);
 const [setPage,setSetPage]=useState(0);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 useEffect(()=>{
  alive.current=true;
  void store.load(accountId).then(j=>{if(alive.current)setJournal(j);}).catch(e=>{if(alive.current)setMessage(e.message);});
  return()=>{alive.current=false};
 },[accountId,store]);
 const dates=useMemo(()=>Array.from(new Set((journal?.rows??[]).map(r=>r.date).concat((journal?.workoutNotes??[]).map(n=>n.date)))).sort().reverse(),[journal]);
 const selected=dates[dateIndex];
 const dayRows=useMemo(()=>journal?.rows.filter(r=>r.date===selected)??[],[journal,selected]);
 async function choose(file:File){
  setPreview(null);setBusy(true);setMessage("");
  try{const result=await previewNativeBackup(file);if(alive.current)setPreview(result);}
  catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"Backup preview could not be read.");}
  finally{if(alive.current)setBusy(false);}
 }
 useEffect(()=>{if(mode==="import"&&sourceFile)void choose(sourceFile);},[mode,sourceFile]);
 async function save(){
  if(!preview||busy)return;
  setBusy(true);setMessage("");
  try{
   const result=await store.append(accountId,preview);
   if(!alive.current)return;
   setJournal(result.journal);setPreview(null);
   setMessage(result.status==="duplicate"?"This native backup was already imported. No changes made.":
    result.status==="overlap"?"This backup has set IDs that overlap prior native imports. Nothing was changed. A later-backup merge is not supported yet.":
    `Imported ${preview.result.counts.sets} native backup sets on their original dates.`);
  }catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"Backup could not be saved on this browser.");}
  finally{if(alive.current)setBusy(false);}
 }
 if(!journal)return <Text style={ink}>{message||"Loading workout history on this device…"}</Text>;
 const switcher=<View style={{flexDirection:"row",gap:8}}>
  <B label="Display kg" disabled={unit==="kg"} act={()=>setUnit("kg")}/>
  <B label="Display lb" disabled={unit==="lb"} act={()=>setUnit("lb")}/>
 </View>;
 if(mode==="history")return <View style={{gap:8}}>
  <Text accessibilityRole="header" style={ink}>Android FitNotes backup history</Text>
  <Text style={ink}>Separate from CSV imports and manually logged sets. The same date can appear in both; totals are never combined.</Text>
  {!selected?<Text style={ink}>No native backup history for this profile on this browser.</Text>:<>
   <Text style={ink}>{selected}</Text>{switcher}
   {createElement("input",{type:"date","aria-label":"Jump to imported workout date",value:selected,onChange:(e:{currentTarget:HTMLInputElement})=>{
    const found=dates.indexOf(e.currentTarget.value);
    if(found>=0){setDateIndex(found);setSetPage(0);setMessage("");}
    else setMessage("No native workout entries for that date.");
   }})}
   {message?<Text style={ink} accessibilityLiveRegion="polite">{message}</Text>:null}
   {dayRows.slice(setPage*40,(setPage+1)*40).map(r=><View key={r.sourceSetId} style={{gap:2}}>
    <Text style={ink}>{r.exercise}: {rowText(r,unit)} · {r.complete?"Complete":"Incomplete"}</Text>
    {r.notes.map((n,i)=><Text key={i} style={ink}>Set note: {n}</Text>)}
   </View>)}
   {journal.workoutNotes.filter(r=>r.date===selected).map((n,i)=><Text style={ink} key={i}>Workout note: {n.comment}</Text>)}
   <Text style={ink}>{dayRows.length} native sets on this date</Text>
   <B label="Previous native sets" disabled={setPage===0} act={()=>setSetPage(setPage-1)}/>
   <B label="Next native sets" disabled={(setPage+1)*40>=dayRows.length} act={()=>setSetPage(setPage+1)}/>
   <B label="Newer native date" disabled={dateIndex<=0} act={()=>{setSetPage(0);setDateIndex(dateIndex-1);}}/>
   <B label="Older native date" disabled={dateIndex>=dates.length-1} act={()=>{setSetPage(0);setDateIndex(dateIndex+1);}}/>
  </>}
 </View>;
 const counts=preview?.result.counts;
 return <View style={{gap:8}}>
  <Text style={ink}>Android FitNotes backup (.fitnotes)</Text>
  <Text style={ink}>Read in this browser, never uploaded. Review original workout dates before importing. The source file is not changed.</Text>
  {!sourceFile?createElement("input",{type:"file",accept:".fitnotes","aria-label":"Android FitNotes backup file",disabled:busy,onChange:(e:{currentTarget:HTMLInputElement})=>{
   const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void choose(file);
  }}):null}
  {busy?<Text style={ink}>Reading or saving native workout history…</Text>:null}
  {message?<Text style={ink} accessibilityLiveRegion="polite">{message}</Text>:null}
  {counts&&preview?<><Text style={ink}>{counts.sets} sets across {counts.dates} original dates. {counts.incomplete} incomplete; {counts["distance-time-review"]+counts["requires-review"]} need review.</Text>
   {switcher}
   {preview.result.rows.slice(0,5).map(r=><Text key={r.sourceSetId} style={ink}>{r.date} · {r.exercise}: {rowText(r,unit)}</Text>)}
   <B label="Import native backup to original dates" disabled={busy||!counts.sets} act={()=>void save()}/>
  </>:null}
 </View>;
}
