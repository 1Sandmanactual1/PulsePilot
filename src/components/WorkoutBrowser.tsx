import {verifiedRepGraphDays} from "@/lib/fit-exact-rep-graph";
import {FitCalendarExerciseFilter,exactExerciseFilterCoverage} from "@/components/FitCalendarExerciseFilter";
import {calendarExerciseChoices,calendarExactExerciseDays,type CalendarExerciseFilter} from "@/lib/fit-calendar-exercise-filter";
import {useExerciseWeightIncrement} from "@/lib/fit-weight-increment";
import {FitRestTimer} from "@/components/FitTrainingShell";
import {FitDefaultGraphNotes} from "@/components/FitDefaultGraphNotes";
import {safeDefaultGraphKey,safeExerciseNoteKey,readDefaultGraph,type FitGraphMode} from "@/lib/fit-graph-default";
import {exerciseLibrary} from "@/data/exercise-library";
import {formatWorkoutTime,readWorkoutClock,workoutClockKey,workoutTimeSeconds} from "@/lib/fit-workout-timer";
import {FitCopyWorkout} from "@/components/FitCopyWorkout";
import type {FitCopyExercise} from "@/lib/fit-copy-plan";
import {metersPerDistanceUnit,type DistanceUnit} from "@/lib/fit-timed-sets";
import {statsOnWorkoutDate,workoutStatDates} from "@/lib/fit-workout-stats";
import {fitRepMaxHistory} from "@/lib/fit-rep-max-history";
import {historyPersonalRecords} from "@/lib/fit-history-pr";
import {splitManualHistory,unmatchedHistorySource,type ManualHistoryIdentity} from "@/lib/fit-manual-history-view";
import {FitHistoryActions,type FitHistoryActionsProps} from "@/components/FitHistoryActions";
import {appStorage} from "@/lib/storage";
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View,type GestureResponderEvent,type ViewStyle} from "react-native";
import {FitExerciseHeader,FitTrackTabs} from "@/components/FitTrainingShell";
import {FitImportedTrack} from "@/components/FitImportedTrack";
import type {NativeStrengthChange} from "@/lib/fitnotes-native-browser";
import {availableFitGraphs,FitExerciseGraph,type FitGraphView} from "@/components/FitExerciseGraph";
import {Card} from "@/components/Card";
import {useGuestAppearance} from "@/components/GuestAppearance";
import {radius,type GuestColors} from "@/theme/guest-theme";
import {labelGuestDay,localDay} from "@/lib/guest-workout";
import {civilDate,exerciseDays,exerciseKey,filterWorkouts,firstDateForMonths,indexWorkouts,metricLabel,metricUnit,metricValue,monthCells,monthStep,type BrowseMetric,type BrowseSet} from "@/lib/workout-browse";

type Tab="Track"|"History"|"Graph"|"Records"|"Stats"|"Goals";
type RepMaxRoute={page:"rep-max";key:string;exerciseId:string;scope:string;reps:number;unit:"lb"|"kg";after:string;through:string;range:number};
type Route={page:"calendar"}|{page:"day";date:string}|RepMaxRoute|{page:"exercise";key:string;tab:Tab;trackDate?:string};
const calendarRoute:Route={page:"calendar"};
const format=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const monthFormat=new Intl.DateTimeFormat(undefined,{month:"long",year:"numeric",timeZone:"UTC"});
const categoryColor:Record<string,string>={Abs:"#9eabff",Back:"#70b6ff",Biceps:"#f4a75f",Cardio:"#b4c1ba",Chest:"#ff8e9d",Forearms:"#88cda9",Legs:"#58d5e4",Shoulders:"#dca0ff",Triceps:"#82e4b0"};
const numeric=(n:number|undefined)=>n===undefined?"":format.format(n);
const historyKey=(row:BrowseSet,index:number)=>row.nativeStrengthId!==undefined?`native:${row.nativeStrengthId}`:row.historySetId!==undefined?`${row.historySetKind}:${row.historySetId}`:`readonly:${index}`;
const pointLabel=(metric:BrowseMetric,v:number,unit:"lb"|"kg")=>format.format(v)+" "+metricUnit(metric,unit);
function itemLabel(item:BrowseSet,distanceUnit:DistanceUnit="km"){
  if(item.summaryOnly)return item.detail??"Workout summary · no individual sets available";
  const pieces=[
    item.weight!==undefined&&item.unit?`${numeric(item.weight)} ${item.unit}`:null,
    item.reps!==undefined?`${numeric(item.reps)} reps`:null,
    item.seconds!==undefined?`${numeric(item.seconds/60)} min`:null,
    item.meters!==undefined?`${numeric(item.meters/metersPerDistanceUnit(distanceUnit))} ${distanceUnit}`:null
  ].filter(Boolean);
  return [pieces.join(" × "),item.detail].filter(Boolean).join(" · ")||"No verified set details";
}
function Button({label,action,active=false,disabled=false,accessible}:{
  label:string;action:()=>void;active?:boolean;disabled?:boolean;accessible?:string
}){
  const s=useBrowserStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessible??label} accessibilityState={{selected:active,disabled}} disabled={disabled} onPress={action}
    style={[s.button,active&&s.activeButton,disabled&&s.disabled]}><Text style={[s.buttonText,active&&s.activeText]}>{label}</Text></Pressable>;
}
function Dots({categories}:{categories:string[]}){
  const {colors}=useGuestAppearance();
  const s=useBrowserStyles();
  return <View testID="calendar-category-dots" style={s.dots}>{categories.map(x=><View key={x} testID="calendar-category-dot" style={[s.dot,{backgroundColor:categoryColor[x]??colors.action}]}/>)}</View>;
}
/** Observe this panel's touch without taking the responder from the calendar
 * grid, exercise buttons or vertical scrolling. */
function CalendarPanelSwipe({previous,next,children}:{previous:()=>void;next:()=>void;children:ReactNode}){
 const start=useRef<{id:string;x:number;y:number}|null>(null);
 const cancel=()=>{start.current=null;};
 function begin(event:GestureResponderEvent){
   const touches=event.nativeEvent.touches;
   const touch=touches[0];
   start.current=touches.length===1&&touch?{id:touch.identifier,x:touch.pageX,y:touch.pageY}:null;
 }
 function move(event:GestureResponderEvent){
   const from=start.current;
   const touch=event.nativeEvent.touches[0];
   if(from&&(!touch||event.nativeEvent.touches.length!==1||touch.identifier!==from.id||Math.abs(touch.pageY-from.y)>25))cancel();
 }
 function end(event:GestureResponderEvent){
   const from=start.current;
   cancel();
   const touch=event.nativeEvent.changedTouches[0];
   if(!from||!touch||touch.identifier!==from.id||event.nativeEvent.touches.length!==0)return;
   const dx=touch.pageX-from.x,dy=touch.pageY-from.y;
   if(Math.abs(dx)<55||Math.abs(dy)>25)return;
   if(dx>0)previous();else next();
 }
 return <View onTouchStart={begin} onTouchMove={move} onTouchEnd={end} onTouchCancel={cancel}
   style={Platform.OS==="web"?({touchAction:"pan-y pinch-zoom"} as ViewStyle):undefined}>{children}</View>;
}
export function WorkoutBrowser({rows,initialDate,onClose,onEditDay,onCopySource,incomplete=false,initialMode="month",initialBackLabel,initialExercise,initialReviewDate,goalScope,exerciseShell,onTrack,onNativeStrengthEdit,onHistoryEdit,onHistoryCopy,canHistoryCopy,manualTimedDistance,manualHistoryIdentity}:{
  manualHistoryIdentity?:ManualHistoryIdentity;
  manualTimedDistance?:{name:string;unit:DistanceUnit};
  rows:readonly BrowseSet[];initialDate:string;goalScope:string;onClose:()=>void;onEditDay:(date:string)=>void;
  exerciseShell?:React.ReactNode;onTrack?:()=>void;onNativeStrengthEdit?:(change:NativeStrengthChange)=>Promise<void>;onCopySource?:(date:string,exercises:readonly FitCopyExercise[])=>Promise<void>;incomplete?:boolean;initialMode?:"month"|"list";
  initialBackLabel?:string;initialExercise?:{key:string;tab:Tab};initialReviewDate?:string;
  onHistoryEdit?:FitHistoryActionsProps["edit"];onHistoryCopy?:FitHistoryActionsProps["copy"];canHistoryCopy?:FitHistoryActionsProps["canCopy"];
}){
  const {colors}=useGuestAppearance();
  const s=useBrowserStyles();
  const [stack,setStack]=useState<Route[]>(()=>initialExercise?[{page:"exercise",...initialExercise}]:initialReviewDate?[calendarRoute,{page:"day",date:initialReviewDate}]:[calendarRoute]);
  const [mode,setMode]=useState(initialMode);
  const [month,setMonth]=useState((initialReviewDate??initialDate).slice(0,7));
  const [chosen,setChosen]=useState(initialReviewDate??initialDate);
  const [query,setQuery]=useState("");
  const [exactExercise,setExactExercise]=useState<CalendarExerciseFilter|null>(null);
  const [editingExact,setEditingExact]=useState(false);
  const appliedExact=onCopySource?null:exactExercise;
  const exactChoices=useMemo(()=>onCopySource?[]:calendarExerciseChoices(rows),[rows,onCopySource]);
  const exactIdentity=exactChoices.find(choice=>choice.identity===appliedExact?.identity);
  const [cats,setCats]=useState<string[]>([]);
  const [matchAll,setMatchAll]=useState(false);
  const [filterOpen,setFilterOpen]=useState(false);
  const [showSets,setShowSets]=useState(false);
  const [listDots,setListDots]=useState(true);
  const [listNames,setListNames]=useState(true);
  const [listOptions,setListOptions]=useState(false);
  const [monthOptions,setMonthOptions]=useState(false);
  const [workoutPanel,setWorkoutPanel]=useState(false);
  const panelReturn=useRef<{date:string;key:string}|null>(null);
  const panelRows=useRef(new Map<string,View>());
  const dateTouch=useRef<{date:string;id:string;x:number;y:number;at:number}|null>(null);
  const recentDateTouch=useRef<{date:string;at:number}|null>(null);
  const [dots,setDots]=useState(true);
  const [limit,setLimit]=useState(20);
  const [historyLimit,setHistoryLimit]=useState(15);
  const [reviewSameName,setReviewSameName]=useState(false);
  const [detail,setDetail]=useState<{day:string;set?:string}|null>(null);
  const [range,setRange]=useState(0);
  const [statsWorkout,setStatsWorkout]=useState<{scope:string;date:string|null}|null>(null);
  const [statsDateMenu,setStatsDateMenu]=useState<string|null>(null);
  const [statsDateLimit,setStatsDateLimit]=useState(30);
  const [statsCustom,setStatsCustom]=useState<{scope:string;from:string;to:string}|null>(null);
  const [statsCustomDraft,setStatsCustomDraft]=useState<{scope:string;from:string;to:string;error?:string}|null>(null);
  const [savedUnit,setSavedUnit]=useState<"lb"|"kg">("lb");
  const graphMemory=useRef<Record<string,FitGraphView>>(Object.create(null));
  const [recordType,setRecordType]=useState<"actual"|"estimated">("actual");
  const days=useMemo(()=>indexWorkouts(rows),[rows]);
  const byDate=useMemo(()=>new Map(days.map(d=>[d.date,d])),[days]);
  const filtered=useMemo(()=>{
    const candidates=filterWorkouts(days,cats,matchAll,query);
    if(!appliedExact)return candidates;
    const dates=calendarExactExerciseDays(rows,appliedExact);
    return candidates.filter(day=>dates.has(day.date));
  },[days,cats,matchAll,query,appliedExact,rows]);
  const matching=useMemo(()=>new Set(filtered.map(d=>d.date)),[filtered]);
  const categories=useMemo(()=>[...new Set(days.flatMap(d=>d.exercises.map(e=>e.category)))].sort(),[days]);
  const route=stack[stack.length-1];
  const dayOverCalendar=route.page==="day"&&stack[stack.length-2]?.page==="calendar";
  const inlineWorkout=workoutPanel&&route.page==="calendar"&&mode==="month"&&!onCopySource;
  useEffect(()=>{
    const target=panelReturn.current;
    if(!inlineWorkout||!target||target.date!==chosen)return;
    panelReturn.current=null;
    const frame=requestAnimationFrame(()=>panelRows.current.get(target.key)?.focus());
    return()=>cancelAnimationFrame(frame);
  },[inlineWorkout,chosen]);
  const goalKey=route.page==="exercise"&&route.tab==="Goals"?"pulsepilot.exercise-goal.v1."+encodeURIComponent(goalScope)+":"+encodeURIComponent(route.key):null;
  const [goal,setGoal]=useState<{weight:number;unit:"lb"|"kg"}|null>(null);
  const [goalDraft,setGoalDraft]=useState("");
  const [goalUnit,setGoalUnit]=useState<"lb"|"kg">("lb");
  const [goalReady,setGoalReady]=useState(false);
  const [goalBusy,setGoalBusy]=useState(false);
  const [goalNotice,setGoalNotice]=useState("");
  const goalGeneration=useRef(0);
  useEffect(()=>{
    setGoalReady(false);setGoalBusy(false);setGoal(null);setGoalDraft("");setGoalNotice("");
    const generation=++goalGeneration.current;
    if(goalKey)void appStorage.getItem(goalKey).then(raw=>{
      if(generation!==goalGeneration.current)return;
      if(raw!==null){
        const result=JSON.parse(raw);
        if(result!==null){
          if(!Number.isFinite(result?.weight)||result.weight<=0||(result.unit!=="lb"&&result.unit!=="kg"))throw Error("invalid saved goal");
          setGoal(result);setGoalDraft(String(result.weight));setGoalUnit(result.unit);
        }
      }
      setGoalReady(true);
    }).catch(()=>{if(generation===goalGeneration.current)setGoalNotice("Could not read the saved goal. Nothing was changed.");});
    return ()=>{goalGeneration.current++;};
  },[goalKey]);
  async function saveGoal(remove=false){
    if(!goalReady||!goalKey||goalBusy)return;
    const weight=/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(goalDraft.trim())?Number(goalDraft):NaN;
    if(!remove&&(!Number.isFinite(weight)||weight<=0||weight>100000)){
      setGoalNotice("Enter a weight greater than zero.");return;
    }
    const value=remove?null:{weight,unit:goalUnit};
    const generation=goalGeneration.current;setGoalBusy(true);
    try{
      await appStorage.setItem(goalKey,JSON.stringify(value));
      if(generation===goalGeneration.current){setGoal(value);if(remove)setGoalDraft("");setGoalNotice(remove?"Goal removed.":"Goal saved on this device.");}
    }catch{if(generation===goalGeneration.current)setGoalNotice("Could not save the goal. Try again.");}
    finally{if(generation===goalGeneration.current)setGoalBusy(false);}
  }
  const today=localDay();
  const push=(next:Route)=>setStack(prev=>[...prev,next]);
  const pushingFromHere=(next:Route)=>setStack(prev=>prev.at(-1)===route?[...prev,next]:prev);
  const back=()=>stack.length<=1?onClose():setStack(prev=>
    (route.page==="rep-max"||stack[stack.length-2]?.page==="rep-max")&&prev.at(-1)!==route?prev:prev.slice(0,-1));
  const openDate=(date:string)=>{
    if(date>today)return;
    setChosen(date);setMonth(date.slice(0,7));if(!inlineWorkout)push({page:"day",date});
  };
  // A mobile browser can suppress its generated click right after a recognized
  // panel swipe. In panel mode only, honor a stationary real date-cell touch
  // directly. The usual onPress remains for keyboard/mouse and other modes.
  function insideDateCell(event:GestureResponderEvent,touch:{pageX:number;pageY:number}){
    if(Platform.OS!=="web")return false;
    const target=event.currentTarget as unknown as HTMLElement;
    const bounds=target?.getBoundingClientRect?.();
    if(!bounds)return false;
    const x=touch.pageX-window.scrollX,y=touch.pageY-window.scrollY;
    return x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom;
  }
  function panelDateStart(date:string,event:GestureResponderEvent){
    dateTouch.current=null;
    recentDateTouch.current={date,at:Date.now()};
    const touch=event.nativeEvent.touches[0];
    if(inlineWorkout&&date<=today&&touch&&event.nativeEvent.touches.length===1&&insideDateCell(event,touch))
      dateTouch.current={date,id:touch.identifier,x:touch.pageX,y:touch.pageY,at:Date.now()};
  }
  function panelDateMove(event:GestureResponderEvent){
    const first=dateTouch.current,touch=event.nativeEvent.touches[0];
    if(first&&(!touch||event.nativeEvent.touches.length!==1||touch.identifier!==first.id||
      !insideDateCell(event,touch)||Math.abs(touch.pageX-first.x)>8||Math.abs(touch.pageY-first.y)>8))dateTouch.current=null;
  }
  function panelDateEnd(date:string,event:GestureResponderEvent){
    const first=dateTouch.current,touch=event.nativeEvent.changedTouches[0];
    dateTouch.current=null;
    recentDateTouch.current={date,at:Date.now()};
    if(!inlineWorkout||!first||!touch||event.nativeEvent.touches.length!==0||first.date!==date||first.id!==touch.identifier||Date.now()-first.at>450||
      !insideDateCell(event,touch)||Math.abs(touch.pageX-first.x)>8||Math.abs(touch.pageY-first.y)>8)return;
    setChosen(date);setMonth(date.slice(0,7));
  }
  function datePress(date:string,event:GestureResponderEvent){
    if(inlineWorkout&&Platform.OS==="web"){
      const input=event.nativeEvent as unknown as {pointerType?:string;detail?:number;sourceCapabilities?:{firesTouchEvents?:boolean}};
      const recent=recentDateTouch.current, touchInput=input.sourceCapabilities?.firesTouchEvents;
      if(input.pointerType==="touch"||touchInput===true||
        (!input.pointerType&&touchInput===undefined&&(input.detail??0)>0&&recent?.date===date&&Date.now()-recent.at<550))return;
    }
    openDate(date);
  }
  const setTab=(tab:Tab)=>{
    if(route.page!=="exercise")return;
    setDetail(null);setReviewSameName(false);
    if(tab==="Track"&&onTrack&&stack.length===1){onTrack();return;}
    setStack(prev=>[...prev.slice(0,-1),{...route,tab}]);
  };
  const openAnalysis=(key:string,trackDate:string,tab:Tab="History")=>{
    const history=exerciseDays(days,key);
    const items=history.flatMap(d=>d.exercise.items);
    setSavedUnit(items.some(i=>i.unit==="lb")?"lb":"kg");
    setHistoryLimit(15);setRange(0);setRecordType("actual");push({page:"exercise",key,tab,trackDate});
  };
  const prev=filtered.find(d=>d.date<chosen);
  const next=[...filtered].reverse().find(d=>d.date>chosen);
  const filtering=cats.length>0||query.trim().length>0||appliedExact!==null;
  const day=route.page==="day"?byDate.get(route.date):undefined;
  const panelDay=inlineWorkout?byDate.get(chosen):undefined;
  const timeDay=route.page==="day"&&!onCopySource?route.date:null;
  const [duration,setDuration]=useState<{date:string;seconds:number}|null>(null);
  useEffect(()=>{
    if(!timeDay){setDuration(null);return;}
    let current=true;
    void Promise.resolve().then(()=>appStorage.getItem(workoutClockKey(goalScope))).then(readWorkoutClock).then(clock=>{
      const value=clock.entries[timeDay];
      if(current)setDuration(value?{date:timeDay,seconds:workoutTimeSeconds(value)}:null);
    }).catch(()=>{if(current)setDuration(null);});
    return()=>{current=false;};
  },[timeDay,goalScope]);
  const proof=route.page==="exercise"&&stack.length===1&&exerciseShell&&manualHistoryIdentity&&
    route.key===exerciseKey(manualHistoryIdentity.name)&&
    (route.tab==="History"||route.tab==="Graph"||route.tab==="Records"||route.tab==="Stats")?manualHistoryIdentity:undefined;
  const repProof=route.page==="rep-max"&&stack.length===2&&exerciseShell&&manualHistoryIdentity&&
    route.scope===goalScope&&route.exerciseId===manualHistoryIdentity.id&&route.key===exerciseKey(manualHistoryIdentity.name)
    &&stack[0]?.page==="exercise"&&stack[0].tab==="Records"&&stack[0].key===route.key?manualHistoryIdentity:undefined;
  // Apply the same verified manual evidence to goal progress alone. The
  // existing target key and exercise-note/graph identity resolution stay unchanged.
  const goalProof=route.page==="exercise"&&route.tab==="Goals"&&stack.length===1&&exerciseShell&&manualHistoryIdentity&&
    route.key===exerciseKey(manualHistoryIdentity.name)?manualHistoryIdentity:undefined;
  const goalProgressDays=useMemo(()=>goalProof?splitManualHistory(rows,goalProof).verified:null,[rows,goalProof]);
  const separated=useMemo(()=>proof?splitManualHistory(rows,proof):undefined,[rows,proof]);
  const repPoints=useMemo(()=>route.page==="rep-max"&&repProof?
    fitRepMaxHistory(exerciseDays(splitManualHistory(rows,repProof).verified,route.key),route.reps,route.unit,route.after,route.through):[],
    [route,repProof,rows]);
  const series=route.page==="exercise"?exerciseDays(separated?.verified??days,route.key):[];
  const exactThrough=initialDate<today?initialDate:today;
  const exactGraphSeries=proof&&separated?verifiedRepGraphDays(exerciseDays(separated.verified,exerciseKey(proof.name)),proof,exactThrough):[];
  const showingOther=!!separated&&route.page==="exercise"&&route.tab==="History"&&reviewSameName;
  const historySeries=showingOther&&proof?exerciseDays(separated!.other,exerciseKey(proof.name)):series;
  // This presentation context belongs to the editable manual Track entry, not the
  // Calendar browser or same-name imports. If anything shares the history
  // bucket without the exact manual name/source, keep the existing metric view.
  const manualDistanceUnit=route.page==="exercise"&&manualTimedDistance
    &&route.key===manualTimedDistance.name.trim().toLowerCase()
    &&rows.every(row=>row.name.trim().toLowerCase()!==route.key||
      (row.name===manualTimedDistance.name&&row.historySetKind==="timed"&&!row.summaryOnly))
    ?manualTimedDistance.unit:undefined;
  const stableExercise=route.page==="exercise"?exerciseLibrary.filter(e=>e.name.trim().toLocaleLowerCase("en-US")===route.key):[];
  // Records/Stats use the verified metrics without changing the source of
  // exercise-note preferences on these existing screens.
  const recordsOrStats=route.page==="exercise"&&(route.tab==="Records"||route.tab==="Stats");
  const preferenceSeries=proof&&recordsOrStats?exerciseDays(days,exerciseKey(proof.name)):series;
  const matchingCatalog=stableExercise.length===1&&preferenceSeries.every(d=>d.exercise.category===stableExercise[0].category)?stableExercise[0].id:undefined;
  const seriesRows=preferenceSeries.flatMap(day=>day.exercise.items);
  const historyMarks=useMemo(()=>separated&&!showingOther&&route.page==="exercise"&&route.tab==="History"?
    historyPersonalRecords(separated.verified.flatMap(day=>day.exercises.flatMap(exercise=>exercise.items))):null,[separated,showingOther,route.page,route.page==="exercise"?route.tab:null]);
  const identities=[...new Set(seriesRows.flatMap(r=>r.exerciseIdentity?[r.exerciseIdentity]:[]))];
  // Historical name-only rows may use a single catalog match. An explicit
  // different ID must never inherit that catalog preference onto a namesake.
  const identity=(recordsOrStats?undefined:proof?.id)??(identities.length===0?matchingCatalog:identities.length===1&&
    (identities[0]===matchingCatalog||seriesRows.every(r=>r.exerciseIdentity===identities[0]))?identities[0]:undefined);
  const scopedGraph=safeDefaultGraphKey(goalScope,identity);
  const noteKey=safeExerciseNoteKey(goalScope,identity);
  const trackRows=route.page==="exercise"&&route.tab==="Track"?rows.filter(row=>row.date===(route.trackDate??initialDate)
    &&row.name.trim().toLowerCase()===route.key&&!row.summaryOnly):[];
  const canStepKg=route.page==="exercise"&&route.tab==="Track"&&(route.trackDate??initialDate)===initialDate&&!!onNativeStrengthEdit
    &&trackRows.length>0&&trackRows.every(row=>row.category!=="Cardio"&&row.seconds===undefined&&row.meters===undefined
      &&row.unit==="kg"&&row.nativeStrengthId!==undefined&&row.weight!==undefined&&row.reps!==undefined);
  const weightIncrement=useExerciseWeightIncrement(goalScope,noteKey,canStepKg?"kg":undefined);
  const graphMemoryKey=route.page==="exercise"?JSON.stringify([goalScope,scopedGraph,route.key]):"";
  const [graphStored,setGraphStored]=useState<{key:string;mode:FitGraphMode|null;error?:true}|null>(null);
  const [exerciseNotes,setExerciseNotes]=useState<string|null>(null);
  useEffect(()=>{
    if(!scopedGraph)return;
    let active=true;
    void appStorage.getItem(scopedGraph).then(readDefaultGraph).then(mode=>{if(active)setGraphStored({key:scopedGraph,mode});})
      .catch(()=>{if(active)setGraphStored({key:scopedGraph,mode:null,error:true});});
    return ()=>{active=false;};
  },[scopedGraph]);
  const graphState=graphStored?.key===scopedGraph?graphStored:null;
  const title=route.page==="calendar"?(onCopySource?"Choose a workout to copy":"Workout calendar")
    :route.page==="day"?labelGuestDay(route.date):route.page==="rep-max"?"Rep Max history":series[0]?.exercise.name??"Exercise history";
  const newest=series[0]?.date;
  const after=range&&newest?firstDateForMonths(newest,range):"";
  const relevant=series.filter(d=>d.date>=after);
  const workoutStatsScope=route.page==="exercise"&&route.tab==="Stats"&&proof?JSON.stringify([goalScope,proof.id]):null;
  const workoutStats=workoutStatsScope&&statsWorkout?.scope===workoutStatsScope?statsWorkout:undefined;
  const workoutDates=workoutStatsScope?workoutStatDates(series):[];
  const workoutDateAvailable=!!workoutStats?.date&&workoutDates.includes(workoutStats.date);
  const customStats=workoutStatsScope&&statsCustom?.scope===workoutStatsScope?statsCustom:undefined;
  const customStatsDraft=workoutStatsScope&&statsCustomDraft?.scope===workoutStatsScope?statsCustomDraft:undefined;
  const statsRelevant=workoutStats?statsOnWorkoutDate(series,workoutStats.date,workoutDates):
    customStats?series.filter(day=>day.date>=customStats.from&&day.date<=customStats.to):relevant;
  function applyStatsCustom(){
    if(!customStatsDraft)return;
    const {scope,from,to}=customStatsDraft;
    const error=!civilDate(from)||!civilDate(to)?"Enter real dates in YYYY-MM-DD format.":
      from>to?"Start date must be on or before End date.":
      from<"1900-01-01"||to>localDay()?"Use dates from 1900-01-01 through today.":undefined;
    if(error){setStatsCustomDraft({...customStatsDraft,error});return;}
    setStatsCustom({scope,from,to});
    setStatsWorkout(null);setStatsDateMenu(null);setStatsCustomDraft(null);
  }
  const units=[...new Set(series.flatMap(d=>d.exercise.items.flatMap(x=>x.unit?[x.unit]:[])))];
  const unit=units.includes(savedUnit)?savedUnit:units[0]??"lb";
  const metrics=(Object.keys(metricLabel) as BrowseMetric[]).filter(m=>series.some(d=>metricValue(d.exercise.items,m,unit)!==null));
  const measured=statsRelevant.reduce((n,d)=>n+d.exercise.items.filter(i=>!i.summaryOnly).length,0);
  const records=new Map<number,{weight:number;date:string}>();
  for(const h of relevant)for(const item of h.exercise.items){
    if(item.unit===unit&&item.weight!==undefined&&item.reps!==undefined&&item.reps>0&&(!records.has(item.reps)||item.weight>records.get(item.reps)!.weight)){
      records.set(item.reps,{weight:item.weight,date:h.date});
    }
  }
  const estimate=relevant.flatMap(d=>{const v=metricValue(d.exercise.items,"estimated",unit);return v===null?[]:[{date:d.date,value:v}];})
    .reduce<{date:string;value:number}|null>((best,p)=>!best||p.value>best.value?p:best,null);
  const customExercise=route.page==="exercise"&&stack.length===1&&exerciseShell;
  const flatExercise=route.page==="exercise"&&!customExercise;
  const backLabel=stack.length===1?(initialBackLabel??(initialExercise?(onTrack?"Back to Track":"Back to workout log"):"Back to Training")):"Back";
  const Surface=flatExercise?View:Card;
  return <Surface style={flatExercise?undefined:{backgroundColor:colors.card,borderColor:colors.border}}>
    <View style={s.stack} onTouchStart={inlineWorkout&&Platform.OS==="web"?event=>{if(event.nativeEvent.touches.length>1)dateTouch.current=null;}:undefined}>
      {!dayOverCalendar&&!customExercise&&!flatExercise?<View style={s.row}><Button label={backLabel} action={back}/></View>:null}
      {customExercise?exerciseShell:flatExercise?<FitExerciseHeader title={title}>
        <Button label={backLabel} action={back}/>
        {route.tab==="Track"?<FitRestTimer owner={goalScope==="guest"?{kind:"guest"}:{kind:"account",id:goalScope.startsWith("account:")?goalScope.slice(8):null}} exerciseNoteKey={noteKey}/>:null}
        {scopedGraph?<Button label="Exercise Notes" action={()=>setExerciseNotes(scopedGraph)}/>:null}
      </FitExerciseHeader>:<Text accessibilityRole="header" style={s.heading}>{dayOverCalendar?(onCopySource?"Choose a workout to copy":"Workout calendar"):title}</Text>}
      {incomplete?<Text accessibilityRole="alert" style={s.muted}>Some history could not be loaded. Results may be incomplete.</Text>:null}
      {route.page==="calendar"||dayOverCalendar?<>
        <View style={s.row}>
          <Button label="Month" action={()=>setMode("month")} active={mode==="month"}/>
          <Button label="List" action={()=>setMode("list")} active={mode==="list"}/>
          <Button label={filterOpen?"Hide filters":"Filters"} action={()=>setFilterOpen(!filterOpen)} active={filtering}/>
          {mode==="month"&&!onCopySource&&route.page==="calendar"?<Button label="⋮" accessible="Month options" action={()=>setMonthOptions(true)}/>:null}
        </View>
        {filterOpen?<View style={s.section}>
          <Text style={s.label}>Filter by exercise</Text>
          <TextInput accessibilityLabel="Filter by exercise" placeholder="Exercise name" placeholderTextColor={colors.muted} style={s.input}
            value={query} onChangeText={value=>{setQuery(value);setLimit(20);}}/>
          {!onCopySource?<><Button label="Exercise Filter" action={()=>setEditingExact(true)} active={!!appliedExact}/>
            {appliedExact?<><Text style={s.label}>{exactIdentity?.name??"The selected exercise is no longer available"}
              {appliedExact.minWeight? ` · at least ${appliedExact.minWeight.amount} ${appliedExact.minWeight.unit}`:""}
              {appliedExact.minReps? ` · at least ${appliedExact.minReps} reps`:""}</Text>
              <Text style={s.muted}>{exactExerciseFilterCoverage}</Text>
              <Button label="Clear exact exercise filter" action={()=>{setExactExercise(null);setLimit(20);}}/>
            </>:null}
          </>:null}
          {!!categories.length?<Text style={s.label}>Categories</Text>:null}
          <View style={s.row}>{categories.map(c=><Button key={c} label={c} active={cats.includes(c)} action={()=>{
            setCats(prev=>prev.includes(c)?prev.filter(x=>x!==c):[...prev,c]);setLimit(20);
          }}/>)}</View>
          {cats.length>1?<View style={s.row}>
            <Button label="Match any" active={!matchAll} action={()=>setMatchAll(false)}/>
            <Button label="Match all" active={matchAll} action={()=>setMatchAll(true)}/>
          </View>:null}
          <Button label="Reset filters" action={()=>{setCats([]);setQuery("");setExactExercise(null);setMatchAll(false);setLimit(20);}}/>
        </View>:null}
        {editingExact&&!onCopySource?<FitCalendarExerciseFilter choices={exactChoices} applied={appliedExact}
          onApply={value=>{setExactExercise(value);setEditingExact(false);setLimit(20);}} onClose={()=>setEditingExact(false)}/>:null}
        {mode==="month"?<>
          <View style={s.row}>
            <Button label="Previous month" action={()=>setMonth(monthStep(month,-1))}/>
            <Text accessibilityLiveRegion="polite" style={s.label}>{monthFormat.format(new Date(month+"-01T12:00:00Z"))}</Text>
            <Button label="Next month" disabled={month>=today.slice(0,7)} action={()=>setMonth(monthStep(month,1))}/>
          </View>
          <View style={s.grid}>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=><Text key={x} style={s.week}>{x}</Text>)}
            {monthCells(month).map(date=>{
              const workout=matching.has(date)?byDate.get(date):undefined;
              const outOfMonth=!date.startsWith(month);
              return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`View ${labelGuestDay(date)}${workout?", workout":""}`}
                aria-pressed={date===chosen} accessibilityState={{selected:date===chosen,disabled:date>today}} disabled={date>today} onPress={event=>datePress(date,event)}
                onLongPress={inlineWorkout&&Platform.OS==="web"?()=>{}:undefined} delayLongPress={450}
                onTouchStart={inlineWorkout&&Platform.OS==="web"?event=>panelDateStart(date,event):undefined}
                onTouchMove={inlineWorkout&&Platform.OS==="web"?panelDateMove:undefined}
                onTouchEnd={inlineWorkout&&Platform.OS==="web"?event=>panelDateEnd(date,event):undefined}
                onTouchCancel={inlineWorkout&&Platform.OS==="web"?()=>{dateTouch.current=null;}:undefined}
                style={[s.cell,outOfMonth&&s.dimCell,date===chosen&&s.selectedCell,date>today&&s.disabled]}>
                <Text style={s.cellText}>{Number(date.slice(8))}</Text>
                {workout?<Dots categories={dots?[...new Set(workout.exercises.map(e=>e.category))]:["Workout"]}/>:null}
              </Pressable>;
            })}
          </View>
          {inlineWorkout?<View testID="calendar-workout-panel" style={s.section}>
            <CalendarPanelSwipe previous={()=>{if(prev)openDate(prev.date);}} next={()=>{if(next)openDate(next.date);}}>
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.label}>{labelGuestDay(chosen)}</Text>
              <ScrollView nestedScrollEnabled style={s.panelScroll} keyboardShouldPersistTaps="handled">
                {!panelDay?.exercises.length?<Text style={s.muted}>No completed workout recorded on this date.</Text>:null}
                {panelDay?.exercises.map(exercise=><Pressable key={exercise.key} ref={node=>{
                    if(node)panelRows.current.set(exercise.key,node);else panelRows.current.delete(exercise.key);
                  }} accessibilityRole="button" accessibilityLabel={`View ${exercise.name} on ${labelGuestDay(chosen)}`}
                  style={s.panelRow} onPress={()=>{
                    panelReturn.current={date:chosen,key:exercise.key};
                    openAnalysis(exercise.key,chosen,"Track");
                  }}>
                  <View style={s.panelColumn}><Text style={s.label}>{exercise.name}</Text><Text style={s.muted}>{exercise.category}</Text></View>
                  <View style={s.panelColumn}>{exercise.items.slice(0,3).map((item,i)=><Text key={i} style={s.body}>{itemLabel(item)}</Text>)}
                    {exercise.items.length>3?<Text style={s.muted}>{exercise.items.length-3} more</Text>:null}
                  </View>
                </Pressable>)}
              </ScrollView>
            </CalendarPanelSwipe>
          </View>:null}
          <Button label={dots?"Show one workout marker":"Show category markers"} action={()=>setDots(!dots)}/>
          {monthOptions&&!onCopySource&&route.page==="calendar"?<Modal visible transparent animationType="none" onRequestClose={()=>setMonthOptions(false)}>
            <View style={s.optionBackdrop}>
              <View accessibilityViewIsModal style={[s.optionPanel,{backgroundColor:colors.card,borderColor:colors.border}]}>
                <Text accessibilityRole="header" style={s.heading}>Calendar month options</Text>
                <Button label="Workout Panel" active={workoutPanel} action={()=>{setWorkoutPanel(value=>!value);setMonthOptions(false);}}/>
                <Button label="Done" action={()=>setMonthOptions(false)}/>
              </View>
            </View>
          </Modal>:null}
          {filtering?<Text style={s.muted}>Markers show workouts matching the current filters. Tap any date to inspect it.</Text>:null}
        </>:<>
          <View style={s.row}><Button label="List options" action={()=>setListOptions(true)}/></View>
          {listOptions?<Modal visible transparent animationType="none" onRequestClose={()=>setListOptions(false)}>
            <View style={s.optionBackdrop}>
              <View accessibilityViewIsModal style={[s.optionPanel,{backgroundColor:colors.card,borderColor:colors.border}]}>
                <Text accessibilityRole="header" style={s.heading}>Calendar list options</Text>
                <Button label="Category dots" active={listDots} action={()=>setListDots(value=>!value)}/>
                <Button label="Category names" active={listNames} action={()=>setListNames(value=>!value)}/>
                <Button label="Sets" active={showSets} action={()=>setShowSets(value=>!value)}/>
                <Button label="Done" action={()=>setListOptions(false)}/>
              </View>
            </View>
          </Modal>:null}
          {!filtered.length?<Text style={s.muted}>{filtering?"No workouts match these filters.":"No completed workouts to show yet."}</Text>:null}
          {filtered.slice(0,limit).map(d=><View key={d.date} style={s.section}>
            <Button label={labelGuestDay(d.date)} accessible={`View workout on ${labelGuestDay(d.date)}`} action={()=>openDate(d.date)}/>
            {d.exercises.map(e=><View key={e.key}>
              <View style={s.listExercise}>
                {listDots?<Dots categories={[e.category]}/>:null}
                <Text style={[s.body,{flex:1}]}>{e.name}</Text>
              </View>
              {showSets?e.items.map((item,i)=><Text key={i} style={s.muted}>{itemLabel(item)}</Text>):null}
            </View>)}
            {listNames?<View testID="calendar-category-names" style={s.listNames}>{[...new Set(d.exercises.map(e=>e.category))].map(category=>
              <Text key={category} style={[s.muted,{color:categoryColor[category]??colors.accentDark}]}>{category}</Text>)}</View>:null}
          </View>)}
          {filtered.length>limit?<Button label="Show more workouts" action={()=>setLimit(limit+20)}/>:null}
        </>}
        <View style={s.row}>
          <Button label="Previous workout" disabled={!prev} action={()=>{if(prev)openDate(prev.date);}}/>
          <Button label={`${filtered.length} workout${filtered.length===1?"":"s"}`} action={()=>setMode("list")} />
          <Button label="Next workout" disabled={!next} action={()=>{if(next)openDate(next.date);}}/>
        </View>
      </>:null}
      {route.page==="day"?(()=>{const detail=onCopySource?<FitCopyWorkout key={route.date} rows={rows} source={route.date} target={initialDate}
          cancel={back} copy={onCopySource} unavailable={incomplete}/>:<>
        <Button label="Open this day in Training" action={()=>onEditDay(route.date)}/>
        {duration?.date===route.date?<Text style={s.body}>Workout duration: {formatWorkoutTime(duration.seconds)}</Text>:null}
        {!day?<Text style={s.muted}>No completed workout recorded on this date.</Text>:null}
        {day?.exercises.map(e=><View key={e.key} style={s.section}>
          <Button label={e.name} accessible={`View ${e.name} exercise overview`} action={()=>openAnalysis(e.key,route.date)}/>
          <Text style={s.muted}>{e.category}</Text>
          {e.items.map((item,i)=><Text key={i} style={s.body}>{itemLabel(item)}</Text>)}
        </View>)}
      </>;return dayOverCalendar?<Modal visible transparent animationType="none" onRequestClose={back}>
        <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:12,backgroundColor:"rgba(0,0,0,0.55)"}}>
          <View accessibilityViewIsModal style={{width:"100%",maxWidth:620,maxHeight:"85%",borderRadius:12,backgroundColor:colors.card}}>
            <ScrollView contentContainerStyle={{padding:14,gap:9}}>
              {!onCopySource?<><Button label="Back" action={back}/>
              <Text accessibilityRole="header" style={s.heading}>{title}</Text></>:null}
              {detail}
            </ScrollView>
          </View>
        </View>
      </Modal>:detail;})():null}
      {route.page==="rep-max"?<View style={s.section}>
        <Text style={s.label}>{repProof?.name??"Selected exercise"}</Text>
        <Text style={s.muted}>{route.reps} {route.reps===1?"rep":"reps"} · {route.unit} · {route.range===0?"All dates":route.range===12?"1 year":`${route.range} ${route.range===1?"month":"months"}`}</Text>
        <Text style={s.muted}>Actual record increases in this range, newest first. Tap a date to view the workout.</Text>
        {!repPoints.length?<Text style={s.muted}>No verified record increases for this rep count and unit.</Text>:null}
        {repPoints.slice().reverse().map(point=><Button key={point.date} label={`${format.format(point.weight)} ${route.unit} · ${labelGuestDay(point.date)}`}
          action={()=>pushingFromHere({page:"day",date:point.date})}/>)}
      </View>:null}
      {route.page==="exercise"?<>
        <FitTrackTabs tab={route.tab==="Track"||route.tab==="History"?route.tab:"Graph"} onPick={setTab}/>
        {!exerciseShell||stack.length>1||route.tab==="Stats"||route.tab==="Goals"?<View style={s.row}>{(["Records","Stats","Goals"] as const).map(t=><Button key={t} label={t} action={()=>setTab(t)} active={route.tab===t}/>)}</View>:null}
        {route.tab==="Track"?(()=>{
          const trackDate=route.trackDate??initialDate;
          const inWorkoutLog=trackDate===initialDate;
          const active=rows.filter(row=>row.date===trackDate&&row.name.trim().toLowerCase()===route.key&&!row.summaryOnly);
          return <>
            <FitImportedTrack key={`${goalScope}:${trackDate}:${route.key}`} date={trackDate} rows={active} weightIncrement={weightIncrement?.value}
              save={inWorkoutLog?onNativeStrengthEdit:undefined}
              readOnlyReason={!inWorkoutLog?"Open this date in the workout log to make edits.":undefined}/>
            {!inWorkoutLog?<Button label="Open workout day" action={()=>onEditDay(trackDate)}/>:null}
          </>;
        })():null}
        {route.tab==="Records"||route.tab==="Stats"?<>
          <Text style={s.label}>{workoutStats?"Period · Workout":customStats?"Period · Custom":`Date range${newest?` · ending ${labelGuestDay(newest)}`:""}`}</Text>
          <View style={s.row}>
            {workoutStatsScope?<Button label="Workout" active={!!workoutStats} action={()=>{
              if(!workoutStats){setStatsWorkout({scope:workoutStatsScope,date:null});setStatsCustom(null);}
            }}/>:null}
            {workoutStatsScope?<Button label="Custom" active={!!customStats} action={()=>{
              setStatsCustomDraft({scope:workoutStatsScope,from:customStats?.from??"",to:customStats?.to??""});
            }}/>:null}
            {[1,3,6,12,0].map(n=><Button key={n} label={n===0?"All dates":n===12?"1 year":`${n} month${n===1?"":"s"}`}
              active={!workoutStats&&!customStats&&range===n} action={()=>{if(workoutStatsScope){setStatsWorkout(null);setStatsDateMenu(null);setStatsCustom(null);}setRange(n);}}/>)}
          </View>
          {customStats?<View style={s.section}>
            <Text style={s.body}>{labelGuestDay(customStats.from)} to {labelGuestDay(customStats.to)} · both dates included</Text>
          </View>:null}
          {customStatsDraft?<Modal visible transparent animationType="none" onRequestClose={()=>setStatsCustomDraft(null)}>
            <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"rgba(0,0,0,.55)"}}>
              <Pressable accessibilityRole="button" accessibilityLabel="Dismiss custom Stats dates" onPress={()=>setStatsCustomDraft(null)} style={StyleSheet.absoluteFill}/>
              <View accessibilityViewIsModal style={[s.section,{width:"100%",maxWidth:420,maxHeight:"85%",backgroundColor:colors.card}]}>
                <ScrollView keyboardShouldPersistTaps="handled" style={{flexShrink:1}} contentContainerStyle={{gap:8}}>
                  <Text accessibilityRole="header" style={s.heading}>Custom Stats dates</Text>
                  <Text style={s.muted}>Both dates are included. Use YYYY-MM-DD, from 1900-01-01 through today.</Text>
                  <Text style={s.label}>Start date</Text>
                  <TextInput accessibilityLabel="Start date" placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted}
                    style={s.input} value={customStatsDraft.from} onChangeText={from=>setStatsCustomDraft({...customStatsDraft,from,error:undefined})}/>
                  <Text style={s.label}>End date</Text>
                  <TextInput accessibilityLabel="End date" placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted}
                    style={s.input} value={customStatsDraft.to} onChangeText={to=>setStatsCustomDraft({...customStatsDraft,to,error:undefined})}/>
                  {customStatsDraft.error?<Text accessibilityLiveRegion="polite" style={s.body}>{customStatsDraft.error}</Text>:null}
                  <Button label="Apply dates" action={applyStatsCustom}/>
                  <Button label="Cancel" action={()=>setStatsCustomDraft(null)}/>
                </ScrollView>
              </View>
            </View>
          </Modal>:null}
          {workoutStats&&workoutStatsScope?<View style={s.section}>
            <Text style={s.label}>Workout date</Text>
            {workoutStats.date?<Text style={s.body}>{labelGuestDay(workoutStats.date)}</Text>:null}
            <Button label={workoutStats.date?"Change workout date":"Choose workout date"} disabled={!workoutDates.length}
              action={()=>{setStatsDateLimit(30);setStatsDateMenu(workoutStatsScope);}}/>
            {statsDateMenu===workoutStatsScope?<Modal visible transparent animationType="none" onRequestClose={()=>setStatsDateMenu(null)}>
              <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:14,backgroundColor:"rgba(0,0,0,.55)"}}>
                <Pressable accessibilityRole="button" accessibilityLabel="Dismiss workout date picker" onPress={()=>setStatsDateMenu(null)} style={StyleSheet.absoluteFill}/>
                <View accessibilityViewIsModal style={[s.section,{width:"100%",maxWidth:420,maxHeight:"85%",backgroundColor:colors.card}]}>
                  <Text accessibilityRole="header" style={s.heading}>Choose workout date</Text>
                  <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:6}}>
                    {workoutDates.slice(0,statsDateLimit).map(day=><Button key={day} label={labelGuestDay(day)}
                      active={workoutStats.date===day} action={()=>{setStatsWorkout({scope:workoutStatsScope,date:day});setStatsDateMenu(null);}}/>)}
                    {workoutDates.length>statsDateLimit?<Button label="Show more workout dates" action={()=>setStatsDateLimit(limit=>limit+30)}/>:null}
                  </ScrollView>
                  <Button label="Cancel" action={()=>setStatsDateMenu(null)}/>
                </View>
              </View>
            </Modal>:null}
          </View>:null}
          {units.length>1?<View style={s.row}>{units.map(u=><Button key={u} label={u} active={u===unit} action={()=>setSavedUnit(u)}/>)}</View>:null}
        </>:null}
        {separated&&separated.otherCount>0?<View style={s.section}>
          <Text style={s.muted}>{showingOther?"These records share a name but aren't verified as this exercise. They aren't included in its totals or graphs.":recordsOrStats?"Records and stats use verified sets for this exercise only.":"Totals and graphs use verified sets for this exercise only."}</Text>
          <Button label={showingOther?"Back to verified history":`Review same-name records (${separated.otherCount})`} action={()=>{
            setDetail(null);setHistoryLimit(15);
            if(!showingOther&&route.tab!=="History")setTab("History");
            setReviewSameName(!showingOther);
          }}/>
        </View>:null}
        {route.tab==="History"?<>
          {!historySeries.length?<Text style={s.muted}>{separated?"No verified completed sets for this exercise.":"No completed exercise history."}</Text>:null}
          {historySeries.slice(0,historyLimit).map(d=><View key={d.date} style={s.section}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Workout details on ${labelGuestDay(d.date)}`} onPress={()=>setDetail({day:d.date})}
              style={{paddingVertical:9,borderBottomWidth:2,borderColor:colors.action}}>
              <Text style={[s.label,{textTransform:"uppercase"}]}>{labelGuestDay(d.date)}</Text>
            </Pressable>
            {d.exercise.items.map((i,n)=>{
              const sourceLabel=showingOther?unmatchedHistorySource(i):null;
              const mark=historyMarks?.get(i);
              const markLabel=mark?`${mark==="PR"?"Personal record":"Tied personal record"} for ${i.reps} ${i.reps===1?"rep":"reps"} in ${i.unit==="lb"?"pounds":"kilograms"}`:null;
              const display=i.summaryOnly?<Text style={s.muted}>{i.detail??"Individual sets unavailable"}</Text>:<>
                {mark?<View style={{flex:1,gap:2}}>
                  {i.detail?<Text numberOfLines={2} style={s.muted}>{i.detail}</Text>:null}
                  <Text accessibilityElementsHidden importantForAccessibility="no" style={[s.historyPr,{color:colors.action,borderColor:colors.action}]}>{mark} ({i.unit})</Text>
                </View>:i.detail?<Text numberOfLines={2} style={[s.muted,{flex:1}]}>{i.detail}</Text>:<View style={{flex:1}}/>}
                {i.weight!==undefined&&i.unit?<Text accessibilityElementsHidden importantForAccessibility="no" style={[s.body,{minWidth:72,textAlign:"right",fontWeight:"800"}]}>{numeric(i.weight)} {i.unit}</Text>:null}
                {i.reps!==undefined?<Text accessibilityElementsHidden importantForAccessibility="no" style={[s.body,{minWidth:65,textAlign:"right"}]}>{numeric(i.reps)} reps</Text>:null}
                {i.seconds!==undefined?<Text accessibilityElementsHidden importantForAccessibility="no" style={s.body}>{numeric(i.seconds/60)} min</Text>:null}
                {i.meters!==undefined?<Text accessibilityElementsHidden importantForAccessibility="no" style={s.body}>{numeric(i.meters/metersPerDistanceUnit(manualDistanceUnit??"km"))} {manualDistanceUnit??"km"}</Text>:null}
              </>;
              return i.summaryOnly?<View key={n} style={s.historySet}>{sourceLabel?<View style={{flex:1}}><Text style={s.muted}>{sourceLabel}</Text>{display}</View>:display}</View>:
               <Pressable key={historyKey(i,n)} accessibilityRole="button" accessibilityLabel={[itemLabel(i,manualDistanceUnit),sourceLabel,markLabel].filter(Boolean).join(" · ")}
                onPress={()=>setDetail({day:d.date,set:historyKey(i,n)})} style={[s.historySet,{minHeight:44}]}>{sourceLabel?<View style={{flex:1}}><Text style={s.muted}>{sourceLabel}</Text><View style={{flexDirection:"row",alignItems:"center",gap:8}}>{display}</View></View>:display}</Pressable>;
            })}
          </View>)}
          {detail?(()=>{
            const selected=historySeries.find(d=>d.date===detail.day);
            if(!selected)return null;
            const entries=selected.exercise.items.map((row,index)=>({row,label:[itemLabel(row,manualDistanceUnit),showingOther?unmatchedHistorySource(row):null].filter(Boolean).join(" · "),index,identity:historyKey(row,index)}));
            const entry=detail.set===undefined?undefined:entries.find(e=>historyKey(e.row,e.index)===detail.set);
            if(detail.set!==undefined&&!entry)return null;
            return <FitHistoryActions key={`${detail.day}:${detail.set??"day"}`} date={detail.day} name={selected.exercise.name}
              targetDay={initialDate} distanceUnit={manualDistanceUnit} hideWorkoutTotals={showingOther} entries={entries} entry={entry} close={()=>setDetail(null)}
              view={()=>{const date=detail.day;setDetail(null);push({page:"day",date});}}
              edit={onHistoryEdit} copy={showingOther?undefined:onHistoryCopy} canCopy={showingOther?undefined:canHistoryCopy}/>;
          })():null}
          {historySeries.length>historyLimit?<Button label="Show more history" action={()=>setHistoryLimit(historyLimit+15)}/>:null}
        </>:null}
        {scopedGraph&&!flatExercise?<Button label="Exercise Notes" action={()=>setExerciseNotes(scopedGraph)}/>:null}
        {noteKey&&scopedGraph&&exerciseNotes===scopedGraph&&graphState?<FitDefaultGraphNotes key={scopedGraph} noteKey={noteKey} scope={goalScope} exerciseName={title} weightIncrement={weightIncrement} done={()=>setExerciseNotes(null)}
           graph={{storageKey:scopedGraph,choices:availableFitGraphs(series,undefined,undefined,undefined,exactGraphSeries),stored:graphState.mode,unreadable:!!graphState.error,onSaved:mode=>{
           delete graphMemory.current[graphMemoryKey];
           setGraphStored({key:scopedGraph,mode});
          }}}/>:null}
        {route.tab==="Graph"&&(!scopedGraph||graphState)?<FitExerciseGraph key={graphMemoryKey+":"+(graphState?.mode??"automatic")} series={series} view={graphMemory.current[graphMemoryKey]}
          distanceUnit={manualDistanceUnit} exactSeries={exactGraphSeries} exactThrough={exactThrough} defaultMetric={graphState?.mode??undefined}
          remember={view=>{graphMemory.current[graphMemoryKey]=view;}} onViewDay={date=>push({page:"day",date})}/>:null}
        {route.tab==="Records"?<>
          <View style={s.row}><Button label="Actual" active={recordType==="actual"} action={()=>setRecordType("actual")}/><Button label="Estimated" active={recordType==="estimated"} action={()=>setRecordType("estimated")}/></View>
          {recordType==="actual"?(records.size?[...records].sort(([a],[b])=>a-b).map(([rep,r])=><Button key={rep}
            label={`${rep} rep${rep===1?"":"s"} · ${format.format(r.weight)} ${unit} · ${labelGuestDay(r.date)}`}
            action={()=>proof&&newest?pushingFromHere({page:"rep-max",key:route.key,exerciseId:proof.id,scope:goalScope,reps:rep,unit,after,through:newest,range})
              :push({page:"day",date:r.date})}/>)
            :<Text style={s.muted}>{proof?"No verified weight and rep records for this exercise in this range.":"No logged weight and rep records in this range."}</Text>)
            :estimate?<><Text style={s.muted}>An estimate based on sets of up to 12 reps, not a logged lift.</Text>
              <Button label={`${format.format(estimate.value)} ${unit} · ${labelGuestDay(estimate.date)}`} action={()=>push({page:"day",date:estimate.date})}/></>
              :<Text style={s.muted}>{proof?"No verified sets with enough data for an estimate in this range.":"No sets with sufficient data for an estimate in this range."}</Text>}
        </>:null}
        {route.tab==="Goals"?<>
          <Text style={s.label}>Max weight goal</Text>
          <Text style={s.muted}>{goalProgressDays?
            "Target saved by exercise name. Only verified sets in the goal's unit count here.":
            "A target for this exercise, saved on this device. Only completed sets in the same unit count toward it."}</Text>
          {goal?<Text style={s.body}>{(()=>{
            const best=(goalProgressDays?exerciseDays(goalProgressDays,route.key):series).reduce<number|null>((n,d)=>{
              const v=metricValue(d.exercise.items,"weight",goal.unit);
              return v===null?n:n===null?v:Math.max(n,v);
            },null);
            return best===null?`Goal: ${format.format(goal.weight)} ${goal.unit} · ${goalProgressDays?`No verified sets in ${goal.unit} yet`:"No matching sets yet"}`:
              `Best: ${format.format(best)} / ${format.format(goal.weight)} ${goal.unit}${best>=goal.weight?" · Goal reached":""}`;
          })()}</Text>:null}
          <TextInput accessibilityLabel="Goal weight" placeholder="Target weight" placeholderTextColor={colors.muted} style={s.input}
            inputMode="decimal" keyboardType="decimal-pad" value={goalDraft} editable={goalReady&&!goalBusy} onChangeText={setGoalDraft}/>
          <View style={s.row}>
            <Button label="Goal in pounds" active={goalUnit==="lb"} disabled={!goalReady||goalBusy} action={()=>setGoalUnit("lb")}/>
            <Button label="Goal in kilograms" active={goalUnit==="kg"} disabled={!goalReady||goalBusy} action={()=>setGoalUnit("kg")}/>
            <Button label="Save goal" disabled={!goalReady||goalBusy} action={()=>void saveGoal()}/>
            {goal?<Button label="Remove goal" disabled={goalBusy} action={()=>void saveGoal(true)}/>:null}
          </View>
          {goalNotice?<Text accessibilityLiveRegion="polite" style={s.body}>{goalNotice}</Text>:null}
        </>:null}
        {route.tab==="Stats"?<>
          {workoutStats&&!workoutDateAvailable?<Text accessibilityLiveRegion="polite" style={s.muted}>
            {workoutStats.date?"The selected workout date is no longer available for this exercise.":workoutDates.length?"Choose a workout date to see its stats.":"No verified workout dates are available for this exercise."}
          </Text>:<>
          {proof&&!measured?<Text style={s.muted}>No verified sets for this exercise in this range.</Text>:null}
          <Text style={s.body}>{statsRelevant.length} workout{statsRelevant.length===1?"":"s"} · {measured} measured {measured===1?"entry":"entries"}</Text>
          {metrics.map(m=>{
            const best=statsRelevant.reduce<{date:string;value:number}|null>((prev,d)=>{
              const v=metricValue(d.exercise.items,m,unit);
              return v===null||prev&&prev.value>=v?prev:{value:v,date:d.date};
            },null);
            return best?<Button key={m} label={`Best ${metricLabel[m].toLowerCase()} · ${pointLabel(m,best.value,unit)}`} action={()=>push({page:"day",date:best.date})}/>:null;
          })}
          </>}
        </>:null}
      </>:null}
    </View>
  </Surface>;
}

function useBrowserStyles(){const {colors}=useGuestAppearance();return useMemo(()=>makeBrowserStyles(colors),[colors]);}
const makeBrowserStyles=(colors:GuestColors)=>StyleSheet.create({historyPr:{alignSelf:"flex-start",borderWidth:1,borderRadius:4,paddingHorizontal:4,paddingVertical:1,fontSize:11,fontWeight:"800"},historySet:{flexDirection:"row",alignItems:"center",minHeight:36,gap:10},
  stack:{gap:12},row:{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:8},
  heading:{fontWeight:"800",fontSize:24,color:colors.text},body:{color:colors.text,fontSize:14,lineHeight:20},
  muted:{color:colors.muted,fontSize:13,lineHeight:19},label:{color:colors.text,fontSize:15,fontWeight:"700"},
  button:{minHeight:42,justifyContent:"center",borderRadius:radius.sm,backgroundColor:colors.surfaceMuted,paddingHorizontal:10,paddingVertical:8,borderWidth:1,borderColor:colors.border},
  buttonText:{color:colors.text,fontWeight:"700",fontSize:13},activeButton:{backgroundColor:colors.action,borderColor:colors.action},activeText:{color:"#fff"},
  disabled:{opacity:0.43},section:{borderWidth:1,borderColor:colors.border,borderRadius:radius.sm,padding:10,gap:7},
  input:{color:colors.text,borderColor:colors.border,borderWidth:1,borderRadius:radius.sm, padding:10,minHeight:44},
  panelScroll:{maxHeight:264},panelColumn:{flex:1,minWidth:0},
  panelRow:{flexDirection:"row",alignItems:"center",gap:7,paddingVertical:7,minHeight:44,borderTopWidth:1,borderColor:colors.border},
  optionBackdrop:{flex:1,justifyContent:"center",alignItems:"center",padding:16,backgroundColor:"rgba(0,0,0,0.55)"},
  optionPanel:{width:"100%",maxWidth:360,borderWidth:1,borderRadius:8,padding:12,gap:8},
  listExercise:{flexDirection:"row",alignItems:"center",gap:8,minWidth:0},
  listNames:{flexDirection:"row",flexWrap:"wrap",gap:8},
  grid:{flexDirection:"row",flexWrap:"wrap"},week:{width:"14.285%",textAlign:"center",fontSize:11,color:colors.muted,paddingBottom:5},
  cell:{width:"14.285%",minHeight:45,alignItems:"center",justifyContent:"center",gap:3,borderRadius:8,borderWidth:1,borderColor:"transparent"},
  cellText:{color:colors.text,fontSize:13,fontWeight:"700"},dimCell:{opacity:0.48},selectedCell:{borderColor:colors.action,backgroundColor:colors.surfaceMuted},
  dots:{maxWidth:"95%",flexDirection:"row",flexWrap:"wrap",justifyContent:"center",columnGap:2,rowGap:2,minHeight:4},dot:{width:4,height:4,borderRadius:2},
  plot:{height:110,flexDirection:"row",alignItems:"flex-end",gap:2,paddingHorizontal:4,paddingBottom:2,borderBottomColor:colors.border,borderBottomWidth:1},
  column:{height:"100%",flex:1,justifyContent:"flex-end"},bar:{backgroundColor:colors.muted,borderRadius:3},barSelected:{backgroundColor:colors.action}
});
