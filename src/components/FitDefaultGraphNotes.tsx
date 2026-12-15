import {useState} from "react";
import {Modal,ScrollView,Text,View} from "react-native";
import {FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {graphModes,type FitGraphMode} from "@/lib/fit-graph-default";
import {appStorage} from "@/lib/storage";

export function FitDefaultGraphNotes({storageKey,choices,stored,unreadable,done,onSaved}:{storageKey:string;
 choices:readonly FitGraphMode[];stored:FitGraphMode|null;unreadable:boolean;done:()=>void;onSaved:(mode:FitGraphMode|null)=>void;
}){
 const {colors}=useGuestAppearance();
 const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(mode:FitGraphMode|null){
   if(busy||unreadable||(mode!==null&&!choices.includes(mode)))return;
   setBusy(true);setError("");
   try{await appStorage.setItem(storageKey,mode??"automatic");onSaved(mode);setPicker(false);}
   catch{setError("Could not save this default graph. Try again.");}
   finally{setBusy(false);}
 }
 return <Modal visible transparent animationType="none" onRequestClose={()=>{if(!busy)done();}}>
  <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"#0009"}}>
   <View accessibilityViewIsModal style={{padding:12,gap:9,borderRadius:10,width:"100%",maxWidth:480,maxHeight:"85%",backgroundColor:colors.card}}>
    <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:"700"}}>Exercise Notes</Text>
    <Text style={{color:colors.muted}}>Choose which graph opens for this exercise. Changes made while viewing a graph are temporary.</Text>
    <FitListRow name="Default Graph" sub={stored?graphModes[stored]+(choices.includes(stored)?"":" (unavailable)"):"Automatic"} onPress={()=>setPicker(!picker)} disabled={busy||unreadable}/>
    {picker?<ScrollView><FitListRow name="Automatic" selected={!stored} disabled={busy} onPress={()=>void save(null)}/>
      {choices.map(mode=><FitListRow key={mode} name={graphModes[mode]} selected={stored===mode} disabled={busy} onPress={()=>void save(mode)}/>)}</ScrollView>:null}
    {unreadable||error?<Text accessibilityRole="alert" style={{color:colors.text}}>{error||"The default graph could not be read. No saved preference was changed."}</Text>:null}
    <FitListRow name="Done" onPress={done} disabled={busy}/>
   </View>
  </View>
 </Modal>;
}
