import {useRef,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import {FitListRow,FitPickerHeader} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {templateInput,type RoutineDay,type RoutineSet} from "@/lib/training-routines";
import {formatFitWeight} from "@/lib/fit-weight-display";

type Fields={weight:string;reps:string};
type Row={key:string;set:RoutineSet};
const rows=(exercise:RoutineDay["exercises"][number]):Row[]=>
 (exercise.sets.length?exercise.sets:[{}]).map((set,index)=>({key:JSON.stringify([exercise.id,index]),set}));
const fields=(set:RoutineSet):Fields=>({weight:set.weightLb===undefined?"":String(set.weightLb),reps:set.reps===undefined?"":String(set.reps)});
export function FitRoutineLogReview({day,dateLabel,onBack,onSave}:{day:RoutineDay;dateLabel:string;onBack:()=>void;onSave:(day:RoutineDay)=>Promise<boolean>}){
 const {colors}=useGuestAppearance();
 const [excluded,setExcluded]=useState(()=>new Set<string>()),[edits,setEdits]=useState<Record<string,Fields>>({});
 const [editing,setEditing]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const writing=useRef(false);
 const picked=day.exercises.reduce((sum,e)=>sum+rows(e).filter(r=>!excluded.has(r.key)).length,0);
 function select(keys:string[],on:boolean){
  setExcluded(current=>{const next=new Set(current);for(const k of keys)if(on)next.delete(k);else next.add(k);return next;});
 }
 function check(label:string,on:boolean|"mixed",action:()=>void){
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{checked:on,disabled:busy}} aria-checked={on}
   onPress={action} disabled={busy} style={s.check}>
   <Text style={{color:on?colors.action:colors.text,fontSize:22}}>{on==="mixed"?"◩":on?"☑":"☐"}</Text>
  </Pressable>;
 }
 function change(row:Row,field:keyof Fields,text:string){
  setEdits(old=>({...old,[row.key]:{...(old[row.key]??fields(row.set)),[field]:text}}));setError("");
 }
 async function save(){
  if(writing.current||!picked)return;
  const exercises:RoutineDay["exercises"]=[];
  for(const e of day.exercises){
   const selected:RoutineSet[]=[];
   for(const [i,row] of rows(e).entries()){
    if(excluded.has(row.key))continue;
    const values=edits[row.key];
    const set=values?templateInput(values.weight,values.reps):row.set;
    if(!set){setEditing(true);setError(e.name+", set "+(i+1)+": enter a nonnegative weight and positive whole reps, or leave a field blank.");return;}
    selected.push(set);
   }
   if(selected.length)exercises.push({...e,sets:selected});
  }
  writing.current=true;setBusy(true);setError("");
  try{
   if(!await onSave({...day,exercises}))setError("Couldn’t save this routine. The date may already have a workout or its data may be unavailable.");
  }catch{setError("Couldn’t save this routine. Reopen the workout to check its current state before trying again.");}
  finally{writing.current=false;setBusy(false);}
 }
 return <View style={[s.page,{backgroundColor:colors.card}]}>
  <FitPickerHeader title="Log All" back={{label:"Back from Log All",icon:"chevron-back",disabled:busy,action:onBack}}/>
  <Text accessibilityRole="header" style={[s.line,{color:colors.text,fontWeight:"700"}]}>{day.name}</Text>
  <Text style={[s.line,{color:colors.muted}]}>{dateLabel} · {picked} selected {picked===1?"set":"sets"}</Text>
  <FitListRow name={editing?"Done editing":"Edit"} icon="create-outline" disabled={busy} onPress={()=>setEditing(!editing)}/>
  {day.exercises.map(e=>{
   const list=rows(e),count=list.filter(r=>!excluded.has(r.key)).length;
   return <View key={e.id} style={[s.section,{borderColor:colors.border}]}>
    <View style={s.row}>{check("Include "+e.name,count===list.length?true:count>0?"mixed":false,()=>select(list.map(r=>r.key),count!==list.length))}
     <Text style={{color:colors.text,fontWeight:"700",flex:1}}>{e.name}</Text>
    </View>
    {list.map((row,i)=>{
     const values=edits[row.key]??fields(row.set),selected=!excluded.has(row.key);
     return <View key={row.key} style={s.row}>
      {check("Include "+e.name+" set "+(i+1),selected,()=>select([row.key],!selected))}
      {editing?<View style={s.inputs}>
       {(["weight","reps"] as const).map(field=><TextInput key={field} accessibilityLabel={e.name+" set "+(i+1)+(field==="weight"?" weight (lb)":" reps")}
        placeholder={field==="weight"?"Weight (lb)":"Reps"} placeholderTextColor={colors.muted} value={values[field]} keyboardType={field==="weight"?"decimal-pad":"number-pad"}
        onChangeText={text=>change(row,field,text)} editable={!busy&&selected} maxLength={18} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>)}
      </View>:<Text style={{color:colors.text,flex:1}}>Set {i+1} · {values.weight?(Number.isFinite(Number(values.weight))?formatFitWeight(Number(values.weight))+" lb":values.weight):"Weight not set"} · {values.reps?values.reps+" reps":"Reps not set"}</Text>}
     </View>;
    })}
   </View>;
  })}
  {error?<Text accessibilityLiveRegion="polite" style={[s.line,{color:colors.text}]}>{error}</Text>:null}
  <FitListRow name="Save" icon="checkmark" disabled={busy||!picked} onPress={()=>void save()}/>
 </View>;
}
const s=StyleSheet.create({page:{gap:8},line:{paddingHorizontal:10,paddingVertical:4},section:{borderWidth:1,borderRadius:6,marginHorizontal:6,padding:4},
 row:{flexDirection:"row",alignItems:"center",gap:6},check:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},
 inputs:{flex:1,flexDirection:"row",gap:6},input:{flex:1,minWidth:0,minHeight:44,paddingHorizontal:6,borderWidth:1,borderRadius:5}});
