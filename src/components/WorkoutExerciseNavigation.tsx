import {WorkoutDrawerReorderList,type DrawerReorder} from "@/components/WorkoutDrawerReorderList";
import {useEffect,useRef,useState,type MutableRefObject} from "react";
import {Modal,Pressable,StyleSheet,Text,View,type GestureResponderEvent} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitListRow} from "@/components/FitTrainingShell";

type DrawerOpener=MutableRefObject<(()=>void)|null>;
const inwardEdge=32,inwardDistance=60,maxVerticalDrift=20;

/** Observe single-touch movement in the actual Track subtree. This never takes
 * the responder from a text input, button, or scroll view. */
export function useTrackDrawerEdge(scope:string|null,disabled:boolean){
 const opener=useRef<(()=>void)|null>(null);
 const pending=useRef<{scope:string;id:string;x:number;y:number}|null>(null);
 function start(event:GestureResponderEvent){
  pending.current=null;
  if(!scope||disabled)return;
  const touches=event.nativeEvent.touches;
  if(touches.length!==1)return;
  const hit=touches[0];
  if(hit.pageX<0||hit.pageX>inwardEdge)return;
  pending.current={scope,id:hit.identifier,x:hit.pageX,y:hit.pageY};
 }
 function move(event:GestureResponderEvent){
  const first=pending.current;
  if(!first)return;
  const touches=event.nativeEvent.touches;
  const hit=touches[0];
  if(disabled||first.scope!==scope||touches.length!==1||hit.identifier!==first.id||
    Math.abs(hit.pageY-first.y)>maxVerticalDrift||hit.pageX<first.x-8)pending.current=null;
 }
 function end(event:GestureResponderEvent){
  const first=pending.current;
  pending.current=null;
  if(!first||disabled||first.scope!==scope||event.nativeEvent.touches.length!==0)return;
  const end=event.nativeEvent.changedTouches[0];
  if(!end||end.identifier!==first.id||end.pageX-first.x<inwardDistance||
    Math.abs(end.pageY-first.y)>maxVerticalDrift)return;
  opener.current?.();
 }
 return {opener,handlers:{onTouchStart:start,onTouchMove:move,onTouchEnd:end,onTouchCancel:()=>{pending.current=null;}}};
}

type Item={id:string;name:string;sets:number};
export function WorkoutExerciseNavigation({items,current,onPick,onAdd,onHome,onGroup,disabled=false,edgeOpener,reorder}:{
 items:readonly Item[];current:string;onPick:(id:string)=>void;onAdd:()=>void;onHome?:()=>void;onGroup?:()=>void;disabled?:boolean;edgeOpener?:DrawerOpener;reorder?:DrawerReorder;
}){
 const [open,setOpen]=useState(false),[moving,setMoving]=useState(false);
 const close=()=>{if(!moving)setOpen(false);};
 useEffect(()=>{
  if(!edgeOpener)return;
  const show=()=>setOpen(true);
  edgeOpener.current=show;
  return()=>{if(edgeOpener.current===show)edgeOpener.current=null;};
 },[edgeOpener]);
 const {colors}=useGuestAppearance();
 const run=(action:()=>void)=>{if(!moving){setOpen(false);action();}};
 return <View>
  <Pressable accessibilityRole="button" accessibilityLabel={`Workout exercises (${items.length})`} accessibilityState={{expanded:open}}
    onPress={()=>setOpen(true)} style={[styles.button,{borderColor:colors.border,backgroundColor:colors.card}]}>
   <Ionicons name="menu" size={20} color={colors.text}/>
  </Pressable>
  <Modal visible={open} transparent animationType="none" onRequestClose={close}>
   <View style={styles.overlay}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close workout navigation" style={StyleSheet.absoluteFill} onPress={close}/>
    <View accessibilityViewIsModal style={[styles.drawer,{backgroundColor:colors.card}]}>
     <Text style={[styles.heading,{color:colors.muted}]}>{items.length} {items.length===1?"EXERCISE":"EXERCISES"}</Text>
     {open?<WorkoutDrawerReorderList items={items} current={current} disabled={disabled||moving}
       reorder={reorder} onPick={id=>run(()=>onPick(id))} onBusy={setMoving}/>:null}
     <FitListRow name="Add another exercise" icon="add" disabled={disabled||moving} onPress={()=>run(onAdd)}/>
     {onGroup?<FitListRow name="Add to group" icon="link-outline" disabled={disabled||moving} onPress={()=>run(onGroup)}/>:null}
     {onHome?<FitListRow name="Home" icon="home-outline" disabled={disabled||moving} onPress={()=>run(onHome)}/>:null}
    </View>
   </View>
  </Modal>
 </View>;
}
const styles=StyleSheet.create({
 button:{alignItems:"center",justifyContent:"center",alignSelf:"flex-start",minWidth:44,minHeight:44,borderBottomWidth:1},
 overlay:{flex:1,backgroundColor:"rgba(0,0,0,0.54)"},drawer:{height:"100%",width:"82%",maxWidth:380},
 heading:{padding:14,fontSize:12,fontWeight:"700"}
});
