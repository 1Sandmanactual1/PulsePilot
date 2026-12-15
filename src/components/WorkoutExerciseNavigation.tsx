import {useState} from "react";
import {Pressable,StyleSheet,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";

type Item={id:string;name:string;sets:number};
export function WorkoutExerciseNavigation({items,current,onPick,onAdd,disabled=false}:{
 items:readonly Item[];current:string;onPick:(id:string)=>void;onAdd:()=>void;disabled?:boolean;
}){
 const [open,setOpen]=useState(false);
 const {colors}=useGuestAppearance();
 const button=(label:string,action:()=>void,selected=false)=> <Pressable key={label} accessibilityRole="button"
  accessibilityState={{disabled,selected}} disabled={disabled} onPress={action}
  style={[styles.button,{borderColor:selected?colors.action:colors.border,backgroundColor:colors.card},disabled&&styles.disabled]}>
  <Text style={[styles.label,{color:colors.text}]}>{label}</Text>
 </Pressable>;
 return <View style={styles.panel}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)}
    style={[styles.button,{borderColor:colors.border,backgroundColor:colors.card}]}>
   <Text style={[styles.label,{color:colors.text}]}>{open?"Hide workout exercises":`Workout exercises (${items.length})`}</Text>
  </Pressable>
  {open?<View style={styles.list}>
   {items.map(item=>button(`${item.name} · ${item.sets} ${item.sets===1?"set":"sets"}`,()=>{setOpen(false);onPick(item.id);},current===item.id))}
   {button("Add another exercise",()=>{setOpen(false);onAdd();})}
  </View>:null}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:6},list:{gap:6},button:{alignSelf:"flex-start",borderRadius:10,borderWidth:1,paddingHorizontal:12,paddingVertical:8,minHeight:40,justifyContent:"center"},
 label:{fontSize:13,fontWeight:"600"},disabled:{opacity:0.5}
});
