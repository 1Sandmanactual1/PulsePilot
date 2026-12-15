import {FitWorkoutDuration} from "@/components/FitWorkoutDuration";
import {useMemo,useState} from "react";
import {Pressable,StyleSheet,Text,View} from "react-native";
import {WorkoutBrowser} from "@/components/WorkoutBrowser";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitListRow} from "@/components/FitTrainingShell";
import {buildWorkoutAnalysis,volumeIn,type AnalysisBucket,type AnalysisPeriod} from "@/lib/fit-workout-analysis";
import {exerciseKey,type BrowseSet} from "@/lib/workout-browse";
type Metric="workouts"|"sets"|"volume";
const metrics:Record<Metric,string>={workouts:"Workouts",sets:"Sets",volume:"Volume"};
const periods:Record<AnalysisPeriod,string>={year:"Year",month:"Month",week:"Week"};
const display=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
function currentPeriod(date:string,period:AnalysisPeriod){
 if(period==="year")return date.slice(0,4);
 if(period==="month")return date.slice(0,7);
 const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
}
function periodText(s:string,period:AnalysisPeriod){
 return period==="year"?s:new Intl.DateTimeFormat(undefined,{timeZone:"UTC",...(period==="month"?{month:"long",year:"numeric"}:{month:"short",day:"numeric",year:"numeric"})}).format(new Date((period==="month"?s+"-01":s)+"T12:00:00Z"));
}
export function FitWorkoutAnalysis({rows,date,scope,back,openDay,incomplete=false}:{
 rows:readonly BrowseSet[];date:string;scope:string;back:()=>void;openDay:(date:string)=>void;incomplete?:boolean;
}){
 const {colors}=useGuestAppearance();
 const [tab,setTab]=useState<"breakdown"|"yearly"|"duration">("breakdown");
 const [metric,setMetric]=useState<Metric>("workouts"),[period,setPeriod]=useState<AnalysisPeriod>("month");
 const [category,setCategory]=useState(""),[exercise,setExercise]=useState(""),[unit,setUnit]=useState<"lb"|"kg">("lb");
 const [choose,setChoose]=useState<null|"category"|"exercise"|"metric"|"period">(null);
 const [selectedPeriod,setSelectedPeriod]=useState(""),[drill,setDrill]=useState("");
 const categories=useMemo(()=>[...new Set(rows.filter(r=>r.completed!==false).map(r=>r.category??"Uncategorized"))].sort(),[rows]);
 const available=useMemo(()=>Array.from(new Map(rows.filter(r=>r.completed!==false&&(!category||(r.category??"Uncategorized")===category)).map(r=>[exerciseKey(r.name),r.name])).values()).sort(),[rows,category]);
 const filtered=useMemo(()=>rows.filter(r=>(!category||(r.category??"Uncategorized")===category)&&(!exercise||exerciseKey(r.name)===exerciseKey(exercise))),[rows,category,exercise]);
 const activePeriod=tab==="yearly"?"year":period;
 const totals=useMemo(()=>buildWorkoutAnalysis(filtered,activePeriod),[filtered,activePeriod]);
 const amount=(r:AnalysisBucket)=>metric==="volume"?volumeIn(r,unit):r[metric];
 const unitText=metric==="volume"?" "+unit:"";
 const defaultPeriod=currentPeriod(date,period);
 const visiblePeriod=selectedPeriod||defaultPeriod;
 const periodRows=useMemo(()=>filtered.filter(r=>r.completed!==false&&currentPeriod(r.date,period)===visiblePeriod),[filtered,period,visiblePeriod]);
 const split=useMemo(()=>{
  const entries=new Map<string,{name:string;rows:BrowseSet[]}>();
  for(const r of periodRows){
   const k=exerciseKey(r.name);
   const entry=entries.get(k)??{name:r.name,rows:[]};entry.rows.push(r);entries.set(k,entry);
  }
  return Array.from(entries.values()).flatMap(e=>{const t=buildWorkoutAnalysis(e.rows,period)[0];return t?[{name:e.name,totals:t}]:[];}).sort((a,b)=>a.name.localeCompare(b.name));
 },[periodRows,period]);
 const button=(name:string,action:()=>void,selected=false)=><FitListRow name={name} selected={selected} onPress={action}/>;
 if(drill)return <WorkoutBrowser rows={rows} initialDate={date} goalScope={scope} initialBackLabel="Back to Analysis" initialExercise={{key:exerciseKey(drill),tab:"History"}} onClose={()=>setDrill("")}
   onEditDay={openDay} incomplete={incomplete}/>;
 const periodsAvailable=[...new Set([defaultPeriod,...totals.map(r=>r.period)])].sort().reverse();
 const top=Math.max(1,...totals.map(amount));
 return <View style={s.root}>
  {button("Back to Training",back)}
  <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:"700"}}>Analysis</Text>
  <View accessibilityRole="tablist" style={s.actions}>{([["breakdown","Breakdown"],["yearly","Yearly"],["duration","Duration"]] as const).map(([k,label])=><Pressable
   key={k} accessibilityRole="tab" accessibilityState={{selected:k===tab}} aria-selected={k===tab} onPress={()=>{setTab(k);setChoose(null);}}
   style={[s.tab,{borderColor:k===tab?colors.action:colors.border}]}><Text style={{color:colors.text,fontWeight:"700"}}>{label}</Text></Pressable>)}</View>
  {incomplete?<Text accessibilityRole="alert" style={{color:colors.muted}}>Some workout history is unavailable. Totals may be incomplete.</Text>:null}
  {tab==="duration"?<FitWorkoutDuration key={scope} scope={scope} openDay={openDay}/>:<>
  <View style={s.actions}>{button(category||"All Categories",()=>setChoose(choose==="category"?null:"category"))}
   {button(exercise||"All Exercises",()=>setChoose(choose==="exercise"?null:"exercise"))}
   {tab==="yearly"?button(metrics[metric],()=>setChoose(choose==="metric"?null:"metric")):
    button(periods[period],()=>setChoose(choose==="period"?null:"period"))}</View>
  {choose==="category"?<View>{button("All Categories",()=>{setCategory("");setExercise("");setChoose(null);})}
   {categories.map(v=><View key={v}>{button(v,()=>{setCategory(v);setExercise("");setChoose(null);},category===v)}</View>)}</View>:null}
  {choose==="exercise"?<View>{button("All Exercises",()=>{setExercise("");setChoose(null);})}
   {available.map(v=><View key={v}>{button(v,()=>{setExercise(v);setChoose(null);},exercise===v)}</View>)}</View>:null}
  {choose==="metric"?<View>{(Object.keys(metrics) as Metric[]).map(v=><View key={v}>{button(metrics[v],()=>{setMetric(v);setChoose(null);},metric===v)}</View>)}</View>:null}
  {choose==="period"?<View>{(Object.keys(periods) as AnalysisPeriod[]).map(v=><View key={v}>{button(periods[v],()=>{setPeriod(v);setSelectedPeriod("");setChoose(null);},period===v)}</View>)}</View>:null}
  {tab==="yearly"?<>
   {metric==="volume"?<View style={s.actions}>{button("lb",()=>setUnit("lb"),unit==="lb")}{button("kg",()=>setUnit("kg"),unit==="kg")}</View>:null}
   <Text style={{color:colors.muted}}>{metrics[metric]} by year</Text>
   {totals.length?totals.map(r=><View key={r.period} accessible accessibilityLabel={r.period+": "+display.format(amount(r))+unitText} style={s.barRow}>
    <Text style={{color:colors.text,minWidth:43}}>{r.period}</Text>
    <View style={[s.track,{backgroundColor:colors.border}]}><View style={{height:"100%",backgroundColor:colors.action,width:`${amount(r)/top*100}%`}}/></View>
    <Text style={{color:colors.text,minWidth:42,textAlign:"right"}}>{display.format(amount(r))+unitText}</Text>
   </View>):<Text style={{color:colors.muted}}>No recorded workouts match these filters.</Text>}
  </>:<>
   <View style={s.actions}>
    {button("Previous period",()=>{const prev=periodsAvailable.find(x=>x<visiblePeriod);if(prev)setSelectedPeriod(prev);})}
    <Text accessibilityRole="header" style={{color:colors.text,fontWeight:"700"}}>{periodText(visiblePeriod,period)}</Text>
    {button("Next period",()=>{const next=periodsAvailable.filter(x=>x>visiblePeriod).at(-1);if(next)setSelectedPeriod(next);})}
   </View>
   {split.length?split.map(({name,totals:r})=><FitListRow key={name} name={name}
    sub={`${r.workouts} workout${r.workouts===1?"":"s"} · ${r.sets} set${r.sets===1?"":"s"}${r.strengthSets?" · "+display.format(volumeIn(r,unit))+" "+unit:""}`}
    onPress={()=>setDrill(name)}/>):<Text style={{color:colors.muted}}>No recorded workouts in this period.</Text>}
  </>}
  </>}
 </View>;
}
const s=StyleSheet.create({root:{gap:10},actions:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:6},
 tab:{padding:9,minWidth:88,minHeight:43,borderBottomWidth:2},barRow:{flexDirection:"row",gap:8,alignItems:"center",minHeight:35},
 track:{flex:1,borderRadius:4,height:16,overflow:"hidden"}});
