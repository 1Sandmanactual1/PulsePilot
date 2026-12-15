import {useEffect,useMemo,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import Svg,{Circle,Line,Polyline} from "react-native-svg";
import {FitListRow,FitTrackTabs} from "@/components/FitTrainingShell";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {appStorage} from "@/lib/storage";
import {labelGuestDay,localDay} from "@/lib/guest-workout";
import {bodyDefaults,bodySeries,changeBodyBook,fitBodyStorageKey,readBodyBook,type BodyBook,type BodyDefinition,type BodyEntry} from "@/lib/fit-body-tracker";
import {loadImportedWeights} from "@/lib/weight-history-import";
import type {WeightLogEntry} from "@/types/domain";

type Tab="Track"|"History"|"Graph";
type Pane="summary"|"measurements"|"definition"|"entry"|"record-day";
const timeDefault=()=>new Date().toTimeString().slice(0,5);
const pretty=(v:number)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(v);
const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const defaults=new Set(bodyDefaults().map(d=>d.id));
const commonUnits=["","kg","lb","cm","in","%"];

export function FitBodyTracker({scope,day,onBack,manualWeight=[]}:{scope:string;day:string;onBack:()=>void;manualWeight?:readonly WeightLogEntry[]}){
 const {colors}=useGuestAppearance();
 const [book,setBook]=useState<BodyBook|null>(null),[archive,setArchive]=useState<BodyEntry[]>([]);
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[tab,setTab]=useState<Tab>("Track");
 const [pane,setPane]=useState<Pane>("summary"),[metric,setMetric]=useState(""),[filter,setFilter]=useState(false),[point,setPoint]=useState<string>();
 const [def,setDef]=useState<BodyDefinition|null>(null),[existing,setExisting]=useState<BodyEntry|null>(null);
 const [form,setForm]=useState({day,time:timeDefault(),value:"",note:""}),[target,setTarget]=useState(""),[confirm,setConfirm]=useState(false),[recordDay,setRecordDay]=useState("");
 const observations=useMemo(()=>[...archive,...manualWeight.flatMap(e=>{
  const stamp=new Date(e.loggedAt);
  return !Number.isFinite(+stamp)||!Number.isFinite(e.weightLb)?[]:[{id:"manual:"+e.id,measurement:"weight",day:localDay(stamp),time:stamp.toTimeString().slice(0,5),value:e.weightLb,unit:"lb",note:e.note}];
 })],[manualWeight,archive]);
 useEffect(()=>{
  let open=true;setBook(null);
  void appStorage.getItem(fitBodyStorageKey(scope)).then(readBodyBook).then(b=>{if(open)setBook(b);})
   .catch(()=>{if(open)setNotice("Saved measurements couldn’t be read. They weren’t changed.");});
  void loadImportedWeights(scope==="guest"?undefined:scope.slice(8)).then(weights=>{
   if(open)setArchive(weights.map((w,i)=>({id:"import:"+i,measurement:"weight",day:w.date,time:"",unit:w.unit,value:w.value})));
  }).catch(()=>{if(open)setNotice("Imported weigh-ins are temporarily unavailable.");});
  return ()=>{open=false;};
 },[scope]);
 async function write(edit:(b:BodyBook)=>BodyBook,done?:()=>void){
  if(busy||!book)return;
  setBusy(true);setNotice("");
  try{setBook(await changeBodyBook(appStorage,scope,edit));done?.();}
  catch(e){setNotice(e instanceof Error?e.message:"Could not save this measurement.");}
  finally{setBusy(false);}
 }
 const btn=(name:string,action:()=>void,disabled=busy)=> <FitListRow name={name} onPress={action} disabled={disabled}/>;
 const field=(label:string,value:string,change:(v:string)=>void)=><View style={s.fields}>
  <Text style={{color:colors.muted}}>{label}</Text><TextInput accessibilityLabel={label} value={value} editable={!busy} onChangeText={change}
    style={[s.input,{color:colors.text,borderColor:colors.border}]}/></View>;
 const visible=(book?.definitions??[]).filter(x=>x.enabled);
 const visibleMetric=visible.find(x=>x.id===metric);
 const active=visibleMetric??visible[0];
 const series=book&&active?bodySeries(book,active,observations):[];
 const lineWidth=316,lineHeight=160;
 const chart=series.slice(-120);
 const chartValues=chart.map(x=>x.value);
 if(active?.goal?.type==="target")chartValues.push(active.goal.value);
 const min=Math.min(...chartValues),max=Math.max(...chartValues);
 const stamp=(e:BodyEntry)=>Date.parse(e.day+"T"+(e.time||"00:00")+":00Z");
 const firstStamp=chart.length?stamp(chart[0].entry):0;
 const lastStamp=chart.length?stamp(chart[chart.length-1].entry):firstStamp;
 const x=(i:number)=>lastStamp>firstStamp?15+(stamp(chart[i].entry)-firstStamp)*(lineWidth-30)/(lastStamp-firstStamp):lineWidth/2;
 const y=(v:number)=>max===min?lineHeight/2:lineHeight-12-(lineHeight-24)*(v-min)/(max-min);
 function entry(d:BodyDefinition,old?:BodyEntry){
  const previous=book?bodySeries(book,d,observations).at(-1):undefined;
  setDef(d);setExisting(old??null);setForm(old?{day:old.day,time:old.time,value:String(old.value),note:old.note??""}:
    {day,time:timeDefault(),value:previous===undefined?"":String(Number(previous.value.toFixed(3))),note:""});
  setNotice("");setPane("entry");
 }
 function config(d?:BodyDefinition){
  setDef(d??{id:uid(),name:"",unit:"",enabled:true});setTarget(d?.goal?.type==="target"?String(d.goal.value):"");
  setConfirm(false);setNotice("");setPane("definition");
 }
 function saveDef(){
  if(!def||!def.name.trim()){setNotice("Enter a measurement name.");return;}
  const value=Number(target);
  if(def.goal?.type==="target"&&(!target.trim()||!Number.isFinite(value)||value<0)){setNotice("Enter a valid target value.");return;}
  const next={...def,name:def.name.trim(),unit:def.unit.trim(),goal:def.goal?.type==="target"?{type:"target" as const,value}:def.goal};
  void write(b=>({...b,definitions:b.definitions.some(x=>x.id===next.id)?b.definitions.map(x=>x.id===next.id?next:x):[next,...b.definitions]}),()=>setPane("measurements"));
 }
 function saveEntry(){
  if(!def)return;
  const value=Number(form.value),unit=existing?.unit??def.unit;
  if(!form.value.trim()||!Number.isFinite(value)||value<0||!form.day||form.day>localDay()){setNotice("Enter a valid value and a date that isn’t in the future.");return;}
  const row={id:existing?.id??uid(),measurement:def.id,day:form.day,time:form.time,value,unit,note:form.note.trim()||undefined};
  void write(b=>({...b,entries:existing?b.entries.map(e=>e.id===row.id?row:e):[...b.entries,row]}),()=>setPane("summary"));
 }
 function back(){
  if(pane==="summary")onBack();
  else{setPane(pane==="definition"?"measurements":"summary");setConfirm(false);setNotice("");}
 }
 function history(dayFilter?:string){
  if(!book)return null;
  return visible.flatMap(d=>!dayFilter&&visibleMetric&&visibleMetric.id!==d.id?[]:bodySeries(book,d,observations))
    .filter(p=>!dayFilter||p.entry.day===dayFilter).sort((a,b)=>(b.entry.day+b.entry.time).localeCompare(a.entry.day+a.entry.time))
    .slice(0,200).map(({entry:e,value,delta})=>{
      const d=visible.find(x=>x.id===e.measurement)!;
      const editable=book.entries.some(x=>x.id===e.id);
      return <View style={[s.row,{borderColor:colors.border}]} key={e.id}>
        <FitListRow name={`${d.name} · ${pretty(value)} ${d.unit}`} sub={[labelGuestDay(e.day),e.time,delta===undefined?null:(delta>0?"+":"")+pretty(delta)+" "+d.unit,e.note].filter(Boolean).join(" · ")}
          onPress={()=>entry(d,e)} disabled={!editable||busy}/>
      </View>;
    });
 }
 return <View style={{gap:10}}>
   {btn(pane==="summary"?"Back to Training":"Back",back)}
   <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:"700"}}>{pane==="measurements"?"Measurements":pane==="entry"?def?.name:pane==="definition"?"Measurement settings":pane==="record-day"?labelGuestDay(recordDay):"Body Tracker"}</Text>
   {notice?<Text accessibilityRole="alert" style={{color:colors.text}}>{notice}</Text>:null}
   {!book?<Text style={{color:colors.muted}}>{notice?"No changes made.":"Loading measurements…"}</Text>:null}
   {book&&pane==="summary"?<>
    <FitTrackTabs tab={tab} onPick={v=>{setTab(v);setFilter(false);}}/>
    {btn("Measurements",()=>setPane("measurements"))}
    {tab==="Track"?visible.map(d=>{
     const last=bodySeries(book,d,observations).at(-1);
     return <FitListRow key={d.id} name={d.name} sub={last?`${pretty(last.value)} ${d.unit} · ${labelGuestDay(last.entry.day)}${last.delta===undefined?"":` · ${last.delta>0?"+":""}${pretty(last.delta)}`}`:"No measurements yet"} onPress={()=>entry(d)}/>;
    }):<>
     {btn(tab==="History"?(visibleMetric?.name??"All measurements"):(active?.name??"Choose measurement"),()=>setFilter(!filter))}
     {filter?<View>{tab==="History"?btn("All measurements",()=>{setMetric("");setFilter(false);}):null}{visible.map(d=><View key={d.id}>{btn(d.name,()=>{setMetric(d.id);setPoint(undefined);setFilter(false);})}</View>)}</View>:null}
     {tab==="History"?history():chart.length?<View>
      <Svg width="100%" height={lineHeight} viewBox={`0 0 ${lineWidth} ${lineHeight}`}>
       {active?.goal?.type==="target"?<Line x1={13} x2={lineWidth-13} y1={y(active.goal.value)} y2={y(active.goal.value)} stroke={colors.muted} strokeDasharray="4,4"/>:null}
       <Polyline points={chart.map((p,i)=>`${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke={colors.action} strokeWidth={2}/>
       {chart.map((p,i)=><Circle key={p.entry.id} cx={x(i)} cy={y(p.value)} r={p.entry.id===point?6:4} fill={colors.action} onPress={()=>setPoint(p.entry.id)}/>)}
      </Svg>
      {chart.find(p=>p.entry.id===point)?(()=>{const value=chart.find(p=>p.entry.id===point)!;
       return btn(`${pretty(value.value)} ${active?.unit} · ${labelGuestDay(value.entry.day)}`,()=>{setRecordDay(value.entry.day);setPane("record-day");});})():null}
     </View>:<Text style={{color:colors.muted}}>No measurements to graph yet.</Text>}
    </>}
   </>:null}
   {book&&pane==="measurements"?<>{btn("Add measurement",()=>config())}
    {book.definitions.map(d=><View key={d.id} style={[s.row,{borderColor:colors.border,flexDirection:"row",alignItems:"center"}]}>
     <View style={{flex:1}}>{btn(d.name,()=>config(d))}</View>
     <Pressable accessibilityRole="checkbox" accessibilityLabel={`Track ${d.name}`} accessibilityState={{checked:d.enabled,disabled:busy}} aria-checked={d.enabled} disabled={busy}
       onPress={()=>void write(b=>({...b,definitions:b.definitions.map(x=>x.id===d.id?{...x,enabled:!x.enabled}:x)}))} style={{padding:10}}>
       <Text style={{color:colors.action,fontSize:22}}>{d.enabled?"☑":"☐"}</Text></Pressable>
    </View>)}</>:null}
   {book&&pane==="entry"&&def?<>
    {field("Date (YYYY-MM-DD)",form.day,v=>setForm(f=>({...f,day:v})))}
    {field("Time (HH:MM)",form.time,v=>setForm(f=>({...f,time:v})))}
    {field(`Value${(existing?.unit??def.unit)?" ("+(existing?.unit??def.unit)+")":""}`,form.value,v=>setForm(f=>({...f,value:v})))}
    {field("Comment",form.note,v=>setForm(f=>({...f,note:v})))}
    {btn("Save",saveEntry)}
   </>:null}
   {book&&pane==="definition"&&def?<>
    {defaults.has(def.id)?<Text style={{color:colors.text}}>{def.name}</Text>:field("Name",def.name,v=>setDef({...def,name:v}))}
    {field("Unit",def.unit,v=>setDef({...def,unit:v}))}
    <View style={{flexDirection:"row",flexWrap:"wrap"}}>{commonUnits.map(u=><View key={u}>{btn(u||"No unit",()=>setDef({...def,unit:u}))}</View>)}</View>
    <Text style={{color:colors.text}}>Goal</Text>
    <View style={{flexDirection:"row",flexWrap:"wrap"}}>{(["none","increase","decrease","target"] as const).map(t=><View key={t}>{btn(t==="target"?"Specific value":t[0].toUpperCase()+t.slice(1),()=>setDef({...def,goal:t==="none"?undefined:t==="target"?{type:t,value:Number(target)}:{type:t}}))}</View>)}</View>
    {def.goal?.type==="target"?field("Target value",target,setTarget):null}
    {btn("Save",saveDef)}
    {book.definitions.some(d=>d.id===def.id)?btn(confirm?(defaults.has(def.id)?"Confirm reset":"Confirm delete"):(defaults.has(def.id)?"Reset measurements":"Delete measurement"),()=>{
     if(!confirm){setConfirm(true);return;}
     void write(b=>({definitions:defaults.has(def.id)?b.definitions:b.definitions.filter(d=>d.id!==def.id),entries:b.entries.filter(e=>e.measurement!==def.id)}),()=>setPane("measurements"));
    }):null}
   </>:null}
   {book&&pane==="record-day"?history(recordDay):null}
 </View>;
}
const s=StyleSheet.create({row:{borderBottomWidth:1},fields:{gap:4},input:{borderWidth:1,borderRadius:5,padding:8,minHeight:40}});
