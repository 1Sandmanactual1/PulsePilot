import {useEffect,useRef,useState} from "react";
import {KeyboardAvoidingView,Modal,Platform,ScrollView,Text,TextInput,View} from "react-native";
import {FitCommand,FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {graphModes,safeExerciseNoteKey,safeLegacyManualExerciseNoteKey,type FitGraphMode} from "@/lib/fit-graph-default";
import {appStorage} from "@/lib/storage";

type GraphOptions={storageKey:string;choices:readonly FitGraphMode[];stored:FitGraphMode|null;
 unreadable:boolean;onSaved:(mode:FitGraphMode|null)=>void};

export function FitTrackNotes({scope,exerciseId,legacyManualLedgerName,exerciseName,disabled=false}:{scope:string;exerciseId?:string;legacyManualLedgerName?:string;exerciseName:string;disabled?:boolean}){
 const noteKey=exerciseId?safeExerciseNoteKey(scope,exerciseId):safeLegacyManualExerciseNoteKey(scope,legacyManualLedgerName);
 const [openKey,setOpenKey]=useState<string|null>(null);
 if(!noteKey)return null;
 return <>
   <FitCommand small command={{label:"Exercise Notes",icon:"document-text-outline",disabled,action:()=>setOpenKey(noteKey)}}/>
   {openKey===noteKey?<FitDefaultGraphNotes key={noteKey} noteKey={noteKey} exerciseName={exerciseName} done={()=>setOpenKey(null)}/>:null}
 </>;
}

export function FitDefaultGraphNotes({noteKey,exerciseName,done,graph}:{noteKey:string;exerciseName:string;done:()=>void;graph?:GraphOptions}){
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

 const {colors}=useGuestAppearance();
 const dirty=!!note&&note.saved!==note.draft;
 const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(mode:FitGraphMode|null){
   if(locked.current||dirty||!graph||graph.unreadable||(mode!==null&&!graph.choices.includes(mode)))return;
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
       placeholderTextColor={colors.muted} value={note.draft} editable={!busy} onChangeText={draft=>setNote({...note,draft})}
       multiline maxLength={8000} textAlignVertical="top"
       style={{padding:12,minHeight:120,color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6}}/>:
       noteError?null:<Text style={{color:colors.muted}}>Loading exercise note…</Text>}
     <Text style={{color:colors.muted}}>Saved on this device for this exercise, not on individual sets.</Text>
     {noteError?<Text accessibilityRole="alert" style={{color:colors.text}}>{noteError}</Text>:null}
     {graph?<><FitListRow name="Default Graph" sub={graph.stored?graphModes[graph.stored]+(graph.choices.includes(graph.stored)?"":" (unavailable)"):"Automatic"}
       onPress={()=>setPicker(!picker)} disabled={busy||dirty||graph.unreadable}/>
      <Text style={{color:colors.muted}}>{dirty?"Save or cancel your note before changing the default graph.":"Graph choices apply immediately."}</Text>
      {picker&&!dirty?<><FitListRow name="Automatic" selected={!graph.stored} disabled={busy} onPress={()=>void save(null)}/>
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
