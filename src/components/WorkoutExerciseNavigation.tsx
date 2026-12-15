import {useState} from "react";
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitListRow} from "@/components/FitTrainingShell";

type Item={id:string;name:string;sets:number};
export function WorkoutExerciseNavigation({items,current,title,onPick,onAdd,onHome,onGroup,disabled=false}:{
 items:readonly Item[];current:string;title?:string;onPick:(id:string)=>void;onAdd:()=>void;onHome?:()=>void;onGroup?:()=>void;disabled?:boolean;
}){
 const [open,setOpen]=useState(false);
 const {colors}=useGuestAppearance();
 const run=(action:()=>void)=>{setOpen(false);action();};
 return <View>
  <Pressable accessibilityRole="button" accessibilityLabel={`Workout exercises (${items.length})`} accessibilityState={{expanded:open}}
    onPress={()=>setOpen(true)} style={[styles.button,{borderColor:colors.border,backgroundColor:colors.card}]}>
   <Ionicons name="menu" size={20} color={colors.text}/><Text numberOfLines={1} style={[styles.label,{color:colors.text,flexShrink:1}]}>{title??"Workout exercises"}</Text>
  </Pressable>
  <Modal visible={open} transparent animationType="none" onRequestClose={()=>setOpen(false)}>
   <View style={styles.overlay}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close workout navigation" style={StyleSheet.absoluteFill} onPress={()=>setOpen(false)}/>
    <View accessibilityViewIsModal style={[styles.drawer,{backgroundColor:colors.card}]}>
     <Text style={[styles.heading,{color:colors.muted}]}>{items.length} {items.length===1?"EXERCISE":"EXERCISES"}</Text>
     <ScrollView style={styles.list}>
      {items.map(item=><FitListRow key={item.id} name={`${item.name} · ${item.sets} ${item.sets===1?"set":"sets"}`}
        selected={current===item.id} disabled={disabled} onPress={()=>run(()=>onPick(item.id))}/>)}
     </ScrollView>
     <FitListRow name="Add another exercise" icon="add" disabled={disabled} onPress={()=>run(onAdd)}/>
     {onGroup?<FitListRow name="Add to group" icon="link-outline" disabled={disabled} onPress={()=>run(onGroup)}/>:null}
     {onHome?<FitListRow name="Home" icon="home-outline" disabled={disabled} onPress={()=>run(onHome)}/>:null}
    </View>
   </View>
  </Modal>
 </View>;
}
const styles=StyleSheet.create({
 button:{flexDirection:"row",alignItems:"center",gap:7,alignSelf:"flex-start",paddingHorizontal:8,minHeight:42,borderBottomWidth:1},
 label:{fontSize:13,fontWeight:"700"},overlay:{flex:1,backgroundColor:"rgba(0,0,0,0.54)"},drawer:{height:"100%",width:"82%",maxWidth:380},
 list:{flex:1},heading:{padding:14,fontSize:12,fontWeight:"700"}
});
