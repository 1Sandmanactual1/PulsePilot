import {readWeightIncrement,type WeightIncrementSetting} from "@/lib/fit-weight-increment";
import {validRestSeconds} from "@/lib/fit-rest-countdown";
import {useEffect,useRef,useState} from "react";
import {KeyboardAvoidingView,Modal,Platform,ScrollView,Text,TextInput,View} from "react-native";
import {FitCommand,FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {graphModes,trackExerciseNoteKey,exerciseRestPreferenceKey,type FitGraphMode} from "@/lib/fit-graph-default";
import {appStorage} from "@/lib/storage";

type GraphOptions={storageKey:string;choices:readonly FitGraphMode[];stored:FitGraphMode|null;
 unreadable:boolean;onSaved:(mode:FitGraphMode|null)=>void};

export function FitTrackNotes({scope,exerciseId,legacyManualLedgerName,exerciseName,weightIncrement,disabled=false}:{scope:string;exerciseId?:string;legacyManualLedgerName?:string;exerciseName:string;weightIncrement?:WeightIncrementSetting;disabled?:boolean}){
 const noteKey=trackExerciseNoteKey(scope,exerciseId,legacyManualLedgerName);
 const [openKey,setOpenKey]=useState<string|null>(null);
 if(!noteKey)return null;
 return <>
   <FitCommand small command={{label:"Exercise Notes",icon:"document-text-outline",disabled,action:()=>setOpenKey(noteKey)}}/>
   {openKey===noteKey?<FitDefaultGraphNotes key={noteKey} noteKey={noteKey} scope={scope} exerciseName={exerciseName} weightIncrement={weightIncrement} done={()=>setOpenKey(null)}/>:null}
 </>;
}

export function FitDefaultGraphNotes({noteKey,scope,exerciseName,done,graph,weightIncrement}:{noteKey:string;scope:string;exerciseName:string;done:()=>void;graph?:GraphOptions;weightIncrement?:WeightIncrementSetting}){
 const [note,setNote]=useState<{saved:string;draft:string}|null>(null);
 const [noteError,setNoteError]=useState("");
 const locked=useRef(false);
 useEffect(()=>{
   let active=true;
   void appStorage.getItem(noteKey).then(value=>{if(active)setNote({saved:value??"",draft:value??""});})
     .catch(()=>{if(active)setNoteError("The exercise note could not be read. No saved note was changed.");});
   return()=>{active=false;};
 },[noteKey]);
 async function saveNote(){
   if(locked.current||!note||note.saved===note.draft)return;
   locked.current=true;setBusy(true);setNoteError("");
   try{
     if(note.draft)await appStorage.setItem(noteKey,note.draft);
     else await appStorage.removeItem(noteKey);
     done();
   }catch{setNoteError("Could not save the exercise note. Try again.");}
   finally{locked.current=false;setBusy(false);}
 }

 const restKey=exerciseRestPreferenceKey(scope,noteKey);
 const [rest,setRest]=useState<{value:string;bad?:boolean}|null>(null);
 const [restDraft,setRestDraft]=useState<string|null>(null),[restError,setRestError]=useState("");
 const restValid=restDraft!==null&&(restDraft===""||validRestSeconds(restDraft)!==null);
 useEffect(()=>{
   if(!restKey)return;
   let active=true;
   void appStorage.getItem(restKey).then(raw=>{
     if(active)setRest(raw===null?{value:""}:validRestSeconds(raw)!==null?{value:raw}:{value:"",bad:true});
   }).catch(()=>{if(active)setRest({value:"",bad:true});});
   return()=>{active=false;};
 },[restKey]);
 async function saveRest(){
   if(locked.current||!restKey||!rest||rest.bad||restDraft===null||!restValid)return;
   const seconds=validRestSeconds(restDraft);
   locked.current=true;setBusy(true);setRestError("");
   try{
     if(seconds===null)await appStorage.removeItem(restKey);
     else await appStorage.setItem(restKey,String(seconds));
     setRest({value:seconds===null?"":String(seconds)});setRestDraft(null);
   }catch{setRestError("Could not save the rest time. Try again.");}
   finally{locked.current=false;setBusy(false);}
 }
 const [weightDraft,setWeightDraft]=useState<string|null>(null),[weightError,setWeightError]=useState("");
 const weightValid=weightDraft!==null&&(weightDraft===""||readWeightIncrement(weightDraft)!==null);
 async function saveWeightIncrement(){
   if(locked.current||!weightIncrement||weightIncrement.bad||weightIncrement.loading||weightDraft===null||!weightValid)return;
   const value=readWeightIncrement(weightDraft);
   locked.current=true;setBusy(true);setWeightError("");
   try{
     if(value===null)await appStorage.removeItem(weightIncrement.key);
     else await appStorage.setItem(weightIncrement.key,value);
     weightIncrement.update(value);setWeightDraft(null);
   }catch{setWeightError("Could not save the weight increment. Try again.");}
   finally{locked.current=false;setBusy(false);}
 }
 const {colors}=useGuestAppearance();
 const dirty=!!note&&note.saved!==note.draft;
 const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(mode:FitGraphMode|null){
   if(locked.current||dirty||restDraft!==null||weightDraft!==null||!graph||graph.unreadable||(mode!==null&&!graph.choices.includes(mode)))return;
   locked.current=true;
   setBusy(true);setError("");
   try{await appStorage.setItem(graph.storageKey,mode??"automatic");graph.onSaved(mode);setPicker(false);}
   catch{setError("Could not save this default graph. Try again.");}
   finally{locked.current=false;setBusy(false);}
 }
 const dismiss=()=>{if(!locked.current)done();};
 return <Modal visible transparent animationType="none" onRequestClose={dismiss}>
  <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"#0009"}}>
   <View accessibilityViewIsModal style={{padding:12,gap:9,borderRadius:10,width:"100%",maxWidth:480,maxHeight:"85%",backgroundColor:colors.card}}>
    <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:"700"}}>Exercise Notes</Text>
    <Text style={{color:colors.muted}}>{exerciseName}</Text>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:9}}>
     {note?<TextInput accessibilityLabel="Exercise note" placeholder="Form cues, machine settings, or a link"
       placeholderTextColor={colors.muted} value={note.draft} editable={!busy&&restDraft===null&&weightDraft===null} onChangeText={draft=>setNote({...note,draft})}
       multiline maxLength={8000} textAlignVertical="top"
       style={{padding:12,minHeight:120,color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6}}/>:
       noteError?null:<Text style={{color:colors.muted}}>Loading exercise note…</Text>}
     <Text style={{color:colors.muted}}>Saved on this device for this exercise, not on individual sets.</Text>
     {noteError?<Text accessibilityRole="alert" style={{color:colors.text}}>{noteError}</Text>:null}
     {weightIncrement?<><FitListRow name="Weight Increment" sub={weightIncrement.loading?"Loading…":weightIncrement.bad?"Unavailable":(weightIncrement.value??"1")+" "+weightIncrement.unit}
       disabled={busy||dirty||restDraft!==null||weightDraft!==null||weightIncrement.loading||weightIncrement.bad}
       onPress={()=>{setPicker(false);setWeightError("");setWeightDraft(weightIncrement.value??"");}}/>
      {weightDraft!==null?<><TextInput accessibilityLabel={`Weight increment in ${weightIncrement.unit}`} keyboardType="decimal-pad" maxLength={9}
       placeholder={`1 ${weightIncrement.unit}`} placeholderTextColor={colors.muted} value={weightDraft}
       editable={!busy} onChangeText={setWeightDraft} style={{color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6,padding:12}}/>
       <Text style={{color:colors.muted}}>Use up to four decimal places. Leave blank for the default of 1 {weightIncrement.unit}.</Text>
       {!weightValid?<Text accessibilityRole="alert" style={{color:colors.text}}>Enter a positive increment up to 1000 {weightIncrement.unit}.</Text>:null}
       {weightError?<Text accessibilityRole="alert" style={{color:colors.text}}>{weightError}</Text>:null}
       <View style={{flexDirection:"row",flexWrap:"wrap",gap:8,justifyContent:"flex-end"}}>
        <FitCommand command={{label:"Cancel increment",disabled:busy,action:()=>{setWeightDraft(null);setWeightError("");}}}/>
        <FitCommand command={{label:"Save increment",disabled:busy||!weightValid,action:()=>void saveWeightIncrement()}}/>
       </View>
      </>:null}
     </>:null}
     {restKey?<><FitListRow name="Rest Time" sub={rest?(rest.bad?"Unavailable":rest.value?rest.value+" seconds":"Last-used timer"):"Loading…"}
       disabled={busy||dirty||weightDraft!==null||!rest||rest.bad||restDraft!==null} onPress={()=>{setPicker(false);setRestError("");setRestDraft(rest?.value??"");}}/>
      {restDraft!==null?<><TextInput accessibilityLabel="Default rest seconds" keyboardType="number-pad" maxLength={4}
       placeholder="Last-used timer" placeholderTextColor={colors.muted} value={restDraft}
       editable={!busy} onChangeText={setRestDraft} style={{color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6,padding:12}}/>
       <Text style={{color:colors.muted}}>Enter 1 to 3600 seconds. Leave blank to use your last-used timer.</Text>
       {!restValid?<Text accessibilityRole="alert" style={{color:colors.text}}>Enter a whole number from 1 to 3600.</Text>:null}
       {restError?<Text accessibilityRole="alert" style={{color:colors.text}}>{restError}</Text>:null}
       <View style={{flexDirection:"row",gap:8,justifyContent:"flex-end"}}>
        <FitCommand command={{label:"Cancel rest time",disabled:busy,action:()=>{setRestDraft(null);setRestError("");}}}/>
        <FitCommand command={{label:"Save rest time",disabled:busy||!restValid,action:()=>void saveRest()}}/>
       </View>
      </>:null}
     </>:null}
     {graph?<><FitListRow name="Default Graph" sub={graph.stored?graphModes[graph.stored]+(graph.choices.includes(graph.stored)?"":" (unavailable)"):"Automatic"}
       onPress={()=>setPicker(!picker)} disabled={busy||dirty||restDraft!==null||weightDraft!==null||graph.unreadable}/>
      <Text style={{color:colors.muted}}>{dirty?"Save or cancel your note before changing the default graph.":"Graph choices apply immediately."}</Text>
      {picker&&!dirty&&restDraft===null&&weightDraft===null?<><FitListRow name="Automatic" selected={!graph.stored} disabled={busy} onPress={()=>void save(null)}/>
       {graph.choices.map(mode=><FitListRow key={mode} name={graphModes[mode]} selected={graph.stored===mode} disabled={busy} onPress={()=>void save(mode)}/>)}</>:null}
      {graph.unreadable||error?<Text accessibilityRole="alert" style={{color:colors.text}}>{error||"The default graph could not be read. No saved preference was changed."}</Text>:null}
     </>:null}
    </ScrollView>
    {dirty?<View style={{flexDirection:"row",gap:8,justifyContent:"flex-end"}}>
      <FitCommand command={{label:"Cancel",disabled:busy,action:dismiss}}/>
      <FitCommand command={{label:"Save note",disabled:busy,action:()=>void saveNote()}}/>
    </View>:<FitListRow name="Done" onPress={dismiss} disabled={busy}/>}
   </View>
  </KeyboardAvoidingView>
 </Modal>;
}
