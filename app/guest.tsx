import { fitSelectableMax } from "@/lib/fit-select-max";
import {FitSetCalculator} from "@/components/FitSetCalculator";
import {FitOneRepEstimate} from "@/components/FitOneRepEstimate";
import {FitPlateLoad,supportsPlateLoad} from "@/components/FitPlateLoad";
import {matchesTimedCopy,plausibleHistoryCopy,validHistoryCopyBatch,withHistoryCopyLayoutFence} from "@/lib/fit-history-copy-identity";
import {FitFavoriteExerciseRow,useExerciseFavorites,isFavoriteEligible} from "@/components/FitExerciseFavorites";
import {FAVORITES_CATEGORY} from "@/lib/fit-exercise-favorites";
import {datedSetKeys,nearestOccupiedDate,occupiedTrainingDates,skipDayNotice,useSkipEmptyExtraDates} from "@/lib/fit-skip-empty-days";
import {FitDayPreviewSettings,useFitDayPreview} from "@/components/FitDayPreviewSettings";
import {visibleDaySets} from "@/lib/fit-day-preview";
import {drawerOrderLockAvailable,permuteWorkoutRows,sameWorkoutOrder} from "@/lib/workout-drawer-order";
import {stepWeightDraft,useExerciseWeightIncrement} from "@/lib/fit-weight-increment";
import {trackExerciseNoteKey} from "@/lib/fit-graph-default";
import {FitTrackNotes} from "@/components/FitDefaultGraphNotes";
import { FitExerciseSearch, matchesExerciseName } from "@/components/FitExerciseSearch";
import {nextPlannedExercise} from "@/lib/fit-next-exercise";
import {FitNextExercise} from "@/components/FitNextExercise";
import {autoStartWorkoutClock,readWorkoutClock,workoutClockKey} from "@/lib/fit-workout-timer";
import {formatFitWeight} from "@/lib/fit-weight-display";
import type {HistoryMeasurements} from "@/components/FitHistoryActions";
import {FitWorkoutAnalysis} from "@/components/FitWorkoutAnalysis";
import {FitBodyTracker} from "@/components/FitBodyTracker";
import type {FitCopyExercise} from "@/lib/fit-copy-plan";
import type {ExerciseDefinition} from "@/types/domain";
import {FitTimedTrack} from "@/components/FitTimedTrack";
import {MANUAL_TIMED_DISTANCE_UNIT,applyTimedChange,decodeTimedHistory,formatTimedDuration,previousTimedSet,saveTimedChange,timedDistance,timedExerciseMode,timedScopeKey,timedSetKey,type TimedChange,type TimedHistory} from "@/lib/fit-timed-sets";
import {TrainingRoutineEditor} from "@/components/TrainingRoutineEditor";
import {readRoutineBook,routineStorageKey,type RoutineDay} from "@/lib/training-routines";
import {FitMoreSets,FitProgress,FitCompletion,FitDayBar,FitSwipeDay,FitEmpty,FitListRow,FitTrackTabs,FitRestTimer,FitCommand,FitSetNote,FitPickerHeader,FitExerciseHeader} from "@/components/FitTrainingShell";
import {WorkoutExerciseNavigation,useTrackDrawerEdge} from "@/components/WorkoutExerciseNavigation";
import {fitPlanSlots,type FitPlanSet} from "@/lib/fit-plan-slots";
import {WorkoutBrowser} from "@/components/WorkoutBrowser";
import {civilDate,exerciseKey,nativeBrowseRows,type BrowseSet} from "@/lib/workout-browse";
import {loadGuestActivities} from "@/lib/account-activity-history";
import {GuestApple} from "@/components/GuestApple";
import {GuestFit} from "@/components/GuestFit";
import {GuestTcx} from "@/components/GuestTcx";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect,useLocalSearchParams,useRouter } from "expo-router";
import { NativeFitNotes } from "@/components/NativeFitNotes";
import { guestNativeStore, type NativeRow } from "@/lib/fitnotes-native-browser";

import { GuestFrame, GuestCard as Card, GuestText as Text } from "@/components/GuestFrame";
import { MuscleMap } from "@/components/MuscleMap";
import { exerciseCategoryOrder, exerciseLibrary } from "@/data/exercise-library";
import {
  addGuestSuperset, addToGuestDay, emptyGuestTraining, guestExerciseHistory, guestExerciseOrder,
  GUEST_TRAINING_KEY, readGuestTraining, removeGuestSuperset,
  type GuestTraining,type GuestCopyExercise
} from "@/lib/guest-training";
import { GUEST_WORKOUT_KEY, guestRowsForDay, guestSetValues, labelGuestDay, localDay, readGuestLedger, stepGuestDay, stepGuestDraft, type GuestSet } from "@/lib/guest-workout";
import { guestDayParameter } from "@/lib/guest-overview";
import { appStorage } from "@/lib/storage";
import { radius, workoutTableColors, type GuestColors } from "@/theme/guest-theme";
import { GuestAppearance, useGuestAppearance } from "@/components/GuestAppearance";

const catalog = exerciseLibrary;
const catalogById = new Map(catalog.map((item) => [item.id, item]));
const featured = ["barbell-bench-press", "cable-row", "rope-pushdown"].map((id) => catalogById.get(id)).filter((item) => item !== undefined);
type Mode = "body" | "analysis" | "log" | "library" | "calendar" | "routines" | "exercise";
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const setText = (row: GuestSet) => `${row.weight} ${row.unit} × ${row.reps} reps`;
export default function GuestScreenRoute() {
  return <GuestAppearance><GuestScreen /></GuestAppearance>;
}

function GuestScreen() {
  const { colors } = useGuestAppearance();
  const table = workoutTableColors(colors);
  const styles = makeStyles(colors);
  const router=useRouter();
  const { start, day, visit } = useLocalSearchParams<{ start?: string; day?: string; visit?: string }>();
  const handledVisit = useRef<string | undefined>(undefined);
  const handledInitialLink = useRef(false);
  // Static HTML has no inbound query. Keep the first render identical there
  // and in the browser, then apply the requested route after mounting.
  const [mode, setMode] = useState<Mode>("log");
  const [query, setQuery] = useState("");
  const [limit,setLimit]=useState(40);
  const [category, setCategory] = useState<string | null>(null);
  const favorites=useExerciseFavorites("guest");
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [unit, setUnit] = useState<GuestSet["unit"]>("lb");
  const [pendingUnit, setPendingUnit] = useState<GuestSet["unit"] | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  const [today, setToday] = useState(() => localDay());
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const [reviewDate,setReviewDate]=useState<string>();
  const [reviewExercise,setReviewExercise]=useState<{key:string;tab:"Track"|"History"|"Graph"|"Records"|"Stats"|"Goals"}>();
  const [libraryReturn,setLibraryReturn]=useState<"log"|"exercise">("log");
  const [copyMode,setCopyMode]=useState(false);
  const [showImportedHistory,setShowImportedHistory]=useState(false);
  const [returnTo,setReturnTo]=useState<Mode>("log");
  const [extraRows,setExtraRows]=useState<BrowseSet[]>([]);
  const [browseIncomplete,setBrowseIncomplete]=useState(false);
  const [timedHistory,setTimedHistory]=useState<TimedHistory>({});
  const [timedReady,setTimedReady]=useState(false);
  const rawLedger=useRef<string|null>(null);
  const rawLayout=useRef<string|null>(null);
  const [rows, setRows] = useState<GuestSet[]>([]);
  const [training, setTraining] = useState<GuestTraining>(emptyGuestTraining);
  const [routineInitial,setRoutineInitial]=useState<string>();
  const [routineReturnTo,setRoutineReturnTo]=useState<Mode>("log");
  const [activeRoutine,setActiveRoutine]=useState<string>();
  const [routineChoices,setRoutineChoices]=useState<Array<{id:string;name:string}>>([]);
  useEffect(()=>{
    if(mode!=="library")return;
    let active=true;
    void appStorage.getItem(routineStorageKey("guest")).then(readRoutineBook)
      .then(list=>{if(active)setRoutineChoices(list.map(({id,name})=>({id,name})));}).catch(()=>{if(active)setRoutineChoices([]);});
    return ()=>{active=false;};
  },[mode]);
  const [groupSelection, setGroupSelection] = useState<string[] | null>(null);
  const [groupOnDay, setGroupOnDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [skipLocalState,setSkipLocalState]=useState<"loading"|"ready"|"incomplete">("loading");
  const [skipImportState,setSkipImportState]=useState<"loading"|"ready"|"incomplete">("loading");
  const [readStatus, setReadStatus] = useState<"loading" | "ready" | "error">("loading");
  const [layoutUnavailable, setLayoutUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPreviewSettings,setShowPreviewSettings]=useState(false);
  const dayPreview=useFitDayPreview("guest");
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setSkipLocalState("loading");
    void Promise.allSettled([
      appStorage.getItem(GUEST_WORKOUT_KEY).then(raw=>({raw,ledger:readGuestLedger(raw)})),
      appStorage.getItem(GUEST_TRAINING_KEY).then(raw=>({raw,layout:readGuestTraining(raw)})),
      appStorage.getItem(timedScopeKey("guest")).then(decodeTimedHistory)
    ]).then(([setData, layoutData,timed]) => {
      if (!active) return;
      if(savingRef.current){setSkipLocalState("incomplete");return;}
      setSkipLocalState(setData.status==="fulfilled"&&setData.value.ledger.rows.every(row=>civilDate(row.date))&&layoutData.status==="fulfilled"&&timed.status==="fulfilled"&&datedSetKeys(timed.value).every(civilDate)?"ready":"incomplete");
      if (setData.status === "fulfilled") { rawLedger.current=setData.value.raw; setRows(setData.value.ledger.rows); setReadStatus("ready"); }
      else setReadStatus("error");
      if (layoutData.status === "fulfilled") { rawLayout.current=layoutData.value.raw;setTraining(layoutData.value.layout); }
      else setLayoutUnavailable(true);
      if(timed.status==="fulfilled"){setTimedHistory(timed.value);setTimedReady(true);}
      else setTimedReady(false);
    });
    return () => { active = false; };
  }, []));

  useEffect(() => {
    const refresh = () => setToday(localDay());
    const timer = setInterval(refresh, 15_000);
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") refresh(); });
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      listener.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const editingRow = editing ? rows.find((row) => row.id === editing) : undefined;
  const date = editingRow?.date ?? draftDay ?? chosenDay ?? today;
  const dateLocked = saving || Boolean(draftDay || editing);
  const workoutDrawerEdge=useTrackDrawerEdge(mode==="exercise"&&exerciseId?`${date}:${exerciseId}`:null,dateLocked);
  useFocusEffect(useCallback(() => {
    if (dateLocked || savingRef.current) return;
    if (visit ? handledVisit.current === visit : (handledInitialLink.current || (!day && start !== "exercise"))) return;
    const current = localDay();
    const requested = day === current ? current : guestDayParameter(day, current);
    if (visit && !requested) return;
    handledInitialLink.current = true;
    if (visit) handledVisit.current = visit;
    if (!requested && start !== "exercise") return;
    setToday(current);
    if (requested) setChosenDay(requested === current ? null : requested);
    setNotice("");

    setMode(start === "exercise" ? "library" : "log");
  }, [day, visit, dateLocked, start]));

  const dayRows = guestRowsForDay(rows, date);
  const promptScope=mode==="exercise"&&exerciseId?date+":"+exerciseId:"";
  const scopeRef=useRef(promptScope);scopeRef.current=promptScope;
  const [nextPrompt,setNextPrompt]=useState<{scope:string;id:string}|null>(null);
  const offered=useRef(new Set<string>());
  useEffect(()=>{setNextPrompt(null);},[promptScope]);
  const exerciseOrder = guestExerciseOrder(training, date, rows);
  const activeSelection = groupOnDay === date ? groupSelection : null;
  const groups = training.supersets?.[date] ?? [];
  const groupedIds = new Set(groups.flatMap((group) => group.exerciseIds));
  const byId=useMemo(()=>{
    const known=new Map(catalogById);
    for(const entries of Object.values(training.copied??{}))for(const [id,row] of Object.entries(entries))if(!known.has(id)){
      known.set(id,{id,name:row.name,category:row.category as ExerciseDefinition["category"],movementPattern:row.mode==="distance-time"?"Distance and Time":
        row.mode==="time-only"?"Time Only":"Weight and Reps",aliases:[],primaryMuscles:[],secondaryMuscles:[],targetChart:[],whyItWorks:"",substitutions:[]});
    }
    return known;
  },[training.copied]);
  const selected = exerciseId ? byId.get(exerciseId) : undefined;
  function guestTimedMode(id:string){
    const copied=training.copied?.[date]?.[id];if(copied)return copied.mode;
    if(dayRows.some(row=>row.exerciseId===id)||training.routinePlans?.[date]?.[id]?.length)return undefined;
    return timedExerciseMode(id,byId.get(id)?.movementPattern);
  }
  const currentTimedMode=selected?guestTimedMode(selected.id):undefined;
  const weightIncrement=useExerciseWeightIncrement("guest",mode==="exercise"?trackExerciseNoteKey("guest",selected?.id):null,
    selected&&selected.category!=="Cardio"&&!currentTimedMode?unit:undefined);
  const currentTimedKey=selected&&currentTimedMode?timedSetKey(date,selected.name):undefined;
  useEffect(()=>{
    if((mode!=="calendar"&&mode!=="log")||Platform.OS!=="web")return;
    let current=true;
    setSkipImportState("loading");
    void Promise.allSettled([guestNativeStore.load("guest"),loadGuestActivities()]).then(([native,activities])=>{
      if(!current)return;
      const source:readonly NativeRow[]=native.status==="fulfilled"?native.value.rows:[];
      const activityRows:BrowseSet[]=activities.status==="fulfilled"?activities.value.rows.map(row=>({
        date:row.date,name:row.sport.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," "),category:"Cardio",
        seconds:row.seconds,meters:row.meters??undefined,source:row.source,detail:row.timeBasis
      })):[];
      setExtraRows([...nativeBrowseRows(source),...activityRows]);
      const incomplete=native.status==="rejected"||activities.status==="rejected"||activities.value.incomplete;
      setBrowseIncomplete(incomplete);setSkipImportState(incomplete||source.some(row=>!civilDate(row.date))?"incomplete":"ready");
    });
    return ()=>{current=false;};
  },[mode]);
  const importedSelectedDay=useMemo(()=>extraRows.filter(r=>r.date===date),[extraRows,date]);
  const skipEmpty=Platform.OS==="web"&&dayPreview.value.skipEmptyDates===true;
  const skipExtra=useSkipEmptyExtraDates("guest",skipEmpty);
  const skipStatus=[skipLocalState,skipImportState,skipExtra.state].includes("incomplete")?"incomplete":
    skipLocalState==="ready"&&skipImportState==="ready"&&skipExtra.state==="ready"?"ready":"loading";
  const occupied=useMemo(()=>skipEmpty&&skipStatus==="ready"?occupiedTrainingDates([
    ...rows.map(row=>row.date),...datedSetKeys(timedHistory),...Object.keys(training.days).filter(day=>training.days[day].length),
    ...Object.keys(training.supersets??{}).filter(day=>training.supersets?.[day]?.length),...extraRows.map(row=>row.date),...skipExtra.dates
  ]):[],[skipEmpty,skipStatus,rows,timedHistory,training.days,training.supersets,extraRows,skipExtra.dates]);
  const priorSkip=nearestOccupiedDate(occupied,date,-1,today),nextSkip=nearestOccupiedDate(occupied,date,1,today);
  const navigatePrevious=()=>{if(!dateLocked&&(!skipEmpty||!activeSelection)){const target=skipEmpty?priorSkip:stepGuestDay(date,-1);if(target)chooseDay(target);}};
  const navigateNext=()=>{if(!dateLocked&&(!skipEmpty||!activeSelection)&&date<today){const target=skipEmpty?nextSkip:stepGuestDay(date,1);if(target)chooseDay(target);}};
  const skipNotice=skipEmpty?skipDayNotice(skipStatus,priorSkip,nextSkip):null;
  const reorderScope=drawerOrderLockAvailable()&&mode==="exercise"&&exerciseId&&readStatus==="ready"&&!layoutUnavailable&&!draftDay&&!editing&&date<=today&&
    !groups.length&&!activeSelection&&!browseIncomplete&&!importedSelectedDay.length&&exerciseOrder.length>1&&
    exerciseOrder.every(id=>catalogById.has(id))&&sameWorkoutOrder(training.days[date]??[],exerciseOrder)
    ?`guest:${date}:${exerciseId}`:null;
  const reorderScopeRef=useRef(reorderScope);reorderScopeRef.current=reorderScope;
  const browseRows=useMemo<BrowseSet[]>(()=>[...rows.map(row=>{
    const known=byId.get(row.exerciseId);
    return {date:row.date,name:known?.name??row.exerciseName??row.exerciseId,exerciseIdentity:known?.id,category:known?.category,
      weight:row.weight,unit:row.unit,reps:row.reps,completed:row.completed,detail:row.notes,historySetId:row.id,historySetKind:"strength" as const};
  }),...Object.entries(timedHistory).flatMap(([key,sets])=>sets.map(set=>({
    date:key.slice(0,10),name:key.slice(12),category:"Cardio",completed:set.complete,
    seconds:set.seconds,meters:set.meters,detail:set.note,historySetId:set.id,historySetKind:"timed" as const
  }))),...Object.entries(training.copied??{}).flatMap(([day,entries])=>Object.values(entries).flatMap(e=>(e.timed??[]).map(set=>({
    date:day,name:e.name,category:e.category,completed:set.complete,seconds:set.seconds,meters:set.meters,detail:set.note,historySetId:set.id,historySetKind:"timed" as const
  })))),...extraRows],[rows,extraRows,timedHistory,training.copied,byId]);
  const maxStrength=!!selected&&selected.category!=="Cardio"&&!currentTimedMode&&!timedExerciseMode(selected.id,selected.movementPattern);
  const selectableMaxes=useMemo(()=>selected&&maxStrength&&readStatus==="ready"
    ?fitSelectableMax(browseRows,selected,date<today?date:today):[],[selected,maxStrength,readStatus,browseRows,date,today]);
  const search = query.trim().toLowerCase();
  useEffect(()=>setLimit(40),[query,category]);
  const results = useMemo(() => !search && !category ? featured : catalog.filter((entry) => (!category || (category===FAVORITES_CATEGORY?favorites.ids.has(entry.id)&&isFavoriteEligible(entry):entry.category===category)) &&
    (!search || matchesExerciseName([entry.name, ...entry.aliases],search))), [search, category, favorites.ids]);

  async function persist(key: string, next: unknown, done: () => void,compareLedger=false,stillCurrent?:()=>boolean|Promise<boolean>) {
    if (readStatus !== "ready" || savingRef.current || (key === GUEST_TRAINING_KEY && layoutUnavailable)) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      const serialized=JSON.stringify(next);
      const write=async()=>{
        if(stillCurrent&&!await stillCurrent())return false;
        if((key===GUEST_WORKOUT_KEY||compareLedger)&&await appStorage.getItem(GUEST_WORKOUT_KEY)!==rawLedger.current ||
          key===GUEST_TRAINING_KEY&&await appStorage.getItem(key)!==rawLayout.current) {
          setNotice("The workout log changed in another tab. Reload before saving."); return false;
        }
        if(key===GUEST_TRAINING_KEY)readGuestTraining(serialized);
        await appStorage.setItem(key,serialized);
        if(key===GUEST_WORKOUT_KEY)rawLedger.current=serialized;
        if(key===GUEST_TRAINING_KEY)rawLayout.current=serialized;
        done();return true;
      };
      if (Platform.OS==="web" && typeof navigator!=="undefined" && navigator.locks) {
        return await navigator.locks.request("pulsepilot.guest-training-write.v2",write);
      } else return await write();
    }
    catch { setNotice("Couldn’t save on this device. Your prior log and current inputs haven’t changed."); return false; }
    finally { savingRef.current = false; setSaving(false); }
  }

  function saveRows(next: GuestSet[], done: () => void,firstCandidate?:{day:string;id:string}) {
    const prior=rows;
    void persist(GUEST_WORKOUT_KEY, next, () => {
      setRows(next); done();
      if(!firstCandidate||Platform.OS!=="web")return;
      const {day,id}=firstCandidate;
      if(day!==localDay()||prior.some(r=>r.date===day&&r.completed!==false)||
        !next.some(r=>r.date===day&&r.id===id&&r.completed!==false))return;
      const committedNow=Date.now();
      void (async()=>{
        if(!readWorkoutClock(await appStorage.getItem(workoutClockKey("guest"))).autoStart)return;
        const [native,activity,timed]=await Promise.all([
          guestNativeStore.load("guest"),loadGuestActivities(),appStorage.getItem(timedScopeKey("guest")).then(decodeTimedHistory)
        ]);
        if(activity.incomplete||native.rows.some(r=>r.date===day)||activity.rows.some(r=>r.date===day)||
          Object.entries(timed).some(([k,sets])=>k.slice(0,10)===day&&sets.some(r=>r.complete)))return;
        await autoStartWorkoutClock(appStorage,"guest",day,localDay,committedNow);
      })().catch(()=>{}); // The strength set is already durable; do not invite a duplicate retry.
    });
  }

  const importedName=(id:string)=>rows.find(r=>r.exerciseId===id&&r.exerciseName)?.exerciseName;
  function saveLayout(next: GuestTraining, done: () => void) {
    void persist(GUEST_TRAINING_KEY, next, () => { setTraining(next); done(); });
  }

  function go(next: Mode) {
    if (dateLocked) return;
    setGroupSelection(null);
    setGroupOnDay(null);
    setNotice("");
    setPendingDelete(null);
    if (next === "calendar") {setCopyMode(false);setReviewDate(undefined);setReviewExercise(undefined);setReturnTo("log");}
    if (next === "library") { setQuery(""); setCategory(null); }
    setMode(next);
  }

  function chooseDay(day: string) {
    const actualToday = localDay();
    if (dateLocked || day > actualToday) return;
    setToday(actualToday);
    setChosenDay(day === actualToday ? null : day);
    setGroupSelection(null);
    setGroupOnDay(null);
    setPendingDelete(null);
    setNotice("");
    setMode("log");
  }

  function changeField(field: "weight" | "reps", value: string) {
    if (field === "weight") setWeight(value); else setReps(value);
    if (editing) return;
    if (!(value || (field === "weight" ? reps : weight))) setDraftDay(null);
    else if (!draftDay) {
      const actualToday = localDay();
      setToday(actualToday);
      setDraftDay(chosenDay ?? actualToday);
    }
  }

  function clearDraft() {
    setDraftDay(null); setEditing(null); setWeight(""); setReps(""); setPendingUnit(null); setPendingDelete(null);
  }

  function selectDraftUnit(next: GuestSet["unit"]) {
    if (saving || next === unit) return;
    if (weight.trim()) setPendingUnit(next);
    else setUnit(next);
  }

  function confirmDraftUnit() {
    if (!pendingUnit || saving) return;
    setUnit(pendingUnit);
    changeField("weight", "");
    setPendingUnit(null);
  }

  function guestSlots(id:string,day:string,values=rows){
    const saved=guestRowsForDay(values,day).filter(row=>row.exerciseId===id);
    return fitPlanSlots(training.copied?.[day]?.[id]?.sets??training.routinePlans?.[day]?.[id]??[],saved,index=>`planned:${day}:${id}:${index}`,!!training.copied?.[day]?.[id]);
  }

  function guestPlanValues(id:string,plan:FitPlanSet){
    const previous=guestExerciseHistory(rows,id).find(item=>item.date<date)?.sets.find(row=>row.completed!==false);
    return {weight:plan.weight??plan.weightLb??(previous?(previous.unit==="kg"?previous.weight/0.45359237:previous.weight):undefined),
      reps:plan.reps??previous?.reps,unit:plan.unit??"lb" as const};
  }

  function editGuestSlot(slot:ReturnType<typeof guestSlots>[number],allowDeselect=false){
    if(!exerciseId)return;
    const saved=slot.set;
    const id=saved?.id??slot.id;
    if(allowDeselect){
      setPendingDelete(null);
      if(editing===id){clearDraft();setNotice("");return;}
    }
    const values=saved??(slot.plan?guestPlanValues(exerciseId,slot.plan):undefined);
    if(!values)return;
    setEditing(id);setDraftDay(date);setUnit(values.unit);
    setWeight(values.weight===undefined?"":String(Number(values.weight.toFixed(2))));
    setReps(values.reps===undefined?"":String(values.reps));setNotice("");
  }

  function completeGuestSlot(slot:ReturnType<typeof guestSlots>[number]){
    if(!exerciseId)return;
    const id=exerciseId,day=date,scope=promptScope;
    function save(next:GuestSet[],setId:string){
      saveRows(next,()=>{
        setNotice("Set updated.");
        if(day!==localDay()||!scope||scopeRef.current!==scope||offered.current.has(scope)||!slot.plan||layoutUnavailable)return;
        const planned=(e:string, ledger:GuestSet[])=>guestTimedMode(e)?[]:
          guestSlots(e,day,ledger).map(r=>({id:r.id,plan:r.plan,complete:!!r.set&&r.set.completed!==false}));
        const nextId=nextPlannedExercise(id,slot.id,planned(id,rows),planned(id,next),
          exerciseOrder.filter(e=>byId.has(e)).map(e=>({id:e,slots:planned(e,next)})));
        if(nextId){offered.current.add(scope);setNextPrompt({scope,id:nextId});}
      },{day,id:setId});
    }
    if(slot.set){
      const key=slot.set.id;
      save(rows.map(r=>r.id===key?{...r,completed:r.completed===false}:r),key);
      return;
    }
    if(!slot.plan)return;
    const {weight,reps,unit}=guestPlanValues(exerciseId,slot.plan);
    if(weight===undefined||reps===undefined||reps<1){editGuestSlot(slot);setNotice("Enter weight and reps to complete this set.");return;}
    save([...rows,{id:slot.id,exerciseId,date,weight,reps,completed:true,unit,notes:slot.plan.note}],slot.id);
  }

  function openExercise(id: string) {
    const same=guestRowsForDay(rows,date).filter(row=>row.exerciseId===id);
    const saved=same.at(-1);
    const previous=guestExerciseHistory(rows,id).find(item=>item.date<date)?.sets.find(row=>row.completed!==false);
    const seed=saved??previous;
    const plan=guestSlots(id,date).find(slot=>!slot.set)?.plan;
    setDraftDay(null);setEditing(null);setPendingUnit(null);
    if(plan){
      const fallback=previous??saved;
      const lbs=fallback?(fallback.unit==="kg"?fallback.weight/0.45359237:fallback.weight):undefined;
      const prepared=plan.weight??plan.weightLb??lbs;
      setWeight(prepared===undefined?"":String(Number(prepared.toFixed(2))));
      setReps(plan.reps===undefined?(fallback?String(fallback.reps):""):String(plan.reps));setUnit(plan.unit??"lb");
    }else{
      setWeight(seed?String(seed.weight):"");setReps(seed?String(seed.reps):"");
      if(seed)setUnit(seed.unit);
    }
    setExerciseId(id);
    setSide(byId.get(id)?.category === "Back" || byId.get(id)?.category === "Triceps" ? "back" : "front");
    setMode("exercise");
    setPendingDelete(null);
  }

  function applyExercises(exercises: string[], done: () => void) {
    const next = addToGuestDay(training, date, exercises, localDay());
    if (!next) { setNotice("Choose today or an earlier date."); return; }
    if (next.days[date].length === (training.days[date]?.length ?? 0)) { done(); return; }
    saveLayout(next, done);
  }

  function addExercise(id: string) {
    applyExercises([id], () => { setNotice(""); openExercise(id); });
  }

  function addOrEdit() {
    if (pendingUnit) return;
    const values = guestSetValues(weight, reps);
    if (!selected || !values) {
      setNotice("Enter a nonnegative weight and a whole number of reps. Use 0 for bodyweight.");
      return;
    }
    const actualToday = localDay();
    const saveDay = editingRow?.date ?? date;
    setToday(actualToday);
    if (!editingRow && saveDay > actualToday) {
      setNotice("That date is in the future on this device. Clear the inputs to choose another date.");
      return;
    }
    const slots=guestSlots(selected.id,saveDay);
    const slot=slots.find(candidate=>!candidate.set&&(editing?candidate.id===editing:true));
    const row: GuestSet = editingRow ? { ...editingRow, ...values, unit } :
      { ...values, id: slot?.id??newId(), date: saveDay, unit, exerciseId: selected.id, completed: !editing, notes:slot?.plan?.note };
    saveRows(editingRow ? rows.map((other) => other.id === row.id ? row : other) : [...rows,row], () => {
      setChosenDay(saveDay === actualToday ? null : saveDay);
      setDraftDay(null);setEditing(null);setPendingUnit(null);
      const nextPlan=!editing?slots.find(candidate=>!candidate.set&&candidate.id!==slot?.id)?.plan:undefined;
      if(nextPlan){
        const earlier=guestExerciseHistory(rows,selected.id).find(item=>item.date<saveDay)?.sets.find(item=>item.completed!==false);
        const lbs=earlier?(earlier.unit==="kg"?earlier.weight/0.45359237:earlier.weight):undefined;
        const prepared=nextPlan.weight??nextPlan.weightLb??lbs;const preparedReps=nextPlan.reps??earlier?.reps;
        setUnit("lb");setWeight(prepared===undefined?"":String(Number(prepared.toFixed(2))));
        setReps(preparedReps===undefined?"":String(preparedReps));
      }else{setWeight(String(row.weight));setReps(String(row.reps));}
      setNotice(editing ? "Set updated." : "Set saved on this device.");
      const group=groups.find(group=>group.exerciseIds.includes(selected.id));
      if(!editing&&group&&group.exerciseIds.length>1){
        const at=group.exerciseIds.indexOf(selected.id);
        openExercise(group.exerciseIds[(at+1)%group.exerciseIds.length]);
      }
    },!editingRow&&row.completed?{day:saveDay,id:row.id}:undefined);
  }

  function createSuperset() {
    if (!activeSelection) return;
    const next = addGuestSuperset(training, date, { id: newId(), exerciseIds: activeSelection }, exerciseOrder, localDay());
    if (!next) { setNotice("Choose at least two exercises on this date that are not already grouped."); return; }
    saveLayout(next, () => {
      setGroupSelection(null);
      setGroupOnDay(null);
      setNotice("Superset saved for this workout date.");
    });
  }

  function ungroup(id: string) {
    const next = removeGuestSuperset(training, date, id);
    if (!next) return;
    saveLayout(next, () => setNotice("Superset ungrouped. All sets were kept."));
  }

  function exerciseRow(id: string) {
    const entry = byId.get(id);
    const name = entry?.name ?? importedName(id) ?? "previously logged exercise";
    const sets = dayRows.filter((row) => row.exerciseId === id);
    const cardio=entry?guestTimedMode(id):undefined;
    const intervals=cardio&&entry?[...(training.copied?.[date]?.[id]?.timed??[]),...(timedHistory[timedSetKey(date,entry.name)]??[])]:[];
    const selectedForGroup = activeSelection?.includes(id) ?? false;
    return <View key={id} testID="workout-exercise-table" style={[styles.dayExercise,{borderColor:selectedForGroup?colors.action:table.edge,backgroundColor:table.surface}]}>
      <View style={{flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:table.rule,backgroundColor:table.header,paddingHorizontal:5}}>
       <View style={{flex:1}}><FitListRow name={activeSelection?(groupedIds.has(id)?`${name} already grouped`:`${selectedForGroup?"Deselect":"Select"} ${name}`):name}
        selected={selectedForGroup} disabled={Boolean(activeSelection&&(groupedIds.has(id)||layoutDisabled))}
        onPress={()=>{
          if(activeSelection)setGroupSelection(selectedForGroup?activeSelection.filter(e=>e!==id):[...activeSelection,id]);
          else openExercise(id);
        }}/></View>
       <FitProgress done={cardio?intervals.filter(row=>row.complete).length:sets.filter(row=>row.completed!==false).length} total={cardio?intervals.length:guestSlots(id,date).length}/>
      </View>
      {!activeSelection?<>
      {cardio?visibleDaySets(intervals,dayPreview.value).map(({item:interval,index:i})=><View key={interval.id} style={{flexDirection:"row",justifyContent:"space-between",paddingHorizontal:8,paddingVertical:5,borderBottomWidth:1,borderBottomColor:table.rule}}>
        <Text style={styles.body}>{i+1}</Text><Text style={styles.body}>{interval.meters===undefined?"":timedDistance(interval.meters,"mi")+" mi"}</Text><Text style={styles.body}>{formatTimedDuration(interval.seconds)}</Text>
      </View>):visibleDaySets(guestSlots(id,date),dayPreview.value).map(({item:slot,index:i})=><View key={slot.id} style={{flexDirection:"row",justifyContent:"space-between",gap:16,paddingHorizontal:8,paddingVertical:5,borderBottomWidth:1,borderBottomColor:table.rule}}>
        <Text style={styles.body}>{i+1}</Text>
        <Text style={styles.body}>{slot.set?`${formatFitWeight(slot.set.weight)} ${slot.set.unit}`:slot.plan?.weight!==undefined?`${formatFitWeight(slot.plan.weight)} ${slot.plan.unit}`:slot.plan?.weightLb===undefined?"Use previous weight":`${formatFitWeight(slot.plan.weightLb)} lb`}</Text>
        <Text style={styles.body}>{slot.set?`${slot.set.reps} reps`:slot.plan?.reps===undefined?"Use previous reps":`${slot.plan.reps} reps`}</Text>
      </View>)}
      {!(cardio?intervals.length:guestSlots(id,date).length)?<Text style={styles.muted}>No sets logged.</Text>:null}
<FitMoreSets shown={dayPreview.value.limit} total={cardio?intervals.length:guestSlots(id,date).length}/>
</>:null}
    </View>;
  }

  function openRoutines(id?:string){setRoutineReturnTo(mode==="library"?"library":"log");setRoutineInitial(id);go("routines");}
  function enterExerciseLibrary(){
    setLibraryReturn("log");
    if(activeRoutine&&!exerciseOrder.length&&!importedSelectedDay.length){openRoutines(activeRoutine);return;}
    go("library");
  }
  async function applyRoutineDay(entry:RoutineDay){
    if(dateLocked||readStatus!=="ready"||layoutUnavailable||exerciseOrder.length||!entry.exercises.length||entry.exercises.some(e=>!byId.has(e.id)))return false;
    const target=date;
    if(Platform.OS==="web"){
      try{
        const [native,activities]=await Promise.all([guestNativeStore.load("guest"),loadGuestActivities()]);
        if(native.rows.some(row=>row.date===target)||activities.incomplete||activities.rows.some(row=>row.date===target))return false;
      }catch{return false;}
    }
    const next=addToGuestDay(training,target,entry.exercises.map(e=>e.id),localDay());
    if(!next)return false;
    next.routinePlans={...training.routinePlans,[target]:Object.fromEntries(entry.exercises.map(e=>[e.id,e.sets]))};
    return await persist(GUEST_TRAINING_KEY,next,()=>{
      setTraining(next);setMode("log");
      setNotice(`${entry.name} applied as planned. No sets were marked complete.`);
    },true);
  }

  const noticeView = notice ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text> : null;
  function startCopy(){
    go("calendar");setCopyMode(true);
  }
  async function copyPrevious(source:string,items:readonly FitCopyExercise[]){
    if(source===date||dateLocked||browseIncomplete||!timedReady||!items.length)throw Error("Choose a different workout with selected sets.");
    const entries={...training.copied?.[date]};
    const additions:string[]=[];
    for(const {key,name,category,sets} of items){
      const first=sets[0];
      const original=exerciseOrder.find(id=>exerciseKey(byId.get(id)?.name??rows.find(r=>r.exerciseId===id)?.exerciseName??id)===key);
      const catalogEntry=catalog.find(r=>exerciseKey(r.name)===key&&timedExerciseMode(r.id,r.movementPattern)===(first.kind==="strength"?undefined:first.kind));
      const id=original??catalogEntry?.id??"copy:"+key;
      if(original&&guestTimedMode(original)!==(first.kind==="strength"?undefined:first.kind))throw Error(name+": the destination uses a different exercise type.");
      if(training.routinePlans?.[date]?.[id]?.length)throw Error(name+": this exercise is already planned by a routine. Copy it on another date.");
      const existing=entries[id];
      if(first.kind==="strength"){
        entries[id]={name,category,sets:[...(existing?.sets??[]),...sets.flatMap(r=>r.kind!=="strength"?[]:[{weight:r.weight,unit:r.unit,reps:r.reps,note:r.note}])]};
      }else{
        entries[id]={name,category,mode:first.kind,timed:[...(existing?.timed??[]),...sets.flatMap(r=>r.kind==="strength"?[]:[{id:newId(),seconds:r.seconds,meters:r.meters,complete:false,note:r.note}])]};
      }
      additions.push(id);
    }
    const next=addToGuestDay(training,date,additions,localDay());
    if(!next)throw Error("The destination is not available.");
    next.copied={...training.copied,[date]:entries};
    if(!await persist(GUEST_TRAINING_KEY,next,()=>{setTraining(next);setCopyMode(false);setMode("log");setNotice("Workout copied. Sets are not marked complete.");},true))
      throw Error("Could not copy this workout. Nothing was changed.");
  }
  function saveGuestCopiedTimed(day:string,id:string,change:TimedChange){
    const entry=training.copied?.[day]?.[id];
    if(!entry||!entry.mode)return Promise.resolve(false);
    const key=timedSetKey(day,entry.name);
    const next={...training,copied:{...training.copied,[day]:{...training.copied?.[day],[id]:{
      ...entry,timed:applyTimedChange({[key]:entry.timed??[]},key,change)[key]??[]
    }}}};
    return persist(GUEST_TRAINING_KEY,next,()=>setTraining(next));
  }
  const backAction = <Action label={mode==="library"&&libraryReturn==="exercise"?"Back to Track":"Back to workout log"} disabled={dateLocked} onPress={() => go(mode==="library"?libraryReturn:"log")} />;
  const saveDisabled = readStatus !== "ready" || saving;
  const layoutDisabled = saveDisabled || layoutUnavailable;

  const copyScope=mode==="calendar"&&returnTo==="exercise"&&selected?JSON.stringify([date,selected.id,selected.name,currentTimedMode]):null;
  const copyScopeRef=useRef(copyScope);copyScopeRef.current=copyScope;

  function canCopyHistoryFrom(row:BrowseSet,ledger:readonly GuestSet[],layout:GuestTraining,timed:TimedHistory){
    if(!copyScope||!selected||!exerciseId||date>localDay()||row.date>localDay()||row.name!==selected.name||
      !plausibleHistoryCopy(row,date,currentTimedMode??"strength")||
      !guestExerciseOrder(layout,date,[...ledger]).includes(exerciseId))return false;
    if(!currentTimedMode){
      return ledger.some(set=>set.id===row.historySetId&&set.date===row.date&&set.exerciseId===exerciseId&&
        set.completed===true&&set.weight===row.weight&&set.reps===row.reps&&set.unit===row.unit&&set.notes===row.detail);
    }
    // The timed ledger is keyed by literal name. The dated layout must prove
    // that name belongs to this exact ID, not another exercise with that name.
    const exactIdOn=(day:string)=>{
      const ids=guestExerciseOrder(layout,day,[...ledger]).filter(id=>(layout.copied?.[day]?.[id]?.name??catalogById.get(id)?.name)===selected.name);
      if(ids.length!==1||ids[0]!==exerciseId)return false;
      const explicit=layout.copied?.[day]?.[exerciseId];
      const builtIn=catalogById.get(exerciseId);
      const type=explicit?.mode??(!ledger.some(set=>set.date===day&&set.exerciseId===exerciseId)&&
        !layout.routinePlans?.[day]?.[exerciseId]?.length?timedExerciseMode(builtIn?.id,builtIn?.movementPattern):undefined);
      return type===currentTimedMode;
    };
    if(!exactIdOn(date)||!exactIdOn(row.date))return false;
    const copied=layout.copied?.[row.date]?.[exerciseId];
    const matches=[...(copied?.mode===currentTimedMode?copied.timed??[]:[]),...(timed[timedSetKey(row.date,selected.name)]??[])]
      .filter(set=>set.id===row.historySetId);
    return matches.length===1&&matchesTimedCopy(matches[0],row);
  }
  function canCopyHistory(row:BrowseSet){return canCopyHistoryFrom(row,rows,training,timedHistory);}

  async function copyHistory(items:readonly BrowseSet[]){
    const failure="The exercise or source sets changed. Reopen History to try again.";
    if(!copyScope||!selected||!exerciseId||!validHistoryCopyBatch(items,canCopyHistory))throw Error(failure);
    if(currentTimedMode&&currentTimedKey){
      if(savingRef.current||!timedReady||readStatus!=="ready")throw Error("The current workout is not ready.");
      savingRef.current=true;setSaving(true);
      try{setTimedHistory(await withHistoryCopyLayoutFence("pulsepilot.guest-training-write.v2",()=>saveTimedChange(appStorage,"guest",currentTimedKey,{type:"add-many",sets:items.map(r=>({
        id:newId(),seconds:r.seconds!,meters:r.meters,complete:false,note:r.detail
      }))},async freshTimed=>{
        const [rawSets,rawDay]=await Promise.all([appStorage.getItem(GUEST_WORKOUT_KEY),appStorage.getItem(GUEST_TRAINING_KEY)]);
        const freshRows=readGuestLedger(rawSets).rows,freshLayout=readGuestTraining(rawDay);
        if(copyScopeRef.current!==copyScope||!validHistoryCopyBatch(items,r=>canCopyHistoryFrom(r,freshRows,freshLayout,freshTimed)))throw Error(failure);
      })));}
      finally{savingRef.current=false;setSaving(false);}
    }else{
      const next:GuestSet[]=[...rows,...items.map(r=>({id:newId(),exerciseId,date,weight:r.weight!,reps:r.reps!,
        unit:r.unit!,completed:false,notes:r.detail}))];
      readGuestLedger(JSON.stringify(next));
      if(!await persist(GUEST_WORKOUT_KEY,next,()=>setRows(next),false,async()=>{
        const rawDay=await appStorage.getItem(GUEST_TRAINING_KEY);
        return copyScopeRef.current===copyScope&&rawDay===rawLayout.current&&validHistoryCopyBatch(items,canCopyHistory);
      }))throw Error(failure);
    }
  }

  async function editHistory(row:BrowseSet,value:HistoryMeasurements){
    if(!civilDate(row.date)||row.date>localDay()||savingRef.current||readStatus!=="ready")throw Error("The selected workout is not ready.");
    if(row.nativeStrengthId!==undefined){
      if(row.weight===undefined||row.reps===undefined||value.weight===undefined||value.reps===undefined)throw Error("This backup set has missing measurements.");
      const next=await guestNativeStore.saveStrengthEdit("guest",{date:row.date,exercise:row.name,sourceSetId:row.nativeStrengthId,
        expected:{storedKg:row.weight,reps:row.reps,complete:row.completed!==false},patch:{storedKg:value.weight,reps:value.reps}});
      setExtraRows(current=>[...nativeBrowseRows(next.rows),...current.filter(row=>row.source!=="Imported backup")]);
      return;
    }
    if(!row.historySetId)throw Error("This source does not allow editing.");
    if(row.historySetKind==="timed"){
      if(!timedReady||row.seconds===undefined||value.seconds===undefined)throw Error("This set has missing measurements.");
      const copied=Object.entries(training.copied?.[row.date]??{}).find(([,r])=>r.timed?.some(t=>t.id===row.historySetId));
      if(copied){if(!await saveGuestCopiedTimed(row.date,copied[0],{type:"edit",id:row.historySetId,seconds:value.seconds,meters:value.meters,expected:{seconds:row.seconds,meters:row.meters}}))throw Error("Could not save the set.");return;}
      savingRef.current=true;setSaving(true);
      try{setTimedHistory(await saveTimedChange(appStorage,"guest",timedSetKey(row.date,row.name),{type:"edit",id:row.historySetId,
        seconds:value.seconds,meters:value.meters,expected:{seconds:row.seconds,meters:row.meters}}));}
      finally{savingRef.current=false;setSaving(false);}
      return;
    }
    const old=rows.find(r=>r.id===row.historySetId&&r.date===row.date&&exerciseKey(byId.get(r.exerciseId)?.name??r.exerciseName??r.exerciseId)===exerciseKey(row.name)&&r.weight===row.weight&&r.reps===row.reps&&r.unit===row.unit);
    if(!old||value.weight===undefined||value.reps===undefined)throw Error("This set changed. Reopen its history before editing.");
    const next=rows.map(r=>r.id===old.id&&r.date===old.date?{...r,weight:value.weight!,reps:value.reps!}:r);
    if(!await persist(GUEST_WORKOUT_KEY,next,()=>setRows(next)))throw Error("Couldn’t update this set. Reopen its history before retrying.");
  }

  async function reorderDrawer(scope:string,expected:readonly string[],next:readonly string[]){
    if(!drawerOrderLockAvailable()||dateLocked||savingRef.current||scope!==reorderScopeRef.current)return false;
    const order=permuteWorkoutRows(training.days[date]??[],id=>id,expected,next);
    if(!order||!sameWorkoutOrder(exerciseOrder,expected))return false;
    const layout={...training,days:{...training.days,[date]:order}};
    const target=date;
    return persist(GUEST_TRAINING_KEY,layout,()=>setTraining(layout),true,async()=>{
      if(!drawerOrderLockAvailable()||scope!==reorderScopeRef.current)return false;
      const [native,activities]=await Promise.all([guestNativeStore.load("guest"),loadGuestActivities()]);
      if(native.rows.some(row=>row.date===target)||activities.incomplete||activities.rows.some(row=>row.date===target))return false;
      return drawerOrderLockAvailable()&&scope===reorderScopeRef.current;
    });
  }

  function exerciseHeader(){
    if(!exerciseId)return null;
    return <FitExerciseHeader title={selected?.name??importedName(exerciseId)??"Previously logged exercise"}>
            <WorkoutExerciseNavigation current={exerciseId} disabled={dateLocked} edgeOpener={mode==="exercise"?workoutDrawerEdge.opener:undefined}
              reorder={reorderScope?{scope:reorderScope,commit:reorderDrawer}:undefined}
              items={exerciseOrder.map(id=>({id,name:byId.get(id)?.name??importedName(id)??"Previously logged exercise",sets:dayRows.filter(row=>row.exerciseId===id).length+(byId.has(id)?(timedHistory[timedSetKey(date,byId.get(id)!.name)]?.length??0):0)}))}
              onPick={id=>{if(id!==exerciseId)openExercise(id);}}
              onAdd={()=>{setLibraryReturn("exercise");go("library");}} onHome={()=>go("log")}
              onGroup={exerciseOrder.filter(id=>!groupedIds.has(id)).length>=2?()=>{go("log");setGroupOnDay(date);setGroupSelection(groupedIds.has(exerciseId)?[]:[exerciseId]);}:undefined}/>
          <FitRestTimer owner={{kind:"guest"}} exerciseNoteKey={trackExerciseNoteKey("guest",selected?.id)}/>
        {mode==="exercise"?<FitTrackNotes scope="guest" exerciseId={selected?.id} exerciseName={selected?.name??""} weightIncrement={weightIncrement} disabled={dateLocked}/>:null}
          <FitCommand small command={{label:"Exercise stats",icon:"information-circle-outline",disabled:dateLocked,action:()=>{
            setCopyMode(false);setReviewDate(undefined);setReturnTo("exercise");
            setReviewExercise({key:exerciseKey(selected?.name??importedName(exerciseId)??exerciseId),tab:"Stats"});setMode("calendar");
          }}}/>
          <FitCommand small command={{label:"Records",icon:"trophy-outline",disabled:dateLocked,action:()=>{
            setCopyMode(false);setReviewDate(undefined);setReturnTo("exercise");
            setReviewExercise({key:exerciseKey(selected?.name??importedName(exerciseId)??exerciseId),tab:"Records"});setMode("calendar");
          }}}/>
        </FitExerciseHeader>;
  }

  return (
    <GuestFrame tab="training" compactHeader title="Training" subtitle="Workout log and calendar" locked={dateLocked} entryDate={date}>

      {readStatus === "loading" ? <Text style={styles.body}>Loading guest sets…</Text> : null}
      {readStatus === "error" ? <Text style={styles.alert} accessibilityRole="alert">Guest workout storage could not be read. No records were changed.</Text> : null}
      {layoutUnavailable ? <Text style={styles.alert} accessibilityRole="alert">Exercise order and routines could not be loaded. Existing set history is still shown if available; routine and exercise-list changes are off.</Text> : null}

      {mode === "log" ? <FitSwipeDay
        previous={()=>{if(!activeSelection)navigatePrevious();}} next={()=>{if(!activeSelection)navigateNext();}} enabled={!skipEmpty||skipStatus==="ready"}>
        <FitDayBar label={date===today?"Today":labelGuestDay(date)} onToday={()=>chooseDay(localDay())}
          workout={{scope:"guest",date,shareRows:browseRows}}
          previous={{label:"Previous day",icon:"chevron-back",action:navigatePrevious,disabled:dateLocked||Boolean(skipEmpty&&(!priorSkip||activeSelection))}}
          next={{label:"Next day",icon:"chevron-forward",action:navigateNext,disabled:dateLocked||date>=today||Boolean(skipEmpty&&(!nextSkip||activeSelection))}}
          calendar={{label:"Calendar",icon:"calendar-outline",action:()=>go("calendar"),disabled:dateLocked}}
          add={{label:"Add Exercise",icon:"add",action:enterExerciseLibrary,disabled:layoutDisabled}}
          menu={[
            {label:"Set preview",icon:"list-outline",action:()=>setShowPreviewSettings(true),disabled:!dayPreview.ready||dateLocked},
            {label:"Copy workout from another date",icon:"copy-outline" as const,action:startCopy,disabled:saveDisabled||dateLocked},
            {label:"Routines",icon:"list-outline",action:()=>openRoutines()},
            {label:"Imported workout history",action:()=>setShowImportedHistory(!showImportedHistory),disabled:dateLocked},
            {label:"Settings",icon:"settings-outline",action:()=>router.push("/guest-settings"),disabled:dateLocked},
            {label:"Body Tracker",icon:"body-outline",action:()=>go("body"),disabled:dateLocked},
            {label:"Analysis",icon:"analytics-outline",action:()=>go("analysis"),disabled:dateLocked}
          ]}/>
        {skipNotice?<Text accessibilityLiveRegion="polite" style={styles.muted}>{skipNotice}</Text>:null}
        {showPreviewSettings?<FitDayPreviewSettings preview={dayPreview.value} onSave={dayPreview.save} onClose={()=>setShowPreviewSettings(false)}/>:null}
        {readStatus==="ready"&&!exerciseOrder.length&&!importedSelectedDay.length?<FitEmpty
          start={{label:"Start New Workout",icon:"add",action:enterExerciseLibrary,disabled:layoutDisabled}}
          copy={{label:"Copy Previous Workout",icon:"copy-outline",action:startCopy,disabled:saveDisabled}}/>:null}
        {exerciseOrder.length?<>
          {exerciseOrder.filter((id) => !groupedIds.has(id)).length >= 2 && !activeSelection ?
            <Action label="Group exercises into a superset" disabled={layoutDisabled} onPress={() => {
              setNotice(""); setGroupOnDay(date); setGroupSelection([]);
            }} /> : null}
          {activeSelection ? <>
            <Text style={styles.body}>Select at least two exercises in the order you want them grouped.</Text>
            <View style={styles.row}>
              <Action label="Create superset" primary disabled={layoutDisabled || activeSelection.length < 2} onPress={createSuperset} />
              <Action label="Cancel grouping" disabled={saving} onPress={() => { setGroupSelection(null); setGroupOnDay(null); setNotice(""); }} />
            </View>
          </> : null}
          {groups.map((group, index) => <Fragment key={group.id}>
            <View style={styles.split}>
            <Text accessibilityRole="header" style={styles.heading}>{`Superset ${index + 1}`}</Text>
            <Action label={`Ungroup superset ${index + 1}`} disabled={layoutDisabled || Boolean(activeSelection)} onPress={() => ungroup(group.id)} />
            </View>
            {group.exerciseIds.map(exerciseRow)}
          </Fragment>)}
          {exerciseOrder.filter((id) => !groupedIds.has(id)).map(exerciseRow)}
        </>:null}
        {noticeView}
        {importedSelectedDay.length?<>
          {Array.from(new Set(importedSelectedDay.map(item=>item.name))).map(name=>{
            const items=importedSelectedDay.filter(item=>item.name===name);
            return <View key={name} testID="workout-exercise-table" style={[styles.dayExercise,{borderColor:table.edge,backgroundColor:table.surface}]}>
              <View style={{flexDirection:"row",alignItems:"center"}}>
                <View style={styles.flex}><Action label={name} accessibilityLabel={`Review imported ${name}`} onPress={()=>{
                  setReviewExercise({key:exerciseKey(name),tab:"Track"});setReviewDate(undefined);setReturnTo("log");setMode("calendar");
                }}/></View>
                <FitProgress done={items.filter(item=>!item.summaryOnly&&item.completed!==false).length} total={items.filter(item=>!item.summaryOnly).length}/>
              </View>
              {visibleDaySets(items,dayPreview.value).map(({item,index:i})=><Text key={i} style={styles.body}>{[
                item.weight===undefined?null:`${item.weight} ${item.unit??""}`,
                item.reps===undefined?null:`${item.reps} reps`,
                item.seconds===undefined?null:`${Math.round(item.seconds/60)} min`,
                item.meters===undefined?null:`${item.meters/1000} km`,
                item.detail,item.completed===false?"Not complete":null
              ].filter(Boolean).join(" · ")||"Workout entry"}</Text>)}
              <FitMoreSets shown={dayPreview.value.limit} total={items.length}/>
            </View>;
          })}
        </>:null}
        {Platform.OS==="web"&&showImportedHistory ? <Card><NativeFitNotes accountId="guest" mode="history" store={guestNativeStore}/><GuestTcx mode="history"/><GuestFit mode="history"/><GuestApple mode="history"/></Card> : null}
      </FitSwipeDay> : null}

      {mode === "library" ? <Card>
        <FitPickerHeader title={category??"All Exercises"} back={{
          label:category?"All categories":libraryReturn==="exercise"?"Back to Track":"Back to workout log",
          icon:"chevron-back",disabled:dateLocked,action:()=>{if(category){setCategory(null);setQuery("");}else go(libraryReturn);}
        }} onRoutine={()=>openRoutines()} routineItems={[
          {label:"All Exercises",action:()=>{setActiveRoutine(undefined);setQuery("");setCategory(null);}},
          {label:"Create New Routine",icon:"add",action:()=>openRoutines("new")},
          ...routineChoices.map(item=>({label:`Routine: ${item.name}`,action:()=>openRoutines(item.id)}))
        ]}/>
        <FitExerciseSearch label="Search exercises" value={query} onChange={setQuery}/>
        {favorites.error?<Text accessibilityLiveRegion="polite" style={styles.body}>{favorites.error}</Text>:null}
        {!search&&!category&&favorites.ids.size>0?<FitListRow name={FAVORITES_CATEGORY} icon="star" onPress={()=>setCategory(FAVORITES_CATEGORY)}/>:null}
        {!search&&!category?exerciseCategoryOrder.map(item=><FitListRow key={item} name={item} onPress={()=>setCategory(item)}/>):null}
        {(search||category)&&!results.length?<Text style={styles.body}>{category===FAVORITES_CATEGORY&&!search?"No favorite exercises.":"No exercises match this search."}</Text>:null}
        {search||category?results.slice(0,limit).map(entry=><FitFavoriteExerciseRow key={entry.id} exercise={entry} favorites={favorites} disabled={layoutDisabled} onPress={()=>addExercise(entry.id)}/>):null}
        {(search||category)&&results.length>limit?<FitListRow name="Show more exercises" onPress={()=>setLimit(count=>count+60)}/>:null}
        {noticeView}
      </Card> : null}

      {mode === "calendar" ? <WorkoutBrowser goalScope="guest" rows={browseRows} initialDate={date} initialReviewDate={reviewDate} initialExercise={reviewExercise}
        incomplete={readStatus!=="ready"||browseIncomplete}
        manualTimedDistance={returnTo==="exercise"&&currentTimedMode==="distance-time"&&selected?{name:selected.name,unit:MANUAL_TIMED_DISTANCE_UNIT}:undefined}
        manualHistoryIdentity={returnTo==="exercise"&&selected&&!currentTimedMode?{id:selected.id,name:selected.name,
          matches:row=>row.exerciseIdentity===selected.id&&row.name===selected.name}:undefined}
        exerciseShell={returnTo==="exercise"&&reviewExercise?exerciseHeader():undefined}
        onTrack={returnTo==="exercise"?()=>go("exercise"):undefined}
        onNativeStrengthEdit={async change=>{
          if(change.date!==date)throw Error("Return to this workout day to edit the set.");
          const next=await guestNativeStore.saveStrengthEdit("guest",change);
          setExtraRows(current=>[...nativeBrowseRows(next.rows),...current.filter(row=>row.source!=="Imported backup")]);
        }}
        onHistoryEdit={editHistory} onHistoryCopy={copyHistory} canHistoryCopy={canCopyHistory}
        onClose={()=>{setCopyMode(false);setMode(returnTo);}} onEditDay={chooseDay}
        onCopySource={copyMode?copyPrevious:undefined}/> : null}

      {mode === "analysis" ? <Card><FitWorkoutAnalysis key={date} rows={browseRows} date={date} scope="guest" back={()=>go("log")} openDay={chooseDay} incomplete={readStatus!=="ready"||browseIncomplete}/></Card> : null}
      {mode === "body" ? <Card><FitBodyTracker scope="guest" day={date} onBack={()=>go("log")}/></Card> : null}

      {mode === "routines" ? <Card>
        <TrainingRoutineEditor scope="guest" dateLabel={labelGuestDay(date)} choices={catalog} initial={routineInitial}
          onSelect={setActiveRoutine} onBack={()=>{setRoutineInitial(undefined);go(routineReturnTo);}}
          onAllExercises={()=>{setActiveRoutine(undefined);setRoutineInitial(undefined);go("library");}}
          onApply={applyRoutineDay} legacy={training.routines.length?<View>
            <Text accessibilityRole="header" style={styles.heading}>Existing routines</Text>
            {training.routines.map(r=><FitListRow key={r.id} name={`Apply ${r.name} to this date`} disabled={layoutDisabled}
              onPress={()=>applyExercises(r.exercises,()=>go("log"))}/>)}
          </View>:null}/>
      </Card>:null}

      {mode === "exercise" && exerciseId ? <View style={styles.trackContent} {...workoutDrawerEdge.handlers}>
        {exerciseHeader()}
        {nextPrompt?.scope===promptScope&&byId.has(nextPrompt.id)?<FitNextExercise name={byId.get(nextPrompt.id)!.name}
          stay={()=>setNextPrompt(null)} open={()=>{setNextPrompt(null);openExercise(nextPrompt.id);}}/>:null}
        <FitTrackTabs tab="Track" disabled={dateLocked} onPick={tab=>{
          if(tab==="Track")return;
          setCopyMode(false);setReviewDate(undefined);setReturnTo("exercise");
          setReviewExercise({key:exerciseKey(selected?.name??importedName(exerciseId)??exerciseId),tab});setMode("calendar");
        }}/>
          {!currentTimedMode&&selected?<FitOneRepEstimate key={"1rm:"+date+exerciseId}/>:null}
          {maxStrength?<FitSetCalculator key={"setcalc:"+date+exerciseId} records={selectableMaxes}/>:null}
          {!currentTimedMode&&supportsPlateLoad(selected?.id)?<FitPlateLoad key={date+exerciseId}/>:null}
          {currentTimedMode&&currentTimedKey&&selected?timedReady?<FitTimedTrack key={currentTimedKey} current={[...(training.copied?.[date]?.[selected.id]?.timed??[]),...(timedHistory[currentTimedKey]??[])]}
            previous={previousTimedSet(timedHistory,date,selected.name,currentTimedMode)} mode={currentTimedMode} unit={MANUAL_TIMED_DISTANCE_UNIT}
            save={async change=>{
              if(savingRef.current||readStatus!=="ready"||date>localDay())return false;
              if("id" in change&&training.copied?.[date]?.[selected.id]?.timed?.some(r=>r.id===change.id))return await saveGuestCopiedTimed(date,selected.id,change);
              savingRef.current=true;setSaving(true);
              try{setTimedHistory(await saveTimedChange(appStorage,"guest",currentTimedKey,change));return true;}
              finally{savingRef.current=false;setSaving(false);}
            }}/>:<Text style={styles.body}>Timed workout history is unavailable.</Text>:selected ? <>
            {pendingUnit ? <View style={styles.unitNotice}>
              <Text style={styles.muted}>Switching to {pendingUnit} will clear the typed weight so it is not relabeled. Logged sets will not change.</Text>
              <View style={styles.row}>
                <Action label={`Clear weight and switch to ${pendingUnit}`} disabled={saving} onPress={confirmDraftUnit} />
                <Action label="Keep current unit" disabled={saving} onPress={() => setPendingUnit(null)} />
              </View>
            </View> : null}
            <StepField unitActions={<View style={styles.unitActions}>
                 <Action compact label="lb" disabled={saving} onPress={() => selectDraftUnit("lb")} selected={unit === "lb"} />
                 <Action compact label="kg" disabled={saving} onPress={() => selectDraftUnit("kg")} selected={unit === "kg"} />
               </View>} field="weight" label={`Weight (${unit})`} value={weight} unit={unit} weightStep={weightIncrement?.value}
              onChange={(value) => changeField("weight", value)} disabled={saving || Boolean(pendingUnit)} />
            <StepField field="reps" label="Reps" value={reps}
              onChange={(value) => changeField("reps", value)} disabled={saving || Boolean(pendingUnit)} />
            <View style={styles.row}>
              <Action label={editing ? "Update set" : "Save set"} disabled={saveDisabled || Boolean(pendingUnit)} onPress={addOrEdit} primary />
              {editingRow?<Action label={pendingDelete===editingRow.id?"Confirm delete set":"Delete set"} disabled={saveDisabled} onPress={()=>{
                const id=editingRow.id;
                if(pendingDelete!==id){setPendingDelete(id);return;}
                saveRows(rows.filter(row=>row.id!==id),()=>{clearDraft();setNotice("Set removed.");});
              }}/>:<Action label={editing ? "Clear edit fields" : "Clear draft"} disabled={saving || (!weight && !reps && !pendingUnit)} onPress={() => {
                if (editing) { setWeight(""); setReps(""); setPendingUnit(null); }
                else clearDraft();
                setNotice("");
              }} />}
              {editing ? <Action label="Cancel edit" disabled={saving} onPress={() => { clearDraft(); setNotice(""); }} /> : null}
            </View>
          </> : null}
          {!currentTimedMode&&guestSlots(exerciseId,date).length>0?<View testID="track-set-table" style={[styles.trackSetTable,{borderColor:table.edge,backgroundColor:table.surface}]}>{guestSlots(exerciseId,date).map((slot,index)=>{
            const row=slot.set;const plan=slot.plan?guestPlanValues(exerciseId,slot.plan):undefined;
            const active=editing===(row?.id??slot.id);
            return <View key={slot.id} style={[styles.trackSetRow,active&&{backgroundColor:table.header}]}>
            <View style={styles.trackSetLine}>
              {row?<FitSetNote value={row.notes} disabled={dateLocked||saveDisabled} onSave={async note=>{
                const next=rows.map(r=>r.id===row.id?{...r,notes:note||undefined}:r);
                return (await persist(GUEST_WORKOUT_KEY,next,()=>setRows(next)))===true;
              }}/>:null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit set ${index+1}`} disabled={saveDisabled||!selected||(dateLocked&&!active)}
                aria-pressed={active} accessibilityState={{selected:active}} style={styles.flex} onPress={()=>editGuestSlot(slot,true)}>
                {row?<SetLine row={row} number={index+1} compact/>:<Text style={styles.body}>{index+1} · {plan?.weight===undefined?"Set weight":`${Number(plan.weight.toFixed(2))} ${plan.unit}`} · {plan?.reps===undefined?"Set reps":`${plan.reps} reps`}</Text>}
              </Pressable>
              <FitCompletion number={index+1} complete={!!row&&row.completed!==false} disabled={dateLocked||saveDisabled} onPress={()=>completeGuestSlot(slot)}/>
            </View>
          </View>;})}</View>:null}

        {noticeView}
      </View> : null}

    </GuestFrame>
  );
}

function SetLine({ row, number, compact }: { row: GuestSet; number: number; compact?:boolean }) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const complete = row.completed !== false;
  return <View style={styles.setLine}>
    <Text style={styles.setNumber}>{number}</Text>
    <View style={styles.setReading}>
      <Text style={styles.setValue}>{setText(row)}</Text>
      {!compact&&row.notes ? <Text style={styles.muted}>{row.notes}</Text> : null}
      {!compact?<View style={styles.setStatus}>
        <Ionicons aria-hidden name={complete ? "checkmark-circle" : "ellipse-outline"}
          color={complete ? colors.success : colors.muted} size={16} />
        <Text style={styles.setStatusText}>{complete ? "Complete" : "Not complete"}</Text>
      </View>:null}
    </View>
  </View>;
}

function StepField({ field, label, value, unit, onChange, disabled, unitActions, weightStep }: {
  field: "weight" | "reps"; label: string; value: string; unit?: GuestSet["unit"];
  onChange: (value: string) => void; disabled: boolean; unitActions?:ReactNode; weightStep?:string|null;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const step=(delta:-1|1)=>field==="weight"&&weightStep?stepWeightDraft(value,weightStep,delta):stepGuestDraft(value,field,delta);
  const lower = step(-1);
  const higher = step(1);
  const unitLabel = unit ? `weight by ${weightStep??"1"} ${unit}` : "reps by 1";
  return <View style={styles.stepField}>
    <View style={styles.fieldCaption}><Text style={styles.fieldLabel}>{label}</Text>{unitActions}</View>
    <View style={styles.stepControls}>
      <Action label={`Decrease ${unitLabel}`} icon="remove" iconOnly
        disabled={disabled || lower === null} onPress={() => { if (lower !== null) onChange(lower); }} />
      <TextInput accessibilityLabel={field === "weight" ? "Weight" : "Reps"} value={value} onChangeText={onChange}
        keyboardType={field === "weight" ? "decimal-pad" : "number-pad"} maxLength={18}
        editable={!disabled} style={[styles.input, styles.trackInput]} />
      <Action label={`Increase ${unitLabel}`} icon="add" iconOnly
        disabled={disabled || higher === null} onPress={() => { if (higher !== null) onChange(higher); }} />
    </View>
  </View>;
}

function Anatomy({ entry, side, compact = false }: { entry: typeof catalog[number]; side: "front" | "back"; compact?: boolean }) {
  const width = compact ? 50 : 80;
  // Contain the original image aspect ratio inside the specified slots.
  const imageWidth = width === 50 ? (side === "front" ? 100 * 247 / 597 : 100 * 233 / 597) : (side === "front" ? 160 * 247 / 597 : 160 * 233 / 597);
  return <View style={{ width, height: compact ? 100 : 160, alignItems: "center", justifyContent: "center" }}>
    <MuscleMap primaryMuscles={entry.primaryMuscles} secondaryMuscles={entry.secondaryMuscles} view={side} width={imageWidth} />
  </View>;
}

function Action({ label, accessibilityLabel, onPress, icon, disabled = false, primary = false, selected, tight = false, compact = false, iconOnly = false }: {
  label: string; accessibilityLabel?: string; icon?: React.ComponentProps<typeof Ionicons>["name"]; onPress: () => void; disabled?: boolean; primary?: boolean; selected?: boolean; tight?: boolean; compact?: boolean; iconOnly?: boolean;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled, selected }}
      disabled={disabled} onPress={onPress} style={[styles.button, iconOnly && styles.stepButton, compact && styles.compact, tight && styles.tight, (primary || selected) && styles.accent, disabled && styles.disabled]}>
      {icon ? <Ionicons name={icon} size={16} color={primary || selected ? "#fff" : colors.accentDark} /> : null}
      {!iconOnly ? <Text style={[styles.buttonText, (primary || selected) && styles.inverse]}>{label}</Text> : null}
    </Pressable>
  );
}

const makeStyles = (colors: GuestColors) => StyleSheet.create({
  dayLabel: { color: colors.text, fontSize: 16 },
  heading: { fontSize: 18, fontWeight: "800", color: colors.text },
  body: { color: colors.text },
  alert: { color: colors.danger },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  split: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  input: { minHeight: 44, minWidth: 80, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, color: colors.text },
  button: { minHeight: 44, borderRadius: radius.sm, justifyContent: "center", flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceMuted, paddingVertical: 8, paddingHorizontal: 12 },
  tight: { paddingHorizontal: 0, alignItems: "center" },
  compact: { paddingHorizontal: 7 },
  dayExercise: {borderWidth:1.5,borderRadius:5,overflow:"hidden"},
  trackContent: {gap:8},
  trackSetTable: {borderRadius:5,borderWidth:1.5,overflow:"hidden"},
  trackSetRow: {borderTopWidth:1,borderTopColor:colors.border,paddingHorizontal:4},
  trackSetLine: {flexDirection:"row",alignItems:"center",gap:4},
  fieldCaption: {flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  unitActions: {flexDirection:"row",gap:4},
  unitNotice: { padding: 10, borderRadius: radius.sm, backgroundColor: colors.accentSoft, gap: 7 },
  stepField: { gap: 0 },
  fieldLabel: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  stepControls: { flexDirection: "row", alignItems: "center", gap: 7 },
  stepButton: { minWidth: 44, paddingHorizontal: 8 },
  trackInput: { flex: 1, fontWeight: "800", fontSize: 17, textAlign: "center" },
  setLine: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 30 },
  setNumber: { color: colors.accentDark, backgroundColor: colors.accentSoft, borderRadius: 7, minWidth: 25, textAlign: "center", paddingVertical: 3, fontWeight: "900", fontSize: 12 },
  setReading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, flex: 1 },
  setValue: { color: colors.text, fontWeight: "800" },
  setStatus: { flexDirection: "row", alignItems: "center", gap: 4 },
  setStatusText: { color: colors.muted, fontSize: 12 },
  accent: { backgroundColor: colors.action },
  inverse: { color: "white" },
  buttonText: { color: colors.text, fontWeight: "800", flexShrink: 1 },
  disabled: { opacity: 0.45 },
  muted: { color: colors.muted },
  flex: { flex: 1 },
  setRow: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  superset: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, gap: 8 },
  calendar: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.285%", padding: 1 },
  weekday: { width: "14.285%", textAlign: "center", color: colors.muted, paddingVertical: 8 },
  graphOption: { minWidth: 44 },
  graphTrack: { height: 10, backgroundColor: colors.surfaceMuted, borderRadius: 8 },
  graphBar: { height: 10, backgroundColor: colors.action, borderRadius: 8 }
});
