import {useEffect,useRef,useState} from "react";
import {Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {appStorage} from "@/lib/storage";
import {labelGuestDay} from "@/lib/guest-workout";
import {formatWorkoutTime,manualWorkoutSeconds,readWorkoutClock,saveWorkoutClock,workoutClockKey,workoutTimeSeconds,type WorkoutClock} from "@/lib/fit-workout-timer";

const hhmm=(ms:number)=>new Date(ms).toTimeString().slice(0,5);
export function FitWorkoutTime({scope,day,ticket}:{scope:string;day:string;ticket:number}){
 const {colors}=useGuestAppearance();
 const [clock,setClock]=useState<WorkoutClock|null>(null),[open,setOpen]=useState(false),[now,setNow]=useState(Date.now);
 const [start,setStart]=useState(""),[end,setEnd]=useState(""),[nextDay,setNextDay]=useState(false);
 const [note,setNote]=useState(""),[busy,setBusy]=useState(false);
 const seen=useRef(0),inFlight=useRef(false),readFresh=useRef(0);
 const key=workoutClockKey(scope);
 const saved=clock?.entries[day],active=clock?.active?.day===day?clock.active:null;
 function fill(t=clock?.entries[day]){
  if(t?.kind==="manual"){setStart(t.start);setEnd(t.end);setNextDay(t.nextDay);}
  else if(t?.kind==="timer"){setStart(hhmm(t.startMs));setEnd(hhmm(t.endMs));setNextDay(new Date(t.startMs).toDateString()!==new Date(t.endMs).toDateString());}
  else{setStart("");setEnd("");setNextDay(false);}
 }
 useEffect(()=>{
  let alive=true;
  const refresh=()=>{const n=++readFresh.current;void appStorage.getItem(key).then(readWorkoutClock).then(v=>{
    if(alive&&n===readFresh.current){setClock(v);if(open)fill(v.entries[day]);}
  }).catch(()=>{if(alive&&n===readFresh.current){setClock(null);setNote("Workout times could not be read.");}});};
  refresh();
  const changes=(e:StorageEvent)=>{if(e.key===key&&!inFlight.current)refresh();};
  const local=(e:Event)=>{if((e as CustomEvent).detail===key&&!inFlight.current)refresh();};
  if(typeof window!=="undefined"){window.addEventListener("storage",changes);window.addEventListener("pulsepilot-workout-clock",local);}
  return()=>{alive=false;if(typeof window!=="undefined"){window.removeEventListener("storage",changes);window.removeEventListener("pulsepilot-workout-clock",local);}};
 },[key,day,open]);
 useEffect(()=>{
  if(!ticket||ticket===seen.current)return;
  seen.current=ticket;setNote("");fill();setOpen(true);
 },[ticket]);
 useEffect(()=>{
  if(!active)return;
  setNow(Date.now());
  const tick=setInterval(()=>setNow(Date.now()),1000);
  return()=>clearInterval(tick);
 },[active?.startMs]);
 const seconds=active?Math.max(0,Math.floor((now-active.startMs)/1000)):saved?workoutTimeSeconds(saved):undefined;
 let manual:number|undefined;
 try{manual=manualWorkoutSeconds(start,end,nextDay);}catch{}
 async function write(change:Parameters<typeof saveWorkoutClock>[3],close=false){
  if(inFlight.current||!clock)return;
  ++readFresh.current;inFlight.current=true;setBusy(true);setNote("");
  try{const next=await saveWorkoutClock(appStorage,scope,day,change);setClock(next);fill(next.entries[day]);if(close)setOpen(false);}
  catch(e){setNote(e instanceof Error?e.message:"Could not save workout time.");}
  finally{inFlight.current=false;setBusy(false);}
 }
 const button=(label:string,action:()=>void,disabled=busy)=><Pressable accessibilityRole="button" onPress={action} disabled={disabled} style={[s.button,{opacity:disabled?.45:1}]}>
   <Text style={{color:colors.action,fontWeight:"700"}}>{label}</Text></Pressable>;
 const field=(label:string,val:string,update:(v:string)=>void)=><View style={{gap:3,flex:1}}>
   <Text style={{color:colors.muted}}>{label} (HH:MM)</Text>
   <TextInput accessibilityLabel={label} value={val} placeholder="HH:MM" onChangeText={update} editable={!!clock&&!active&&!busy}
     maxLength={5} style={[s.input,{color:colors.text,borderColor:colors.border}]} />
 </View>;
 return <>
 {seconds!==undefined?<Text style={[s.status,{color:colors.muted}]}>{active?"Workout timer running: ":"Workout duration: "}{formatWorkoutTime(seconds)}</Text>:null}
 <Modal visible={open} transparent animationType="none" onRequestClose={()=>{if(!busy)setOpen(false);}}>
  <View style={s.backdrop}><View accessibilityViewIsModal style={[s.dialog,{backgroundColor:colors.card,borderColor:colors.border}]}>
   <Text accessibilityRole="header" style={{color:colors.text,fontSize:19,fontWeight:"700"}}>Time Workout</Text>
   <Text style={{color:colors.muted}}>{labelGuestDay(day)}</Text>
   {clock?.active&&!active?<Text style={{color:colors.muted}}>A timer is active on {labelGuestDay(clock.active.day)}.</Text>:null}
   {active?<>
    <Text accessibilityLabel="Elapsed workout time" style={{color:colors.text,fontWeight:"700",fontSize:24}}>{formatWorkoutTime(seconds??0)}</Text>
    {button("Stop workout timer",()=>void write({type:"stop",now:Date.now(),expectedStart:active.startMs},true))}
   </>:<>
    {!saved?button("Start workout timer",()=>void write({type:"start",now:Date.now()}),busy||!clock||!!clock.active):null}
    <View style={s.row}>{field("Start time",start,setStart)}{field("End time",end,setEnd)}</View>
    <Pressable accessibilityRole="checkbox" accessibilityLabel="End time is next day" accessibilityState={{checked:nextDay,disabled:busy||!clock}} aria-checked={nextDay}
     disabled={busy||!clock} onPress={()=>setNextDay(!nextDay)} style={s.button}><Text style={{color:colors.text}}>{nextDay?"☑":"☐"} End time is next day</Text></Pressable>
    <Text style={{color:colors.text}}>Duration: {manual===undefined?"Not set":formatWorkoutTime(manual)}</Text>
   </>}
   {Platform.OS==="web"?<Pressable accessibilityRole="checkbox" accessibilityLabel="Auto-start on first completed strength set"
     accessibilityState={{checked:!!clock?.autoStart,disabled:busy||!clock}} aria-checked={!!clock?.autoStart}
     disabled={busy||!clock} onPress={()=>void write({type:"preference",enabled:!clock?.autoStart})} style={s.button}>
    <Text style={{color:colors.text}}>{clock?.autoStart?"☑":"☐"} Auto-start on first completed strength set</Text>
   </Pressable>:null}
   {note?<Text accessibilityRole="alert" style={{color:colors.text}}>{note}</Text>:null}
   <View style={[s.row,{justifyContent:"space-between"}]}>{button(active?"Done":"Cancel",()=>setOpen(false))}
    {!active?button("Save workout times",()=>void write({type:"manual",start,end,nextDay,expected:saved??null},true),busy||!clock||manual===undefined):null}</View>
  </View></View>
 </Modal></>;
}
const s=StyleSheet.create({backdrop:{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"#0009"},
 dialog:{width:"100%",maxWidth:460,borderWidth:1,borderRadius:9,gap:9,padding:13},row:{flexDirection:"row",gap:9},input:{minHeight:42,borderWidth:1,borderRadius:5,padding:8},
 button:{paddingHorizontal:8,minHeight:42,justifyContent:"center"},status:{padding:8}});
