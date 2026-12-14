import {createElement,useEffect,useRef,useState} from "react";
import {Platform,Pressable,Text,View} from "react-native";
import {useAuth} from "@/providers/AuthProvider";
import {getAccountClient} from "@/lib/supabase";
import {appStorage} from "@/lib/storage";
import {parseFitNotes,type Batch} from "@/lib/fitnotes-guest-core.mjs";
import {accountFitNotesStore,type AccountLedger} from "@/lib/account-fitnotes.mjs";
import {colors} from "@/theme/theme";

const store=accountFitNotesStore({
 storage:appStorage,
 async verifiedId(){
  const client=getAccountClient();
  if(!client)return null;
  const before=(await client.auth.getSession()).data.session;
  if(!before)return null;
  const {data,error}=await client.auth.getUser(before.access_token);
  const after=(await client.auth.getSession()).data.session;
  return !error && data.user?.id===before.user.id && after?.user.id===before.user.id &&
    after.access_token===before.access_token ? data.user.id:null;
 },
 async withLock(key,fn){
  if(typeof navigator==="undefined"||!navigator.locks)throw Error("Secure browser storage locking is unavailable. No changes were made.");
  return navigator.locks.request(key,()=>fn());
 }
});
const ink={color:colors.text} as const;
function Button({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
 style={{padding:12,borderRadius:10,borderWidth:1,borderColor:colors.text,opacity:disabled?0.5:1}}><Text style={ink}>{title}</Text></Pressable>;
}
export function AccountFitNotes({mode}:{mode:"import"|"history"}){
 const {session,loading}=useAuth();
 if(Platform.OS!=="web")return null;
 if(loading||!session?.user.id)return <Text style={ink}>Sign in to view account FitNotes history.</Text>;
 return <Panel key={session.user.id} id={session.user.id} mode={mode}/>;
}
function Panel({id,mode}:{id:string;mode:"import"|"history"}){
 const [state,setState]=useState<AccountLedger|null>(null);
 const [batch,setBatch]=useState<Batch|null>(null);
 const [skip,setSkip]=useState<number[]>([]);
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [page,setPage]=useState(0);
 const request=useRef(0);
 const alive=useRef(false);
 useEffect(()=>{
  alive.current=true;
  void store.load(id).then(x=>{if(alive.current)setState(x)}).catch(e=>{if(alive.current)setError(e.message)});
  return()=>{alive.current=false;request.current++};
 },[id]);
 if(!state)return <Text style={ink}>{error||"Verifying your account before opening imports…"}</Text>;
 if(mode==="history"){
  const dated=Array.from(new Set(state.rows.map(r=>r.date))).sort().reverse();
  const day=dated[page];
  return <View style={{gap:8}}>
   <Text style={ink} accessibilityRole="header">Imported FitNotes history</Text>
   <Text style={ink}>This account, on this browser only. Imported sets do not overwrite your manual Training log.</Text>
   {day?<><Text style={ink}>{day}</Text>{state.rows.filter(r=>r.date===day).map(r=><Text key={r.id} style={ink}>{r.exercise}: {r.weight} {r.unit} × {r.reps} reps{r.notes?` · ${r.notes}`:""}</Text>)}
   <Button title="Newer imported date" disabled={page===0} onPress={()=>setPage(page-1)}/><Button title="Older imported date" disabled={page>=dated.length-1} onPress={()=>setPage(page+1)}/></>
   :<Text style={ink}>No imported sets on this browser. Import a CSV in Settings.</Text>}
  </View>;
 }
 const preview=batch?store.preview(batch,state):null;
 async function choose(file:File){
  const version=++request.current;
  setBusy(true);setError("");setBatch(null);setSkip([]);setPage(0);setConfirmed(false);
  try{
   if(!/\.csv$/i.test(file.name)||file.size>5_000_000)throw Error("Choose a FitNotes strength-training CSV under 5 MB. Other formats aren’t supported.");
   const next=await parseFitNotes(await file.text());
   if(alive.current&&version===request.current)setBatch(next);
  }catch(e){if(alive.current&&version===request.current)setError(e instanceof Error?e.message:"Could not read the CSV.");}
  finally{if(alive.current&&version===request.current)setBusy(false);}
 }
 async function commit(){
  if(!batch||!preview||preview.duplicate||busy||(preview.overlaps.length&&!confirmed))return;
  setBusy(true);setError("");
  try{
   const result=await store.save(id,batch,{action:"skip-selected-overlaps",rowIndices:skip},preview.overlaps);
   if(!alive.current)return;
   setState(result.state);
   if(result.status==="needs-review"){setConfirmed(false);setSkip([]);setError("The local history changed. Review current matches before saving.");}
   else{setBatch(null);setError(result.status==="duplicate"?"Already imported. No changes made.":result.status==="all-skipped"?"All reviewed rows skipped; nothing saved.":`Imported ${batch.rows.length-skip.length} dated sets on this browser.`);}
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:"Could not save the import.");}
  finally{if(alive.current)setBusy(false);}
 }
 return <View style={{gap:8}}>
  <Text style={ink} accessibilityRole="header">Import FitNotes CSV</Text>
  <Text style={ink}>Workout data stays in browser storage for this verified account. It does not sync across devices. Guest data and older summaries are not moved or changed.</Text>
  {createElement("input",{type:"file",accept:".csv,text/csv","aria-label":"Account FitNotes CSV file",disabled:busy,
   onChange:(e:{currentTarget:HTMLInputElement})=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void choose(file);}})}
  {error?<Text style={ink} accessibilityLiveRegion="polite">{error}</Text>:null}
  {batch&&preview?<><Text style={ink}>{batch.rows.length} sets across {new Set(batch.rows.map(r=>r.date)).size} dates.</Text>
   {preview.duplicate?<Text style={ink}>Already imported. No changes made.</Text>:<>
    {preview.overlaps.length?<><Text style={ink}>{preview.overlaps.length} existing matches. Select rows to skip and confirm.</Text>
    {preview.overlaps.slice(page*20,(page+1)*20).map(i=><Button key={i} title={`${skip.includes(i)?"Skip":"Keep"} row ${i+1}: ${batch.rows[i].date} ${batch.rows[i].exercise} ${batch.rows[i].weight} ${batch.rows[i].unit}`}
      onPress={()=>{setConfirmed(false);setSkip(skip.includes(i)?skip.filter(n=>n!==i):[...skip,i]);}}/>)}
    <Button title="Previous matches" disabled={page===0} onPress={()=>setPage(page-1)}/>
    <Button title="Next matches" disabled={(page+1)*20>=preview.overlaps.length} onPress={()=>setPage(page+1)}/>
    <Button title={confirmed?"Overlap decisions confirmed":"Confirm overlap decisions"} onPress={()=>setConfirmed(true)}/></>:null}
    <Button title={`Import ${batch.rows.length-skip.length} account sets`} disabled={busy||Boolean(preview.overlaps.length&&!confirmed)} onPress={()=>void commit()}/>
   </>}
  </>:null}
 </View>;
}
