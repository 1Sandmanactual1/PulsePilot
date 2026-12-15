import {Modal,Text,View} from "react-native";
import {FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";

export function FitNextExercise({name,stay,open}:{name:string;stay:()=>void;open:()=>void}){
 const {colors}=useGuestAppearance();
 return <Modal visible transparent animationType="none" onRequestClose={stay}>
  <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:15,backgroundColor:"rgba(0,0,0,0.52)"}}>
   <View accessibilityViewIsModal style={{gap:8,padding:12,width:"100%",maxWidth:370,backgroundColor:colors.card,borderColor:colors.border,borderWidth:1,borderRadius:10}}>
    <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{color:colors.text,fontWeight:"700",fontSize:18}}>Next exercise</Text>
    <Text style={{color:colors.text}}>{name}</Text>
    <FitListRow name="Stay here" onPress={stay}/>
    <FitListRow name={`Open ${name}`} onPress={open}/>
   </View>
  </View>
 </Modal>;
}
