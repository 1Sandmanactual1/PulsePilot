import {useRef,useState} from "react";
import {Pressable,StyleSheet,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitCompletion,FitListRow,FitNumber,FitSetNote} from "@/components/FitTrainingShell";
import {formatTimedDuration,readTimedFields,timedDistance,type TimedChange,type TimedSet,type DistanceUnit} from "@/lib/fit-timed-sets";

// Parent keys this component by the selected date and exercise.
// History and Graph stay in the shared exercise navigation, outside this editor.
export function FitTimedTrack({current,previous,mode,unit,save}:{
 current:readonly TimedSet[];previous?:TimedSet;mode:"distance-time"|"time-only";unit:DistanceUnit;
 save:(change:TimedChange)=>Promise<boolean>;
}){
 const {colors}=useGuestAppearance();
 const distanceMode=mode==="distance-time";
 const seed=current.at(-1)??previous;
 const [time,setTime]=useState(seed?formatTimedDuration(seed.seconds):"");
 const [distance,setDistance]=useState(timedDistance(seed?.meters,unit));
 const [edit,setEdit]=useState<string|null>(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const writing=useRef(false);
 const draft=(set?:TimedSet)=>{
  setTime(set?formatTimedDuration(set.seconds):"");
  setDistance(timedDistance(set?.meters,unit));
 };
 async function mutate(change:TimedChange){
  if(writing.current)return false;
  writing.current=true;setBusy(true);setMessage("");
  try{
   const ok=await save(change);
   if(!ok)setMessage("Couldn’t save. Reopen the workout and try again.");
   return ok;
  }catch(e){setMessage(e instanceof Error?e.message:"Couldn’t save this set.");return false;}
  finally{writing.current=false;setBusy(false);}
 }
 async function submit(){
  let fields:ReturnType<typeof readTimedFields>;
  try{fields=readTimedFields({time,distance},mode,unit);}
  catch(e){setMessage((e as Error).message);return;}
  let change:TimedChange;
  if(edit)change={type:"edit",id:edit,...fields};
  else change={type:"add",set:{id:typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function"?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2),complete:false,...fields}};
  if(await mutate(change)){setEdit(null);setConfirm(false);}
 }
 function select(row:TimedSet){
  if(writing.current)return;
  if(edit===row.id){setEdit(null);draft(current.at(-1)??previous);}
  else{setEdit(row.id);draft(row);}
  setConfirm(false);setMessage("");
 }
 return <View style={s.root}>
  <View style={[s.panel,{borderColor:colors.border}]}>
   {distanceMode?<FitNumber label={`Distance (${unit})`} field="Distance" value={distance} change={setDistance} disabled={busy}
    step={d=>setDistance(v=>String(Number(Math.max(0,(Number(v)||0)+d*.1).toFixed(4))))}/>:null}
   <FitNumber label="Time (seconds or MM:SS)" field="Time" value={time} change={setTime} disabled={busy}
    step={d=>{
     let seconds=0;
     try{seconds=readTimedFields({time,distance:""},"time-only",unit).seconds;}catch{}
     setTime(formatTimedDuration(Math.min(604800,Math.max(1,seconds+d))));
    }}/>
   <FitListRow name={edit?"Update set":"Save set"} onPress={()=>void submit()} disabled={busy}/>
   {edit?<><FitListRow name={confirm?"Confirm delete set":"Delete set"} disabled={busy} onPress={async()=>{
    if(!confirm){setConfirm(true);return;}
    if(await mutate({type:"delete",id:edit})){setEdit(null);setConfirm(false);draft(current.filter(r=>r.id!==edit).at(-1)??previous);}
   }}/><FitListRow name="Cancel edit" disabled={busy} onPress={()=>{setEdit(null);setConfirm(false);setMessage("");draft(current.at(-1)??previous);}}/></>
    :<FitListRow name="Clear" onPress={()=>{draft();setMessage("");}} disabled={busy}/>}
  </View>
  {message?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{message}</Text>:null}
  {!current.length?<Text style={{color:colors.muted}}>No sets on this date.</Text>:null}
  {current.map((row,index)=><View key={row.id} style={[s.row,{borderColor:colors.border},edit===row.id&&{borderColor:colors.action}]}>
   <FitSetNote value={row.note} disabled={busy} onSave={note=>mutate({type:"note",id:row.id,note})}/>
   <Pressable accessibilityRole="button" accessibilityLabel={`Edit set ${index+1}`} disabled={busy}
    onPress={()=>select(row)} style={s.values}>
    <Text style={{color:colors.muted}}>{index+1}</Text>
    {distanceMode?<Text style={{color:colors.text}}>{timedDistance(row.meters,unit)} {unit}</Text>:null}
    <Text style={{color:colors.text,fontWeight:"700"}}>{formatTimedDuration(row.seconds)}</Text>
   </Pressable>
   <FitCompletion number={index+1} complete={row.complete} disabled={busy} onPress={()=>void mutate({type:"toggle",id:row.id})}/>
  </View>)}
 </View>;
}
const s=StyleSheet.create({root:{gap:8},panel:{gap:5,padding:8,borderWidth:1,borderRadius:6},
 row:{flexDirection:"row",alignItems:"center",minHeight:46,borderBottomWidth:1},
 values:{flex:1,minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,paddingHorizontal:4}});
