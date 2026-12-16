import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { loadCoachAccountDiary, loadLocalCoachStrength } from "@/lib/coach-account-diary";
import { localStrengthBoundary, localStrengthDay, localStrengthIntent, replyLocalStrength } from "@/lib/coach-exercise-local";
import { answerCoachAccountTool, coachAccountTool } from "@/lib/coach-account-lookup";
import { darkGuestColors as ui } from "@/theme/guest-theme";
import { useAuth } from "@/providers/AuthProvider";

type ViewState = "checking" | "consent" | "ready" | "unavailable";
const accent="#254db7";
const version="coach-owner-v2";
const messages: Record<number,string> = {
  401:"Sign in again to continue.",403:"Coach access is off. Open it again to review your privacy choices.",
  400:"The coach couldn’t read the question or workout summary. Your logs are unchanged.",
  429:"The free coach limit has been reached for today. Your logs are unchanged.",
  503:"The coach is unavailable right now. Your logs are unchanged."
};

export function OwnerCoachLauncher(){
  const {session,loading}=useAuth();
  if(Platform.OS!=="web"||process.env.EXPO_PUBLIC_OWNER_COACH_ENABLED!=="true"||loading||!session)
    return <Pressable accessibilityRole="button" accessibilityLabel="AI coach unavailable" accessibilityState={{disabled:true}} disabled style={[styles.center,styles.dim]}><CoachIcon /></Pressable>;
  return <Launch key={session.user.id} token={session.access_token} ownerId={session.user.id}/>;
}
function CoachIcon(){
 return <><View style={styles.coachIcon}><Ionicons name="chatbubble-ellipses" size={23} color="#fff" /></View><Text style={styles.coachLabel}>Coach</Text></>;
}
function Launch({token,ownerId}:{token:string;ownerId:string}){
 const [open,setOpen]=useState(false);
 return <>
   <Pressable accessibilityRole="button" accessibilityLabel="Open AI coach" accessibilityState={{expanded:open}} onPress={()=>setOpen(true)} style={styles.center}>
    <CoachIcon />
   </Pressable>
   {open?<Modal visible transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
    <View style={styles.overlay}><View accessibilityViewIsModal style={styles.card}>
     <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>PulsePilot AI coach</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close AI coach" onPress={()=>setOpen(false)} style={styles.hit}><Ionicons name="close" size={22}/></Pressable></View>
     <AccountCoach token={token} ownerId={ownerId}/>
    </View></View>
   </Modal>:null}
 </>;
}
function AccountCoach({token,ownerId}:{token:string;ownerId:string}){
 const [phase,setPhase]=useState<ViewState>("checking"),[question,setQuestion]=useState(""),[reply,setReply]=useState(""),
 [error,setError]=useState(""),[busy,setBusy]=useState(false),[topic,setTopic]=useState<"training"|"nutrition">("training");
 const inflight=useRef<AbortController|null>(null);
 const access=useRef<{token:string;ownerId:string;enabled:boolean}|null>(null);
 useLayoutEffect(()=>{
  const lease={token,ownerId,enabled:false};access.current=lease;
  setPhase("checking");setReply("");setQuestion("");setError("");
  return ()=>{access.current=null;inflight.current?.abort();inflight.current=null;};
 },[token,ownerId]);
 useEffect(()=>{
  inflight.current?.abort();
  const controller=new AbortController(),lease=access.current;
  inflight.current=controller;setPhase("checking");setQuestion("");setReply("");setError("");setBusy(false);
  void fetch("/api/owner-coach",{credentials:"same-origin",signal:controller.signal,headers:{Authorization:"Bearer "+token}})
   .then(async r=>{
    const body=r.ok?await r.json():null;
    if(inflight.current!==controller||!lease||access.current!==lease)return;
    lease.enabled=body?.enabled===true;
    setPhase(typeof body?.enabled==="boolean"?(body.enabled?"ready":"consent"):"unavailable");
   })
   .catch(()=>{if(inflight.current===controller)setPhase("unavailable");})
   .finally(()=>{if(inflight.current===controller)inflight.current=null;});
  return ()=>{inflight.current?.abort();inflight.current=null;};
 },[token,ownerId]);
 async function request(method:"POST"|"PUT",body:Record<string,unknown>){
  const lease=access.current;
  if(inflight.current||!lease||lease.ownerId!==ownerId||lease.token!==token||(method==="POST"&&!lease.enabled))return;
  if(method==="PUT"&&body.allow===false)lease.enabled=false;
  const controller=new AbortController();inflight.current=controller;setReply("");setError("");setBusy(true);
  const current=()=>access.current===lease&&inflight.current===controller&&!controller.signal.aborted;
  try{
   if(method==="POST"){
    const now=new Date(),tool=typeof body.message==="string"?coachAccountTool(body.message,now):null;
    if(tool){
     const answer=await answerCoachAccountTool(tool,ownerId,()=>current()&&lease.enabled,now);
     if(current()&&lease.enabled&&answer){setReply(answer);setQuestion("");}
     return; // The account lookup result never goes to a third-party model.
    }
    const intent=body.topic==="training"&&typeof body.message==="string"?localStrengthIntent(body.message):null;
    if(intent){
     const boundary=localStrengthBoundary(intent);
     if(boundary){if(current()&&lease.enabled){setReply(boundary);setQuestion("");}return;}
     const history=await loadLocalCoachStrength(ownerId);
     if(!current()||!lease.enabled)return;
     const answer=replyLocalStrength(intent,history.rows,localStrengthDay(),history.unreadable);
     if(answer){setReply(answer);setQuestion("");return;}
    }
    const diary=await loadCoachAccountDiary(ownerId,body.topic==="nutrition"?"nutrition":"training");
    if(!current()||!lease.enabled)return;
    body={...body,diary};
   }
   const r=await fetch("/api/owner-coach",{method,credentials:"same-origin",signal:controller.signal,
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=r.ok?await r.json():null;
   if(!current())return;
   if(!r.ok){setError(messages[r.status]??"The coach is unavailable right now.");return;}
   if(method==="PUT"&&typeof data?.enabled==="boolean"){lease.enabled=data.enabled;setPhase(data.enabled?"ready":"consent");setQuestion("");return;}
   if(method==="POST"&&typeof data?.reply==="string"&&data.reply.trim()&&data.reply.length<=2200){setReply(data.reply.trim());setQuestion("");return;}
   setError("The coach didn’t return a usable response.");
  }catch{if(inflight.current===controller)setError("The coach is unavailable right now.");}
  finally{if(inflight.current===controller){inflight.current=null;setBusy(false);}}
 }
 function submit(){const message=question.trim();if(phase==="ready"&&message&&message.length<=700)void request("POST",{topic,message});}
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
  {phase==="checking"?<ActivityIndicator accessibilityLabel="Checking coach access"/>:null}
  {phase==="unavailable"?<Text>The coach isn’t available for this account. No logs were sent.</Text>:null}
  {phase==="consent"?<>
   <Text>Cloudflare’s AI processes your question and relevant totals from this account on this browser. It can see up to 14 days of logged activity and a separate count of completed sets from supported imports. It doesn’t get your backup file, guest logs, Garmin data, names, or raw notes.</Text>
   <Text>It offers general fitness and nutrition guidance, not medical advice. Turn it off here any time. Turning it off stops future requests.</Text>
   <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{busy,disabled:busy}} onPress={()=>void request("PUT",{allow:true,version})} style={styles.primary}><Text style={styles.white}>Enable AI coach</Text></Pressable>
  </>:null}
  {phase==="ready"?<>
   <Text>Coach can look up supported questions in your Profile, Diary, weights and Training. Private lookup results aren’t sent to Cloudflare.</Text>
   <View style={styles.header}>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:topic==="training"}} disabled={busy} onPress={()=>{setTopic("training");setReply("");}} style={styles.hit}><Text style={topic==="training"?styles.selected:undefined}>Training</Text></Pressable>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:topic==="nutrition"}} disabled={busy} onPress={()=>{setTopic("nutrition");setReply("");}} style={styles.hit}><Text style={topic==="nutrition"?styles.selected:undefined}>Nutrition</Text></Pressable>
   </View>
   <TextInput accessibilityLabel="Your coach question" placeholder="Ask about your training or food logs" value={question} onChangeText={setQuestion} multiline maxLength={700} editable={!busy} style={styles.input}/>
   <Pressable accessibilityRole="button" disabled={busy||!question.trim()} accessibilityState={{busy,disabled:busy||!question.trim()}} onPress={submit} style={[styles.primary,(busy||!question.trim())&&styles.dim]}><Text style={styles.white}>{busy?"Working…":"Ask coach"}</Text></Pressable>
   {reply?<Text accessibilityLiveRegion="polite" selectable>{reply}</Text>:null}
   <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void request("PUT",{allow:false,version})} style={styles.hit}><Text style={styles.selected}>Turn off AI coach</Text></Pressable>
  </>:null}
  {error?<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>:null}
 </ScrollView>;
}
const styles=StyleSheet.create({
 center:{flex:1,minWidth:0,minHeight:55,alignItems:"center",justifyContent:"center",gap:3},
 coachIcon:{width:40,height:40,borderRadius:20,backgroundColor:ui.action,alignItems:"center",justifyContent:"center"},
 coachLabel:{color:ui.muted,fontWeight:"700",fontSize:11},
 overlay:{flex:1,backgroundColor:"#0009",justifyContent:"flex-end",alignItems:"center",padding:14},
 card:{width:"100%",maxWidth:510,maxHeight:"90%",backgroundColor:"#fff",borderRadius:18,padding:16},
 header:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
 title:{fontSize:21,fontWeight:"700"},hit:{paddingHorizontal:8,minHeight:44,justifyContent:"center"},
 body:{gap:12,paddingTop:8},selected:{fontWeight:"700",color:accent},error:{color:"#9f272a"},
 input:{borderWidth:1,borderColor:"#aeb7c4",minHeight:70,padding:10,borderRadius:10},primary:{padding:13,backgroundColor:accent,borderRadius:10},
 dim:{opacity:0.5},white:{color:"#fff",fontWeight:"700",textAlign:"center"}
});
