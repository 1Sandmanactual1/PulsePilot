import {useState} from "react";
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitListRow,FitNumber} from "@/components/FitTrainingShell";
import {singleSetDetails,workoutSetDetails} from "@/lib/fit-history-details";
import {formatTimedDuration,readTimedFields,timedDistance,metersPerDistanceUnit,type DistanceUnit} from "@/lib/fit-timed-sets";
import {labelGuestDay} from "@/lib/guest-workout";
import type {BrowseSet} from "@/lib/workout-browse";

type Entry={row:BrowseSet;label:string;index:number;identity:string};

export type HistoryMeasurements={weight?:number;reps?:number;seconds?:number;meters?:number};
export type FitHistoryActionsProps={
 date:string;name:string;targetDay:string;distanceUnit?:DistanceUnit;hideWorkoutTotals?:boolean;entries:Entry[];entry?:Entry;close:()=>void;view:()=>void;
 edit?:(source:BrowseSet,value:HistoryMeasurements)=>Promise<void>;
 copy?:(source:readonly BrowseSet[])=>Promise<void>;
 canCopy?:(source:BrowseSet)=>boolean;
};
const num=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const decimal=/^(?:\d+(?:\.\d+)?|\.\d+)$/;
const editable=(row:BrowseSet)=>!row.summaryOnly&&(row.historySetId!==undefined||row.nativeStrengthId!==undefined);

export function FitHistoryActions({date,name,targetDay,distanceUnit,hideWorkoutTotals,entries,entry,close,view,edit,copy,canCopy}:FitHistoryActionsProps){
 const {colors}=useGuestAppearance();
 const [stage,setStage]=useState<"details"|"copy"|"pickEdit"|"edit">("details");
 const [picked,setPicked]=useState<string[]>([]);
 const [selected,setSelected]=useState<Entry|undefined>();
 const [quantity,setQuantity]=useState(""),[second,setSecond]=useState("");
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const chosen=entry?[entry]:entries;
 const copyable=(x:Entry)=>!!copy&&!!canCopy?.(x.row);
 const hasCopyRestriction=!!canCopy&&chosen.some(x=>x.row.date!==targetDay&&!copyable(x));
 const canEdit=(x:Entry)=>!!edit&&editable(x.row);
 const unit=distanceUnit??"km";
 const display=distanceUnit?{unit,metersPerUnit:metersPerDistanceUnit(unit)}:undefined;
 const stats=entry?singleSetDetails(entry.row,display):hideWorkoutTotals?[]:workoutSetDetails(chosen.map(x=>x.row),display);
 function startEdit(x:Entry){
  const row=x.row;
  if(!canEdit(x))return;
  setNotice("");setSelected(x);setStage("edit");
  setQuantity(row.seconds!==undefined?timedDistance(row.meters,unit):String(row.weight??""));
  setSecond(row.seconds!==undefined?formatTimedDuration(row.seconds):String(row.reps??""));
 }
 async function save(){
  if(!selected||!edit||busy)return;
  const row=selected.row;
  let value:HistoryMeasurements;
  try{
   if(row.seconds!==undefined){
    value=readTimedFields({time:second,distance:quantity},row.meters===undefined?"time-only":"distance-time",unit);
    // Retain canonical millimeters on a time-only edit of a distance set:
    // an unchanged six-decimal display value need not round-trip exactly.
    if(distanceUnit&&row.meters!==undefined&&quantity.trim()===timedDistance(row.meters,unit))value.meters=row.meters;
   }
   else{
    const w=decimal.test(quantity.trim())?Number(quantity):NaN;
    const reps=/^\d+$/.test(second.trim())?Number(second):NaN;
    if(!Number.isFinite(w)||w<0||w>100000||!Number.isSafeInteger(reps)||reps<1||reps>100000)throw Error("Enter a valid weight and a whole number of reps.");
    value={weight:w,reps};
   }
   setBusy(true);setNotice("");
   await edit(row,value);
   setStage("details");setSelected(undefined);setNotice("Set updated.");
  }catch(e){setNotice((e as Error).message||"Couldn’t update this set.");}
  finally{setBusy(false);}
 }
 async function copySelection(){
  if(!copy||busy)return;
  const rows=chosen.filter(x=>picked.includes(x.identity)&&copyable(x)).map(x=>x.row);
  if(!rows.length)return;
  setBusy(true);setNotice("");
  try{await copy(rows);setStage("details");setPicked([]);setNotice(rows.length===1?"Set copied to the current workout.":"Sets copied to the current workout.");}
  catch(e){setNotice((e as Error).message||"Couldn’t copy these sets.");}
  finally{setBusy(false);}
 }
 const row=selected?.row,timed=row?.seconds!==undefined;
 const title=stage==="edit"?"Edit Set":stage==="pickEdit"?"Edit Sets":stage==="copy"?(entry?"Copy Set":"Copy Sets"):(entry?"Set Details":"Workout Details");
 return <Modal visible transparent animationType="none" onRequestClose={busy?undefined:close}>
  <View style={s.cover}>
   <Pressable accessibilityRole="button" accessibilityLabel="Dismiss history details" onPress={close} disabled={busy} style={StyleSheet.absoluteFill}/>
   <View accessibilityViewIsModal style={[s.panel,{backgroundColor:colors.card,borderColor:colors.border}]}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.inner}>
     <Text accessibilityRole="header" style={[s.title,{color:colors.text}]}>{title}</Text>
     <Text style={{color:colors.muted}}>{name} · {labelGuestDay(date)}{entry?` · Set ${entry.index+1}`:""}</Text>
     {notice?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{notice}</Text>:null}
     {stage==="details"?<>
      {entry?<Text style={{color:colors.text}}>{entry.label}</Text>:null}
      {stats.map(stat=><View key={stat.label+stat.unit} style={s.metric}>
       <Text style={{color:colors.muted}}>{stat.label}</Text>
       <Text style={{color:colors.text,fontWeight:"800"}}>{stat.unit==="s"?formatTimedDuration(Math.round(stat.value)):stat.unit.startsWith("s/")?formatTimedDuration(Math.round(stat.value))+" "+stat.unit.slice(1):num.format(stat.value)+" "+stat.unit}</Text>
      </View>)}
      {!entry?<FitListRow name="View Workout" onPress={view}/>:null}
      {(!hideWorkoutTotals||entry)&&chosen.some(canEdit)?<FitListRow name={entry?"Edit Set":"Edit Sets"} onPress={()=>{setNotice("");if(entry)startEdit(entry);else setStage("pickEdit");}}/>:null}
      {hasCopyRestriction?<Text style={{color:colors.muted}}>Only sets verified as the same exercise can be copied to this workout.</Text>:null}
      {chosen.some(copyable)?<FitListRow name={entry?"Copy Set":"Copy Sets"} onPress={()=>{setNotice("");setStage("copy");setPicked(entry?[entry.identity]:[]);}}/>:null}
      <FitListRow name="Close" onPress={close}/>
     </>:null}
     {stage==="pickEdit"?<>
      {chosen.filter(canEdit).map(x=><FitListRow key={x.identity} name={`Edit set ${x.index+1}`} sub={x.label} onPress={()=>startEdit(x)}/>)}
      <FitListRow name="Back" onPress={()=>setStage("details")}/>
     </>:null}
     {stage==="copy"?<>
      <Text style={{color:colors.text}}>Copy to {labelGuestDay(targetDay)}. Copied sets start unchecked.</Text>
      {!entry?chosen.filter(copyable).map(x=>{
       const check=picked.includes(x.identity);
       return <Pressable key={x.identity} accessibilityRole="checkbox" accessibilityLabel={`Select set ${x.index+1}`} accessibilityState={{checked:check}} aria-checked={check} disabled={busy}
        onPress={()=>setPicked(previous=>check?previous.filter(n=>n!==x.identity):[...previous,x.identity])} style={[s.metric,{paddingVertical:10}]}>
        <Text style={{color:colors.text}}>{x.index+1} · {x.label}</Text><Text style={{color:colors.text}}>{check?"☑":"☐"}</Text>
       </Pressable>;
      }):null}
      <FitListRow name={entry?"Copy to Current Workout":"Copy Selected Sets"} disabled={busy||!picked.length} onPress={()=>void copySelection()}/>
      <FitListRow name="Cancel" disabled={busy} onPress={()=>{setStage("details");setPicked([]);}}/>
     </>:null}
     {stage==="edit"&&row?<>
      {!timed||row.meters!==undefined?<FitNumber field={timed?"Distance":"Weight"} label={timed?`Distance (${unit})`:`Weight (${row.unit??"lb"})`} value={quantity}
       change={setQuantity} step={d=>setQuantity(v=>String(Number(Math.max(0,(Number(v)||0)+d*(timed ? 0.1 : 1)).toFixed(4))))} disabled={busy}/>:null}
      <FitNumber field={timed?"Time":"Reps"} label={timed?"Time (seconds or MM:SS)":"Reps"} value={second}
       change={setSecond} step={d=>setSecond(v=>{
        if(!timed)return String(Math.max(1,(Number(v)||0)+d));
        let time=1;try{time=readTimedFields({time:v,distance:""},"time-only","km").seconds;}catch{}
        return formatTimedDuration(Math.min(604800,Math.max(1,time+d)));
       })} disabled={busy}/>
      <FitListRow name="Update set" disabled={busy} onPress={()=>void save()}/>
      <FitListRow name="Cancel edit" disabled={busy} onPress={()=>{setNotice("");setStage(entry?"details":"pickEdit");}}/>
     </>:null}
    </ScrollView>
   </View>
  </View>
 </Modal>;
}
const s=StyleSheet.create({cover:{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,.55)",padding:16},
 panel:{width:"100%",maxWidth:440,maxHeight:"86%",borderWidth:1,borderRadius:6},inner:{padding:13,gap:8},
 title:{fontWeight:"800",fontSize:20},metric:{flexDirection:"row",justifyContent:"space-between",gap:8}});
