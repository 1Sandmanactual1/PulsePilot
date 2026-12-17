import {exerciseRestPreferenceKey} from "@/lib/fit-graph-default";
import {FitWorkoutShare} from "@/components/FitWorkoutShare";
import type {BrowseSet} from "@/lib/workout-browse";
import {FitWorkoutTime} from "@/components/FitWorkoutTime";
import {useEffect,useMemo,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import {pageRestCountdown,remainingRestSeconds,validRestSeconds} from "@/lib/fit-rest-countdown";
import {Modal,PanResponder,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type ViewStyle} from "react-native";
import Svg, {Circle} from "react-native-svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import {appStorage} from "@/lib/storage";
import {useGuestAppearance} from "@/components/GuestAppearance";

type IconName=keyof typeof Ionicons.glyphMap;
type Command={label:string;action:()=>void;icon?:IconName;disabled?:boolean};
export function FitCommand({command,small=false}:{command:Command;small?:boolean}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" accessibilityLabel={command.label} disabled={command.disabled}
  onPress={command.action} style={[s.command,small&&s.small,command.disabled&&s.dim]}>
  {command.icon?<Ionicons name={command.icon} size={small?21:27} color={small?colors.text:colors.action}/>:null}
  {!small?<Text style={[s.commandText,{color:colors.text}]}>{command.label}</Text>:null}
 </Pressable>;
}
export const fitDayPreviewLimit=5;
export function FitMoreSets({total,shown=fitDayPreviewLimit}:{total:number;shown?:number}){
 const {colors}=useGuestAppearance();
 const remainder=total-shown;
 return remainder>0?<Text style={{color:colors.muted,fontSize:12,paddingHorizontal:9,paddingVertical:5}}>
  {remainder} more {remainder===1?"set":"sets"}
 </Text>:null;
}
export function FitExerciseHeader({title,children,style}:{title:string;children:ReactNode;style?:ViewStyle}){
 const {colors}=useGuestAppearance();
 return <View style={[s.exerciseHeader,style]}>
  <View style={s.exerciseHeaderActions}>{children}</View>
  <Text accessibilityRole="header" style={[s.exerciseHeaderTitle,{color:colors.text}]}>{title}</Text>
 </View>;
}
/** Own horizontal date navigation only; never claim taps or vertical scroll. */
export function FitSwipeDay({previous,next,children,enabled=true,testID="fit-workout-day",gap}:{
 previous:()=>void;next:()=>void;children:ReactNode;enabled?:boolean;testID?:string;gap?:number;
}){
 const latest=useRef({previous,next,enabled});
 latest.current={previous,next,enabled};
 const swipe=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponderCapture:(e,g)=>{
   if(!latest.current.enabled||g.numberActiveTouches!==1||Math.abs(g.dx)<24||Math.abs(g.dx)<=1.8*Math.abs(g.dy))return false;
   const target=e.target as unknown;
   if(typeof Element!=="undefined"&&target instanceof Element&&target.closest("input, textarea, select, [contenteditable=true], [role=slider], [data-no-day-swipe]"))return false;
   return true;
  },
  onPanResponderTerminationRequest:()=>true,
  onPanResponderRelease:(_,g)=>{
   if(!latest.current.enabled||Math.abs(g.dx)<55||Math.abs(g.dx)<=1.8*Math.abs(g.dy))return;
   if(g.dx>0)latest.current.previous();else latest.current.next();
  }
 }),[]);
 return <View testID={testID} {...swipe.panHandlers} style={[s.dayContent,gap!==undefined&&{gap},enabled&&Platform.OS==="web"&&({touchAction:"pan-y pinch-zoom"} as ViewStyle)]}>
  {children}
 </View>;
}
export function FitDayBar({label,onToday,previous,next,calendar,add,menu,children,workout}:{
 label:string;onToday:()=>void;previous:Command;next:Command;calendar:Command;add:Command;menu:Command[];children?:ReactNode;workout?:{scope:string;date:string;shareRows:readonly BrowseSet[]};
}){
 const {colors}=useGuestAppearance();const [show,setShow]=useState(false);const [timerTicket,setTimerTicket]=useState(0);const [shareOpen,setShareOpen]=useState(false);
 const [anchor,setAnchor]=useState({top:75,right:12});const menuAnchor=useRef<View>(null);const windowSize=useWindowDimensions();
 const [noteOpen,setNoteOpen]=useState(false),[note,setNote]=useState(""),[noteSaved,setNoteSaved]=useState(""),[notice,setNotice]=useState(""),[noteReady,setNoteReady]=useState(false),[noteBusy,setNoteBusy]=useState(false);
 const noteKey=workout?`pulsepilot.workout-note.v1.${encodeURIComponent(workout.scope)}.${workout.date}`:null;
 const noteMap=useRef({key:noteKey,generation:0});
 useEffect(()=>{
   const generation=noteMap.current.generation+1;noteMap.current={key:noteKey,generation};
   setShareOpen(false);setNoteOpen(false);setNote("");setNoteSaved("");setNotice("");setNoteReady(false);setNoteBusy(false);
   if(!noteKey)return;
   void appStorage.getItem(noteKey).then(value=>{if(noteMap.current.generation===generation){setNote(value??"");setNoteSaved(value??"");setNoteReady(true);}}).catch(()=>{
     if(noteMap.current.generation===generation)setNotice("Couldn’t load this workout comment.");
   });
   return ()=>{noteMap.current.generation++;};
 },[noteKey]);
 async function saveComment(){
  if(!noteReady||!noteKey||noteBusy)return;
  const generation=noteMap.current.generation;setNoteBusy(true);
  try{await appStorage.setItem(noteKey,note.trim());if(noteMap.current.generation===generation){setNoteSaved(note.trim());setNoteOpen(false);}}
  catch{if(noteMap.current.generation===generation)setNotice("Couldn’t save the workout comment. Try again.");}
  finally{if(noteMap.current.generation===generation)setNoteBusy(false);}
 }
 return <View>
  <View style={[s.bar,s.dateRow,{borderColor:colors.border}]}>
   <FitCommand small command={previous}/>
   <Pressable accessibilityRole="button" accessibilityLabel="Return to today’s workout" onPress={onToday} style={s.date}>
    <Text accessibilityLiveRegion="polite" style={[s.dateText,{color:colors.text}]}>{label}</Text>
   </Pressable>
   <FitCommand small command={next}/>
   <FitCommand small command={calendar}/><FitCommand small command={add}/>
   <View ref={menuAnchor} collapsable={false}>
    <FitCommand small command={{label:"Workout options",icon:"ellipsis-vertical",action:()=>{
      menuAnchor.current?.measureInWindow((x,y,w,h)=>setAnchor({top:Math.min(y+h,windowSize.height-220),right:Math.max(8,windowSize.width-x-w)}));setShow(true);
    }}}/>
   </View>
  </View>
  <Modal visible={show} transparent animationType="none" onRequestClose={()=>setShow(false)}>
   <View style={{flex:1}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss workout options" onPress={()=>setShow(false)} style={StyleSheet.absoluteFill}/>
    <View accessibilityViewIsModal style={[s.overflow,{top:Math.max(0,anchor.top),right:anchor.right,width:Math.min(275,windowSize.width-20),maxHeight:Math.max(190,windowSize.height-anchor.top-20),backgroundColor:colors.card,borderColor:colors.border}]}>
     <ScrollView>
      {menu.filter(item=>item.label==="Settings"||/copy workout/i.test(item.label)).map(item=><FitListRow key={item.label} name={item.label} icon={item.icon} disabled={item.disabled} onPress={()=>{setShow(false);item.action();}}/>)}
      {workout?<FitListRow name="Comment Workout" icon="chatbubble-outline" disabled={!noteReady} onPress={()=>{setShow(false);setNote(noteSaved);setNotice("");setNoteOpen(true);}}/>:null}
      <FitListRow name="Time Workout" icon="stopwatch-outline" onPress={()=>{setShow(false);setTimerTicket(ticket=>ticket+1);}}/>
      {workout?<FitListRow name="Share Workout" icon="share-outline" onPress={()=>{setShow(false);setShareOpen(true);}}/>:null}
      {menu.filter(item=>item.label!=="Settings"&&!/copy workout/i.test(item.label)).map(item=><FitListRow key={item.label} name={item.label} icon={item.icon} disabled={item.disabled} onPress={()=>{setShow(false);item.action();}}/>)}
     </ScrollView>
    </View>
   </View>
  </Modal>
  <Modal visible={noteOpen} transparent animationType="none" onRequestClose={()=>{if(!noteBusy)setNoteOpen(false);}}>
   <View style={s.modal}><View accessibilityViewIsModal style={[s.timerCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
    <Text accessibilityRole="header" style={{color:colors.text,fontSize:18,fontWeight:"800"}}>Comment Workout</Text>
    <TextInput accessibilityLabel="Workout comment" value={note} onChangeText={setNote} multiline editable={!noteBusy} maxLength={1500}
      style={[s.noteInput,{color:colors.text,borderColor:colors.border}]}/>
    {notice?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{notice}</Text>:null}
    <View style={s.timerActions}><FitCommand command={{label:"Cancel",disabled:noteBusy,action:()=>setNoteOpen(false)}}/>
     <FitCommand command={{label:"Save workout comment",disabled:noteBusy,action:()=>void saveComment()}}/></View>
   </View></View>
  </Modal>
  {noteSaved?<Text style={{color:colors.muted,padding:10}}>{noteSaved}</Text>:null}
  {workout&&shareOpen?<FitWorkoutShare key={workout.date} day={workout.date} rows={workout.shareRows} onClose={()=>setShareOpen(false)}/>:null}
  {workout?<FitWorkoutTime scope={workout.scope} day={workout.date} ticket={timerTicket}/>:null}
  {children}
 </View>;
}
export function FitProgress({done,total}:{done:number;total:number}){
 const {colors}=useGuestAppearance();
 if(total===0)return null;
 const complete=done===total;
 const circumference=2*Math.PI*9;
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={`${done} of ${total} sets complete`}
   accessibilityValue={{min:0,max:total,now:done}} style={s.progress}>
  {complete?<Ionicons name="checkmark-circle" size={24} color={colors.action}/>:<Svg width={23} height={23} viewBox="0 0 24 24">
   <Circle cx={12} cy={12} r={9} fill="none" stroke={colors.action} strokeWidth={1.5}/>
   {done>0?<Circle cx={12} cy={12} r={4.5} fill="none" stroke={colors.action} strokeWidth={9}
    strokeDasharray={[(circumference/2)*done/total,circumference/2]} rotation={-90} originX={12} originY={12}/>:null}
  </Svg>}
 </View>;
}
export function FitCompletion({number,complete,onPress,disabled=false}:{number:number;complete:boolean;onPress:()=>void;disabled?:boolean}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="checkbox" accessibilityLabel={`Complete set ${number}`}
  accessibilityState={{checked:complete,disabled}} aria-checked={complete} disabled={disabled} onPress={onPress} style={s.checkbox}>
  <Ionicons name={complete?"checkbox-outline":"square-outline"} size={23} color={complete?colors.action:colors.muted}/>
 </Pressable>;
}
export function FitEmpty({start,copy}:{start:Command;copy?:Command}){
 const {colors}=useGuestAppearance();
 return <View style={s.empty}>
  <Text style={[s.emptyText,{color:colors.muted}]}>Workout Log Empty</Text>
  <FitCommand command={start}/>{copy?<FitCommand command={copy}/>:null}
 </View>;
}
export function FitListRow({name,sub,icon,onPress,onLongPress,disabled=false,selected=false}:{
 name:string;sub?:string;icon?:IconName;onPress:()=>void;onLongPress?:()=>void;disabled?:boolean;selected?:boolean;
}){
 const {colors}=useGuestAppearance();
 return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected,disabled}} disabled={disabled}
  onPress={onPress} onLongPress={onLongPress} style={[s.list,{borderColor:colors.border,backgroundColor:colors.card},selected&&{borderLeftColor:colors.action,borderLeftWidth:4},disabled&&s.dim]}>
  {icon?<Ionicons name={icon} color={colors.action} size={19}/>:null}
  <View style={s.grow}><Text style={[s.listText,{color:colors.text}]}>{name}</Text>
  {sub?<Text style={[s.sub,{color:colors.muted}]}>{sub}</Text>:null}</View>
 </Pressable>;
}
export function FitTrackTabs({tab,onPick,disabled=false}:{tab:"Track"|"History"|"Graph";onPick:(tab:"Track"|"History"|"Graph")=>void;disabled?:boolean}){
 const {colors}=useGuestAppearance();
 return <View accessibilityRole="tablist" accessibilityLabel="Exercise views" style={[s.tabStrip,{backgroundColor:colors.card}]}>
  {(["Track","History","Graph"] as const).map(item=><Pressable key={item}
   accessibilityRole="tab" accessibilityLabel={item} aria-selected={item===tab} accessibilityState={{selected:item===tab,disabled}} disabled={disabled}
   onPress={()=>onPick(item)} style={[s.tab,{borderBottomColor:item===tab?colors.action:colors.border}]}>
   <Text style={[s.tabText,{color:colors.text}]}>{item.toUpperCase()}</Text>
  </Pressable>)}
 </View>;
}
export function FitNumber({label,field,value,change,step,disabled=false}:{
 label:string;field:"Weight"|"Reps"|"Distance"|"Time";value:string;change:(value:string)=>void;step:(delta:-1|1)=>void;disabled?:boolean;
}){
 const {colors}=useGuestAppearance();
 return <View style={s.field}>
  <Text style={[s.fieldLabel,{color:colors.text,borderColor:colors.action}]}>{label.toUpperCase()}</Text>
  <View style={s.fieldRow}>
   <FitCommand small command={{label:`Decrease ${field.toLowerCase()}`,icon:"remove-outline",action:()=>step(-1),disabled}}/>
   <TextInput accessibilityLabel={field} keyboardType={field==="Time"?"default":field==="Reps"?"number-pad":"decimal-pad"} maxLength={18}
    value={value} onChangeText={change} editable={!disabled} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>
   <FitCommand small command={{label:`Increase ${field.toLowerCase()}`,icon:"add-outline",action:()=>step(1),disabled}}/>
  </View>
 </View>;
}
const s=StyleSheet.create({
 progress:{width:32,alignItems:"center",justifyContent:"center"},checkbox:{width:44,minHeight:44,alignItems:"center",justifyContent:"center"},
 heading:{fontWeight:"800",fontSize:16,flex:1,marginLeft:8},dayContent:{gap:8},bar:{flexDirection:"row",minHeight:44,alignItems:"center"},
 dateRow:{borderBottomWidth:1},date:{flex:1,minHeight:38,alignItems:"center",justifyContent:"center"},dateText:{fontSize:13,fontWeight:"800",textTransform:"uppercase"},
 modal:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"rgba(0,0,0,0.55)",padding:16},timerCard:{width:"100%",maxWidth:400,gap:10,borderRadius:10,borderWidth:1,padding:16},timerValue:{fontSize:38,fontWeight:"800",textAlign:"center"},timerActions:{flexDirection:"row",justifyContent:"space-around"},noteInput:{borderWidth:1,borderRadius:6,minHeight:90,padding:10},
 exerciseHeader:{alignSelf:"stretch",minWidth:0,gap:6},
 exerciseHeaderActions:{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:4},
 exerciseHeaderTitle:{alignSelf:"stretch",fontSize:17,fontWeight:"800"},
 command:{alignItems:"center",justifyContent:"center",minHeight:44,paddingHorizontal:9,gap:4},small:{width:43,paddingHorizontal:0},commandText:{fontWeight:"600",fontSize:12},
 empty:{minHeight:280,alignItems:"center",justifyContent:"center",gap:10,paddingVertical:24},emptyText:{fontSize:18,marginBottom:36},
 overflow:{position:"absolute",borderWidth:1,borderRadius:4,shadowColor:"#000",shadowOpacity:.25,shadowRadius:8,elevation:8},list:{flexDirection:"row",alignItems:"center",gap:8,minHeight:48,paddingHorizontal:14,paddingVertical:8,borderBottomWidth:1},grow:{flex:1},listText:{fontWeight:"600",fontSize:15},sub:{fontSize:12},
 tabStrip:{flexDirection:"row"},tab:{flex:1,minHeight:42,alignItems:"center",justifyContent:"center",borderBottomWidth:3},tabText:{fontWeight:"800",fontSize:12},
 field:{gap:0},fieldLabel:{borderBottomWidth:1,fontSize:11,fontWeight:"700",paddingBottom:3},fieldRow:{flexDirection:"row",justifyContent:"center",alignItems:"center",gap:12},
 input:{fontSize:25,fontWeight:"800",minWidth:76,minHeight:38,paddingHorizontal:4,textAlign:"center",borderBottomWidth:1},dim:{opacity:0.45}
});

type RestTimerOwner = {kind:"guest"} | {kind:"account";id:string|null};
const defaultRestSeconds = "90";
export function FitRestTimer({owner,exerciseNoteKey,asWorkout=false,hidden=false,ticket=0}:{owner:RestTimerOwner;exerciseNoteKey?:string|null;asWorkout?:boolean;hidden?:boolean;ticket?:number}){
 const scope=owner.kind==="guest"?"guest":owner.id&&owner.id.trim()? `account.${encodeURIComponent(owner.id)}` : null;
 const ownerScope=owner.kind==="guest"?"guest":owner.id?`account:${owner.id}`:null;
 const preferenceKey=!asWorkout&&scope ? `pulsepilot.rest-timer-period.v1.${scope}` : null;
 const restKey=preferenceKey?exerciseRestPreferenceKey(ownerScope,exerciseNoteKey):null;
 return <FitRestTimerPanel key={preferenceKey??"no-preference"} preferenceKey={preferenceKey} restKey={restKey} asWorkout={asWorkout} hidden={hidden} ticket={ticket}/>;
}
function FitRestTimerPanel({preferenceKey,restKey,asWorkout,hidden,ticket}:{preferenceKey:string|null;restKey:string|null;asWorkout:boolean;hidden:boolean;ticket:number}){
 const {colors}=useGuestAppearance();
 const [open,setOpen]=useState(false),[duration,setDuration]=useState(defaultRestSeconds);
 const [preferenceStatus,setPreferenceStatus]=useState<"loading"|"ready"|"unavailable">("loading");
 const [start,setStart]=useState<number|null>(null),[now,setNow]=useState(Date.now()),[stopped,setStopped]=useState<number|null>(null);
 const rest=useSyncExternalStore(pageRestCountdown.subscribe,()=>pageRestCountdown.read(preferenceKey),()=>null);
 useEffect(()=>{
  if(!preferenceKey||!open||rest)return;
  let active=true;
  setPreferenceStatus("loading");
  const lastUsed=appStorage.getItem(preferenceKey).then(value=>({seconds:validRestSeconds(value),writable:true}))
    .catch(()=>({seconds:null,writable:false}));
  const exercise=restKey?appStorage.getItem(restKey).then(validRestSeconds).catch(()=>null):Promise.resolve(null);
  void Promise.all([lastUsed,exercise]).then(([remembered,specific])=>{
   if(!active)return;
   setDuration(String(specific??remembered.seconds??defaultRestSeconds));
   setPreferenceStatus(remembered.writable?"ready":"unavailable");
  });
  return ()=>{active=false;};
 },[preferenceKey,restKey,open,rest]);
 useEffect(()=>{if(ticket>0)setOpen(true);},[ticket]);
 useEffect(()=>{
  if(asWorkout?(start===null||stopped!==null):(!open||!rest))return;
  const tick=()=>setNow(Date.now());tick();
  const time=setInterval(tick,250);
  return ()=>clearInterval(time);
 },[asWorkout,open,rest,start,stopped]);
 const validSeconds=validRestSeconds(duration);
 const sec=validSeconds??0;
 const canStart=asWorkout || Boolean(preferenceKey&&preferenceStatus!=="loading"&&validSeconds!==null);
 const elapsed=start===null?0:Math.max(0,Math.floor(((stopped??now)-start)/1000));
 const remaining=rest?remainingRestSeconds(rest,now):sec,display=asWorkout?elapsed:remaining;
 const timerStarted=asWorkout ? start!==null : rest!==null;
 const renderer=!asWorkout&&!timerStarted&&preferenceStatus==="loading"?"…":`${Math.floor(display/60)}:${String(display%60).padStart(2,"0")}`;
 const panel=asWorkout?"Workout timer":"Rest timer";
 return <View>
  {!hidden?<FitCommand small command={{label:panel,icon:asWorkout?"stopwatch-outline":"timer-outline",action:()=>{setNow(Date.now());if(!asWorkout&&!rest)setPreferenceStatus("loading");setOpen(!open);}}}/>:null}
  {open?<Modal visible transparent animationType="none" onRequestClose={()=>setOpen(false)}>
    <View style={s.modal}>
     <View style={[s.timerCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
      <Text accessibilityRole="header" style={[s.listText,{color:colors.text}]}>{panel}</Text>
      <Text accessibilityLabel={asWorkout?"Elapsed workout time":"Rest time remaining"} style={[s.timerValue,{color:colors.text}]}>{renderer}</Text>
      {!asWorkout&&!timerStarted?<TextInput accessibilityLabel="Rest seconds" keyboardType="number-pad" maxLength={4}
        value={duration} editable={Boolean(preferenceKey&&preferenceStatus!=="loading")} onChangeText={setDuration} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>:null}
      <View style={s.timerActions}>
       {!timerStarted?<FitCommand command={{label:asWorkout?"Start workout timer":"Start rest timer",disabled:!canStart,
         action:()=>{
          if(!canStart)return;
          const t=Date.now();
          if(asWorkout){setStart(t);setNow(t);setStopped(null);return;}
          if(!preferenceKey||validSeconds===null||!pageRestCountdown.start(preferenceKey,validSeconds,t))return;
          setNow(t);
          if(preferenceStatus==="ready")void appStorage.setItem(preferenceKey,String(validSeconds)).catch(()=>{});
         }}}/>
         :<FitCommand command={{label:asWorkout&&stopped===null?"Stop workout timer":"Reset timer",action:()=>{
           if(!asWorkout){if(rest){setPreferenceStatus("loading");pageRestCountdown.reset(preferenceKey,rest);}return;}
           if(stopped===null)setStopped(Date.now());else{setStart(null);setStopped(null);}
         }}}/>}
       <FitCommand command={{label:"Close timer",action:()=>setOpen(false)}}/>
      </View>
      {!asWorkout&&rest!==null&&!remaining?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>Rest complete</Text>:null}
     </View>
    </View>
  </Modal>:null}
 </View>;
}

export function FitSetNote({value="",onSave,disabled=false}:{value?:string;onSave:(v:string)=>Promise<boolean>;disabled?:boolean}){
 const {colors}=useGuestAppearance();
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(""),[saving,setSaving]=useState(false);
 return <View>
  <FitCommand small command={{label:value?"Edit set comment":"Comment on set",icon:value?"chatbox":"chatbox-outline",disabled,action:()=>{setDraft(value);setOpen(true);}}}/>
  {open?<Modal visible transparent animationType="none" onRequestClose={()=>{if(!saving)setOpen(false);}}>
    <View style={s.modal}><View style={[s.timerCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
      <Text accessibilityRole="header" style={[s.listText,{color:colors.text}]}>Set comment</Text>
      <TextInput accessibilityLabel="Set comment" value={draft} onChangeText={setDraft} maxLength={500} multiline
        style={[s.noteInput,{color:colors.text,borderColor:colors.border}]}/>
      <View style={s.timerActions}>
        <FitCommand command={{label:"Save comment",disabled:saving,action:()=>{setSaving(true);void onSave(draft.trim())
          .then(ok=>{if(ok)setOpen(false);}).finally(()=>setSaving(false));}}}/>
        <FitCommand command={{label:"Cancel comment",disabled:saving,action:()=>setOpen(false)}}/>
      </View>
    </View></View>
  </Modal>:null}
 </View>;
}

export function FitPickerHeader({title,back,onRoutine,onAdd,addLabel="New Exercise",addIcon="add",routineItems=[]}:{title:string;back:Command;onRoutine?:()=>void;onAdd?:()=>void;addLabel?:string;addIcon?:IconName;routineItems?:Command[]}){
 const [open,setOpen]=useState(false);const {colors}=useGuestAppearance();
 return <View style={{backgroundColor:colors.card}}>
   <View style={s.bar}>
    <FitCommand small command={back}/>
    {onRoutine?<Pressable accessibilityRole="button" accessibilityLabel="Choose exercise list or routine" accessibilityState={{expanded:open}}
     onPress={()=>setOpen(!open)} style={[s.bar,{flex:1,gap:9}]}>
     <Text style={[s.heading,{color:colors.text,flex:0}]}>{title}</Text>
     <Ionicons name="caret-down" size={13} color={colors.muted}/>
    </Pressable>:<Text style={[s.heading,{color:colors.text}]}>{title}</Text>}
    {onAdd?<FitCommand small command={{label:addLabel,icon:addIcon,action:onAdd}}/>:null}
   </View>
   {open&&onRoutine?<View>
    {routineItems.map(command=><FitListRow key={command.label} name={command.label} icon={command.icon} onPress={()=>{setOpen(false);command.action();}}/>)}
    <FitListRow name="Routines" icon="list-outline" onPress={()=>{setOpen(false);onRoutine();}}/>
   </View>:null}
 </View>;
}
