import {stepWeightDraft} from "@/lib/fit-weight-increment";
import {useRef,useState} from "react";
import {Pressable,StyleSheet,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitCompletion,FitListRow,FitNumber} from "@/components/FitTrainingShell";
import {labelGuestDay} from "@/lib/guest-workout";
import {workoutTableColors} from "@/theme/guest-theme";
import type {BrowseSet} from "@/lib/workout-browse";
import type {NativeStrengthChange} from "@/lib/fitnotes-native-browser";

type Saver=(change:NativeStrengthChange)=>Promise<void>;
const amount=/^(?:\d+(?:\.\d+)?|\.\d+)$/;
const n=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
export function FitImportedTrack({date,rows,save,readOnlyReason,weightIncrement}:{date:string;rows:BrowseSet[];save?:Saver;readOnlyReason?:string;weightIncrement?:string|null}){
 const {colors}=useGuestAppearance();
 const table=workoutTableColors(colors);
 const writing=useRef(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [editing,setEditing]=useState<BrowseSet|null>(null);
 const [weight,setWeight]=useState("");
 const [reps,setReps]=useState("");
 const editable=(row:BrowseSet)=>Boolean(save&&row.nativeStrengthId!==undefined&&row.weight!==undefined&&row.reps!==undefined);
 function read(row:BrowseSet):Pick<NativeStrengthChange,"sourceSetId"|"date"|"exercise"|"expected">|null{
  if(!editable(row)||row.nativeStrengthId===undefined||row.weight===undefined||row.reps===undefined)return null;
  return {sourceSetId:row.nativeStrengthId,date:row.date,exercise:row.name,
   expected:{storedKg:row.weight,reps:row.reps,complete:row.completed!==false}};
 }
 function begin(row:BrowseSet){
  if(writing.current||!editable(row))return;
  if(editing?.nativeStrengthId===row.nativeStrengthId){setEditing(null);setNotice("");return;}
  setEditing(row);setWeight(String(row.weight));setReps(String(row.reps));setNotice("");
 }
 async function update(row:BrowseSet,patch:NativeStrengthChange["patch"],after?:()=>void){
  const original=read(row);
  if(!save||!original||writing.current)return;
  writing.current=true;setBusy(true);setNotice("");
  try{await save({...original,patch});after?.();}
  catch(e){setNotice(e instanceof Error?e.message:"Couldn’t save. Your workout was not changed.");}
  finally{writing.current=false;setBusy(false);}
 }
 function saveForm(){
  if(!editing)return;
  const kg=amount.test(weight.trim())?Number(weight):NaN;
  const count=/^\d+$/.test(reps.trim())?Number(reps):NaN;
  if(!Number.isFinite(kg)||kg<0||kg>100000||!Number.isSafeInteger(count)||count<1||count>100000){setNotice("Enter a nonnegative weight and at least one whole rep.");return;}
  void update(editing,{storedKg:kg,reps:count},()=>setEditing(null));
 }
 return <View style={s.block}>
  {editing?<View style={[s.form,{borderColor:colors.border}]}>
   <FitNumber label="Weight (kg)" field="Weight" value={weight} change={setWeight} step={delta=>setWeight(w=>weightIncrement?(stepWeightDraft(w,weightIncrement,delta)??w):String(Math.max(0,(Number(w)||0)+delta)))} disabled={busy}/>
   <FitNumber label="Reps" field="Reps" value={reps} change={setReps} step={delta=>setReps(r=>String(Math.max(1,(Number(r)||0)+delta)))} disabled={busy}/>
   <FitListRow name="Update set" onPress={saveForm} disabled={busy}/>
   <FitListRow name="Cancel edit" onPress={()=>{setEditing(null);setNotice("");}} disabled={busy}/>
  </View>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{notice}</Text>:null}
  <View testID="imported-track-sets" style={[s.table,{backgroundColor:table.surface,borderColor:table.edge}]}>
  <Text accessibilityRole="header" style={[s.banner,{color:colors.text,backgroundColor:table.header,borderBottomColor:table.rule}]}>{labelGuestDay(date)}</Text>
  {!rows.length?<Text style={[s.note,{color:colors.muted}]}>No sets on this date.</Text>:null}
  {rows.length>0&&!rows.some(editable)?<Text style={[s.note,{color:colors.muted}]}>{readOnlyReason??"Saved history is read-only for this activity."}</Text>:null}
  {rows.map((row,i)=>{
   const edit=editable(row);
   const label=[row.weight===undefined?null:`${n.format(row.weight)} ${row.unit??""}`,row.reps===undefined?null:`${row.reps} reps`,
    row.seconds===undefined?null:`${n.format(row.seconds/60)} min`,row.meters===undefined?null:`${n.format(row.meters/1000)} km`,row.detail].filter(Boolean).join(" · ")||"Set details unavailable";
   const active=edit&&editing?.nativeStrengthId===row.nativeStrengthId;
   return <View key={row.nativeStrengthId??i} style={[s.row,{borderTopWidth:i>0?1:0,borderColor:table.rule},active&&{backgroundColor:table.header}]}>
    {edit?<Pressable accessibilityRole="button" accessibilityLabel={`Edit set ${i+1}`} disabled={busy}
       aria-pressed={active} accessibilityState={{selected:active}} onPress={()=>begin(row)} style={s.reading}><Text style={{color:colors.muted}}>{i+1}</Text><Text style={[s.value,{color:colors.text}]}>{label}</Text></Pressable>:
       <View style={s.reading}><Text style={{color:colors.muted}}>{i+1}</Text><Text style={[s.value,{color:colors.text}]}>{label}</Text></View>}
    <FitCompletion number={i+1} complete={row.completed!==false} disabled={busy||!edit||editing!==null}
      onPress={()=>void update(row,{complete:row.completed===false})}/>
   </View>;
  })}
  </View>
 </View>;
}
const s=StyleSheet.create({block:{gap:7},form:{borderWidth:1,padding:8,gap:5},
 table:{borderWidth:1.5,borderRadius:5,overflow:"hidden"},
 banner:{fontWeight:"800",textTransform:"uppercase",paddingHorizontal:10,paddingVertical:7,borderBottomWidth:1},
 note:{paddingHorizontal:10,paddingVertical:8},
 row:{flexDirection:"row",alignItems:"center",minHeight:44,paddingHorizontal:10},
 reading:{flex:1,minHeight:44,flexDirection:"row",alignItems:"center",gap:8,paddingVertical:4},value:{flex:1,textAlign:"right",fontWeight:"700"}});
