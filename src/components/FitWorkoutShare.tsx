import {useMemo,useRef,useState} from "react";
import {Modal,Pressable,ScrollView,Share,StyleSheet,Text,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {renderWorkoutShare,workoutShareGroups} from "@/lib/fit-workout-share";
import type {BrowseSet} from "@/lib/workout-browse";
import {labelGuestDay} from "@/lib/guest-workout";

export function FitWorkoutShare({day,rows,onClose}:{day:string;rows:readonly BrowseSet[];onClose:()=>void}){
 const {colors}=useGuestAppearance();
 const groups=useMemo(()=>workoutShareGroups(rows,day),[rows,day]);
 const [selected,setSelected]=useState(()=>new Set(groups.flatMap(g=>g.sets.map(s=>s.id))));
 const [options,setOptions]=useState({totalSets:false,totalVolume:false}),[editingOptions,setEditingOptions]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const value=renderWorkoutShare(day,groups,selected,options);
 function toggle(ids:string[],enabled:boolean){
  setSelected(before=>{const next=new Set(before);for(const id of ids)enabled?next.add(id):next.delete(id);return next;});
 }
 function checkbox(label:string,checked:boolean|"mixed",action:()=>void){
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{checked,disabled:busy}} aria-checked={checked} disabled={busy}
    onPress={action} style={s.check}><Text style={{color:checked?colors.action:colors.muted,fontSize:21}}>{checked==="mixed"?"◩":checked?"☑":"☐"}</Text></Pressable>;
 }
 function button(label:string,action:()=>void,disabled=busy){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={[s.button,{opacity:disabled?.45:1}]}><Text style={{color:colors.action,fontWeight:"700"}}>{label}</Text></Pressable>;
 }
 async function deliver(){
  if(lock.current||!value)return;
  lock.current=true;setBusy(true);setError("");
  try{
   if(typeof navigator!=="undefined"&&typeof navigator.share==="function")await navigator.share({title:"PulsePilot workout",text:value});
   else if(typeof document!=="undefined"){
    const url=URL.createObjectURL(new Blob([value],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=`workout-${day}.txt`;document.body.appendChild(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
   }else await Share.share({message:value});
   onClose();
  }catch(e){if((e as Error).name!=="AbortError")setError("Could not open sharing. Nothing else was sent.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <Modal visible transparent animationType="none" onRequestClose={()=>{if(!busy)onClose();}}>
  <View style={s.backdrop}><View accessibilityViewIsModal style={[s.dialog,{backgroundColor:colors.card,borderColor:colors.border}]}>
   <ScrollView contentContainerStyle={{gap:8,padding:12}}>
    <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:"700"}}>{editingOptions?"Share Options":"Share Workout"}</Text>
    {!editingOptions?<Text style={{color:colors.muted}}>{labelGuestDay(day)}</Text>:null}
    {editingOptions?<>
     <View style={s.row}><Text style={[s.measure,{color:colors.text}]}>Total Workout Volume</Text>{checkbox("Total Workout Volume",options.totalVolume,()=>setOptions(o=>({...o,totalVolume:!o.totalVolume})))}</View>
     <View style={s.row}><Text style={[s.measure,{color:colors.text}]}>Total Sets</Text>{checkbox("Total Sets",options.totalSets,()=>setOptions(o=>({...o,totalSets:!o.totalSets})))}</View>
     {button("Done",()=>setEditingOptions(false))}
    </>:<>
     {!groups.length?<Text style={{color:colors.muted}}>No completed sets with measurements to share on this date.</Text>:null}
     {groups.map(g=>{
      const ids=g.sets.map(r=>r.id),n=ids.filter(i=>selected.has(i)).length;
      return <View key={g.id}>
       <View style={[s.row,{borderColor:colors.action,borderBottomWidth:2}]}>
        <Text style={[s.measure,{color:colors.text,fontWeight:"700"}]}>{g.name}</Text>
        {checkbox(g.name,n===ids.length?true:n===0?false:"mixed",()=>toggle(ids,n!==ids.length))}
       </View>
       {g.sets.map(r=><View key={r.id} style={[s.row,{borderColor:colors.border,borderBottomWidth:1}]}>
        <Text style={[s.measure,{color:colors.text}]}>{r.index}. {r.measure}</Text>
        {checkbox(`${g.name} set ${r.index}`,selected.has(r.id),()=>toggle([r.id],!selected.has(r.id)))}
       </View>)}
      </View>;
     })}
     {error?<Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>:null}
     <View style={[s.row,{justifyContent:"space-between"}]}>
      {button("Cancel",onClose)}{button("Options",()=>setEditingOptions(true),busy||!groups.length)}{button("Share",()=>void deliver(),busy||!value)}
     </View>
    </>}
   </ScrollView>
  </View></View>
 </Modal>;
}
const s=StyleSheet.create({backdrop:{flex:1,backgroundColor:"#0009",alignItems:"center",justifyContent:"center",padding:12},
 dialog:{width:"100%",maxWidth:560,maxHeight:"85%",borderWidth:1,borderRadius:10},row:{flexDirection:"row",gap:8,alignItems:"center",minHeight:43},
 measure:{flex:1},check:{width:44,minHeight:42,justifyContent:"center",alignItems:"center"},button:{minHeight:44,padding:9,justifyContent:"center"}});
