import {useRef} from "react";
import {PanResponder,Platform,StyleSheet,Text,View,type ViewStyle} from "react-native";
import type {RoutineRowBounds} from "@/lib/fit-routine-order";
import {routineDropTarget} from "@/lib/fit-routine-order";
import {useGuestAppearance} from "@/components/GuestAppearance";

export function FitRoutineDragHandle({name,disabled,measure,move}:{name:string;disabled:boolean;
 measure:(done:(rows:RoutineRowBounds[])=>void)=>void;move:(target:string)=>void;
}){
 const {colors}=useGuestAppearance();
 const current=useRef({disabled,measure,move});current.current={disabled,measure,move};
 const drag=useRef<{rows:RoutineRowBounds[];gesture:number}|null>(null);
 const seq=useRef(0);
 const responder=useRef<ReturnType<typeof PanResponder.create>|null>(null);
 if(!responder.current)responder.current=PanResponder.create({
  onStartShouldSetPanResponder:()=>!current.current.disabled,
  onPanResponderGrant:()=>{
   const gesture=++seq.current;
   drag.current={rows:[],gesture};
   current.current.measure(rows=>{if(drag.current?.gesture===gesture)drag.current.rows=rows;});
  },
  onPanResponderRelease:(event,state)=>{
   const rows=drag.current?.rows??[];drag.current=null;
   if(current.current.disabled)return;
   const y=event.nativeEvent.pageY-(Platform.OS==="web"&&typeof window!=="undefined"?window.scrollY:0);
   const target=routineDropTarget(rows,y,Math.abs(state.dy)>=10);
   if(target)current.current.move(target);
  },
  onPanResponderTerminate:()=>{drag.current=null;},
 });
 return <View {...responder.current.panHandlers} accessible accessibilityLabel={`Drag to reorder ${name}`}
  accessibilityState={{disabled}} style={[s.handle,{borderColor:colors.border,opacity:disabled?.45:1},
    Platform.OS==="web"?({touchAction:"none",userSelect:"none"} as ViewStyle & {touchAction:"none"}):undefined]}>
  <Text style={{fontWeight:"700",fontSize:23,color:colors.action}}>≡</Text>
 </View>;
}
const s=StyleSheet.create({handle:{alignItems:"center",justifyContent:"center",width:44,minHeight:44,borderWidth:1,borderRadius:6}});
