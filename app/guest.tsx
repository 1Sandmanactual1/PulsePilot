import {TrainingRoutineEditor} from "@/components/TrainingRoutineEditor";
import {readRoutineBook,routineStorageKey,type RoutineDay} from "@/lib/training-routines";
import {FitDayBar,FitEmpty,FitListRow,FitTrackTabs,FitRestTimer,FitCommand,FitSetNote,FitPickerHeader} from "@/components/FitTrainingShell";
import {WorkoutExerciseNavigation} from "@/components/WorkoutExerciseNavigation";
import {WorkoutBrowser} from "@/components/WorkoutBrowser";
import {exerciseKey,nativeBrowseRows,type BrowseSet} from "@/lib/workout-browse";
import {loadGuestActivities} from "@/lib/account-activity-history";
import {GuestApple} from "@/components/GuestApple";
import {GuestFit} from "@/components/GuestFit";
import {takeGuestCsv} from "@/lib/guest-csv-selection";
import {GuestStrengthCsvMap} from "@/components/GuestStrengthCsvMap";
import {GuestTcx} from "@/components/GuestTcx";
import {parseFitNotes,type Batch} from "@/lib/fitnotes-guest-core.mjs";
import {planFitNotes} from "@/lib/fitnotes-guest";
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, TextInput, View, type DimensionValue } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams,useRouter } from "expo-router";
import { NativeFitNotes } from "@/components/NativeFitNotes";
import { guestNativeStore, type NativeRow } from "@/lib/fitnotes-native-browser";

import { GuestFrame, GuestCard as Card, GuestText as Text } from "@/components/GuestFrame";
import { MuscleMap } from "@/components/MuscleMap";
import { exerciseCategoryOrder, exerciseLibrary } from "@/data/exercise-library";
import {
  addGuestSuperset, addToGuestDay, emptyGuestTraining, guestExerciseHistory, guestExerciseOrder,
  guestGraphPoints, guestGraphUnits, GUEST_TRAINING_KEY, readGuestTraining, removeGuestSuperset,
  type GuestGraphMetric, type GuestTraining
} from "@/lib/guest-training";
import { GUEST_WORKOUT_KEY, guestRowsForDay, guestSetValues, labelGuestDay, localDay, readGuestLedger, stepGuestDay, stepGuestDraft, type GuestSet } from "@/lib/guest-workout";
import { guestDayParameter } from "@/lib/guest-overview";
import { appStorage } from "@/lib/storage";
import { radius, type GuestColors } from "@/theme/guest-theme";
import { GuestAppearance, useGuestAppearance } from "@/components/GuestAppearance";

const catalog = exerciseLibrary.filter((exercise) => exercise.category !== "Cardio");
const byId = new Map(catalog.map((item) => [item.id, item]));
const featured = ["barbell-bench-press", "cable-row", "rope-pushdown"].map((id) => byId.get(id)).filter((item) => item !== undefined);
type Mode = "log" | "library" | "calendar" | "routines" | "exercise";
type ExerciseTab = "Track" | "History" | "Graph";
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const setText = (row: GuestSet) => `${row.weight} ${row.unit} × ${row.reps} reps`;
const graphMetricOptions = [
  { id: "weight", label: "Max Weight" },
  { id: "reps", label: "Max Reps" },
  { id: "set-volume", label: "Max Set Volume" }
] as const;
const graphNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });


export default function GuestScreenRoute() {
  return <GuestAppearance><GuestScreen /></GuestAppearance>;
}

function GuestScreen() {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const router=useRouter();
  const { start, day, ticket } = useLocalSearchParams<{ start?: string; day?: string; ticket?: string }>();
  const [mode, setMode] = useState<Mode>(() => start === "exercise" ? "library" : "log");
  const [exerciseTab, setExerciseTab] = useState<ExerciseTab>("Track");
  const [graphMetric, setGraphMetric] = useState<GuestGraphMetric>("weight");
  const [graphUnit, setGraphUnit] = useState<GuestSet["unit"] | null>(null);
  const [query, setQuery] = useState("");
  const [limit,setLimit]=useState(40);
  const [category, setCategory] = useState<string | null>(null);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [unit, setUnit] = useState<GuestSet["unit"]>("lb");
  const [pendingUnit, setPendingUnit] = useState<GuestSet["unit"] | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  const [today, setToday] = useState(() => localDay());
  const [chosenDay, setChosenDay] = useState<string | null>(() => guestDayParameter(day));
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const [reviewDate,setReviewDate]=useState<string>();
  const [reviewExercise,setReviewExercise]=useState<{key:string;tab:"Records"|"Stats"|"Goals"}>();
  const [libraryReturn,setLibraryReturn]=useState<"log"|"exercise">("log");
  const [copyMode,setCopyMode]=useState(false);
  const [copySource,setCopySource]=useState<string>();
  const [overflowImport,setOverflowImport]=useState(()=>start==="import"||start==="map");
  const [returnTo,setReturnTo]=useState<Mode>("log");
  const [extraRows,setExtraRows]=useState<BrowseSet[]>([]);
  const [browseIncomplete,setBrowseIncomplete]=useState(false);
  const [selectedCsv,setSelectedCsv]=useState<File|undefined>();
  const [mapOpen,setMapOpen]=useState(()=>start==="map");
  const [importOpen, setImportOpen]=useState(()=>start==="import"||start==="map");
  const [importBatch,setImportBatch]=useState<Batch|null>(null);
  const [importReview,setImportReview]=useState(false);
  const [skipRows,setSkipRows]=useState<number[]>([]);
  const [importPage,setImportPage]=useState(0);
  const [importBusy,setImportBusy]=useState(false);
  const pickVersion=useRef(0);
  const rawLedger=useRef<string|null>(null);
  const rawLayout=useRef<string|null>(null);
  const [rows, setRows] = useState<GuestSet[]>([]);
  const [training, setTraining] = useState<GuestTraining>(emptyGuestTraining);
  const [routineInitial,setRoutineInitial]=useState<string>();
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
  const [readStatus, setReadStatus] = useState<"loading" | "ready" | "error">("loading");
  const [layoutUnavailable, setLayoutUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      appStorage.getItem(GUEST_WORKOUT_KEY).then(raw=>({raw,ledger:readGuestLedger(raw)})),
      appStorage.getItem(GUEST_TRAINING_KEY).then(raw=>({raw,layout:readGuestTraining(raw)}))
    ]).then(([setData, layoutData]) => {
      if (!active) return;
      if (setData.status === "fulfilled") { rawLedger.current=setData.value.raw; setRows(setData.value.ledger.rows); setReadStatus("ready"); }
      else setReadStatus("error");
      if (layoutData.status === "fulfilled") { rawLayout.current=layoutData.value.raw;setTraining(layoutData.value.layout); }
      else setLayoutUnavailable(true);
    });
    return () => { active = false; };
  }, []);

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
  const dayRows = guestRowsForDay(rows, date);
  const exerciseOrder = guestExerciseOrder(training, date, rows);
  const activeSelection = groupOnDay === date ? groupSelection : null;
  const groups = training.supersets?.[date] ?? [];
  const groupedIds = new Set(groups.flatMap((group) => group.exerciseIds));
  const selected = exerciseId ? byId.get(exerciseId) : undefined;
  const history = useMemo(() => exerciseId ? guestExerciseHistory(rows, exerciseId) : [], [rows, exerciseId]);
  useEffect(()=>{
    if((mode!=="calendar"&&mode!=="log")||Platform.OS!=="web")return;
    let current=true;
    void Promise.allSettled([guestNativeStore.load("guest"),loadGuestActivities()]).then(([native,activities])=>{
      if(!current)return;
      const source:readonly NativeRow[]=native.status==="fulfilled"?native.value.rows:[];
      const activityRows:BrowseSet[]=activities.status==="fulfilled"?activities.value.rows.map(row=>({
        date:row.date,name:row.sport.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," "),category:"Cardio",
        seconds:row.seconds,meters:row.meters??undefined,source:row.source,detail:row.timeBasis
      })):[];
      setExtraRows([...nativeBrowseRows(source),...activityRows]);
      setBrowseIncomplete(native.status==="rejected"||activities.status==="rejected"||activities.value.incomplete);
    });
    return ()=>{current=false;};
  },[mode]);
  const importedSelectedDay=useMemo(()=>extraRows.filter(r=>r.date===date),[extraRows,date]);
  const browseRows=useMemo<BrowseSet[]>(()=>[...rows.map(row=>{
    const known=byId.get(row.exerciseId);
    return {date:row.date,name:known?.name??row.exerciseName??row.exerciseId,category:known?.category,
      weight:row.weight,unit:row.unit,reps:row.reps,completed:row.completed,detail:row.notes};
  }),...extraRows],[rows,extraRows]);
  const search = query.trim().toLowerCase();
  useEffect(()=>setLimit(40),[query,category]);
  const results = useMemo(() => !search && !category ? featured : catalog.filter((entry) => (!category || entry.category === category) &&
    (!search || [entry.name, ...entry.aliases].some((name) => name.toLowerCase().includes(search)))), [search, category]);
  const graphUnits = useMemo(() => guestGraphUnits(history), [history]);
  const effectiveGraphUnit = graphUnit && graphUnits.includes(graphUnit) ? graphUnit : graphUnits[0] ?? "lb";
  const graphPoints = useMemo(() => guestGraphPoints(history, graphMetric, effectiveGraphUnit), [history, graphMetric, effectiveGraphUnit]);
  const graphMax = graphPoints.reduce((limit, point) => Math.max(limit, point.value), 1);
  const graphSuffix = graphMetric === "reps" ? "reps" : graphMetric === "weight" ? effectiveGraphUnit : `${effectiveGraphUnit} × reps`;
  const completedToday = dayRows.filter((row) => row.completed !== false).length;

  async function persist(key: string, next: unknown, done: () => void,compareLedger=false) {
    if (readStatus !== "ready" || savingRef.current || (key === GUEST_TRAINING_KEY && layoutUnavailable)) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      const serialized=JSON.stringify(next);
      const write=async()=>{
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

  function saveRows(next: GuestSet[], done: () => void) {
    void persist(GUEST_WORKOUT_KEY, next, () => { setRows(next); done(); });
  }

  const importedName=(id:string)=>rows.find(r=>r.exerciseId===id&&r.exerciseName)?.exerciseName;
  const importPlan=useMemo(()=>importBatch ? planFitNotes(importBatch,rows,catalog):null,[importBatch,rows]);
  async function readImport(file:File) {
    const version=++pickVersion.current;
    setImportBatch(null);setImportReview(false);setSkipRows([]);setImportPage(0);setNotice("");setImportBusy(true);
    try {
      if(!/\.csv$/i.test(file.name)||file.size>5_000_000) throw Error("Choose a compatible strength CSV under 5 MB. For other file types, use Settings → Import workout history.");
      const batch=await parseFitNotes(await file.text());
      if(batch.rows.some(r=>r.date>localDay())) throw Error("The CSV contains a future workout date. Check the export dates and try again.");
      if(version===pickVersion.current)setImportBatch(batch);
    }catch(error) {
      if(version===pickVersion.current)setNotice(error instanceof Error ? error.message:"The file could not be read.");
    }finally{if(version===pickVersion.current)setImportBusy(false);}
  }
  useEffect(()=>{
    if(start!=="workout-file"||!ticket)return;
    const file=takeGuestCsv(ticket);
    if(!file)return;
    setMode("log");setOverflowImport(true);setImportOpen(true);setMapOpen(true);setSelectedCsv(file);
  },[start,ticket]);
  function commitImport() {
    if(!importBatch||!importPlan||importPlan.duplicate||dateLocked||importBusy||(importPlan.overlaps.length&&!importReview))return;
    const ignored=new Set(skipRows);
    const added=importPlan.candidates.filter((_,i)=>!ignored.has(i));
    if (!added.length) {
      setImportBatch(null);setImportOpen(false);setNotice("All selected rows were skipped. No records changed.");return;
    }
    const next=[...rows,...added];
    void persist(GUEST_WORKOUT_KEY,next,()=>{
      setRows(next);setImportBatch(null);setImportOpen(false);
      if(added.length){setChosenDay(added.reduce((last,r)=>r.date>last?r.date:last,added[0].date));}
      setNotice(`Imported ${added.length} sets on this device; ${ignored.size} reviewed rows skipped.`);
    });
  }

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
    setChosenDay(day === actualToday ? null : day);setCopySource(undefined);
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
    setDraftDay(null); setEditing(null); setWeight(""); setReps(""); setPendingUnit(null);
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

  function openExercise(id: string) {
    const same=guestRowsForDay(rows,date).filter(row=>row.exerciseId===id);
    const saved=same.at(-1);
    const previous=guestExerciseHistory(rows,id).find(item=>item.date<date)?.sets.find(row=>row.completed!==false);
    const seed=saved??previous;
    const plan=training.routinePlans?.[date]?.[id]?.[same.length];
    setDraftDay(null);setEditing(null);setPendingUnit(null);
    if(plan){
      const fallback=previous??saved;
      const lbs=fallback?(fallback.unit==="kg"?fallback.weight/0.45359237:fallback.weight):undefined;
      const prepared=plan.weightLb??lbs;
      setWeight(prepared===undefined?"":String(Number(prepared.toFixed(2))));
      setReps(plan.reps===undefined?(fallback?String(fallback.reps):""):String(plan.reps));setUnit("lb");
    }else{
      setWeight(seed?String(seed.weight):"");setReps(seed?String(seed.reps):"");
      if(seed)setUnit(seed.unit);
    }
    setExerciseId(id);
    setExerciseTab("Track");
    setGraphMetric("weight");
    setGraphUnit(null);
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
    const row: GuestSet = editingRow ? { ...editingRow, ...values, unit } :
      { ...values, id: newId(), date: saveDay, unit, exerciseId: selected.id, completed: true };
    saveRows(editingRow ? rows.map((other) => other.id === row.id ? row : other) : [...rows,row], () => {
      setChosenDay(saveDay === actualToday ? null : saveDay);
      setDraftDay(null);setEditing(null);setPendingUnit(null);
      const count=dayRows.filter(item=>item.exerciseId===selected.id).length;
      const nextPlan=!editingRow?training.routinePlans?.[saveDay]?.[selected.id]?.[count+1]:undefined;
      if(nextPlan){
        const earlier=guestExerciseHistory(rows,selected.id).find(item=>item.date<saveDay)?.sets.find(item=>item.completed!==false);
        const lbs=earlier?(earlier.unit==="kg"?earlier.weight/0.45359237:earlier.weight):undefined;
        const prepared=nextPlan.weightLb??lbs;const preparedReps=nextPlan.reps??earlier?.reps;
        setUnit("lb");setWeight(prepared===undefined?"":String(Number(prepared.toFixed(2))));
        setReps(preparedReps===undefined?"":String(preparedReps));
      }else{setWeight(String(row.weight));setReps(String(row.reps));}
      setNotice(editingRow ? "Set updated." : "Set saved on this device.");
      const group=groups.find(group=>group.exerciseIds.includes(selected.id));
      if(!editingRow&&group&&group.exerciseIds.length>1){
        const at=group.exerciseIds.indexOf(selected.id);
        openExercise(group.exerciseIds[(at+1)%group.exerciseIds.length]);
      }
    });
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
    const selectedForGroup = activeSelection?.includes(id) ?? false;
    return <View key={id} style={[styles.setRow,{borderRadius:4,paddingHorizontal:10,borderColor:colors.border}]}>
      <FitListRow name={activeSelection?(groupedIds.has(id)?`${name} already grouped`:`${selectedForGroup?"Deselect":"Select"} ${name}`):name}
        selected={selectedForGroup} disabled={Boolean(activeSelection&&(groupedIds.has(id)||layoutDisabled))}
        onPress={()=>{
          if(activeSelection)setGroupSelection(selectedForGroup?activeSelection.filter(e=>e!==id):[...activeSelection,id]);
          else openExercise(id);
        }}/>
      {sets.length?sets.map(row=><View key={row.id} style={{flexDirection:"row",justifyContent:"flex-end",gap:16,paddingVertical:5}}>
        <Text>{row.weight} {row.unit}</Text><Text>{row.reps} reps{row.completed===false?" · planned":""}</Text>
      </View>):training.routinePlans?.[date]?.[id]?.length?<View>
        <Text style={styles.muted}>Planned sets · not logged</Text>
        {training.routinePlans[date][id].map((set,i)=><Text key={i}>
          {set.weightLb===undefined?"Use previous weight":`${set.weightLb} lb`} · {set.reps===undefined?"use previous reps":`${set.reps} reps`}
        </Text>)}
      </View>:<Text style={styles.muted}>No sets logged.</Text>}
    </View>;
  }

  function openRoutines(id?:string){setRoutineInitial(id);go("routines");}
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
    go("calendar");setCopyMode(true);setCopySource(undefined);
  }
  function copyPrevious(){
    if(!copySource||copySource===date||dateLocked||dayRows.length||exerciseOrder.length||importedSelectedDay.length||browseIncomplete)return;
    const source=rows.filter(row=>row.date===copySource&&row.completed!==false);
    if(!source.length){setNotice("Only strength sets already in your guest log can be copied here.");return;}
    const copied=source.map(row=>({...row,id:newId(),date,completed:false}));
    saveRows([...rows,...copied],()=>{setCopySource(undefined);setNotice("Workout copied. Sets are not marked complete.");});
  }
  const backAction = <Action label={mode==="library"&&libraryReturn==="exercise"?"Back to Track":"Back to workout log"} disabled={dateLocked} onPress={() => go(mode==="library"?libraryReturn:"log")} />;
  const saveDisabled = readStatus !== "ready" || saving;
  const layoutDisabled = saveDisabled || layoutUnavailable;

  return (
    <GuestFrame tab="training" compactHeader title="Training" subtitle="Workout log and calendar" locked={dateLocked} entryDate={date}>

      {readStatus === "loading" ? <Text>Loading guest sets…</Text> : null}
      {readStatus === "error" ? <Text accessibilityRole="alert">Guest workout storage could not be read. No records were changed.</Text> : null}
      {layoutUnavailable ? <Text accessibilityRole="alert">Exercise order and routines could not be loaded. Existing set history is still shown if available; routine and exercise-list changes are off.</Text> : null}

      {mode === "log" ? <>
        <FitDayBar label={date===today?"Today":labelGuestDay(date)} onToday={()=>chooseDay(localDay())}
          previous={{label:"Previous day",icon:"chevron-back",action:()=>chooseDay(stepGuestDay(date,-1)),disabled:dateLocked}}
          next={{label:"Next day",icon:"chevron-forward",action:()=>chooseDay(stepGuestDay(date,1)),disabled:dateLocked||date>=today}}
          calendar={{label:"Calendar",icon:"calendar-outline",action:()=>go("calendar"),disabled:dateLocked}}
          add={{label:"Add Exercise",icon:"add",action:enterExerciseLibrary,disabled:layoutDisabled}}
          menu={[
            {label:"Copy workout from another date",icon:"copy-outline",action:startCopy,disabled:saveDisabled||dateLocked},
            {label:"Routines",icon:"list-outline",action:()=>openRoutines()},
            {label:"Workout imports and backup history",action:()=>setOverflowImport(!overflowImport)},
            {label:"Settings",icon:"settings-outline",action:()=>router.push("/guest-settings"),disabled:dateLocked}
          ]}/>
        {copySource?<Card>
          <Text style={styles.heading}>Copy {labelGuestDay(copySource)} to {labelGuestDay(date)}</Text>
          <Text>Copied sets are planned, never completed. Import-only activities aren’t duplicated.</Text>
          {exerciseOrder.length||importedSelectedDay.length?<Text>This date already has a workout. Choose an empty date to avoid overwriting anything.</Text>:null}
          <Action label="Copy to selected date" primary disabled={Boolean(exerciseOrder.length||importedSelectedDay.length||browseIncomplete||saveDisabled)} onPress={copyPrevious}/>
          <Action label="Cancel copy" disabled={saving} onPress={()=>setCopySource(undefined)}/>
        </Card>:null}
        {readStatus==="ready"&&!exerciseOrder.length&&!importedSelectedDay.length&&!copySource?<FitEmpty
          start={{label:"Start New Workout",icon:"add",action:enterExerciseLibrary,disabled:layoutDisabled}}
          copy={{label:"Copy Previous Workout",icon:"copy-outline",action:startCopy,disabled:saveDisabled}}/>:null}
        {exerciseOrder.length?<Card>
          <Text style={styles.muted}>{completedToday} completed {completedToday === 1 ? "set" : "sets"} for this day</Text>
          {exerciseOrder.filter((id) => !groupedIds.has(id)).length >= 2 && !activeSelection ?
            <Action label="Group exercises into a superset" disabled={layoutDisabled} onPress={() => {
              setNotice(""); setGroupOnDay(date); setGroupSelection([]);
            }} /> : null}
          {activeSelection ? <>
            <Text>Select at least two exercises in the order you want them grouped.</Text>
            <View style={styles.row}>
              <Action label="Create superset" primary disabled={layoutDisabled || activeSelection.length < 2} onPress={createSuperset} />
              <Action label="Cancel grouping" disabled={saving} onPress={() => { setGroupSelection(null); setGroupOnDay(null); setNotice(""); }} />
            </View>
          </> : null}
          {groups.map((group, index) => <View key={group.id} style={styles.superset}>
            <Text accessibilityRole="header" style={styles.heading}>{`Superset ${index + 1}`}</Text>
            <Action label={`Ungroup superset ${index + 1}`} disabled={layoutDisabled || Boolean(activeSelection)} onPress={() => ungroup(group.id)} />
            {group.exerciseIds.map(exerciseRow)}
          </View>)}
          {exerciseOrder.filter((id) => !groupedIds.has(id)).map(exerciseRow)}
        </Card>:null}
        {noticeView}
        {importedSelectedDay.length?<Card>
          <Text accessibilityRole="header" style={styles.heading}>Imported workout</Text>
          {Array.from(new Set(importedSelectedDay.map(item=>item.name))).map(name=>{
            const items=importedSelectedDay.filter(item=>item.name===name);
            return <View key={name} style={styles.setRow}>
              <Action label={name} accessibilityLabel={`Review imported ${name}`} onPress={()=>{
                setReviewExercise(undefined);setReviewDate(date);setReturnTo("log");setMode("calendar");
              }}/>
              {items.map((item,i)=><Text key={i}>{[
                item.weight===undefined?null:`${item.weight} ${item.unit??""}`,
                item.reps===undefined?null:`${item.reps} reps`,
                item.seconds===undefined?null:`${Math.round(item.seconds/60)} min`,
                item.meters===undefined?null:`${item.meters/1000} km`,
                item.detail,item.completed===false?"Not complete":null
              ].filter(Boolean).join(" · ")||"Imported entry"}</Text>)}
            </View>;
          })}
        </Card>:null}
        {Platform.OS==="web"&&overflowImport ? <Card><NativeFitNotes accountId="guest" mode="history" store={guestNativeStore}/><GuestTcx mode="history"/><GuestFit mode="history"/><GuestApple mode="history"/></Card> : null}
        {Platform.OS==="web"&&overflowImport ? <Card>
          <Action label={importOpen?"Close CSV import":"Import a strength CSV"} disabled={saveDisabled||dateLocked} onPress={()=>{
            pickVersion.current++;setImportBusy(false);setImportBatch(null);setNotice("");setSelectedCsv(undefined);setImportOpen(!importOpen);
          }} />
          {importOpen ? <>
            <Text>Choose a strength-training CSV. Nothing is uploaded. Imported sets and notes stay in guest Training on this browser, not in your signed-in account.</Text>
            <Action label={mapOpen?"Use standard strength CSV columns":"Map CSV columns"} disabled={saveDisabled||dateLocked||importBusy} onPress={()=>{
              setImportBatch(null);setSkipRows([]);setImportReview(false);setImportPage(0);setNotice("");setMapOpen(!mapOpen);if(mapOpen&&selectedCsv)void readImport(selectedCsv);
            }}/>
            {mapOpen?<GuestStrengthCsvMap disabled={saveDisabled||dateLocked} today={today} sourceFile={selectedCsv}
              onReset={()=>{setImportBatch(null);setSkipRows([]);setImportReview(false);setImportPage(0);setNotice("");}}
              onPreview={setImportBatch}/>:
            createElement("input",{type:"file",accept:".csv,text/csv","aria-label":"Workout history CSV file",disabled:saveDisabled||dateLocked,
              onChange:(e:{currentTarget:HTMLInputElement})=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void readImport(file);}})}
            {importBusy ? <Text>Reading CSV on this device…</Text> : null}
            {importPlan ? <>
              <Text>{importPlan.candidates.length} sets across {new Set(importPlan.candidates.map(r=>r.date)).size} dates.</Text>
              {mapOpen?importPlan.candidates.slice(0,5).map(r=><Text key={r.id}>{r.date}: {r.exerciseName} · {setText(r)}</Text>):null}
              {importPlan.duplicate ? <Text>This export was already imported. No records changed.</Text> : <>
                {importPlan.overlaps.length ? <>
                  <Text>{importPlan.overlaps.length} existing matches. Select individual CSV rows to skip, or keep intentional repeats.</Text>
                  {importPlan.overlaps.slice(importPage*20,(importPage+1)*20).map(i=>{
                    const r=importPlan.candidates[i];
                    return <Action key={r.id} label={`${skipRows.includes(i)?"Skip":"Keep"} row ${i+1}: ${r.date}, ${r.exerciseName}, ${setText(r)}`}
                      selected={skipRows.includes(i)} onPress={()=>{setImportReview(false);setSkipRows(skipRows.includes(i)?skipRows.filter(v=>v!==i):[...skipRows,i]);}} />;
                  })}
                  <View style={styles.row}>
                    <Action label="Previous matches" disabled={importPage===0} onPress={()=>setImportPage(importPage-1)} />
                    <Action label="Next matches" disabled={(importPage+1)*20>=importPlan.overlaps.length} onPress={()=>setImportPage(importPage+1)} />
                  </View>
                  <Action label="Confirm overlap decisions" selected={importReview} onPress={()=>setImportReview(true)} />
                </> : null}
                <Action label={`Import ${importPlan.candidates.length-skipRows.length} sets`} primary onPress={commitImport}
                  disabled={saveDisabled||dateLocked||importBusy||Boolean(importPlan.overlaps.length&&!importReview)} />
              </>}
            </> : null}
          </> : null}
        </Card> : null}
      </> : null}

      {mode === "library" ? <Card>
        <FitPickerHeader title={category??"All Exercises"} back={{
          label:category?"All categories":libraryReturn==="exercise"?"Back to Track":"Back to workout log",
          icon:"chevron-back",disabled:dateLocked,action:()=>{if(category){setCategory(null);setQuery("");}else go(libraryReturn);}
        }} onRoutine={()=>openRoutines()} routineItems={[
          {label:"Create New Routine",icon:"add",action:()=>openRoutines("new")},
          ...routineChoices.map(item=>({label:`Routine: ${item.name}`,action:()=>openRoutines(item.id)}))
        ]}/>
        <TextInput accessibilityLabel="Search exercises" placeholderTextColor={colors.muted} placeholder="Search exercises" value={query} onChangeText={setQuery} style={styles.input} />
        {!query&&!category?exerciseCategoryOrder.filter(item=>item!=="Cardio").map(item=><FitListRow key={item} name={item} onPress={()=>setCategory(item)}/>):null}
        {(query||category)&&!results.length?<Text>No exercises match this search.</Text>:null}
        {query||category?results.slice(0,limit).map(entry=><FitListRow key={entry.id} name={entry.name} disabled={layoutDisabled} onPress={()=>addExercise(entry.id)}/>):null}
        {(query||category)&&results.length>limit?<FitListRow name="Show more exercises" onPress={()=>setLimit(count=>count+60)}/>:null}
        {noticeView}
      </Card> : null}

      {mode === "calendar" ? <WorkoutBrowser goalScope="guest" rows={browseRows} initialDate={date} initialReviewDate={reviewDate} initialExercise={reviewExercise}
        incomplete={readStatus!=="ready"||browseIncomplete} onClose={()=>{setCopyMode(false);setMode(returnTo);}} onEditDay={chooseDay}
        onUseSource={copyMode?(source)=>{setCopySource(source);setCopyMode(false);setMode("log");}:undefined}/> : null}

      {mode === "routines" ? <Card>
        <TrainingRoutineEditor scope="guest" dateLabel={labelGuestDay(date)} choices={catalog} initial={routineInitial}
          onSaved={setActiveRoutine} onBack={()=>{setActiveRoutine(undefined);setRoutineInitial(undefined);go("library");}}
          onApply={applyRoutineDay} legacy={training.routines.length?<View>
            <Text accessibilityRole="header" style={styles.heading}>Existing routines</Text>
            {training.routines.map(r=><FitListRow key={r.id} name={`Apply ${r.name} to this date`} disabled={layoutDisabled}
              onPress={()=>applyExercises(r.exercises,()=>go("log"))}/>)}
          </View>:null}/>
      </Card>:null}

      {mode === "exercise" && exerciseId ? <Card>
        <View style={styles.split}>
          <View style={styles.flex}>
            <WorkoutExerciseNavigation current={exerciseId} title={selected?.name??importedName(exerciseId)??"Previously logged exercise"} disabled={dateLocked}
              items={exerciseOrder.map(id=>({id,name:byId.get(id)?.name??importedName(id)??"Previously logged exercise",sets:dayRows.filter(row=>row.exerciseId===id).length}))}
              onPick={id=>{if(id!==exerciseId)openExercise(id);}}
              onAdd={()=>{setLibraryReturn("exercise");go("library");}} onHome={()=>go("log")}
              onGroup={exerciseOrder.filter(id=>!groupedIds.has(id)).length>=2?()=>{go("log");setGroupOnDay(date);setGroupSelection(groupedIds.has(exerciseId)?[]:[exerciseId]);}:undefined}/>
          </View>
          <FitRestTimer/>
          <FitCommand small command={{label:"Records",icon:"trophy-outline",disabled:dateLocked,action:()=>{
            setCopyMode(false);setReviewDate(undefined);setReturnTo("exercise");
            setReviewExercise({key:exerciseKey(selected?.name??importedName(exerciseId)??exerciseId),tab:"Records"});setMode("calendar");
          }}}/>
        </View>
        <FitTrackTabs tab={exerciseTab} disabled={dateLocked} onPick={tab=>{setExerciseTab(tab);setNotice("");}}/>
        {exerciseTab!=="Track"?<View style={styles.row}>{(["Stats","Goals"] as const).map(tab=><Action key={tab} disabled={dateLocked} label={tab} onPress={()=>{
          setCopyMode(false);setReviewDate(undefined);setReturnTo("exercise");
          setReviewExercise({key:exerciseKey(selected?.name??importedName(exerciseId)??exerciseId),tab});setMode("calendar");
        }}/>)}</View>:null}
        {exerciseTab === "Track" ? <>
          {selected ? <>
            <View style={styles.trackHeader}>
              <Text accessibilityRole="header" style={styles.heading}>{editing ? "Edit set" : "New set"}</Text>
              <View style={styles.row}>
                <Action label="lb" disabled={saving} onPress={() => selectDraftUnit("lb")} selected={unit === "lb"} />
                <Action label="kg" disabled={saving} onPress={() => selectDraftUnit("kg")} selected={unit === "kg"} />
              </View>
            </View>
            {pendingUnit ? <View style={styles.unitNotice}>
              <Text style={styles.muted}>Switching to {pendingUnit} will clear the typed weight so it is not relabeled. Logged sets will not change.</Text>
              <View style={styles.row}>
                <Action label={`Clear weight and switch to ${pendingUnit}`} disabled={saving} onPress={confirmDraftUnit} />
                <Action label="Keep current unit" disabled={saving} onPress={() => setPendingUnit(null)} />
              </View>
            </View> : null}
            <StepField field="weight" label={`Weight (${unit})`} value={weight} unit={unit}
              onChange={(value) => changeField("weight", value)} disabled={saving || Boolean(pendingUnit)} />
            <StepField field="reps" label="Reps" value={reps}
              onChange={(value) => changeField("reps", value)} disabled={saving || Boolean(pendingUnit)} />
            <View style={styles.row}>
              <Action label={editing ? "Update set" : "Save set"} disabled={saveDisabled || Boolean(pendingUnit)} onPress={addOrEdit} primary />
              <Action label={editing ? "Clear edit fields" : "Clear draft"} disabled={saving || (!weight && !reps && !pendingUnit)} onPress={() => {
                if (editing) { setWeight(""); setReps(""); setPendingUnit(null); }
                else clearDraft();
                setNotice("");
              }} />
              {editing ? <Action label="Cancel edit" disabled={saving} onPress={() => { clearDraft(); setNotice(""); }} /> : null}
            </View>
          </> : null}
          {dayRows.filter((row) => row.exerciseId === exerciseId).map((row, index) => <View key={row.id} style={styles.setRow}>
            <View style={styles.row}>
              <FitSetNote value={row.notes} disabled={dateLocked||saveDisabled} onSave={async note=>{
                const next=rows.map(r=>r.id===row.id?{...r,notes:note||undefined}:r);
                return (await persist(GUEST_WORKOUT_KEY,next,()=>setRows(next)))===true;
              }}/>
              <SetLine row={row} number={index + 1} />
            </View>
            <View style={styles.row}>
              {selected ? <Action label="Edit set" accessibilityLabel={`Edit set ${index + 1}`} disabled={dateLocked}
                onPress={() => { setEditing(row.id); setWeight(String(row.weight)); setReps(String(row.reps)); setUnit(row.unit); setNotice(""); }} /> : null}
              <Action label={row.completed === false ? "Complete set" : "Mark incomplete"} disabled={dateLocked || saveDisabled}
                onPress={() => saveRows(rows.map((r) => r.id === row.id ? { ...r, completed: row.completed === false } : r), () => setNotice("Set updated."))} />
              <Action label="Remove set" disabled={dateLocked || saveDisabled} onPress={() => setPendingDelete(row.id)} />
            </View>
            {pendingDelete === row.id ? <View style={styles.row}>
              <Action label="Cancel removal" disabled={saving} onPress={() => setPendingDelete(null)} />
              <Action label="Confirm removal" disabled={dateLocked || saveDisabled} onPress={() => saveRows(rows.filter((r) => r.id !== row.id), () => { setPendingDelete(null); setNotice("Set removed."); })} />
            </View> : null}
          </View>)}
        </> : null}
        {exerciseTab === "History" ? <>
          <Text accessibilityRole="header" style={styles.heading}>Set history</Text>
          {!history.length ? <Text>No recorded sets for this exercise yet.</Text> : null}
          {history.map(({ date: day, sets }) => <View key={day} style={styles.setRow}>
            <Text style={styles.heading}>{labelGuestDay(day)}</Text>
            {sets.map((row) => <Text key={row.id}>{setText(row)}{row.notes ? ` · ${row.notes}` : ""}{row.completed === false ? " · not complete" : ""}</Text>)}
          </View>)}
        </> : null}
        {exerciseTab === "Graph" ? <>
          <Text accessibilityRole="header" style={styles.heading}>Exercise graph</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Graph metric" style={styles.row}>
            {graphMetricOptions.map(({ id, label }) => <GraphOption key={id} title={label}
              selected={graphMetric === id} onPress={() => setGraphMetric(id)} />)}
          </View>
          {graphMetric !== "reps" && graphUnits.length > 1 ? <View>
            <Text style={styles.fieldLabel}>Weight unit</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Graph weight unit" style={styles.row}>
              {(["lb", "kg"] as const).map((unit) => <GraphOption key={unit} title={unit}
                accessibilityLabel={unit === "lb" ? "Pounds (lb)" : "Kilograms (kg)"}
                selected={effectiveGraphUnit === unit} onPress={() => setGraphUnit(unit)} />)}
            </View>
          </View> : null}
          {graphMetric !== "reps" && graphUnits.length > 0 ? <Text style={styles.muted}>
            Showing saved weights in {effectiveGraphUnit} only. No unit conversion.
          </Text> : null}
          <Text style={styles.muted}>{graphMetric === "reps" ? "Highest rep count in one completed set each day, regardless of weight unit." :
            graphMetric === "weight" ? "Heaviest completed set each day." : "Largest single-set weight × reps each day, not the total workout volume."}</Text>
          <Text style={styles.muted}>Only dates with matching completed sets are shown. Missing dates are not zero.</Text>
          {!graphPoints.length ? <Text>No matching completed sets to graph yet.</Text> : null}
          {graphPoints.map(({ date: pointDate, value }) => <View key={pointDate} style={styles.setRow}>
            <Action label={`${labelGuestDay(pointDate)} · ${graphNumber.format(value)} ${graphSuffix}`} accessibilityLabel={`View source workout on ${labelGuestDay(pointDate)}`}
              onPress={()=>{setCopyMode(false);setReviewExercise(undefined);setReviewDate(pointDate);setReturnTo("exercise");setMode("calendar");}} />
            <View style={styles.graphTrack}><View style={[styles.graphBar, { width: `${100 * value / graphMax}%` as DimensionValue }]} /></View>
          </View>)}
        </> : null}
        {noticeView}
      </Card> : null}

    </GuestFrame>
  );
}

function GraphOption({ title, accessibilityLabel, selected, onPress }: {
  title: string; accessibilityLabel?: string; selected: boolean; onPress: () => void;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  return <Pressable accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? title}
    accessibilityState={{ checked: selected }} aria-checked={selected} onPress={onPress}
    style={[styles.button, styles.compact, styles.graphOption, selected && styles.accent]}>
    <Text style={[styles.buttonText, selected && styles.inverse]}>{title}</Text>
  </Pressable>;
}

function SetLine({ row, number }: { row: GuestSet; number: number }) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const complete = row.completed !== false;
  return <View style={styles.setLine}>
    <Text style={styles.setNumber}>{number}</Text>
    <View style={styles.setReading}>
      <Text style={styles.setValue}>{setText(row)}</Text>
      {row.notes ? <Text style={styles.muted}>{row.notes}</Text> : null}
      <View style={styles.setStatus}>
        <Ionicons aria-hidden name={complete ? "checkmark-circle" : "ellipse-outline"}
          color={complete ? colors.success : colors.muted} size={16} />
        <Text style={styles.setStatusText}>{complete ? "Complete" : "Not complete"}</Text>
      </View>
    </View>
  </View>;
}

function StepField({ field, label, value, unit, onChange, disabled }: {
  field: "weight" | "reps"; label: string; value: string; unit?: GuestSet["unit"];
  onChange: (value: string) => void; disabled: boolean;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const lower = stepGuestDraft(value, field, -1);
  const higher = stepGuestDraft(value, field, 1);
  const unitLabel = unit ? `weight by 1 ${unit}` : "reps by 1";
  return <View style={styles.stepField}>
    <Text style={styles.fieldLabel}>{label}</Text>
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
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  split: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  input: { minHeight: 44, minWidth: 80, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, color: colors.text },
  button: { minHeight: 44, borderRadius: radius.sm, justifyContent: "center", flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceMuted, paddingVertical: 8, paddingHorizontal: 12 },
  tight: { paddingHorizontal: 0, alignItems: "center" },
  compact: { paddingHorizontal: 7 },
  trackHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  unitNotice: { padding: 10, borderRadius: radius.sm, backgroundColor: colors.accentSoft, gap: 7 },
  stepField: { gap: 4 },
  fieldLabel: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  stepControls: { flexDirection: "row", alignItems: "center", gap: 7 },
  stepButton: { minWidth: 44, paddingHorizontal: 8 },
  trackInput: { flex: 1, fontWeight: "800", fontSize: 17, textAlign: "center" },
  setLine: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 30 },
  setNumber: { color: colors.accentDark, backgroundColor: colors.accentSoft, borderRadius: 7, minWidth: 25, textAlign: "center", paddingVertical: 3, fontWeight: "900", fontSize: 12 },
  setReading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, flex: 1 },
  setValue: { fontWeight: "800" },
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
