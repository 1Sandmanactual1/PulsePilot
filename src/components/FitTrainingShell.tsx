import {useEffect,useState,type ReactNode} from "react";
import {Modal,PanResponder,Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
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
export function FitDayBar({label,onToday,previous,next,calendar,add,menu,children}:{
 label:string;onToday:()=>void;previous:Command;next:Command;calendar:Command;add:Command;menu:Command[];children?:ReactNode;
}){
 const {colors}=useGuestAppearance();const [show,setShow]=useState(false);const [timerTicket,setTimerTicket]=useState(0);
 const swipe=PanResponder.create({
  onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>25&&Math.abs(g.dx)>Math.abs(g.dy)*2,
  onPanResponderRelease:(_,g)=>{if(g.dx>55&&!previous.disabled)previous.action();else if(g.dx< -55&&!next.disabled)next.action();}
 });
 return <View style={[s.block,{backgroundColor:colors.card,borderColor:colors.border}]}>
  <View style={[s.bar,{backgroundColor:colors.card}]}>
   <Text accessibilityRole="header" style={[s.heading,{color:colors.text}]}>Training</Text>
   <FitCommand small command={calendar}/><FitCommand small command={add}/>
   <FitCommand small command={{label:"Workout options",icon:"ellipsis-vertical",action:()=>setShow(!show)}}/>
  </View>
  <View {...swipe.panHandlers} style={[s.bar,s.dateRow,{borderColor:colors.action}]}>
   <FitCommand small command={previous}/>
   <Pressable accessibilityRole="button" accessibilityLabel="Return to today’s workout" onPress={onToday} style={s.date}>
    <Text accessibilityLiveRegion="polite" style={[s.dateText,{color:colors.text}]}>{label}</Text>
   </Pressable>
   <FitCommand small command={next}/>
  </View>
  {show?<View style={[s.menu,{backgroundColor:colors.card,borderColor:colors.border}]}>
    <FitListRow name="Time Workout" icon="stopwatch-outline" onPress={()=>{setShow(false);setTimerTicket(ticket=>ticket+1);}}/>
    {menu.map(item=><FitListRow key={item.label} name={item.label} icon={item.icon} disabled={item.disabled} onPress={()=>{setShow(false);item.action();}}/>)}
  </View>:null}
  <FitRestTimer asWorkout hidden ticket={timerTicket}/>
  {children}
 </View>;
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
 return <View style={[s.tabStrip,{backgroundColor:colors.card}]}>
  {(["Track","History","Graph"] as const).map(item=><Pressable key={item}
   accessibilityRole="button" accessibilityLabel={item} accessibilityState={{selected:item===tab,disabled}} disabled={disabled}
   onPress={()=>onPick(item)} style={[s.tab,{borderBottomColor:item===tab?colors.action:colors.border}]}>
   <Text style={[s.tabText,{color:colors.text}]}>{item.toUpperCase()}</Text>
  </Pressable>)}
 </View>;
}
export function FitNumber({label,field,value,change,step,disabled=false}:{
 label:string;field:"Weight"|"Reps";value:string;change:(value:string)=>void;step:(delta:-1|1)=>void;disabled?:boolean;
}){
 const {colors}=useGuestAppearance();
 return <View style={s.field}>
  <Text style={[s.fieldLabel,{color:colors.text,borderColor:colors.action}]}>{label.toUpperCase()}</Text>
  <View style={s.fieldRow}>
   <FitCommand small command={{label:`Decrease ${field.toLowerCase()}`,icon:"remove-outline",action:()=>step(-1),disabled}}/>
   <TextInput accessibilityLabel={field} keyboardType={field==="Weight"?"decimal-pad":"number-pad"} maxLength={18}
    value={value} onChangeText={change} editable={!disabled} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>
   <FitCommand small command={{label:`Increase ${field.toLowerCase()}`,icon:"add-outline",action:()=>step(1),disabled}}/>
  </View>
 </View>;
}
const s=StyleSheet.create({
 block:{borderWidth:1},bar:{flexDirection:"row",minHeight:42,alignItems:"center",paddingHorizontal:5},heading:{fontWeight:"800",fontSize:16,flex:1,marginLeft:8},
 dateRow:{borderBottomWidth:2},date:{flex:1,minHeight:38,alignItems:"center",justifyContent:"center"},dateText:{fontSize:13,fontWeight:"800",textTransform:"uppercase"},
 modal:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"rgba(0,0,0,0.55)",padding:16},timerCard:{width:"100%",maxWidth:400,gap:10,borderRadius:10,borderWidth:1,padding:16},timerValue:{fontSize:38,fontWeight:"800",textAlign:"center"},timerActions:{flexDirection:"row",justifyContent:"space-around"},noteInput:{borderWidth:1,borderRadius:6,minHeight:90,padding:10},
 command:{alignItems:"center",justifyContent:"center",minHeight:44,paddingHorizontal:9,gap:4},small:{width:43,paddingHorizontal:0},commandText:{fontWeight:"600",fontSize:12},
 empty:{minHeight:280,alignItems:"center",justifyContent:"center",gap:10,paddingVertical:24},emptyText:{fontSize:18,marginBottom:36},
 menu:{borderTopWidth:1},list:{flexDirection:"row",alignItems:"center",gap:8,minHeight:48,paddingHorizontal:14,paddingVertical:8,borderBottomWidth:1},grow:{flex:1},listText:{fontWeight:"600",fontSize:15},sub:{fontSize:12},
 tabStrip:{flexDirection:"row"},tab:{flex:1,minHeight:42,alignItems:"center",justifyContent:"center",borderBottomWidth:3},tabText:{fontWeight:"800",fontSize:12},
 field:{gap:4},fieldLabel:{borderBottomWidth:1,fontSize:11,fontWeight:"700",paddingBottom:3},fieldRow:{flexDirection:"row",justifyContent:"center",alignItems:"center",gap:12},
 input:{fontSize:25,fontWeight:"800",minWidth:95,minHeight:40,paddingHorizontal:6,textAlign:"center",borderBottomWidth:1},dim:{opacity:0.45}
});

export function FitRestTimer({asWorkout=false,hidden=false,ticket=0}:{asWorkout?:boolean;hidden?:boolean;ticket?:number}){
 const {colors}=useGuestAppearance();
 const [open,setOpen]=useState(false),[duration,setDuration]=useState("90");
 const [start,setStart]=useState<number|null>(null),[now,setNow]=useState(Date.now()),[stopped,setStopped]=useState<number|null>(null);
 useEffect(()=>{if(ticket>0)setOpen(true);},[ticket]);
 useEffect(()=>{
  if(start===null||stopped!==null)return;
  const tick=()=>setNow(Date.now()),time=setInterval(tick,250);
  return ()=>clearInterval(time);
 },[start,stopped]);
 const sec=/^\d+$/.test(duration)?Number(duration):0;
 const elapsed=start===null?0:Math.max(0,Math.floor(((stopped??now)-start)/1000));
 const remaining=Math.max(0,sec-elapsed),display=asWorkout?elapsed:remaining;
 const renderer=`${Math.floor(display/60)}:${String(display%60).padStart(2,"0")}`;
 const panel=asWorkout?"Workout timer":"Rest timer";
 return <View>
  {!hidden?<FitCommand small command={{label:panel,icon:asWorkout?"stopwatch-outline":"timer-outline",action:()=>setOpen(!open)}}/>:null}
  {open?<Modal visible transparent animationType="none" onRequestClose={()=>setOpen(false)}>
    <View style={s.modal}>
     <View style={[s.timerCard,{backgroundColor:colors.card,borderColor:colors.border}]}>
      <Text accessibilityRole="header" style={[s.listText,{color:colors.text}]}>{panel}</Text>
      <Text accessibilityLabel={asWorkout?"Elapsed workout time":"Rest time remaining"} style={[s.timerValue,{color:colors.text}]}>{renderer}</Text>
      {!asWorkout&&start===null?<TextInput accessibilityLabel="Rest seconds" keyboardType="number-pad" maxLength={4}
        value={duration} onChangeText={setDuration} style={[s.input,{color:colors.text,borderColor:colors.border}]}/>:null}
      <View style={s.timerActions}>
       {start===null?<FitCommand command={{label:asWorkout?"Start workout timer":"Start rest timer",disabled:!asWorkout&&(!sec||sec>3600),
         action:()=>{const t=Date.now();setStart(t);setNow(t);setStopped(null);}}}/>
         :<FitCommand command={{label:asWorkout&&stopped===null?"Stop workout timer":"Reset timer",action:()=>{
           if(asWorkout&&stopped===null)setStopped(Date.now());else{setStart(null);setStopped(null);}
         }}}/>}
       <FitCommand command={{label:"Close timer",action:()=>setOpen(false)}}/>
      </View>
      {!asWorkout&&start!==null&&!remaining?<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>Rest complete</Text>:null}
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
