import {FitRoutineLogReview} from "@/components/FitRoutineLogReview";
import {FitRoutineDragHandle} from "@/components/FitRoutineDragHandle";
import {moveRoutineExercise,type RoutineRowBounds} from "@/lib/fit-routine-order";
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Modal,ScrollView,TextInput,View,Text,StyleSheet} from "react-native";
import {FitCommand,FitListRow,FitPickerHeader} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {exerciseCategoryOrder} from "@/data/exercise-library";
import {appStorage} from "@/lib/storage";
import {readRoutineBook,routineStorageKey,saveRoutine,templateInput,type Routine,type RoutineDay,type RoutineExercise} from "@/lib/training-routines";

type Choice=Pick<RoutineExercise,"name"|"id"|"category">;
type Panel="list"|"edit"|"picker"|"sets"|"run";
const uuid=()=>globalThis.crypto?.randomUUID?.()??`routine-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fresh=():Routine=>({id:uuid(),name:"",days:[{id:uuid(),name:"Day 1",exercises:[]}]});
type Props={scope:string;dateLabel:string;choices:readonly Choice[];initial?:string;onBack:()=>void;onAllExercises:()=>void;onSelect:(id:string)=>void;onApply:(day:RoutineDay)=>Promise<boolean>;legacy?:ReactNode};
export function TrainingRoutineEditor({scope,dateLabel,choices,initial,onBack,onAllExercises,onSelect,onApply,legacy}:Props){
 const {colors}=useGuestAppearance(),[book,setBook]=useState<Routine[]>([]),[panel,setPanel]=useState<Panel>("list");
 const [status,setStatus]=useState<"loading"|"ready"|"error">("loading"),[notice,setNotice]=useState("");
 const [draft,setDraft]=useState<Routine|null>(null),[source,setSource]=useState<Routine|null>(null),[dayId,setDayId]=useState("");
 const [review,setReview]=useState<{scope:string;dateLabel:string;day:RoutineDay}|null>(null);
 const [entry,setEntry]=useState<RoutineExercise|null>(null),[setFields,setSetFields]=useState<Array<{weight:string;reps:string}>>([]);
 const [query,setQuery]=useState(""),[category,setCategory]=useState(""),[limit,setLimit]=useState(45),[busy,setBusy]=useState(false);
 const rowViews=useRef(new Map<string,View>());
 const rowKey=(did:string,eid:string)=>JSON.stringify([did,eid]);
 function measureDay(day:RoutineDay,done:(rows:RoutineRowBounds[])=>void){
  void Promise.all(day.exercises.map(e=>new Promise<RoutineRowBounds|null>(resolve=>{
    const row=rowViews.current.get(rowKey(day.id,e.id));
    if(!row){resolve(null);return;}
    row.measureInWindow((x,y,w,h)=>resolve(w>0&&h>0?{id:e.id,top:y,height:h}:null));
  }))).then(rows=>done(rows.filter((r):r is RoutineRowBounds=>r!==null)));
 }
 function reorder(did:string,eid:string,target:string){
   if(gate.current)return;
   patchDay(did,d=>{
     const next=moveRoutineExercise(d.exercises,eid,target);
     return next?{...d,exercises:next}:d;
   });
 }
 const gate=useRef(false);
 const returnFromNew=useRef<Routine|null>(null);
 useEffect(()=>{
  let active=true;
  void appStorage.getItem(routineStorageKey(scope)).then(readRoutineBook).then(records=>{
   if(!active)return;setBook(records);setStatus("ready");
   if(initial==="new"){setDraft(fresh());setPanel("edit");}
   else if(initial){const selected=records.find(r=>r.id===initial);if(selected){setDraft(selected);setPanel("run");onSelect(selected.id);}else onAllExercises();}
  }).catch(()=>{if(active){setStatus("error");setNotice("Saved routines couldn’t be read. No routine was changed.");}});
  return ()=>{active=false;};
 },[scope,initial]);
 const day=draft?.days.find(d=>d.id===dayId);
 const matches=useMemo(()=>{
  const typed=query.trim().toLowerCase();
  return choices.filter(c=>(!category||c.category===category)&&(!typed||c.name.toLowerCase().includes(typed)));
 },[choices,category,query]);
 const patchDay=(id:string,patch:(day:RoutineDay)=>RoutineDay)=>setDraft(prev=>prev?{...prev,days:prev.days.map(d=>d.id===id?patch(d):d)}:prev);
 const input=(label:string,value:string,change:(v:string)=>void,key?:string,numeric=false)=> <TextInput key={key}
  accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted} editable={!busy}
  value={value} onChangeText={change} maxLength={numeric?18:90} keyboardType={numeric?"decimal-pad":"default"}
  style={[s.input,{color:colors.text,borderColor:colors.border}]}/>;
 function edit(r:Routine|null){returnFromNew.current=!r&&panel==="run"?draft:null;setSource(r);setDraft(r??fresh());setNotice("");setPanel("edit");}
 function pick(d:RoutineDay){setDayId(d.id);setQuery("");setCategory("");setLimit(45);setNotice("");setPanel("picker");}
 function sets(e:RoutineExercise){setEntry(e);setSetFields(e.sets.map(v=>({weight:v.weightLb===undefined?"":String(v.weightLb),reps:v.reps===undefined?"":String(v.reps)})));setNotice("");setPanel("sets");}
 function saveExercise(skip=false){
  if(!entry||!day)return;
  const parsed=skip?[]:setFields.map(e=>templateInput(e.weight,e.reps));
  if(parsed.some(x=>x===null)){setNotice("Enter a nonnegative weight and positive whole reps, or leave a field blank.");return;}
  patchDay(day.id,d=>({...d,exercises:d.exercises.some(e=>e.id===entry.id)?
    d.exercises.map(e=>e.id===entry.id?{...entry,sets:parsed.filter(x=>x!==null)}:e):[...d.exercises,{...entry,sets:parsed.filter(x=>x!==null)}]}));
  setNotice("");setPanel("edit");
 }
 async function persist(){
  if(!draft||status!=="ready"||gate.current)return;
  if(!draft.name.trim()||draft.days.some(d=>!d.name.trim())){setNotice("Enter a name for the routine and each day.");return;}
  gate.current=true;setBusy(true);setNotice("");
  try{
   const record={...draft,name:draft.name.trim(),days:draft.days.map(d=>({...d,name:d.name.trim()}))};
   const next=await saveRoutine(appStorage,scope,record,source);setBook(next);setDraft(record);setSource(null);returnFromNew.current=null;setPanel("run");onSelect(record.id);
  }catch(e){setNotice(e instanceof Error?e.message:"Routine not saved.");}
  finally{gate.current=false;setBusy(false);}
 }
 function back(){
  if(busy)return;setNotice("");
  if(panel==="list")onBack();
  else if(panel==="sets"||panel==="picker")setPanel("edit");
  else if(panel==="edit"&&(source||returnFromNew.current)){setDraft(source??returnFromNew.current);returnFromNew.current=null;setPanel("run");}
  else if(initial)onBack();
  else setPanel("list");
 }
 const label=panel==="list"?"Routines":panel==="edit"?(source?"Edit Routine":"New Routine"):
  panel==="picker"?(category||"Select Exercise"):panel==="sets"?"Predefined Sets":draft?.name||"Routine";
 if(review?.scope===scope&&review.dateLabel===dateLabel){
  return <FitRoutineLogReview key={JSON.stringify([scope,dateLabel,review.day.id])} day={review.day}
   dateLabel={dateLabel} onBack={()=>setReview(null)} onSave={onApply}/>;
 }
 return <View style={[s.page,{backgroundColor:colors.card}]}>
  <FitPickerHeader title={label} back={{label:"Back from "+label,icon:"chevron-back",disabled:busy,action:back}}
   onRoutine={panel==="run"&&!busy?()=>{setNotice("");setPanel("list");}:undefined}
   routineItems={panel==="run"?[{label:"All Exercises",action:onAllExercises},{label:"Create New Routine",icon:"add",action:()=>edit(null)},
    ...book.map(r=>({label:"Routine: "+r.name,action:()=>{setSource(null);setDraft(r);setNotice("");onSelect(r.id);}}))]:[]}
   addLabel={panel==="run"?"Edit Routine":"Create routine"}
   addIcon={panel==="run"?"create-outline":"add"}
   onAdd={status!=="ready"||busy?undefined:panel==="list"?()=>edit(null):panel==="run"&&draft?()=>edit(draft):undefined}/>
  {notice?<Text accessibilityLiveRegion="polite" style={[s.description,{color:colors.text}]}>{notice}</Text>:null}
  {status==="loading"?<Text style={{color:colors.muted}}>Loading routines…</Text>:null}
  {panel==="list"&&status==="ready"?<>
   <FitListRow name="Create New Routine" icon="add" onPress={()=>edit(null)}/>
   {book.map(r=><FitListRow key={r.id} name={r.name} sub={`${r.days.length} ${r.days.length===1?"day":"days"}`} onPress={()=>{setSource(null);setDraft(r);setPanel("run");onSelect(r.id);}}/>)}
   {legacy}
  </>:null}
  {(panel==="edit"||panel==="sets")&&draft?<>
   {input("Routine name",draft.name,value=>setDraft({...draft,name:value}))}
   <TextInput accessibilityLabel="Routine notes" placeholder="Notes (optional)" placeholderTextColor={colors.muted}
     editable={!busy} multiline maxLength={1500} value={draft.notes??""}
     onChangeText={notes=>setDraft({...draft,notes})} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>
   {draft.days.map(d=><View key={d.id} style={[s.section,{borderColor:colors.border}]}>
    {input("Routine day name",d.name,value=>patchDay(d.id,x=>({...x,name:value})))}
    {d.exercises.map((e,index)=><View key={e.id} collapsable={false} ref={row=>{
      const key=rowKey(d.id,e.id);if(row)rowViews.current.set(key,row);else rowViews.current.delete(key);
     }} style={s.exerciseRow}>
     <View style={s.exerciseHead}>
      <FitRoutineDragHandle name={e.name} disabled={busy||panel!=="edit"||d.exercises.length<2} measure={done=>measureDay(d,done)} move={target=>reorder(d.id,e.id,target)}/>
      <View style={{flex:1,minWidth:0}}>
       <FitListRow name={e.name} sub={e.sets.length?`${e.sets.length} predefined sets`:"Log sets as you go"} disabled={busy} onPress={()=>{setDayId(d.id);sets(e);}}/>
      </View>
     <View style={s.orderActions}>
      <FitCommand small command={{label:`Move ${e.name} up`,icon:"chevron-up",disabled:busy||index===0,action:()=>{const target=d.exercises[index-1];if(target)reorder(d.id,e.id,target.id);}}}/>
      <FitCommand small command={{label:`Move ${e.name} down`,icon:"chevron-down",disabled:busy||index===d.exercises.length-1,action:()=>{const target=d.exercises[index+1];if(target)reorder(d.id,e.id,target.id);}}}/>
     </View>
     </View>
     <FitListRow name={`Remove ${e.name} from ${d.name}`} disabled={busy} onPress={()=>patchDay(d.id,x=>({...x,exercises:x.exercises.filter(v=>v.id!==e.id)}))}/>
    </View>)}
    <FitListRow name={`Add exercise to ${d.name.trim()||"this day"}`} icon="add" disabled={d.exercises.length>=60||busy} onPress={()=>pick(d)}/>
    {draft.days.length>1?<FitListRow name={`Remove ${d.name} section`} disabled={busy} onPress={()=>setDraft({...draft,days:draft.days.filter(x=>x.id!==d.id)})}/>:null}
   </View>)}
   <FitListRow name="Create a New Day" icon="add" disabled={busy||draft.days.length>=30} onPress={()=>{
    let n=draft.days.length+1;while(draft.days.some(x=>x.name.toLowerCase()===`day ${n}`))n++;
    setDraft({...draft,days:[...draft.days,{id:uuid(),name:`Day ${n}`,exercises:[]}]});
   }}/>
   <FitListRow name="Save Routine" icon="checkmark" disabled={busy} onPress={()=>void persist()}/>
  </>:null}
  {panel==="picker"&&day?<>
   {input("Search routine exercises",query,v=>{setLimit(45);setQuery(v);})}
   {(!category&&!query.trim())?exerciseCategoryOrder.filter(c=>choices.some(e=>e.category===c)).map(c=><FitListRow key={c} name={c} onPress={()=>{setCategory(c);setLimit(45);}}/>):null}
   {category?<FitListRow name="All categories" onPress={()=>{setCategory("");setLimit(45);}}/>:null}
   {(category||query.trim())?matches.slice(0,limit).map(e=><FitListRow key={e.id} name={e.name}
    disabled={day.exercises.some(x=>x.id===e.id||x.name.trim().toLowerCase()===e.name.trim().toLowerCase())}
    onPress={()=>sets({...e,sets:[]})}/>):null}
   {(category||query.trim())&&matches.length>limit?<FitListRow name="Show more exercises" onPress={()=>setLimit(limit+60)}/>:null}
  </>:null}
  {panel==="sets"&&entry?<Modal visible transparent animationType="none" onRequestClose={back}>
   <View style={s.overlay}><View accessibilityViewIsModal style={[s.dialog,{backgroundColor:colors.card,borderColor:colors.border}]}>
    <ScrollView contentContainerStyle={{paddingBottom:8}} keyboardShouldPersistTaps="handled">

   <Text accessibilityRole="header" style={[s.description,{color:colors.text}]}>{entry.name}</Text>
   <Text style={[s.description,{color:colors.muted}]}>Leave a field blank to use the last recorded value when available. Planned sets never count as completed.</Text>
   {setFields.map((item,index)=><View key={index} style={[s.section,{borderColor:colors.border}]}>
    {input(`Set ${index+1} weight (lb)`,item.weight,value=>setSetFields(prev=>prev.map((v,i)=>i===index?{...v,weight:value}:v)),undefined,true)}
    {input(`Set ${index+1} reps`,item.reps,value=>setSetFields(prev=>prev.map((v,i)=>i===index?{...v,reps:value}:v)),undefined,true)}
    <FitListRow name={`Remove predefined set ${index+1}`} onPress={()=>setSetFields(prev=>prev.filter((_,i)=>i!==index))}/>
   </View>)}
   <FitListRow name="Add Set" icon="add" disabled={setFields.length>=40} onPress={()=>setSetFields(list=>[...list,{weight:"",reps:""}])}/>
    {notice?<Text accessibilityLiveRegion="polite" style={[s.description,{color:colors.text}]}>{notice}</Text>:null}
    </ScrollView>
    <View style={s.dialogActions}>
      <FitCommand command={{label:"Cancel Predefined Sets",action:back}}/>
      <FitCommand command={{label:"Skip Predefined Sets",action:()=>saveExercise(true)}}/>
      <FitCommand command={{label:"Save Predefined Sets",action:()=>saveExercise()}}/>
    </View>
   </View></View>
  </Modal>:null}
  {panel==="run"&&draft?<>
   {draft.notes?<Text style={[s.description,{color:colors.muted}]}>{draft.notes}</Text>:null}
   <Text style={[s.description,{color:colors.muted}]}>Choose one routine day for {dateLabel}.</Text>
   {draft.days.map(d=><View key={d.id} style={[s.section,{borderColor:colors.border}]}>
    <Text accessibilityRole="header" style={[s.description,{color:colors.text}]}>{d.name}</Text>
    {d.exercises.map(e=><Text key={e.id} style={[s.description,{color:colors.muted}]}>{e.name}{e.sets.length?` · ${e.sets.length} planned sets`:""}</Text>)}
    <FitListRow name={`Log ${d.name} as planned`} disabled={busy||!d.exercises.length} icon="add" onPress={()=>setReview({scope,dateLabel,day:d})}/>
   </View>)}
  </>:null}
 </View>;
}
const s=StyleSheet.create({exerciseRow:{gap:2,paddingVertical:4},exerciseHead:{flexDirection:"row",gap:6,alignItems:"center"},orderActions:{flexDirection:"row",alignItems:"center",gap:2},overlay:{flex:1,alignItems:"center",justifyContent:"center",padding:12,backgroundColor:"rgba(0,0,0,0.6)"},dialog:{width:"100%",maxWidth:460,maxHeight:"86%",borderWidth:1,borderRadius:8,paddingVertical:8},dialogActions:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-around"},page:{gap:8},section:{borderWidth:1,marginHorizontal:6,paddingVertical:6,gap:4},input:{marginHorizontal:8,minHeight:44,paddingHorizontal:10,borderBottomWidth:1,fontSize:15},description:{paddingHorizontal:10,paddingVertical:4,fontSize:14}});
