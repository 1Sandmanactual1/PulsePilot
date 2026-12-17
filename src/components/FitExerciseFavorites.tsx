import {useEffect,useRef,useState,type ComponentProps} from "react";
import {Modal,Pressable,StyleSheet,Text,View} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {FitListRow} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {exerciseLibrary} from "@/data/exercise-library";
import type {ExerciseDefinition} from "@/types/domain";
import {exerciseFavoritesKey,readExerciseFavorites} from "@/lib/fit-exercise-favorites";
import {appStorage} from "@/lib/storage";

const exact=new Map<string,ExerciseDefinition|null>();
for(const entry of exerciseLibrary)exact.set(entry.id,exact.has(entry.id)?null:entry);
const eligible=new Set([...exact].filter(([,entry])=>entry!==null).map(([id])=>id));
const empty=new Set<string>();
export function isFavoriteEligible(exercise:ExerciseDefinition){
 return exact.get(exercise.id)===exercise;
}

export function useExerciseFavorites(scope:string){
 const key=exerciseFavoritesKey(scope);
 const active=useRef<{key:string|null;writing:boolean}|null>(null);
 const [loaded,setLoaded]=useState<{key:string;ids:Set<string>;error?:string}>();
 useEffect(()=>{
  const state={key,writing:false};active.current=state;
  if(key)void appStorage.getItem(key).then(raw=>{
   if(active.current===state)setLoaded({key,ids:readExerciseFavorites(raw,eligible)});
  }).catch(()=>{
   if(active.current===state)setLoaded({key,ids:empty,error:"Favorites could not be read. Reopen Training to try again."});
  });
  return ()=>{if(active.current===state)active.current=null;};
 },[key]);
 const current=loaded?.key===key?loaded:undefined;
 async function toggle(exercise:ExerciseDefinition,wanted:boolean){
  const state=active.current;
  if(!key||!current||current.error||state?.key!==key||state.writing||!isFavoriteEligible(exercise))return false;
  state.writing=true;
  try{
   const save=async()=>{
    if(active.current!==state)return false;
    const next=readExerciseFavorites(await appStorage.getItem(key),eligible);
    if(active.current!==state)return false;
    if(wanted)next.add(exercise.id);else next.delete(exercise.id);
    await appStorage.setItem(key,JSON.stringify([...next]));
    if(active.current===state)setLoaded({key,ids:next});
    return true;
   };
   const locks=typeof navigator!=="undefined"?navigator.locks:undefined;
   return await (locks?locks.request(key,save):save());
  }catch{return false;}
  finally{state.writing=false;}
 }
 return {ids:current?.ids??empty,available:!!current&&!current.error,error:current?.error,toggle};
}

export function FitFavoriteExerciseRow({exercise,favorites,...row}:{
 exercise:ExerciseDefinition;favorites:ReturnType<typeof useExerciseFavorites>;
}&Omit<ComponentProps<typeof FitListRow>,"name"|"icon">){
 const {colors}=useGuestAppearance();
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const marked=isFavoriteEligible(exercise)&&favorites.ids.has(exercise.id);
 if(!isFavoriteEligible(exercise))return <FitListRow {...row} name={exercise.name}/>;
 return <View style={s.row}>
  <View style={{flex:1}}><FitListRow {...row} name={exercise.name} icon={marked?"star":undefined}/></View>
  <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${exercise.name}${marked?", favorite":""}`}
   accessibilityState={{expanded:open,disabled:!favorites.available||row.disabled}} disabled={!favorites.available||row.disabled}
   onPress={()=>{setError("");setOpen(true);}} style={[s.overflow,{borderColor:colors.border,backgroundColor:colors.card}]}>
    <Ionicons name="ellipsis-vertical" size={22} color={colors.text}/>
  </Pressable>
  {open?<Modal visible transparent animationType="none" onRequestClose={()=>{if(!busy)setOpen(false);}}>
   <View style={s.cover}>
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Dismiss exercise options" disabled={busy} onPress={()=>setOpen(false)}/>
    <View accessibilityViewIsModal style={[s.panel,{borderColor:colors.border,backgroundColor:colors.card}]}>
     <Text accessibilityRole="header" style={{color:colors.text,fontWeight:"700",padding:13}}>{exercise.name}</Text>
     {error?<Text accessibilityLiveRegion="polite" style={{color:colors.text,padding:13}}>{error}</Text>:null}
     <FitListRow name={marked?"Remove favorite":"Favorite"} icon={marked?"star-outline":"star"} disabled={busy||row.disabled} onPress={async()=>{
      if(busy)return;
      setBusy(true);setError("");
      if(await favorites.toggle(exercise,!marked))setOpen(false);
      else setError("Couldn’t save this favorite. Try again.");
      setBusy(false);
     }}/>
     <FitListRow name="Cancel" disabled={busy} onPress={()=>setOpen(false)}/>
    </View>
   </View>
  </Modal>:null}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:"row"},overflow:{width:48,borderBottomWidth:1,alignItems:"center",justifyContent:"center"},
 cover:{flex:1,justifyContent:"center",alignItems:"center",padding:16,backgroundColor:"rgba(0,0,0,.55)"},
 panel:{width:"100%",maxWidth:380,borderWidth:1,borderRadius:6,overflow:"hidden"}});
