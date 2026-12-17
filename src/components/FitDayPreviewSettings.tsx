import {useEffect,useRef,useState} from "react";
import {KeyboardAvoidingView,Modal,Platform,ScrollView,Switch,Text,TextInput,View} from "react-native";
import {FitCommand,FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {defaultFitDayPreview,fitDayPreviewKey,parseFitDayPreview,readFitDayPreview,type FitDayPreview} from "@/lib/fit-day-preview";
import {appStorage} from "@/lib/storage";

export function useFitDayPreview(scope:string){
 const key=fitDayPreviewKey(scope);
 const [loaded,setLoaded]=useState<{key:string;value:FitDayPreview;unavailable?:boolean}|null>(null);
 useEffect(()=>{
   if(!key)return;
   let active=true;
   void appStorage.getItem(key).then(readFitDayPreview).then(value=>{
     if(active)setLoaded({key,value});
   }).catch(()=>{if(active)setLoaded({key,value:defaultFitDayPreview,unavailable:true});});
   return()=>{active=false;};
 },[key]);
 const current=loaded?.key===key?loaded:null;
 const save=async(value:FitDayPreview)=>{
   if(!key||!current||current.unavailable)throw Error("Preview settings are unavailable.");
   await appStorage.setItem(key,JSON.stringify(value));
   setLoaded({key,value});
 };
 return {value:current?.value??defaultFitDayPreview,ready:!!current&&!current.unavailable,save};
}

export function FitDayPreviewSettings({preview,onSave,onClose}:{
 preview:FitDayPreview;onSave:(value:FitDayPreview)=>Promise<void>;onClose:()=>void;
}){
 const {colors}=useGuestAppearance();
 const [limit,setLimit]=useState(String(preview.limit)),[order,setOrder]=useState(preview.order);
 const [skipEmpty,setSkipEmpty]=useState(preview.skipEmptyDates===true);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const saving=useRef(false);
 const valid=parseFitDayPreview(limit,order,skipEmpty);
 const close=()=>{if(!saving.current)onClose();};
 async function save(){
   if(!valid||saving.current)return;
   setBusy(true);setError("");saving.current=true;
   try{await onSave(valid);onClose();}
   catch{setError("Could not save the set preview. Your workout was not changed.");}
   finally{saving.current=false;setBusy(false);}
 }
 return <Modal visible transparent animationType="none" onRequestClose={close}>
  <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"#0009"}}>
   <View accessibilityViewIsModal style={{padding:12,gap:8,borderRadius:10,width:"100%",maxWidth:480,maxHeight:"85%",backgroundColor:colors.card}}>
    <Text accessibilityRole="header" style={{fontWeight:"800",fontSize:20,color:colors.text}}>Set preview</Text>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:7}}>
     <Text style={{color:colors.muted}}>Choose how many sets each exercise shows in the Training day view. Open an exercise to see all its sets.</Text>
     <Text style={{color:colors.text,fontWeight:"700"}}>Sets to show (1–10)</Text>
     <TextInput accessibilityLabel="Sets to show" value={limit} editable={!busy} keyboardType="number-pad" maxLength={2} onChangeText={setLimit}
       style={{padding:10,minHeight:44,color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:6}}/>
     {!valid?<Text accessibilityRole="alert" style={{color:colors.text}}>Enter a whole number from 1 to 10.</Text>:null}
     <FitListRow name="First sets" selected={order==="first"} disabled={busy} onPress={()=>setOrder("first")}/>
     <FitListRow name="Last sets" selected={order==="last"} disabled={busy} onPress={()=>setOrder("last")}/>
     {Platform.OS==="web"?<>
       <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:7,gap:8}}>
        <Text style={{fontWeight:"700",color:colors.text}}>Skip empty dates</Text>
        <Switch accessibilityLabel="Skip empty dates" value={skipEmpty} onValueChange={setSkipEmpty} disabled={busy}/>
       </View>
       <Text style={{color:colors.muted}}>Training arrows and swipes skip days without a workout or plan. Calendar can still open any date.</Text>
     </>:null}
     {error?<Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>:null}
    </ScrollView>
    <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"flex-end",gap:8}}>
     <FitCommand command={{label:"Cancel",disabled:busy,action:close}}/>
     <FitCommand command={{label:"Save",disabled:busy||!valid,action:()=>void save()}}/>
    </View>
   </View>
  </KeyboardAvoidingView>
 </Modal>;
}
