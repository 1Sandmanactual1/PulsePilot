import {fitRepMaxHistory} from "@/lib/fit-rep-max-history";
import {exactRepGraphWeight} from "@/lib/fit-exact-rep-graph";
import {graphModes as modes,type FitGraphMode as Mode} from "@/lib/fit-graph-default";
import {useEffect,useMemo,useRef,useState} from "react";
import {Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from "react-native";
import Svg,{Circle,Line,Path,Text as SvgText} from "react-native-svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {FitListRow} from "@/components/FitTrainingShell";
import {metersPerDistanceUnit,type DistanceUnit} from "@/lib/fit-timed-sets";
import {labelGuestDay} from "@/lib/guest-workout";
import {civilDate,firstDateForMonths,type BrowseSet} from "@/lib/workout-browse";

type Day={date:string;exercise:{items:BrowseSet[]}};
const weighted=new Set<Mode>(["estimate","weight","maxVolume","weightForReps","volume","records"]);
const graphDate=(day:string)=>Date.parse(day+"T12:00:00Z");
const n=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const short=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"});
const sum=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0):null;
const best=(values:number[],minimum=false)=>values.length?(minimum?Math.min(...values):Math.max(...values)):null;
const has=(v:number|undefined):v is number=>v!==undefined&&Number.isFinite(v)&&v>=0;

function measurement(rows:BrowseSet[],mode:Mode,unit:"lb"|"kg",distanceUnit?:DistanceUnit){
 const distanceFactor=metersPerDistanceUnit(distanceUnit??"km");
 const data=rows.filter(r=>!r.summaryOnly&&r.completed!==false);
 const weight=(r:BrowseSet)=>!has(r.weight)||!r.unit?null:r.unit===unit?r.weight:unit==="kg"?r.weight*.45359237:r.weight/.45359237;
 const strength=data.flatMap(r=>{const w=weight(r);return w===null||!has(r.reps)?[]:[{w,reps:r.reps}];});
 switch(mode){
 case "estimate":return best(strength.flatMap(({w,reps})=>reps>=1&&reps<=12?[reps===1?w:w*36/(37-reps)]:[]));
 case "weight":return best(data.flatMap(r=>{const w=weight(r);return w===null?[]:[w];}));
 case "maxVolume":return best(strength.map(x=>x.w*x.reps));
 case "volume":return sum(strength.map(x=>x.w*x.reps));
 case "weightForReps":case "records":return null; // separately verified, no conversion
 case "maxReps":return best(data.flatMap(r=>has(r.reps)?[r.reps]:[]));
 case "reps":return sum(data.flatMap(r=>has(r.reps)?[r.reps]:[]));
 case "maxDistance":case "distance":{
  const km=data.flatMap(r=>has(r.meters)&&(!distanceUnit||r.meters>0)?[r.meters/distanceFactor]:[]);return mode==="distance"?sum(km):best(km);
 }
 case "maxTime":case "time":{
  const mins=data.flatMap(r=>has(r.seconds)?[r.seconds/60]:[]);return mode==="time"?sum(mins):best(mins);
 }
 case "speed":case "pace":return best(data.flatMap(r=>has(r.meters)&&r.meters>0&&has(r.seconds)&&r.seconds>0?
  [mode==="speed"?r.meters/r.seconds*3600/distanceFactor:r.seconds/r.meters*distanceFactor/60]:[]),mode==="pace");
 }
}
function suffix(mode:Mode,unit:"lb"|"kg",distanceUnit:DistanceUnit="km"){
 return mode==="volume"||mode==="maxVolume"?unit+" × reps":weighted.has(mode)?unit:
  mode==="reps"||mode==="maxReps"?"reps":mode==="maxDistance"||mode==="distance"?distanceUnit:mode==="speed"?distanceUnit==="mi"?"mph":"km/h":mode==="pace"?"min/"+distanceUnit:"min";
}
export function availableFitGraphs(series:Day[],unit:"lb"|"kg"="lb",_repCount=1,distanceUnit?:DistanceUnit,exactSeries:Day[]=[]){
 return (Object.keys(modes) as Mode[]).filter(mode=>mode==="weightForReps"||mode==="records"?exactSeries.length>0:
   series.some(d=>measurement(d.exercise.items,mode,unit,distanceUnit)!==null));
}
const X0=51,X1=341,Y0=18,Y1=208;

export type FitGraphView={metric:Mode;range:number;unit:"lb"|"kg";repCount:number;exactReps:number|null;dots:boolean;trend:boolean;zero:boolean;picked:string|null;custom:{from:string;to:string}|null};
export function FitExerciseGraph({series,exactSeries,exactThrough,onViewDay,view,remember,defaultMetric,distanceUnit}:{exactSeries:Day[];exactThrough:string;distanceUnit?:DistanceUnit;series:Day[];onViewDay:(day:string)=>void;view?:FitGraphView;defaultMetric?:Mode;remember?:(state:FitGraphView)=>void}){
 const {colors}=useGuestAppearance();
 const [metric,setMetric]=useState<Mode>(view?.metric??defaultMetric??"estimate");
 const [panel,setPanel]=useState<null|"metric"|"options"|"dates"|"reps">(null);
 const metricAnchor=useRef<View>(null),optionsAnchor=useRef<View>(null);
 const windowSize=useWindowDimensions();
 const [anchor,setAnchor]=useState({top:120,left:12,width:255});
 function openMenu(kind:"metric"|"options"){
  const tap=kind==="metric"?metricAnchor:optionsAnchor;
  tap.current?.measureInWindow((x,y,w,h)=>{
   const width=Math.min(kind==="metric"?Math.max(215,w):242,windowSize.width-20);
   setAnchor({top:Math.max(8,Math.min(y+h,windowSize.height-228)),left:Math.max(10,Math.min(kind==="metric"?x:x+w-width,windowSize.width-width-10)),width});
  });
  setNote("");setPanel(kind);
 }
 const [range,setRange]=useState(view?.range??0);
 const [unit,setUnit]=useState<"kg"|"lb">(()=>view?.unit??(series.some(d=>d.exercise.items.some(r=>r.unit==="lb"))?"lb":"kg"));
 const [repCount,setRepCount]=useState(view?.repCount??1);
 const [exactReps,setExactReps]=useState<number|null>(view?.exactReps??null);
 const [dots,setDots]=useState(view?.dots??true);
 const [trend,setTrend]=useState(view?.trend??false);
 const [zero,setZero]=useState(view?.zero??false);
 const [picked,setPicked]=useState<string|null>(view?.picked??null);
 const [custom,setCustom]=useState<{from:string;to:string}|null>(view?.custom??null);
 const [draft,setDraft]=useState({from:"",to:""});
 const [repDraft,setRepDraft]=useState("1");
 const [note,setNote]=useState("");
 useEffect(()=>{remember?.({metric,range,unit,repCount,exactReps,dots,trend,zero,picked,custom});},[remember,metric,range,unit,repCount,exactReps,dots,trend,zero,picked,custom]);
 const choices=useMemo(()=>availableFitGraphs(series,unit,repCount,distanceUnit,exactSeries),[series,unit,repCount,distanceUnit,exactSeries]);
 const current=choices.includes(metric)?metric:choices[0]??"weight";
 const exact=current==="weightForReps";
 const records=current==="records";
 const verified=exact||records;
 const newest=verified?exactThrough:series[0]?.date;
 const from=custom?.from??(range&&newest?firstDateForMonths(newest,range):"");
 const to=custom?.to??newest??"";
 const points=useMemo(()=>{
   if(records) {
     // Find actual improvements before applying the visible start date. A
     // lower/tied lift in a later filter must never acquire the old PR's date.
     const through=to<exactThrough?to:exactThrough;
     return fitRepMaxHistory(exactSeries,repCount,unit,"",through)
       .filter(p=>p.date>=from).map(p=>({day:p.date,value:p.weight}));
   }
   return (exact?exactSeries:series).slice().reverse().flatMap(d=>{
     if(d.date<from||d.date>to)return [];
     const value=exact?exactRepGraphWeight(d.exercise.items,unit,exactReps):measurement(d.exercise.items,current,unit,distanceUnit);
     return value===null?[]:[{day:d.date,value}];
   });
 },[series,exactSeries,exact,records,exactThrough,exactReps,current,unit,repCount,from,to,distanceUnit]);
 const active=points.find(p=>p.day===picked)??points.at(-1);
 const pos=active?points.indexOf(active):-1;
 const minimum=points.reduce((a,p)=>Math.min(a,p.value),Infinity);
 const maximum=points.reduce((a,p)=>Math.max(a,p.value),-Infinity);
 const minimumSpan=Math.max(.01,Math.abs(maximum||1)*.015);
 const low=zero?0:Math.max(0,minimum-Math.max(minimumSpan,(maximum-minimum)*.08));
 const high=Math.max(low+minimumSpan,maximum+Math.max(minimumSpan,(maximum-minimum)*.08));
 const oldest=graphDate(points[0]?.day??"1970-01-01"), latest=graphDate(points.at(-1)?.day??"1970-01-01");
 const scaleX=(d:string)=>latest===oldest?(X0+X1)/2:X0+(graphDate(d)-oldest)/(latest-oldest)*(X1-X0);
 const scaleY=(value:number)=>Y1-(value-low)/(high-low)*(Y1-Y0);
 const line=points.map((p,i)=>`${i?"L":"M"} ${scaleX(p.day)} ${scaleY(p.value)}`).join(" ");
 const area=points.length>1?`${line} L ${scaleX(points.at(-1)!.day)} ${Y1} L ${scaleX(points[0].day)} ${Y1} Z`:"";
 const reg=(()=>{
   if(!trend||points.length<2)return null;
   const avgX=points.reduce((s,p)=>s+scaleX(p.day),0)/points.length;
   const avgY=points.reduce((s,p)=>s+p.value,0)/points.length;
   const denom=points.reduce((s,p)=>s+(scaleX(p.day)-avgX)**2,0);
   if(!denom)return null;
   const m=points.reduce((s,p)=>s+(scaleX(p.day)-avgX)*(p.value-avgY),0)/denom;
   const project=(x:number)=>Math.min(Y1,Math.max(Y0,scaleY(avgY+m*(x-avgX))));
   return {first:project(X0),last:project(X1)};
 })();
 function share(){
  if(!points.length)return;
  if(Platform.OS!=="web"||typeof document==="undefined"){setNote("Chart image export is currently available in the web app.");return;}
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="520" viewBox="0 0 360 260"><rect width="360" height="260" fill="white"/><text x="55" y="14">${modes[current]}${exact&&exactReps!==null?` · ${exactReps} reps`:""} (${suffix(current,unit,distanceUnit).replace("×","x")})</text><path d="${area}" fill="#d2effc"/><path d="${line}" fill="none" stroke="#147ba8" stroke-width="2"/>${reg?`<line x1="${X0}" x2="${X1}" y1="${reg.first}" y2="${reg.last}" stroke="#bc3829" stroke-dasharray="5 3"/>`:""}${dots?points.map(p=>`<circle cx="${scaleX(p.day)}" cy="${scaleY(p.value)}" r="2.5" fill="#147ba8"/>`).join(""):""}<text x="53" y="240">${points[0].day} to ${points.at(-1)!.day}</text></svg>`;
  const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
  const a=document.createElement("a");a.href=url;a.download="pulsepilot-exercise-graph.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  setPanel(null);
 }
 const menuItem=(label:string,onPress:()=>void,checked?:boolean)=><Pressable accessibilityRole={checked===undefined?"button":"checkbox"}
   accessibilityLabel={label} aria-checked={checked} accessibilityState={checked===undefined?undefined:{checked}} onPress={onPress} style={[st.option,{borderColor:colors.border}]}>
   <Text style={[st.text,{color:colors.text}]}>{label}</Text>{checked!==undefined?<Ionicons name={checked?"checkbox-outline":"square-outline"} size={22} color={colors.action}/>:null}
  </Pressable>;
 return <View style={st.section}>
  <View style={st.controls}>
   <Text style={[st.label,{color:colors.text}]}>GRAPH:</Text>
   <View ref={metricAnchor} collapsable={false} style={{flex:1}}><Pressable accessibilityRole="button" accessibilityLabel={`Graph metric: ${modes[current]}`} accessibilityState={{expanded:panel==="metric"}}
    onPress={()=>openMenu("metric")} style={[st.dropdown,{borderColor:colors.border}]}>
    <Text style={[st.text,{color:colors.text}]}>{modes[current]}</Text><Ionicons name="caret-down" size={16} color={colors.muted}/>
   </Pressable></View>
   <View ref={optionsAnchor} collapsable={false}><Pressable accessibilityRole="button" accessibilityLabel="Graph options" onPress={()=>openMenu("options")} style={st.dots}>
    <Ionicons name="ellipsis-vertical" size={23} color={colors.text}/>
   </Pressable></View>
  </View>
  <View style={st.controls}>
   {([1,3,6,12,0] as const).map(v=><Pressable key={v} accessibilityRole="button" accessibilityLabel={v===0?"All dates":v===12?"1 year":v===1?"1 month":`${v} months`}
    accessibilityState={{selected:!custom&&range===v}} onPress={()=>{setRange(v);setCustom(null);setPicked(null);}} style={[st.preset,{backgroundColor:!custom&&range===v?colors.surface:colors.card}]}>
    <Text style={{color:!custom&&range===v?colors.action:colors.text,fontWeight:"700"}}>{v===0?"all":v===12?"1y":`${v}m`}</Text>
   </Pressable>)}
  </View>
  {custom?<Text style={{color:colors.muted}}>{labelGuestDay(custom.from)} to {labelGuestDay(custom.to)}</Text>:null}
  {weighted.has(current)?<View style={st.controls}>{(["lb","kg"] as const).map(u=><Pressable key={u} accessibilityRole="button" accessibilityLabel={u} accessibilityState={{selected:u===unit}} onPress={()=>{setUnit(u);if(verified)setPicked(null);}} style={st.dots}><Text style={{color:u===unit?colors.action:colors.muted}}>{u}</Text></Pressable>)}
    {exact||current==="records"?<Pressable accessibilityRole="button" accessibilityLabel={exact?
      (exactReps===null?"Select reps":`Select reps: ${exactReps}`):undefined}
      onPress={()=>{setRepDraft(exact?exactReps===null?"":String(exactReps):String(repCount));setNote("");setPanel("reps");}} style={{minHeight:44,justifyContent:"center"}}>
      <Text style={{color:colors.action}}>{exact?(exactReps===null?"Select reps":`${exactReps} reps`):`${repCount} ${repCount===1?"rep":"reps"}`}</Text></Pressable>:null}
  </View>:null}
  {exact?<Text style={{color:colors.muted}}>Completed sets with exactly the selected reps and the selected logged unit, through the workout date.</Text>:null}
  {records?<Text style={{color:colors.muted}}>New personal records for the selected reps and logged unit, through the workout date.</Text>:null}
  {points.length?<View accessibilityLabel={`${modes[current]} chart`}>
   <Svg width="100%" height={248} viewBox="0 0 360 248">
    {[0,1,2,3,4].map(i=>{const y=Y0+(Y1-Y0)*i/4;return <SvgText key={i} x={X0-4} y={y+4} textAnchor="end" fill={colors.muted} fontSize={10}>{n.format(high-(high-low)*i/4)}</SvgText>;})}
    {[0,1,2,3,4].map(i=>{const y=Y0+(Y1-Y0)*i/4;return <Line key={i} x1={X0} x2={X1} y1={y} y2={y} stroke={colors.border} strokeWidth={1}/>;})}
    <Path d={area} fill={colors.action} fillOpacity={.15}/><Path d={line} fill="none" stroke={colors.action} strokeWidth={2}/>
    {reg?<Line x1={X0} x2={X1} y1={reg.first} y2={reg.last} stroke="#ec7063" strokeWidth={2} strokeDasharray="5 4"/>:null}
    {points.map(p=><Circle key={p.day} cx={scaleX(p.day)} cy={scaleY(p.value)} r={dots?(p.day===active?.day?5:3):7}
       onPress={()=>setPicked(p.day)} fill={dots?colors.action:"transparent"} stroke={dots&&p.day===active?.day?colors.text:undefined}/>)}
    <SvgText x={X0} y={Y1+17} fill={colors.muted} fontSize={10}>{short.format(oldest)}</SvgText>
    {latest!==oldest?<SvgText x={X1} y={Y1+17} textAnchor="end" fill={colors.muted} fontSize={10}>{short.format(latest)}</SvgText>:null}
   </Svg>
  </View>:<Text accessibilityRole="alert" style={{color:colors.muted}}>{exact&&exactReps===null?"Select a rep count to see recorded weights.":records?"No new personal records in this range.":"No measured values for this range. Missing data is not zero."}</Text>}
  {active?<View style={st.controls}>
   <Pressable accessibilityRole="button" accessibilityLabel="Older point" disabled={pos<=0} onPress={()=>setPicked(points[pos-1].day)} style={st.dots}><Ionicons name="chevron-back" size={20} color={pos<=0?colors.muted:colors.action}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="View source workout" onPress={()=>onViewDay(active.day)} style={{flex:1}}><Text style={{color:colors.text,textAlign:"center"}}>{labelGuestDay(active.day)} · {n.format(active.value)} {suffix(current,unit,distanceUnit)}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Newer point" disabled={pos>=points.length-1} onPress={()=>setPicked(points[pos+1].day)} style={st.dots}><Ionicons name="chevron-forward" size={20} color={pos>=points.length-1?colors.muted:colors.action}/></Pressable>
  </View>:null}
  <Modal transparent visible={panel!==null} animationType="none" onRequestClose={()=>setPanel(null)}>
   <View style={[st.overlay,(panel==="metric"||panel==="options")&&{backgroundColor:"transparent"}]}><Pressable accessibilityLabel="Dismiss graph menu" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={()=>setPanel(null)}/>
    <View accessibilityViewIsModal style={[st.panel,{backgroundColor:colors.card,borderColor:colors.border},
      (panel==="metric"||panel==="options")&&{position:"absolute",top:anchor.top,left:anchor.left,width:anchor.width,maxHeight:Math.max(190,windowSize.height-anchor.top-14),elevation:8,shadowColor:"#000",shadowRadius:8,shadowOpacity:.25}]}>
     {panel==="metric"?<ScrollView>{choices.map(m=><FitListRow key={m} name={modes[m]} selected={current===m} onPress={()=>{setMetric(m);setPicked(null);setPanel(null);}}/>)}</ScrollView>:null}
     {panel==="options"?<>
      {menuItem("Graph Points",()=>{setDots(!dots);setPanel(null);},dots)}
      {menuItem("Trend Line",()=>{setTrend(!trend);setPanel(null);},trend)}
      {menuItem("Y-Axis From 0",()=>{setZero(!zero);setPanel(null);},zero)}
      {menuItem("Custom Date",()=>{setDraft({from:custom?.from??points[0]?.day??newest??"",to:custom?.to??newest??""});setPanel("dates");})}
      {menuItem("Share",share)}
     </>:null}
     {panel==="dates"?<>
      <Text style={[st.label,{color:colors.text,padding:12}]}>Custom Date</Text>
      <TextInput accessibilityLabel="Start date" placeholder="YYYY-MM-DD" value={draft.from} onChangeText={from=>setDraft({...draft,from})} style={[st.input,{color:colors.text,borderColor:colors.border}]}/>
      <TextInput accessibilityLabel="End date" placeholder="YYYY-MM-DD" value={draft.to} onChangeText={to=>setDraft({...draft,to})} style={[st.input,{color:colors.text,borderColor:colors.border}]}/>
      <FitListRow name="Apply dates" onPress={()=>{if(!civilDate(draft.from)||!civilDate(draft.to)||draft.from>draft.to||(verified&&draft.to>exactThrough)){setNote(verified?"Enter valid dates in order, through the workout date.":"Enter valid dates in YYYY-MM-DD order.");return;}setCustom(draft);setPicked(null);setNote("");setPanel(null);}}/>
      <FitListRow name="Cancel" onPress={()=>setPanel(null)}/>
     </>:null}
     {panel==="reps"?<>
      <TextInput accessibilityLabel="Rep count" keyboardType="number-pad" value={repDraft} onChangeText={setRepDraft} style={[st.input,{color:colors.text,borderColor:colors.border}]}/>
      <FitListRow name="Apply reps" onPress={()=>{const r=Number(repDraft);if((verified&&!/^\d{1,3}$/.test(repDraft.trim()))||!Number.isInteger(r)||r<1||r>999){setNote("Enter a rep count from 1 to 999.");return;}if(exact)setExactReps(r);else setRepCount(r);setPicked(null);setNote("");setPanel(null);}}/>
      {verified?<FitListRow name="Cancel" onPress={()=>{setNote("");setPanel(null);}}/>:null}
     </>:null}
     {note?<Text accessibilityLiveRegion="polite" style={[st.text,{color:colors.text,padding:10}]}>{note}</Text>:null}
    </View>
   </View>
  </Modal>
 </View>;
}
const st=StyleSheet.create({
 section:{gap:6},controls:{flexDirection:"row",alignItems:"center",gap:6},label:{fontWeight:"800"},text:{fontSize:16,flexShrink:1},
 dropdown:{flex:1,minHeight:44,borderBottomWidth:1,flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingHorizontal:8},
 dots:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},preset:{flex:1,alignItems:"center",justifyContent:"center",minHeight:40,borderRadius:6},
 overlay:{flex:1,justifyContent:"center",alignItems:"center",padding:16,backgroundColor:"rgba(0,0,0,.28)"},
 panel:{width:"100%",maxWidth:390,borderWidth:1,borderRadius:7,overflow:"hidden"},option:{paddingHorizontal:12,minHeight:48,borderBottomWidth:1,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
 input:{marginHorizontal:12,marginVertical:6,padding:10,borderWidth:1,borderRadius:4}
});
