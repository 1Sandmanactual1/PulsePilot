import {draftFitWeight,formatFitWeight} from "@/lib/fit-weight-display";
import {useMemo,useRef,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {makeFitCopyPlan,type FitCopyExercise,type FitCopySet} from "@/lib/fit-copy-plan";
import {labelGuestDay} from "@/lib/guest-workout";
import {formatTimedDuration,readTimedFields,timedDistance} from "@/lib/fit-timed-sets";
import type {BrowseSet} from "@/lib/workout-browse";

type Draft={first:string;second:string};
const keyFor=(e:FitCopyExercise,i:number)=>JSON.stringify([e.key,i]);
const draftFor=(r:FitCopySet):Draft=>r.kind==="strength"?{first:draftFitWeight(r.weight),second:String(r.reps)}:
  {first:timedDistance(r.meters,"mi"),second:formatTimedDuration(r.seconds)};
function adjusted(r:FitCopySet,d?:Draft):FitCopySet {
  if(!d)return r;
  const initial=draftFor(r);
  if(r.kind==="strength"){
    const weight=Number(d.first),reps=Number(d.second);
    if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(d.first.trim())||weight>100000||
      !/^\d+$/.test(d.second.trim())||reps<1||reps>100000)throw Error("Enter a valid weight and a positive whole number of reps.");
    return {...r,weight:d.first===initial.first?r.weight:weight,reps};
  }
  const m=readTimedFields({time:d.second,distance:d.first},r.kind,"mi");
  return {...r,...m,meters:d.first===initial.first?r.meters:m.meters};
}
export function FitCopyWorkout({rows,source,target,cancel,copy,unavailable}:{
  rows:readonly BrowseSet[];source:string;target:string;cancel:()=>void;
  copy:(source:string,exercises:readonly FitCopyExercise[])=>Promise<void>;unavailable?:boolean;
}){
  const {colors}=useGuestAppearance();
  const plan=useMemo(()=>makeFitCopyPlan(rows,source),[rows,source]);
  const [off,setOff]=useState<Set<string>>(()=>new Set());
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [edit,setEdit]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const writing=useRef(false);
  const picked=plan.exercises.reduce((n,e)=>n+e.sets.filter((_,i)=>!off.has(keyFor(e,i))).length,0);
  function check(keys:string[],on:boolean){setOff(old=>{const next=new Set(old);for(const k of keys)on?next.delete(k):next.add(k);return next;});}
  function box(label:string,on:boolean|"mixed",action:()=>void){
    return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{checked:on,disabled:busy}} aria-checked={on} disabled={busy} onPress={action}
      style={s.check}><Text style={{color:on?colors.action:colors.muted,fontSize:21}}>{on==="mixed"?"◩":on?"☑":"☐"}</Text></Pressable>;
  }
  function button(label:string,onPress:()=>void,disabled=busy){
    return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[s.button,{opacity:disabled?.5:1}]}><Text style={{color:colors.action,fontWeight:"700"}}>{label}</Text></Pressable>;
  }
  async function save(){
    if(writing.current||!picked||unavailable||source===target)return;
    writing.current=true;setBusy(true);setError("");
    try{
      const selected=plan.exercises.map(e=>({...e,sets:e.sets.flatMap((r,i)=>{
        const k=keyFor(e,i);
        if(off.has(k))return [];
        try{return [adjusted(r,drafts[k])];}
        catch(cause){setEdit(true);throw Error(e.name+", set "+(i+1)+": "+(cause as Error).message);}
      })})).filter(e=>e.sets.length);
      await copy(source,selected);
    }catch(e){setError(e instanceof Error?e.message:"Could not copy. Nothing was changed.");}
    finally{writing.current=false;setBusy(false);}
  }
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={[s.title,{color:colors.text}]}>Copy Workout</Text>
    <Text style={{color:colors.muted}}>From {labelGuestDay(source)} to {labelGuestDay(target)}</Text>
    {source===target?<Text style={{color:colors.text}}>Choose a different workout date.</Text>:null}
    {unavailable?<Text accessibilityRole="alert" style={{color:colors.text}}>Some workout history could not be read. Copy is disabled until it loads.</Text>:null}
    {!plan.exercises.length?<Text style={{color:colors.text}}>No completed sets with measurements on this date.</Text>:null}
    {plan.cannotCopy.map(e=><Text key={e.key} style={{color:colors.muted}}>{e.name} can’t be copied: {e.reason==="missing-details"?"set measurements are missing":"sets use incompatible measurements"}.</Text>)}
    {plan.exercises.map(e=>{
      const keys=e.sets.map((_,i)=>keyFor(e,i));
      const n=keys.filter(k=>!off.has(k)).length;
      return <View key={e.key} style={{gap:1}}>
        <View style={[s.row,{borderBottomWidth:2,borderColor:colors.action}]}>
          <Text style={[s.name,{color:colors.text}]}>{e.name}</Text>
          {box(e.name,n===keys.length?true:n===0?false:"mixed",()=>check(keys,n!==keys.length))}
        </View>
        {e.sets.map((row,i)=>{
          const k=keys[i],on=!off.has(k),display=drafts[k]??draftFor(row);
          const first=row.kind==="strength"?`Weight (${row.unit})`:"Distance (mi)";
          const second=row.kind==="strength"?"Reps":"Time";
          const field=(f:keyof Draft,label:string)=><TextInput accessibilityLabel={`${e.name} set ${i+1} ${label}`} value={display[f]} editable={!busy}
            onChangeText={v=>setDrafts(old=>({...old,[k]:{...(old[k]??draftFor(row)),[f]:v}}))}
            style={[s.input,{color:colors.text,borderColor:colors.border}]} keyboardType={label==="Time"?"default":"decimal-pad"}/>;
          return <View key={k} style={[s.row,{borderBottomWidth:1,borderColor:colors.border}]}>
            <Text style={{color:colors.muted,minWidth:20}}>{i+1}.</Text>
            <View style={s.measures}>
              {edit&&on?<>{row.kind!=="time-only"?field("first",first):null}{field("second",second)}</>:
                <Text style={{color:colors.text}}>{row.kind==="strength"?`${drafts[k]?display.first:formatFitWeight(row.weight)} ${row.unit} × ${display.second} reps`:row.kind==="distance-time"?`${display.first} mi · ${display.second}`:display.second}</Text>}
              {row.note?<Text style={{color:colors.muted}}>{row.note}</Text>:null}
            </View>
            {box(`${e.name} set ${i+1}`,on,()=>check([k],!on))}
          </View>;
        })}
      </View>;
    })}
    {error?<Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>:null}
    <View style={s.actions}>{button("Cancel",cancel)}{button(edit?"Done":"Edit",()=>setEdit(!edit),busy||!picked)}
      {button(busy?"Copying…":"Copy",()=>void save(),busy||!picked||unavailable||source===target)}</View>
  </View>;
}
const s=StyleSheet.create({title:{fontWeight:"700",fontSize:20},name:{fontWeight:"700",flex:1},row:{flexDirection:"row",alignItems:"center",minHeight:43,gap:8},
  check:{width:44,minHeight:42,justifyContent:"center",alignItems:"center"},button:{padding:11,minHeight:44,justifyContent:"center"},
  actions:{flexDirection:"row",justifyContent:"space-between"},measures:{flex:1,gap:4,paddingVertical:4},input:{borderWidth:1,borderRadius:4,padding:6}});
