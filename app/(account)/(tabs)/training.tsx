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
import { workoutTableColors } from "@/theme/guest-theme";
import {nextPlannedExercise} from "@/lib/fit-next-exercise";
import {FitNextExercise} from "@/components/FitNextExercise";
import {autoStartWorkoutClock,readWorkoutClock,workoutClockKey} from "@/lib/fit-workout-timer";
import {formatFitWeight} from "@/lib/fit-weight-display";
import type {HistoryMeasurements} from "@/components/FitHistoryActions";
import {FitWorkoutAnalysis} from "@/components/FitWorkoutAnalysis";
import {FitBodyTracker} from "@/components/FitBodyTracker";
import type {FitCopyExercise} from "@/lib/fit-copy-plan";
import {FitTimedTrack} from "@/components/FitTimedTrack";
import {MANUAL_TIMED_DISTANCE_UNIT,applyTimedChange,decodeTimedHistory,formatTimedDuration,previousTimedSet,saveTimedChange,timedDistance,timedExerciseMode,timedScopeKey,type TimedChange,type TimedHistory} from "@/lib/fit-timed-sets";
import { importedStrengthBrowse, loadImportedStrength, withAccountStrengthHistory } from "@/lib/strength-history-import";
import {TrainingRoutineEditor} from "@/components/TrainingRoutineEditor";
import {readRoutineBook,routineStorageKey,type RoutineDay} from "@/lib/training-routines";
import {FitMoreSets,FitProgress,FitCompletion,FitDayBar,FitSwipeDay,FitEmpty,FitListRow,FitNumber,FitTrackTabs,FitRestTimer,FitSetNote,FitPickerHeader,FitExerciseHeader} from "@/components/FitTrainingShell";
import {WorkoutExerciseNavigation,useTrackDrawerEdge} from "@/components/WorkoutExerciseNavigation";
import {fitPlanSlots,type FitPlanSet} from "@/lib/fit-plan-slots";
import {WorkoutBrowser} from "@/components/WorkoutBrowser";
import {exerciseKey,nativeBrowseRows,type BrowseSet} from "@/lib/workout-browse";
import {localDay} from "@/lib/guest-workout";
import {activityDescription,loadAccountActivities} from "@/lib/account-activity-history";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, createElement } from "react";
import { Alert, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";

import { Card } from "@/components/Card";
import { NativeFitNotes } from "@/components/NativeFitNotes";
import { ownerNativeStore, displayLoad, type NativeRow } from "@/lib/fitnotes-native-browser";
import { MuscleMap } from "@/components/MuscleMap";
import { ScreenContainer } from "@/components/ScreenContainer";
import { exerciseCategoryOrder, exerciseLibrary } from "@/data/exercise-library";
import { dateWorkoutKey, datedExercises, exactCompletedNative, makeDatedExercise, readDatedJournal, saveDatedWorkout, validWorkoutDate, type DatedExercise, type Journal } from "@/lib/account-training-days";
import { useAppState } from "@/providers/AppStateProvider";
import { useAuth } from "@/providers/AuthProvider";
import { appStorage } from "@/lib/storage";
import {
  decodeManualSets,
  manualSetsKey,
  saveManualSetChange,
  sessionKey as makeSessionKey,
  splitSessionKey
} from "@/lib/manual-sets";
import type { LoggedSetHistory, SetChange } from "@/lib/manual-sets";
import { ExerciseCategory, ExerciseDefinition, WorkoutDay, WorkoutExercise } from "@/types/domain";
import { colors, radius, spacing } from "@/theme/theme";

type ScreenMode = "body" | "analysis"
  | "log"
  | "categories"
  | "category-detail"
  | "exercise"
  | "exercise-tools"
  | "calendar"
  | "routines"
  | "new-exercise"
  | "native-history";


type SupersetGroup = {
  id: string;
  name: string;
  exerciseIds: string[];
};

type HistoryRow = {
  dateIso: string;
  dateLabel: string;
  sets: Array<{ weightLb: number; reps: number }>;
  source: "local" | "imported";
};

const weekdayLookup = [
  { id: "sun", label: "Sunday" },
  { id: "mon", label: "Monday" },
  { id: "tue", label: "Tuesday" },
  { id: "wed", label: "Wednesday" },
  { id: "thu", label: "Thursday" },
  { id: "fri", label: "Friday" },
  { id: "sat", label: "Saturday" }
] as const;

const categoryColors: Record<ExerciseCategory, string> = {
  Abs: "#2B3A55",
  Back: "#2682D5",
  Biceps: "#F4A11D",
  Cardio: "#7D8681",
  Chest: "#D34B41",
  Forearms: "#2DCB71",
  Legs: "#49C7C7",
  Shoulders: "#9340C6",
  Triceps: "#34B34A"
};

const defaultFrontCategories = new Set<ExerciseCategory>(["Abs", "Biceps", "Cardio", "Chest", "Forearms", "Legs", "Shoulders"]);

function parseReps(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function toIsoDate(date: Date) {
  return localDay(date);
}

function getWeekdayId(date: Date) {
  return weekdayLookup[date.getDay()].id;
}

function ensureWorkoutDays(plan: WorkoutDay[]) {
  return weekdayLookup.map((entry) => plan.find((day) => day.id === entry.id) ?? { id: entry.id, dayLabel: entry.label, focus: "Workout Log", exercises: [] });
}

function getRelativeDayLabel(date: Date) {
  const today = startOfDay(new Date());
  const target = startOfDay(date);
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "TODAY";
  if (diff === 1) return "TOMORROW";
  if (diff === -1) return "YESTERDAY";
  return target.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
}

function formatHistoryLabel(dateIso: string) {
  return new Date(`${dateIso}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).toUpperCase();
}

function resolveExerciseView(category: ExerciseCategory | undefined) {
  return category && defaultFrontCategories.has(category) ? "front" : "back";
}

function getExerciseDefinition(allExercises: ExerciseDefinition[], exerciseName: string) {
  return (
    allExercises.find((entry) => entry.name === exerciseName) ??
    allExercises.find((entry) => entry.aliases.some((alias) => alias === exerciseName)) ??
    null
  );
}

function buildImportedHistoryRows(exerciseName:string,rows:readonly NativeRow[]):HistoryRow[]{
  const groups=new Map<string,HistoryRow["sets"]>();
  rows.forEach(r=>{
    if(r.exercise!==exerciseName||r.complete!==true||r.kind!=="strength")return;
    const sets=groups.get(r.date)??[];
    sets.push({weightLb:r.storedKg/0.45359237,reps:r.reps});groups.set(r.date,sets);
  });
  return [...groups.entries()].map(([dateIso,sets])=>({dateIso,dateLabel:formatHistoryLabel(dateIso),sets,source:"imported" as const}))
    .sort((a,b)=>b.dateIso.localeCompare(a.dateIso));
}

function buildLocalHistoryRows(exerciseName: string, trackSets: LoggedSetHistory): HistoryRow[] {
  return Object.entries(trackSets)
    .flatMap(([sessionKey, sets]) => {
      const [dateIso, name] = splitSessionKey(sessionKey);
      if (name !== exerciseName || !sets.length) {
        return [];
      }
      const performed=sets.filter(s=>s.completed);
      return performed.length?[{
        dateIso,dateLabel:formatHistoryLabel(dateIso),source:"local" as const,
        sets:performed.map(({weightLb,reps})=>({weightLb,reps}))
      }]:[];
    })
    .sort((left, right) => right.dateIso.localeCompare(left.dateIso));
}

export default function TrainingScreen() {
  const { session, loading } = useAuth();
  const ownerId = session?.user.id;
  return ownerId ? <TrainingWorkspace key={ownerId} ownerId={ownerId} restTimerOwnerId={loading ? null : ownerId} /> : null;
}

function TrainingWorkspace({ ownerId, restTimerOwnerId }: { ownerId: string; restTimerOwnerId: string|null }) {
  const { fitNotesSummary, weeklyPlan, weightHistory } = useAppState();

  const router=useRouter();
  const { quick, date, visit } = useLocalSearchParams<{quick?:string;date?:string;visit?:string}>();
  const handledVisit = useRef<string | undefined>(undefined);
  const handledQuick = useRef<string | undefined>(undefined);
  const [mode, setMode] = useState<ScreenMode>("log");
  const [routineInitial,setRoutineInitial]=useState<string>();
  const [routineReturnTo,setRoutineReturnTo]=useState<ScreenMode>("log");
  const [activeRoutine,setActiveRoutine]=useState<string>();
  const [routineChoices,setRoutineChoices]=useState<Array<{id:string;name:string}>>([]);
  useEffect(()=>{
    if(mode!=="categories")return;
    let active=true;
    void appStorage.getItem(routineStorageKey("account:"+ownerId)).then(readRoutineBook)
      .then(rows=>{if(active)setRoutineChoices(rows.map(({id,name})=>({id,name})));}).catch(()=>{if(active)setRoutineChoices([]);});
    return ()=>{active=false;};
  },[mode,ownerId]);
  useEffect(() => {
    if (typeof quick === "string" && quick !== handledQuick.current) {
      handledQuick.current = quick;
      setMode("categories");
    }
  }, [quick]);
  const [selectedDateIso, setSelectedDateIso] = useState(() => validWorkoutDate(date)?date:toIsoDate(new Date()));
  const [journal,setJournal]=useState<Journal>({});
  const timedScope="account:"+ownerId;
  const [skipLocalState,setSkipLocalState]=useState<"loading"|"ready"|"incomplete">("loading");
  const [skipTimedState,setSkipTimedState]=useState<"loading"|"ready"|"incomplete">("loading");
  const [skipImportState,setSkipImportState]=useState<"loading"|"ready"|"incomplete">("loading");
  const [timedHistory,setTimedHistory]=useState<TimedHistory>({});
  const [timedReady,setTimedReady]=useState(false);
  useFocusEffect(useCallback(()=>{
    let active=true;
    setSkipTimedState("loading");
    void appStorage.getItem(timedScopeKey(timedScope)).then(decodeTimedHistory).then(history=>{
      if(active){setTimedHistory(history);setTimedReady(true);setSkipTimedState(datedSetKeys(history).every(validWorkoutDate)?"ready":"incomplete");}
    }).catch(()=>{if(active){setTimedReady(false);setSkipTimedState("incomplete");}});
    return ()=>{active=false;};
  },[timedScope]));

  const [nativeRows,setNativeRows]=useState<NativeRow[]>([]);
  const [importedStrength,setImportedStrength]=useState<BrowseSet[]>([]);
  const [activities,setActivities]=useState<Awaited<ReturnType<typeof loadAccountActivities>>>({rows:[],incomplete:false});
  const [activityPage,setActivityPage]=useState(1);
  useEffect(()=>setActivityPage(1),[selectedDateIso]);
  useFocusEffect(useCallback(()=>{
    let active=true;
    if(Platform.OS==="web"){
      setSkipImportState("loading");
      void loadAccountActivities(ownerId).then(r=>{if(active){setActivities(r);setSkipImportState(r.incomplete?"incomplete":"ready");}})
        .catch(()=>{if(active){setActivities({rows:[],incomplete:true});setSkipImportState("incomplete");}});
    }
    return ()=>{active=false;};
  },[ownerId]));
  const [diaryReady,setDiaryReady]=useState(false);
  const [diaryMessage,setDiaryMessage]=useState("");
  const [jumpOpen,setJumpOpen]=useState(false);
  const [browseCopy,setBrowseCopy]=useState(false);
  const [reviewDate,setReviewDate]=useState<string>();
  const [reviewExercise,setReviewExercise]=useState<{key:string;tab:"Track"|"History"|"Graph"|"Records"|"Stats"|"Goals"}>();
  const [reviewReturn,setReviewReturn]=useState<ScreenMode>("log");
  const dateWrites=useRef(false);
  const [dateBusy,setDateBusy]=useState(false);
  const [showPreviewSettings,setShowPreviewSettings]=useState(false);
  const dayPreview=useFitDayPreview("account:"+ownerId);
  const skipEmpty=Platform.OS==="web"&&dayPreview.value.skipEmptyDates===true;
  const skipExtra=useSkipEmptyExtraDates(timedScope,skipEmpty);
  const skipStatus=[skipLocalState,skipTimedState,skipImportState,skipExtra.state].includes("incomplete")?"incomplete":
    skipLocalState==="ready"&&skipTimedState==="ready"&&skipImportState==="ready"&&skipExtra.state==="ready"?"ready":"loading";
  const alive=useRef(false);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[ownerId]);
  useFocusEffect(useCallback(()=>{
    let current=true;
    setSkipLocalState("loading");
    void Promise.all([
      appStorage.getItem(dateWorkoutKey(ownerId)).then(readDatedJournal),
      ownerNativeStore.load(ownerId).then(j=>j.rows).catch(()=>null),
      appStorage.getItem(manualSetsKey(ownerId)).then(decodeManualSets),
      loadImportedStrength(ownerId).then(importedStrengthBrowse).catch(() => null)
    ]).then(([d,items,manual,strength])=>{
      if(!current)return;
      if(dateWrites.current||busy.current){setSkipLocalState("incomplete");return;}
      setSkipLocalState(items!==null&&strength!==null&&items.every(row=>validWorkoutDate(row.date))&&strength.every(row=>validWorkoutDate(row.date))&&datedSetKeys(manual).every(validWorkoutDate)?"ready":"incomplete");
      setJournal(d);setDiaryReady(true);setTrackSets(manual);setManualSetsReady(true);
      setManualSetStatus("");
      if(strength)setImportedStrength(strength);
      if(items)setNativeRows(items);else setDiaryMessage("Imported backup history could not be loaded on this browser.");
    }).catch(()=>{if(current){setDiaryMessage("Could not load dated workouts. Nothing was changed.");setSkipLocalState("incomplete");}});
    return ()=>{current=false;};
  },[ownerId]));
  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategory|typeof FAVORITES_CATEGORY>("Abs");
  const favorites=useExerciseFavorites("account:"+ownerId);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [switchingExercise,setSwitchingExercise]=useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryReturn,setLibraryReturn]=useState<"log"|"exercise">("log");
  const [librarySelection, setLibrarySelection] = useState<string[]>([]);
  const [workoutSelection, setWorkoutSelection] = useState<string[]>([]);
  const [trackSets, setTrackSets] = useState<LoggedSetHistory>({});
  const [manualSetsReady, setManualSetsReady] = useState(false);
  const [manualSetStatus, setManualSetStatus] = useState("Loading saved sets on this device…");
  const [manualSetBusy, setManualSetBusy] = useState(false);
  const busy = useRef(false);
  const [confirmRemoveSet, setConfirmRemoveSet] = useState(false);
  const insertionSequence = useRef(0);

  const [draftWeight, setDraftWeight] = useState<Record<string, string>>({});
  const [draftReps, setDraftReps] = useState<Record<string, string>>({});
  const [editingSetId, setEditingSetId] = useState<Record<string, string | null>>({});
  const [supersetsByDay, setSupersetsByDay] = useState<Record<string, SupersetGroup[]>>({});
  const [showCategoryColours, setShowCategoryColours] = useState(true);
  const [customExercises, setCustomExercises] = useState<ExerciseDefinition[]>([]);
  const [replaceTargetExerciseId, setReplaceTargetExerciseId] = useState<string | null>(null);
  const [newExerciseName, setNewExerciseName] = useState("");
  const [newExerciseNotes, setNewExerciseNotes] = useState("");
  const [newExerciseCategory, setNewExerciseCategory] = useState<ExerciseCategory>("Abs");
  const [newExerciseType, setNewExerciseType] = useState("Weight and Reps");
  const [newExerciseUnit, setNewExerciseUnit] = useState("Default (lbs)");
  const [exerciseMenuOpen, setExerciseMenuOpen] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!visit || handledVisit.current === visit || !validWorkoutDate(date) || dateBusy || manualSetBusy) return;
    if (dateWrites.current || busy.current) return;
    handledVisit.current = visit;
     setBrowseCopy(false); setJumpOpen(false); setDiaryMessage("");
    setSelectedDateIso(date); setWorkoutSelection([]); setSelectedExerciseId(null);
    setReplaceTargetExerciseId(null); setLibrarySelection([]); setMode("log");
    // Set drafts are keyed to their original date and exercise. Navigation does not clear them.
  }, [date, visit, dateBusy, manualSetBusy]));


  const selectedDate = useMemo(() => new Date(`${selectedDateIso}T12:00:00`), [selectedDateIso]);
  const normalizedWeeklyPlan = ensureWorkoutDays(weeklyPlan);
  const selectedDay: WorkoutDay = {id:selectedDateIso,dayLabel:getRelativeDayLabel(selectedDate),focus:"Workout log",
    exercises:datedExercises(selectedDateIso,journal,trackSets)};
  const selectedNative = useMemo(()=>nativeRows.filter(row=>row.date===selectedDateIso),[nativeRows,selectedDateIso]);
  const strengthSetsForDay = useMemo(() => importedStrength.filter((r) => r.date===selectedDateIso),[importedStrength,selectedDateIso]);
  const selectedActivities=useMemo(()=>activities.rows.filter(row=>row.date===selectedDateIso),[activities.rows,selectedDateIso]);
  const exactLegacy = !selectedNative.length ? fitNotesSummary?.recentSessions.find(entry=>entry.date.slice(0,10)===selectedDateIso) : undefined;
  const previousDate = addDays(selectedDate, -1);
  const nextDate = addDays(selectedDate, 1);
  const selectedSupersets = supersetsByDay[selectedDay.id] ?? [];
  const occupied=useMemo(()=>skipEmpty&&skipStatus==="ready"?occupiedTrainingDates([
    ...datedSetKeys(trackSets),...datedSetKeys(timedHistory),...Object.keys(journal).filter(key=>journal[key].length),
    ...nativeRows.map(row=>row.date),...importedStrength.map(row=>row.date),...activities.rows.map(row=>row.date),...skipExtra.dates
  ]):[],[skipEmpty,skipStatus,trackSets,timedHistory,journal,nativeRows,importedStrength,activities.rows,skipExtra.dates]);

  const allExercises = useMemo(() => [...exerciseLibrary, ...customExercises], [customExercises]);
  const allExercisesMap = useMemo(() => new Map(allExercises.map((e) => [e.name, e])), [allExercises]);
  const selectedExercise = selectedDay.exercises.find((exercise) => exercise.id === selectedExerciseId) ?? null;
  const journalIds=(journal[selectedDateIso]??[]).map(row=>row.id);
  const reorderScope=drawerOrderLockAvailable()&&mode==="exercise"&&selectedExercise&&diaryReady&&manualSetsReady&&selectedDateIso<=localDay()&&
    !selectedSupersets.length&&!workoutSelection.length&&!selectedNative.length&&!strengthSetsForDay.length&&!exactLegacy&&
    !selectedActivities.length&&!activities.incomplete&&journalIds.length>1&&journalIds.every(id=>!id.startsWith("logged:"))&&
    sameWorkoutOrder(journalIds,selectedDay.exercises.map(row=>row.id))?`${ownerId}:${selectedDateIso}:${selectedExercise.id}`:null;
  const reorderScopeRef=useRef(reorderScope);reorderScopeRef.current=reorderScope;
  const workoutDrawerEdge=useTrackDrawerEdge(mode==="exercise"&&selectedExercise?`${selectedDateIso}:${selectedExercise.id}`:null,dateBusy||manualSetBusy);
  const selectedExerciseDefinition = selectedExercise ? getExerciseDefinition(allExercises, selectedExercise.exerciseName) : null;
  const currentSessionKey = selectedExercise ? makeSessionKey(selectedDateIso, selectedExercise.exerciseName) : null;
  const currentSets = currentSessionKey ? trackSets[currentSessionKey] ?? [] : [];
  // Only the generated fallback from this owner's actual manual ledger can use
  // its exact name as identity. Planned/imported/catalog namesakes never do.
  const legacyManualLedgerName=selectedExercise&&currentSets.length>0&&!selectedExercise.exerciseId
    &&selectedExercise.id==="logged:"+selectedExercise.exerciseName
    &&!(journal[selectedDateIso]??[]).some(item=>item.id===selectedExercise.id||item.exerciseName.trim().toLocaleLowerCase("en-US")===selectedExercise.exerciseName.trim().toLocaleLowerCase("en-US"))
    ?selectedExercise.exerciseName:undefined;
  const currentTimedMode=(selectedExercise as DatedExercise|null)?.timedMode;
  const showOneRepEstimate=!currentTimedMode&&!timedExerciseMode(selectedExerciseDefinition?.id,selectedExerciseDefinition?.movementPattern);
  const weightUnit=selectedExercise&&selectedExercise.category!=="Cardio"&&selectedExerciseDefinition?.category!=="Cardio"
    &&!currentTimedMode&&!timedExerciseMode(selectedExerciseDefinition?.id,selectedExerciseDefinition?.movementPattern)?"lb":undefined;
  const weightIncrement=useExerciseWeightIncrement(timedScope,mode==="exercise"&&weightUnit
    ?trackExerciseNoteKey(timedScope,selectedExercise?.exerciseId,legacyManualLedgerName):null,weightUnit);
  const currentTimedSets=currentSessionKey?[...((selectedExercise as DatedExercise|null)?.copiedTimed??[]),...(timedHistory[currentSessionKey]??[])]:[];
  const currentPlan=(selectedExercise as DatedExercise|null)?.routineSets??(selectedExercise as DatedExercise|null)?.copiedSets??[];
  const currentSlots=fitPlanSlots(currentPlan,currentSets,undefined,Boolean((selectedExercise as DatedExercise|null)?.copiedSets?.some(r=>r.unit)));
  const promptScope=mode==="exercise"&&selectedExerciseId?selectedDateIso+":"+selectedExerciseId:"";
  const scopeRef=useRef(promptScope);scopeRef.current=promptScope;
  const [nextPrompt,setNextPrompt]=useState<{scope:string;id:string}|null>(null);
  const offered=useRef(new Set<string>());
  useEffect(()=>{setNextPrompt(null);},[promptScope]);


  const allHistoryRows = useMemo(() => {
    if (!selectedExercise) return [];
    const localRows = buildLocalHistoryRows(selectedExercise.exerciseName, trackSets);
    const importedRows = buildImportedHistoryRows(selectedExercise.exerciseName, nativeRows);

    const merged = [...localRows];
    importedRows.forEach((row) => {
      if (!merged.some((existing) => existing.dateIso === row.dateIso && existing.sets.length === row.sets.length && existing.source === "imported")) {
        merged.push(row);
      }
    });

    return merged.sort((left, right) => right.dateIso.localeCompare(left.dateIso));
  }, [nativeRows, selectedExercise, trackSets]);

  const previousHistoryRows = useMemo(
    () => allHistoryRows.filter((row) => row.dateIso < selectedDateIso),
    [allHistoryRows, selectedDateIso]
  );

  const weightText=currentSessionKey?draftWeight[currentSessionKey]??"":"";
  const repsText=currentSessionKey?draftReps[currentSessionKey]??"":"";
  const currentDraftWeight=/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(weightText.trim())?Number(weightText):NaN;
  const currentDraftReps=/^\d+$/.test(repsText.trim())?Number(repsText):NaN;
  const currentEditingSetId = currentSessionKey ? editingSetId[currentSessionKey] ?? null : null;

  const routines = useMemo(
    () => [{ id: "weekly-split", name: "Weekly Split", days: normalizedWeeklyPlan.filter((day) => day.exercises.length) }],
    [normalizedWeeklyPlan]
  );

  const browseRows=useMemo<BrowseSet[]>(()=>{
    const manual=Object.entries(trackSets).flatMap(([key,sets])=>{
      const [date,name]=splitSessionKey(key);
      const exercise=journal[date]?.find(e=>exerciseKey(e.exerciseName)===exerciseKey(name));
      const category=exercise?.category??getExerciseDefinition(allExercises,name)?.category;
      return sets.map(set=>({date,name,category,exerciseIdentity:exercise?.exerciseId,completed:set.completed,weight:set.weightLb,unit:"lb" as const,reps:set.reps,detail:set.comment,historySetId:set.id,historySetKind:"strength" as const}));
    });
    const summaries=(fitNotesSummary?.recentSessions??[]).flatMap(entry=>{
      const date=entry.date.slice(0,10);
      return entry.exercises.map(e=>({date,name:e.exerciseName,category:e.category,summaryOnly:true,
        detail:`Workout summary · ${e.setCount} sets reported (individual sets not available)`}));
    });
    const timed=Object.entries(timedHistory).flatMap(([key,sets])=>{
      const [date,name]=splitSessionKey(key);
      const category=journal[date]?.find(e=>e.exerciseName===name)?.category??"Cardio";
      return sets.map(set=>({date,name,category,completed:set.complete,seconds:set.seconds,meters:set.meters,detail:set.note,historySetId:set.id,historySetKind:"timed" as const}));
    });
    const timedCopies=Object.entries(journal).flatMap(([date,exercises])=>exercises.flatMap(e=>(e.copiedTimed??[]).map(set=>({
      date,name:e.exerciseName,category:e.category,completed:set.complete,seconds:set.seconds,meters:set.meters,detail:set.note,historySetId:set.id,historySetKind:"timed" as const
    }))));
    return [...manual,...timed,...timedCopies,...nativeBrowseRows(nativeRows),...importedStrength,...summaries,...activities.rows.map(row=>({
      date:row.date,name:row.sport.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," "),category:"Cardio",
      seconds:row.seconds,meters:row.meters??undefined,source:row.source,detail:row.timeBasis
    }))];
  },[allExercises,activities.rows,fitNotesSummary,importedStrength,journal,nativeRows,trackSets,timedHistory]);

  const maxStrength=showOneRepEstimate&&selectedExercise?.category!=="Cardio"&&selectedExerciseDefinition?.category!=="Cardio";
  const selectableMaxes=useMemo(()=>{
    if (!selectedExercise?.exerciseId||!maxStrength||!diaryReady||!manualSetsReady) return [];
    const identity={id:selectedExercise.exerciseId,name:selectedExercise.exerciseName};
    // The older account set ledger is keyed by date/name, not by exercise ID.
    // A single exact, non-timed journal match must prove identity on both dates.
    const proven=(date:string)=>{
      const matches=(journal[date]??[]).filter(entry=>exerciseKey(entry.exerciseName)===exerciseKey(identity.name));
      return matches.length===1&&matches[0].exerciseName===identity.name&&matches[0].exerciseId===identity.id&&
        !matches[0].timedMode&&matches[0].category!=="Cardio"?matches[0]:undefined;
    };
    if(proven(selectedDateIso)?.id!==selectedExercise.id) return [];
    const today=localDay();
    return fitSelectableMax(browseRows.filter(row=>row.name===identity.name&&proven(row.date)),
      identity,selectedDateIso<today?selectedDateIso:today);
  },[selectedExercise,maxStrength,diaryReady,manualSetsReady,journal,selectedDateIso,browseRows]);

  const categoryExercises = useMemo(() => {
    const query = librarySearch.trim().toLowerCase();
    return allExercises.filter((exercise) => {
      if(selectedCategory===FAVORITES_CATEGORY?(!isFavoriteEligible(exercise)||!favorites.ids.has(exercise.id)):exercise.category!==selectedCategory)return false;
      if (!query) return true;
      return matchesExercise(exercise,query);
    });
  }, [allExercises, librarySearch, selectedCategory,favorites.ids]);

  const globalMatches=useMemo(()=>{
    const query=librarySearch.trim().toLowerCase();
    return query?allExercises.filter(exercise=>matchesExercise(exercise,query)).slice(0,40):[];
  },[allExercises,librarySearch]);

  function matchesExercise(exercise:ExerciseDefinition,query:string){
    return matchesExerciseName([exercise.name,...exercise.aliases],query);
  }
  const importedStrengthCards=useMemo(()=>{
    const indexed=new Map<string,{name:string;rows:BrowseSet[]}>();
    for(const row of [...nativeBrowseRows(selectedNative),...strengthSetsForDay]){
      const key=exerciseKey(row.name);
      const old=indexed.get(key)??{name:row.name,rows:[]};
      old.rows.push(row);indexed.set(key,old);
    }
    return [...indexed.entries()];
  },[selectedNative,strengthSetsForDay]);

  function openLibrary(returnTo:"log"|"exercise"="log"){
    if(dateWrites.current||busy.current)return;
    setLibraryReturn(returnTo);setLibrarySelection([]);setLibrarySearch("");
    setReplaceTargetExerciseId(null);
    if(activeRoutine&&returnTo==="log"&&!selectedDay.exercises.length&&!selectedNative.length&&!selectedActivities.length){openRoutines(activeRoutine);return;}
    setMode("categories");
  }

  function openRoutines(id?:string){setRoutineReturnTo(mode==="categories"?"categories":"log");setRoutineInitial(id);setMode("routines");}
  function seedDraftForExercise(exercise: WorkoutExercise) {
    const sessionKey = makeSessionKey(selectedDateIso, exercise.exerciseName);
    const existingSets = trackSets[sessionKey] ?? [];
    const previousRow = [...buildLocalHistoryRows(exercise.exerciseName, trackSets), ...buildImportedHistoryRows(exercise.exerciseName, nativeRows)]
      .filter((row) => row.dateIso < selectedDateIso)
      .sort((left, right) => right.dateIso.localeCompare(left.dateIso))[0];

    const plans=(exercise as DatedExercise).routineSets??(exercise as DatedExercise).copiedSets;
    const planned=fitPlanSlots(plans??[],existingSets,undefined,Boolean((exercise as DatedExercise).copiedSets?.some(r=>r.unit))).find(slot=>!slot.set)?.plan,last=existingSets.at(-1);
    const defaultWeight=planned?.weightLb??last?.weightLb??previousRow?.sets[0]?.weightLb??exercise.weightLb;
    const defaultReps=planned?.reps??last?.reps??previousRow?.sets[0]?.reps??parseReps(exercise.reps);

    setDraftWeight((current) => ({ ...current, [sessionKey]: current[sessionKey] ?? (defaultWeight>0||planned?.weightLb===0?String(Number(defaultWeight.toFixed(2))):"") }));
    setDraftReps((current) => ({ ...current, [sessionKey]: current[sessionKey] ?? (defaultReps>0?String(defaultReps):"") }));
    setEditingSetId((current) => ({ ...current, [sessionKey]: null }));
  }

  function openExercise(exercise: WorkoutExercise) {
    setSelectedExerciseId(exercise.id);
    seedDraftForExercise(exercise);
    setExerciseMenuOpen(false);
    setConfirmRemoveSet(false);
    setMode("exercise");
  }

  function toggleLibrarySelection(exerciseId: string) {
    setLibrarySelection((current) => (current.includes(exerciseId) ? current.filter((id) => id !== exerciseId) : [...current, exerciseId]));
  }

  function toggleWorkoutSelection(exerciseId: string) {
    setWorkoutSelection((current) => (current.includes(exerciseId) ? current.filter((id) => id !== exerciseId) : [...current, exerciseId]));
  }

  function openBrowser(returnTo:ScreenMode="log",options:{date?:string;exercise?:{key:string;tab:"Track"|"History"|"Graph"|"Records"|"Stats"|"Goals"};copy?:boolean}={}){
    setBrowseCopy(options.copy===true);setReviewDate(options.date);setReviewExercise(options.exercise);
    setReviewReturn(returnTo);setExerciseMenuOpen(false);setMode("calendar");
  }

  function openLogDate(day:string){
    if(!validWorkoutDate(day)||dateWrites.current||busy.current)return;
    setDiaryMessage("");
    setSelectedDateIso(day);setWorkoutSelection([]);setSelectedExerciseId(null);
    setReplaceTargetExerciseId(null);setLibrarySelection([]);setMode("log");
  }

  async function writeDay(day:string,change:(rows:DatedExercise[],manual:LoggedSetHistory)=>DatedExercise[]) {
    if(!diaryReady||!manualSetsReady||dateWrites.current||busy.current)return false;
    dateWrites.current=true;setDateBusy(true);
    try{
      const next=await saveDatedWorkout(appStorage,ownerId,day,change);
      if(alive.current){setJournal(next);setDiaryMessage("Workout saved on this device.");}
      return true;
    }catch(error){
      if(alive.current)setDiaryMessage(error instanceof Error?error.message:"Could not save. Your workout wasn’t changed.");
      return false;
    }finally{
      dateWrites.current=false;if(alive.current)setDateBusy(false);
    }
  }
  const normalizeName=(s:string)=>s.trim().toLowerCase();
  function addWorkoutExercises(day:string,items:Array<{exerciseName:string;category?:string;exerciseId?:string;timedMode?:DatedExercise["timedMode"]}>){
    return writeDay(day,(rows,manual)=>{
      const seen=new Set(datedExercises(day,{[day]:rows},manual).map(x=>normalizeName(x.exerciseName)));
      return [...rows,...items.flatMap(item=>{
        const name=normalizeName(item.exerciseName);if(seen.has(name))return [];
        seen.add(name);return [makeDatedExercise(item.exerciseName,item.category??"Custom",{exerciseId:item.exerciseId,timedMode:item.timedMode})];
      })];
    });
  }
  function addWorkoutExercise(day:string,exerciseName:string,category:string){
    return addWorkoutExercises(day,[{exerciseName,category}]);
  }
  function updateWorkoutExercise(day:string,id:string,fields:Partial<DatedExercise>){
    return writeDay(day,(rows,manual)=>rows.map(r=>{
      if(r.id!==id)return r;
      if((manual[makeSessionKey(day,r.exerciseName)]?.length||timedHistory[makeSessionKey(day,r.exerciseName)]?.length)&&fields.exerciseName!==r.exerciseName)
        throw Error("Can’t replace an exercise with saved sets. Add the new exercise instead.");
      return {...r,...fields};
    }));
  }
  function removeWorkoutExercise(day:string,id:string){
    return writeDay(day,(rows,manual)=>{
      const exercise=datedExercises(day,{[day]:rows},manual).find(r=>r.id===id);
      if(exercise&&(manual[makeSessionKey(day,exercise.exerciseName)]?.length||timedHistory[makeSessionKey(day,exercise.exerciseName)]?.length))
        throw Error("This exercise has saved sets. Remove individual sets first if needed.");
      return rows.filter(r=>r.id!==id);
    });
  }
  async function copyWorkout(source:string,items:readonly FitCopyExercise[]){
    const target=selectedDateIso;
    if(!validWorkoutDate(source)||source===target||!items.length)throw Error("Choose a different workout with selected sets.");
    const newId=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
    const planned=items.map(({name,category,sets})=>{
      const first=sets[0];
      if(first.kind!=="strength")return makeDatedExercise(name,category,{sets:sets.length,timedMode:first.kind,
        copiedTimed:sets.flatMap(r=>r.kind==="strength"?[]:[{id:newId(),seconds:r.seconds,meters:r.meters,complete:false,note:r.note}])});
      const copiedSets=sets.flatMap(r=>r.kind!=="strength"?[]:[{weightLb:r.unit==="kg"?r.weight/.45359237:r.weight,weight:r.weight,unit:r.unit,reps:r.reps,note:r.note}]);
      return makeDatedExercise(name,category,{sets:sets.length,reps:String(first.reps),weightLb:copiedSets[0].weightLb,copiedSets});
    });
    let failure="";
    const copied=await writeDay(target,(rows,manual)=>{
      const next=[...rows];
      for(const entry of planned){
        const i=next.findIndex(r=>normalizeName(r.exerciseName)===normalizeName(entry.exerciseName));
        const current=i<0?undefined:next[i];
        const key=makeSessionKey(target,entry.exerciseName);
        const conflict=(why:string)=>{failure=entry.exerciseName+": "+why;throw Error(failure);};
        if(current&&(current.timedMode??"strength")!==(entry.timedMode??"strength"))conflict("the destination uses a different exercise type.");
        if(entry.timedMode&&(manual[key]??[]).length)conflict("the destination has strength sets under this name.");
        if(!entry.timedMode&&(timedHistory[key]??[]).length)conflict("the destination has timed sets under this name.");
        if(!current){next.push(entry);continue;}
        if(entry.timedMode)next[i]={...current,copiedTimed:[...(current.copiedTimed??[]),...(entry.copiedTimed??[])]};
        else{
          // Materialized sets must retain their slot IDs; do not convert a routine already in progress.
          if(current.routineSets?.length||current.copiedSets?.some(r=>!r.unit))conflict("this exercise is already planned by a routine. Copy it on another date.");
          next[i]={...current,copiedSets:[...(current.copiedSets??[]),...(entry.copiedSets??[])]};
        }
      }
      return next;
    });
    if(!copied)throw Error(failure||"The workout could not be saved. Nothing was changed.");
    if(alive.current){setMode("log");setBrowseCopy(false);setDiaryMessage("Workout copied. Sets are not marked complete.");}
  }
  function saveCopiedTimed(day:string,exercise:DatedExercise,change:TimedChange){
    const key=makeSessionKey(day,exercise.exerciseName);
    return writeDay(day,rows=>rows.map(r=>r.id!==exercise.id?r:{...r,copiedTimed:applyTimedChange({[key]:r.copiedTimed??[]},key,change)[key]??[]}));
  }

  async function handleExerciseLibraryTap(exercise: ExerciseDefinition) {
    if (replaceTargetExerciseId) {
      await updateWorkoutExercise(selectedDay.id, replaceTargetExerciseId, {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        timedMode:timedExerciseMode(exercise.id,exercise.movementPattern),
        category: exercise.category,
        sets: 3,
        reps: "8-10",
        weightLb: 0
      });
      setReplaceTargetExerciseId(null);
      setMode("log");
      return;
    }

    if (librarySelection.length) {
      toggleLibrarySelection(exercise.id);
      return;
    }

    if(switchingExercise||dateWrites.current||busy.current)return;
    const day=selectedDateIso;
    const existing=selectedDay.exercises.find(item=>exerciseKey(item.exerciseName)===exerciseKey(exercise.name));
    if(existing){openExercise(existing);return;}
    // Open the exact exercise that was saved instead of requiring a tap on the day list.
    const item=makeDatedExercise(exercise.name,exercise.category,{exerciseId:exercise.id,timedMode:timedExerciseMode(exercise.id,exercise.movementPattern)});
    setSwitchingExercise(true);
    try{
      if(await writeDay(day,(rows,manual)=>{
        const found=datedExercises(day,{[day]:rows},manual).find(r=>exerciseKey(r.exerciseName)===exerciseKey(item.exerciseName));
        if(found){item.id=found.id;return rows;}
        return [...rows,item];
      })&&alive.current)openExercise(item);
    }finally{if(alive.current)setSwitchingExercise(false);}
  }

  async function addSelectedExercises() {
    const selectedExercises = allExercises.filter((exercise) => librarySelection.includes(exercise.id));
    if(!await addWorkoutExercises(
      selectedDay.id,
      selectedExercises.map((exercise) => ({ exerciseName: exercise.name, category: exercise.category, exerciseId:exercise.id,timedMode:timedExerciseMode(exercise.id,exercise.movementPattern) }))
    ))return;
    setLibrarySelection([]);
    setMode("log");
  }

  async function persistManualSet(key: string, change: SetChange, durable?:Parameters<typeof saveManualSetChange>[5],beforeWrite?:Parameters<typeof saveManualSetChange>[6]) {
    if (!manualSetsReady || busy.current || dateWrites.current) return false;
    busy.current = true;
    setManualSetBusy(true);
    try {
      const [day]=splitSessionKey(key);
      let first=false;
      const next = await saveManualSetChange(appStorage, ownerId, key, change,change.type==="toggle"&&!trackSets[key]?.some(x=>x.id===change.id&&!x.completed)?undefined:()=>{first=true;},durable,beforeWrite);
      if(first&&alive.current&&day===localDay()&&Platform.OS==="web"){
        const scope="account:"+ownerId, committedNow=Date.now();
        void (async()=>{
          if(!readWorkoutClock(await appStorage.getItem(workoutClockKey(scope))).autoStart)return;
          const [native,strength,activity,timed]=await Promise.all([
            ownerNativeStore.load(ownerId),loadImportedStrength(ownerId).then(importedStrengthBrowse),
            loadAccountActivities(ownerId),appStorage.getItem(timedScopeKey(scope)).then(decodeTimedHistory)
          ]);
          if(!alive.current||activity.incomplete||native.rows.some(r=>r.date===day)||strength.some(r=>r.date===day)||
            activity.rows.some(r=>r.date===day)||fitNotesSummary?.recentSessions.some(r=>r.date.slice(0,10)===day)||
            Object.entries(timed).some(([k,sets])=>splitSessionKey(k)[0]===day&&sets.some(r=>r.complete)))return;
          await autoStartWorkoutClock(appStorage,scope,day,localDay,committedNow);
        })().catch(()=>{}); // A timer failure must not turn a committed set into a failed save.
      }
      setTrackSets(next);
      setManualSetStatus("");
      return true;
    } catch {
      setManualSetStatus("This change was not saved. Your saved sets were left unchanged; reload before retrying.");
      return false;
    } finally {
      busy.current = false;
      setManualSetBusy(false);
    }
  }

  async function saveTrackSet() {
    if (!selectedExercise || !currentSessionKey) return;
    const fields = { weightLb: currentDraftWeight, reps: currentDraftReps };
    if(!Number.isFinite(fields.weightLb)||fields.weightLb<0||!Number.isSafeInteger(fields.reps)||fields.reps<1){
      setManualSetStatus("Enter a nonnegative weight and at least one whole rep.");return;
    }
    const edited=currentSlots.find(row=>row.id===currentEditingSetId||row.set?.id===currentEditingSetId);
    const planned=currentEditingSetId?edited:currentSlots.find(row=>!row.set&&row.plan?.durationSeconds===undefined);
    const change: SetChange = edited?.set
      ? { type: "edit", id: edited.set.id, fields }
      : { type: "add", set: { id: planned?.id??(globalThis.crypto?.randomUUID?.() ?? `${selectedExercise.id}-${Date.now()}-${Math.random().toString(36).slice(2)}-${insertionSequence.current++}`), ...fields, comment:planned?.plan?.note, completed: !currentEditingSetId } };

    if (await persistManualSet(currentSessionKey, change)) {
      setEditingSetId((current) => ({ ...current, [currentSessionKey]: null }));
      setConfirmRemoveSet(false);
      if(!currentEditingSetId){
        const plan=currentSlots.find(slot=>!slot.set&&slot.id!==planned?.id)?.plan;
        if(plan&&!("durationSeconds" in plan&&plan.durationSeconds!==undefined)){
          const preparedWeight=plan.weightLb??previousHistoryRows[0]?.sets[0]?.weightLb;
          const preparedReps=plan.reps??previousHistoryRows[0]?.sets[0]?.reps;
          setDraftWeight(draft=>({...draft,[currentSessionKey]:preparedWeight===undefined?"":String(Number(preparedWeight.toFixed(2)))}));
          setDraftReps(draft=>({...draft,[currentSessionKey]:preparedReps?String(preparedReps):""}));
        }
        advanceSuperset(selectedExercise.id);
      }
    }
  }

  function advanceSuperset(current:string){
    const group=selectedSupersets.find(group=>group.exerciseIds.includes(current));
    const present=group?.exerciseIds.filter(id=>selectedDay.exercises.some(item=>item.id===id))??[];
    if(present.length<2)return;
    const next=selectedDay.exercises.find(item=>item.id===present[(present.indexOf(current)+1)%present.length]);
    if(next)openExercise(next);
  }

  async function removeEditedSet() {
    if (!currentSessionKey || !currentEditingSetId || !confirmRemoveSet) return;
    if (await persistManualSet(currentSessionKey, { type: "delete", id: currentEditingSetId })) {
      setEditingSetId((current) => ({ ...current, [currentSessionKey]: null }));
      setConfirmRemoveSet(false);
    }
  }

  function resolvePlan(plan:FitPlanSet){
    return {weightLb:plan.weightLb??previousHistoryRows[0]?.sets[0]?.weightLb,
      reps:plan.reps??previousHistoryRows[0]?.sets[0]?.reps};
  }

  function selectExerciseSlot(slot:typeof currentSlots[number],allowDeselect=false) {
    setConfirmRemoveSet(false);
    if(!currentSessionKey||slot.plan?.durationSeconds!==undefined&&!slot.set)return;
    const id=slot.set?.id??slot.id;
    if(allowDeselect&&currentEditingSetId===id){clearTrackDraft();return;}
    const values=slot.set??(slot.plan?resolvePlan(slot.plan):undefined);
    if(!values)return;
    setEditingSetId(current=>({...current,[currentSessionKey]:id}));
    setDraftWeight(current=>({...current,[currentSessionKey]:values.weightLb===undefined?"":String(Number(values.weightLb.toFixed(2)))}));
    setDraftReps(current=>({...current,[currentSessionKey]:values.reps===undefined?"":String(values.reps)}));
  }

  async function completeExerciseSlot(slot:typeof currentSlots[number]){
    if(!currentSessionKey||!selectedExercise)return;
    const day=selectedDateIso,id=selectedExercise.id,scope=promptScope;
    let nextId:string|null=null;
    const receipt:Parameters<typeof saveManualSetChange>[5]=(prior,next)=>{
      if(day!==localDay()||!scope||!(slot.plan))return;
      const slots=(exercise:WorkoutExercise,sets:typeof trackSets)=>{
        const item=exercise as DatedExercise;
        if(item.timedMode)return [];
        const plan=item.routineSets??item.copiedSets??[];
        return fitPlanSlots(plan,sets[makeSessionKey(day,item.exerciseName)]??[],undefined,!!item.copiedSets?.some(r=>r.unit))
          .map(r=>({id:r.id,plan:r.plan,complete:r.set?.completed===true}));
      };
      nextId=nextPlannedExercise(id,slot.id,slots(selectedExercise,prior),slots(selectedExercise,next),
        selectedDay.exercises.map(row=>({id:row.id,slots:slots(row,next)})));
    };
    let saved=false;
    if(slot.set){
      saved=await persistManualSet(currentSessionKey,{type:"toggle",id:slot.set.id},receipt);
    }else{
      if(!slot.plan||slot.plan.durationSeconds!==undefined)return;
      const {weightLb,reps}=resolvePlan(slot.plan);
      if(weightLb===undefined||reps===undefined||reps<1){selectExerciseSlot(slot);setManualSetStatus("Enter weight and reps before marking this set complete.");return;}
      saved=await persistManualSet(currentSessionKey,{type:"add",set:{id:slot.id,weightLb,reps,completed:true,comment:slot.plan.note}},receipt);
    }
    if(saved&&nextId&&alive.current&&scopeRef.current===scope&&!offered.current.has(scope)){
      offered.current.add(scope);
      setNextPrompt({scope,id:nextId});
    }
  }

  function clearTrackDraft() {
    setConfirmRemoveSet(false);
    if (!selectedExercise || !currentSessionKey) return;
    const previousRow = previousHistoryRows[0];
    const fallbackWeight = currentSets[currentSets.length - 1]?.weightLb ?? previousRow?.sets[0]?.weightLb ?? selectedExercise.weightLb;
    const fallbackReps = currentSets[currentSets.length - 1]?.reps ?? previousRow?.sets[0]?.reps ?? parseReps(selectedExercise.reps);

    setEditingSetId((current) => ({ ...current, [currentSessionKey]: null }));
    setDraftWeight((current) => ({ ...current, [currentSessionKey]: String(Number(fallbackWeight.toFixed(2))) }));
    setDraftReps((current) => ({ ...current, [currentSessionKey]: fallbackReps>0?String(fallbackReps):"" }));
  }

  function deleteCurrentExercise() {
    if (!selectedExercise) return;
    Alert.alert("Delete Exercise", "Remove this exercise from today's workout?", [
      {
        text: "Cancel",
        style: "cancel",
        onPress: () => setExerciseMenuOpen(false)
      },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await removeWorkoutExercise(selectedDay.id, selectedExercise.id);
          setExerciseMenuOpen(false);
          setSelectedExerciseId(null);
          setMode("log");
        }
      }
    ]);
  }

  async function toggleSetComplete(exerciseName: string, setId: string) {
    await persistManualSet(makeSessionKey(selectedDateIso, exerciseName), { type: "toggle", id: setId });
  }

  async function moveSelectedWorkout(direction: "up" | "down") {
    if (workoutSelection.length !== 1) return;
    await writeDay(selectedDateIso,(rows)=>{
      const from=rows.findIndex(x=>x.id===workoutSelection[0]);
      const to=from+(direction==="up"?-1:1);
      if(from<0||to<0||to>=rows.length)return rows;
      [rows[from],rows[to]]=[rows[to],rows[from]];return rows;
    });
  }

  async function deleteSelectedExercises() {
    for (const exerciseId of workoutSelection) {
      await removeWorkoutExercise(selectedDay.id, exerciseId);
    }
    setWorkoutSelection([]);
  }

  function createSuperset() {
    if (workoutSelection.length < 2) return;
    const nextSuperset: SupersetGroup = {
      id: `superset-${Date.now()}`,
      name: `Superset ${selectedSupersets.length + 1}`,
      exerciseIds: workoutSelection
    };
    setSupersetsByDay((current) => ({ ...current, [selectedDay.id]: [...(current[selectedDay.id] ?? []), nextSuperset] }));
    setWorkoutSelection([]);
  }

  function resetNewExerciseForm() {
    setNewExerciseName("");
    setNewExerciseNotes("");
    setNewExerciseCategory("Abs");
    setNewExerciseType("Weight and Reps");
    setNewExerciseUnit("Default (lbs)");
  }

  function saveNewExercise(saveAndNew: boolean) {
    const trimmedName = newExerciseName.trim();
    if (!trimmedName) return;

    const nextExercise: ExerciseDefinition = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      aliases: [],
      category: newExerciseCategory,
      movementPattern: newExerciseType,
      primaryMuscles: [newExerciseCategory],
      secondaryMuscles: newExerciseNotes ? [newExerciseNotes] : [],
      targetChart: [{ muscle: newExerciseCategory, percent: 100 }],
      whyItWorks: newExerciseNotes || `${trimmedName} is tracked as a custom PulsePilot exercise.`,
      substitutions: []
    };

    setCustomExercises((current) =>
      [...current, nextExercise].sort((left, right) => left.name.localeCompare(right.name))
    );

    if (saveAndNew) {
      resetNewExerciseForm();
      return;
    }

    resetNewExerciseForm();
    setSelectedCategory(newExerciseCategory);
    setMode("categories");
  }

  function renderLogScreen() {
    const canChangeDay=!dateBusy&&!manualSetBusy&&!workoutSelection.length;
    const priorSkip=nearestOccupiedDate(occupied,selectedDateIso,-1),nextSkip=nearestOccupiedDate(occupied,selectedDateIso,1);
    const goPrevious=()=>{if(canChangeDay){const target=skipEmpty?priorSkip:toIsoDate(previousDate);if(target)openLogDate(target);}};
    const goNext=()=>{if(canChangeDay){const target=skipEmpty?nextSkip:toIsoDate(nextDate);if(target)openLogDate(target);}};
    const skipNotice=skipEmpty?skipDayNotice(skipStatus,priorSkip,nextSkip):null;
    return (
      <ScreenContainer padded={false}>
        <FitSwipeDay previous={goPrevious} next={goNext} enabled={!skipEmpty||skipStatus==="ready"}>
        <FitDayBar label={getRelativeDayLabel(selectedDate)} onToday={()=>openLogDate(localDay())}
          workout={{scope:"account:"+ownerId,date:selectedDateIso,shareRows:browseRows}}
          previous={{label:"Previous workout date",icon:"chevron-back",action:goPrevious,disabled:!canChangeDay||Boolean(skipEmpty&&!priorSkip)}}
          next={{label:"Next workout date",icon:"chevron-forward",action:goNext,disabled:!canChangeDay||Boolean(skipEmpty&&!nextSkip)}}
          calendar={{label:"Calendar",icon:"calendar-outline",action:()=>openBrowser()}}
          add={{label:"Add Exercise",icon:"add",action:()=>openLibrary(),disabled:dateBusy||manualSetBusy}}
          menu={[
            {label:"Set preview",icon:"list-outline",action:()=>setShowPreviewSettings(true),disabled:!dayPreview.ready||!canChangeDay},
            {label:"Settings",icon:"settings-outline",action:()=>router.push("/settings")},
            {label:"Copy workout from another date",icon:"copy-outline" as const,action:()=>openBrowser("log",{copy:true}),disabled:dateBusy},
            {label:"Body Tracker",icon:"body-outline",action:()=>setMode("body")},
            {label:"Analysis",icon:"analytics-outline",action:()=>setMode("analysis")},
            {label:"Routines",icon:"list-outline",action:()=>openRoutines()},
            {label:"Jump to date",icon:"calendar-number-outline",action:()=>setJumpOpen(!jumpOpen)},
            ...(Platform.OS==="web"?[{label:"Imported backup history",action:()=>setMode("native-history" as const)}]:[])
          ]}>
          {jumpOpen&&Platform.OS==="web" ? createElement("input",{type:"date","aria-label":"Workout date",value:selectedDateIso,
            onChange:(e:{currentTarget:HTMLInputElement})=>openLogDate(e.currentTarget.value)}) : null}
        </FitDayBar>
        {skipNotice?<Text accessibilityLiveRegion="polite" style={styles.placeholderText}>{skipNotice}</Text>:null}
        {showPreviewSettings?<FitDayPreviewSettings preview={dayPreview.value} onSave={dayPreview.save} onClose={()=>setShowPreviewSettings(false)}/>:null}
        {diaryMessage?<Text style={styles.placeholderText} accessibilityLiveRegion="polite">{diaryMessage}</Text>:null}
        {workoutSelection.length ? (
          <Card>
            <View style={styles.selectionToolbar}>
              <Text style={styles.selectionCount}>
                {workoutSelection.length} exercise{workoutSelection.length === 1 ? "" : "s"} selected
              </Text>
              <View style={styles.selectionActions}>
                <Pressable onPress={() => setWorkoutSelection(selectedDay.exercises.map((exercise) => exercise.id))} style={styles.smallActionButton}>
                  <Text style={styles.smallActionButtonText}>Select All</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (workoutSelection.length === 1) {
                      setReplaceTargetExerciseId(workoutSelection[0]);
                      setMode("categories");
                    }
                  }}
                  style={styles.smallActionButton}
                >
                  <Text style={styles.smallActionButtonText}>Replace</Text>
                </Pressable>
                <Pressable onPress={createSuperset} style={styles.smallActionButton}>
                  <Text style={styles.smallActionButtonText}>Superset</Text>
                </Pressable>
                <Pressable onPress={() => moveSelectedWorkout("up")} style={styles.smallActionButton}>
                  <Text style={styles.smallActionButtonText}>Up</Text>
                </Pressable>
                <Pressable onPress={() => moveSelectedWorkout("down")} style={styles.smallActionButton}>
                  <Text style={styles.smallActionButtonText}>Down</Text>
                </Pressable>
                <Pressable onPress={deleteSelectedExercises} style={styles.deleteActionButton}>
                  <Text style={styles.deleteActionButtonText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </Card>
        ) : null}

        {importedStrengthCards.length?<>
          {importedStrengthCards.map(([key,group])=><View key={key} testID="workout-exercise-table" style={styles.workoutTable}>
            <Pressable accessibilityRole="button" accessibilityLabel={group.name}
              onPress={()=>openBrowser("log",{exercise:{key,tab:"Track"}})} style={{gap:5}}>
              <View style={styles.workoutTableHeader}>
                <Text style={[styles.exerciseCardTitle,{flex:1}]}>{group.name}</Text>
                <FitProgress done={group.rows.filter(row=>row.completed!==false&&!row.summaryOnly).length}
                  total={group.rows.filter(row=>!row.summaryOnly).length}/>
              </View>
              {visibleDaySets(group.rows,dayPreview.value).map(({item:row,index:i})=><View key={i} style={styles.setRow}>
                <Text style={styles.setRowText}>{row.weight===undefined?"":`${row.unit==="kg"?displayLoad(row.weight,"lb"):row.weight} lb`}</Text>
                <Text style={styles.setRowText}>{row.reps!==undefined?`${row.reps} reps`:row.seconds!==undefined?`${row.seconds} seconds`:row.detail??"Set details unavailable"}</Text>
              </View>)}
              <FitMoreSets shown={dayPreview.value.limit} total={group.rows.length}/>
            </Pressable>
          </View>)}
        </>:exactLegacy ? <Card>
          <Text accessibilityRole="header" style={styles.cardTitle}>Imported workout summary on {formatHistoryLabel(selectedDateIso)}</Text>
          <Text style={styles.placeholderText}>This older import has exercises and totals, not individual sets.</Text>
          {exactLegacy.exercises.map((e,i)=><Text key={i} style={styles.exerciseCardTitle}>{e.exerciseName} · {e.setCount} sets</Text>)}
        </Card>:null}

        {activities.incomplete?<Text accessibilityLiveRegion="polite" style={styles.placeholderText}>Some local activity history could not be read. No history was changed.</Text>:null}
        {selectedActivities.length ? <Card>
          <Text accessibilityRole="header" style={styles.cardTitle}>Imported activities on {formatHistoryLabel(selectedDateIso)}</Text>
          <Text style={styles.placeholderText}>These completed activity summaries stay separate from strength sets and from each other across formats.</Text>
          {selectedActivities.slice(0,activityPage*20).map(row=><View key={row.key} style={styles.modeBodySpacing}>
            <Text style={styles.setRowText}>{activityDescription(row)}</Text>
          </View>)}
          {selectedActivities.length>activityPage*20?<Pressable accessibilityRole="button" onPress={()=>setActivityPage(page=>page+1)}><Text style={styles.exerciseCardTitle}>Show more imported activities</Text></Pressable>:null}
        </Card>:null}
        {!selectedDay.exercises.length ? (
          !selectedNative.length&&!strengthSetsForDay.length&&!exactLegacy&&!selectedActivities.length?<FitEmpty
            start={{label:"Start New Workout",icon:"add",action:()=>openLibrary(),disabled:!diaryReady||dateBusy}}
            copy={{label:"Copy Previous Workout",icon:"copy-outline",action:()=>openBrowser("log",{copy:true}),disabled:dateBusy}}/>:null
        ) : (
          <>
            {selectedSupersets.length ? (
              <Card>
                <Text style={styles.cardTitle}>Supersets</Text>
                {selectedSupersets.map((superset) => (
                  <View key={superset.id} style={styles.supersetBlock}>
                    <Text style={styles.supersetTitle}>{superset.name}</Text>
                    {superset.exerciseIds.map((exerciseId) => {
                      const match = selectedDay.exercises.find((exercise) => exercise.id === exerciseId);
                      return match ? (
                        <Text key={exerciseId} style={styles.supersetExercise}>
                          {match.exerciseName}
                        </Text>
                      ) : null;
                    })}
                  </View>
                ))}
              </Card>
            ) : null}

              {selectedDay.exercises.map((exercise) => {
                const isSelected = workoutSelection.includes(exercise.id);
                const sessionKey = makeSessionKey(selectedDateIso, exercise.exerciseName);
                const sets = trackSets[sessionKey] ?? [];
                const planned=(exercise as DatedExercise).routineSets??(exercise as DatedExercise).copiedSets??[];
                const slots=fitPlanSlots(planned,sets,undefined,Boolean((exercise as DatedExercise).copiedSets?.some(r=>r.unit)));
                const cardio=(exercise as DatedExercise).timedMode;
                const intervals=[...((exercise as DatedExercise).copiedTimed??[]),...(timedHistory[sessionKey]??[])];
                return (
                  <View key={exercise.id} testID="workout-exercise-table" style={[styles.exerciseCard, isSelected && styles.exerciseCardSelected]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={exercise.exerciseName} accessibilityState={{selected:isSelected}}
                      onPress={() => {
                        if (workoutSelection.length) {
                          toggleWorkoutSelection(exercise.id);
                          return;
                        }
                        openExercise(exercise);
                      }}
                      onLongPress={() => toggleWorkoutSelection(exercise.id)}
                      style={styles.exerciseCardContent}
                    >
                      <View style={styles.exerciseCardTextColumn}>
                        <View style={styles.workoutTableHeader}>
                          <Text style={[styles.exerciseCardTitle,{flex:1}]}>{exercise.exerciseName}</Text>
                          <FitProgress done={cardio?intervals.filter(set=>set.complete).length:sets.filter(set=>set.completed).length} total={cardio?intervals.length:slots.length}/>
                        </View>
                      {!workoutSelection.length?<>
{cardio?intervals.length?visibleDaySets(intervals,dayPreview.value).map(({item:interval,index:i})=><View key={interval.id} style={styles.setRow}><Text style={styles.setRowText}>{i+1}</Text><Text style={styles.setRowText}>{interval.meters!==undefined?timedDistance(interval.meters,"mi")+" mi":""}</Text><Text style={styles.setRowText}>{formatTimedDuration(interval.seconds)}</Text></View>):<Text style={styles.placeholderText}>No sets logged yet</Text>:null}
                      {!cardio&&!slots.length?<Text style={styles.placeholderText}>No sets logged yet</Text>:null}
                      {!cardio&&slots.length>0&&!sets.length?<Text style={styles.placeholderText}>Planned sets · not logged</Text>:null}
                      {!cardio&&visibleDaySets(slots,dayPreview.value).map(({item:slot,index:i})=><View key={slot.id} style={styles.setRow}>
                        <Text style={styles.setRowText}>{i+1}</Text>
                        <Text style={styles.setRowText}>{slot.set?`${slot.set.weightLb.toFixed(1)} lbs`:slot.plan?.durationSeconds!==undefined?`${slot.plan.durationSeconds} seconds`:slot.plan?.weight!==undefined?`${formatFitWeight(slot.plan.weight)} ${slot.plan.unit}`:slot.plan?.weightLb===undefined?"Use previous weight":`${formatFitWeight(slot.plan.weightLb)} lbs`}</Text>
                        <Text style={styles.setRowText}>{slot.set?`${slot.set.reps} reps`:slot.plan?.durationSeconds!==undefined?"":slot.plan?.reps===undefined?"Use previous reps":`${slot.plan.reps} reps`}</Text>
                      </View>)}
<FitMoreSets shown={dayPreview.value.limit} total={cardio?intervals.length:slots.length}/>
</>:null}
                      </View>

                    </Pressable>
                  </View>
                );
              })}
          </>
        )}
        </FitSwipeDay>
      </ScreenContainer>
    );
  }

  function renderExerciseMenu() {
    if (!selectedExercise) return null;

    return (
      <>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Exercise options" onPress={() => setExerciseMenuOpen(true)} style={styles.exerciseOptionsButton}>
          <Text style={{ fontSize: 20 }}>{"\u00B7\u00B7\u00B7"}</Text>
        </TouchableOpacity>

        <Modal
          visible={exerciseMenuOpen}
          transparent
          animationType="none"
          onRequestClose={() => setExerciseMenuOpen(false)}
        >
          <TouchableWithoutFeedback onPress={() => setExerciseMenuOpen(false)}>
            <View style={{ flex: 1 }}>
              <TouchableWithoutFeedback>
                <View style={{
                  position: "absolute",
                  top: 60,
                  right: 16,
                  backgroundColor: "white",
                  borderRadius: 10,
                  paddingVertical: 8,
                  minWidth: 180,
                  shadowColor: "#000",
                  shadowOpacity: 0.18,
                  shadowRadius: 12,
                  elevation: 20
                }}>
                  <TouchableOpacity onPress={() => { openBrowser("exercise",{exercise:{key:exerciseKey(selectedExercise.exerciseName),tab:"History"}}); }}
                    style={{ paddingVertical: 14, paddingHorizontal: 20 }}>
                    <Text style={{ fontSize: 15 }}>View History</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { openBrowser("exercise",{exercise:{key:exerciseKey(selectedExercise.exerciseName),tab:"Graph"}}); }}
                    style={{ paddingVertical: 14, paddingHorizontal: 20 }}>
                    <Text style={{ fontSize: 15 }}>View Graph</Text>
                  </TouchableOpacity>
                  <FitListRow name="Stats" onPress={()=>openBrowser("exercise",{exercise:{key:exerciseKey(selectedExercise.exerciseName),tab:"Stats"}})}/>
                  <FitListRow name="Goals" onPress={()=>openBrowser("exercise",{exercise:{key:exerciseKey(selectedExercise.exerciseName),tab:"Goals"}})}/>
                  <TouchableOpacity onPress={() => {setExerciseMenuOpen(false);setMode("exercise-tools");}}
                    style={{paddingVertical:14,paddingHorizontal:20}}>
                    <Text style={{fontSize:15}}>Workout Tools</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    setExerciseMenuOpen(false);
                    Alert.alert("Delete Exercise", "Remove this exercise from today?", [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: async () => {
                          await removeWorkoutExercise(selectedDay.id, selectedExercise.id);
                          setSelectedExerciseId(null);
                          setMode("log");
                        }
                      }
                    ]);
                  }} style={{ paddingVertical: 14, paddingHorizontal: 20 }}>
                    <Text style={{ fontSize: 15, color: "#E53E3E" }}>Delete Exercise</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      </>
    );
  }

  async function reorderDrawer(scope:string,expected:readonly string[],next:readonly string[]){
    if(!drawerOrderLockAvailable()||!alive.current||scope!==reorderScopeRef.current||dateWrites.current||busy.current)return false;
    const target=selectedDateIso;
    const write=()=>writeDay(target,(rows,manual)=>{
      if(!drawerOrderLockAvailable()||!alive.current||scope!==reorderScopeRef.current||
        !sameWorkoutOrder(datedExercises(target,{[target]:rows},manual).map(row=>row.id),expected))
        throw Error("The workout changed. Reopen the drawer to try again.");
      const order=permuteWorkoutRows(rows,row=>row.id,expected,next);
      if(!order)throw Error("The workout order changed. No exercises were moved.");
      return order;
    });
    try{
      const [native,activity]=await Promise.all([ownerNativeStore.load(ownerId),loadAccountActivities(ownerId)]);
      if(native.rows.some(row=>row.date===target)||activity.incomplete||activity.rows.some(row=>row.date===target))return false;
      return await withAccountStrengthHistory(ownerId,async imported=>{
        if(!drawerOrderLockAvailable()||!alive.current||scope!==reorderScopeRef.current||imported.some(row=>row.date===target))return false;
        return write();
      });
    }catch{return false;}
  }

  function renderExerciseHeader(backToMode: ScreenMode) {
    if (!selectedExercise) return null;
    return <FitExerciseHeader title={selectedExercise.exerciseName} style={styles.exerciseHeaderBar}>
          {backToMode==="log"?<WorkoutExerciseNavigation current={selectedExercise.id} disabled={dateBusy||manualSetBusy} edgeOpener={mode==="exercise"?workoutDrawerEdge.opener:undefined}
              reorder={reorderScope?{scope:reorderScope,commit:reorderDrawer}:undefined}
              items={selectedDay.exercises.map(item=>({id:item.id,name:item.exerciseName,sets:(trackSets[makeSessionKey(selectedDateIso,item.exerciseName)]??[]).length+(timedHistory[makeSessionKey(selectedDateIso,item.exerciseName)]?.length??0)}))}
              onPick={id=>{const next=selectedDay.exercises.find(item=>item.id===id);if(next&&next.id!==selectedExercise.id)openExercise(next);}}
              onAdd={()=>openLibrary("exercise")} onHome={()=>setMode("log")}
              onGroup={selectedDay.exercises.length>=2?()=>{setWorkoutSelection([selectedExercise.id]);setMode("log");}:undefined}/>
            :null}
        <FitRestTimer owner={{kind:"account",id:restTimerOwnerId}} exerciseNoteKey={trackExerciseNoteKey(timedScope,selectedExercise.exerciseId,legacyManualLedgerName)}/>
        {mode==="exercise"&&backToMode==="log"?<FitTrackNotes scope={timedScope} exerciseId={selectedExercise.exerciseId} legacyManualLedgerName={legacyManualLedgerName} exerciseName={selectedExercise.exerciseName} weightIncrement={weightIncrement} disabled={dateBusy||manualSetBusy}/>:null}
        <Pressable accessibilityRole="button" accessibilityLabel="Records" onPress={()=>openBrowser("exercise",{exercise:{
          key:exerciseKey(selectedExercise.exerciseName),tab:"Records"
        }})} style={[styles.iconButton,styles.exerciseHeaderTarget]}><Text style={styles.iconButtonText}>★</Text></Pressable>
        {backToMode==="exercise"?<FitListRow name="Back to Track" onPress={()=>setMode("exercise")}/>:renderExerciseMenu()}
      </FitExerciseHeader>;
  }

  function renderExerciseMode() {
    if (!selectedExercise || !currentSessionKey) return null;

    const currentLabel = getRelativeDayLabel(selectedDate);

    const suggested=nextPrompt?.scope===promptScope?selectedDay.exercises.find(e=>e.id===nextPrompt.id):undefined;
    return (
      <SafeAreaView style={styles.exerciseSafeArea}>
        <View style={styles.exerciseRoot} {...workoutDrawerEdge.handlers}>
          {renderExerciseHeader("log")}
        {suggested?<FitNextExercise name={suggested.exerciseName} stay={()=>setNextPrompt(null)} open={()=>{setNextPrompt(null);openExercise(suggested);}}/>:null}
          <ScrollView contentContainerStyle={styles.exerciseScrollContent} keyboardShouldPersistTaps="handled">
            <FitTrackTabs tab="Track" onPick={tab=>{if(tab!=="Track")openBrowser("exercise",{exercise:{key:exerciseKey(selectedExercise.exerciseName),tab}});}} disabled={manualSetBusy}/>
            {showOneRepEstimate?<FitOneRepEstimate key={"1rm:"+currentSessionKey}/>:null}
            {maxStrength?<FitSetCalculator key={"setcalc:"+currentSessionKey} records={selectableMaxes}/>:null}
            {!currentTimedMode&&supportsPlateLoad(selectedExercise.exerciseId)?<FitPlateLoad key={currentSessionKey}/>:null}
            {currentTimedMode?timedReady?<FitTimedTrack key={currentSessionKey} current={currentTimedSets}
              previous={previousTimedSet(timedHistory,selectedDateIso,selectedExercise.exerciseName,currentTimedMode)}
              mode={currentTimedMode} unit={MANUAL_TIMED_DISTANCE_UNIT} save={async change=>{
                if(!alive.current||dateWrites.current||busy.current)return false;
                const copiedExercise=selectedExercise as DatedExercise;
                if("id" in change&&copiedExercise.copiedTimed?.some(r=>r.id===change.id))return saveCopiedTimed(selectedDateIso,copiedExercise,change);
                busy.current=true;setManualSetBusy(true);
                try{const next=await saveTimedChange(appStorage,timedScope,currentSessionKey,change);if(alive.current)setTimedHistory(next);return true;}
                finally{busy.current=false;if(alive.current)setManualSetBusy(false);}
              }}/>:<Text style={styles.placeholderText}>Timed workout history is unavailable.</Text>:<>
            <View style={styles.trackEntry}>
              <FitNumber label="Weight (lb)" field="Weight" value={weightText}
                change={value=>setDraftWeight(current=>({...current,[currentSessionKey]:value}))}
                step={delta=>setDraftWeight(current=>{
                  const next=weightIncrement?.value?stepWeightDraft(current[currentSessionKey]??weightText,weightIncrement.value,delta)
                    :String(Math.max(0,(Number.isFinite(currentDraftWeight)?currentDraftWeight:0)+delta));
                  return next===null?current:{...current,[currentSessionKey]:next};
                })}
                disabled={manualSetBusy}/>
              <FitNumber label="Reps" field="Reps" value={repsText}
                change={value=>setDraftReps(current=>({...current,[currentSessionKey]:value}))}
                step={delta=>setDraftReps(current=>({...current,[currentSessionKey]:String(Math.max(1,(Number.isFinite(currentDraftReps)?currentDraftReps:0)+delta))}))}
                disabled={manualSetBusy}/>
              <View style={styles.bottomActionRow}>
                <Pressable accessibilityRole="button" disabled={!manualSetsReady||manualSetBusy||dateBusy} onPress={saveTrackSet} style={[styles.addSetButton,{flex:1}]}>
                  <Text style={styles.addSetButtonText}>{currentEditingSetId?"Update set":"Save set"}</Text>
                </Pressable>
                {currentSets.some(set=>set.id===currentEditingSetId)?<Pressable accessibilityRole="button" disabled={manualSetBusy}
                  onPress={confirmRemoveSet?removeEditedSet:()=>setConfirmRemoveSet(true)} style={[styles.secondaryActionButton,{flex:1}]}>
                  <Text style={styles.secondaryActionButtonText}>{confirmRemoveSet?"Confirm delete set":"Delete set"}</Text>
                </Pressable>:<Pressable accessibilityRole="button" onPress={()=>{
                  setDraftWeight(current=>({...current,[currentSessionKey]:""}));
                  setDraftReps(current=>({...current,[currentSessionKey]:""}));
                }} disabled={manualSetBusy} style={[styles.secondaryActionButton,{flex:1}]}>
                  <Text style={styles.secondaryActionButtonText}>Clear</Text>
                </Pressable>}
              </View>
              {currentEditingSetId?<FitListRow name="Cancel edit" onPress={clearTrackDraft}/>:null}
            </View>
            <View testID="track-set-table" style={styles.workoutTable}>
              <Text style={[styles.currentSessionLabel,styles.workoutTableBanner]}>{currentLabel}</Text>
              {manualSetStatus?<Text style={styles.trackStatus} accessibilityLiveRegion="polite">{manualSetStatus}</Text>:null}
              {!currentSlots.length ? (
                <Text style={styles.trackStatus}>No sets logged yet.</Text>
              ) : (
                currentSlots.map((slot,index)=>{
                  const set=slot.set;const plan=slot.plan;const reading=set??(plan?resolvePlan(plan):undefined);
                  const timed=(!set&&plan?.durationSeconds!==undefined);
                  const active=(set?.id??slot.id)===currentEditingSetId;
                  return <View key={slot.id} style={[styles.currentSetRow,active&&{backgroundColor:table.header}]}>
                    {set?<FitSetNote value={set.comment} disabled={manualSetBusy} onSave={comment=>persistManualSet(currentSessionKey,{type:"comment",id:set.id,comment})}/>:null}
                    <Pressable accessibilityRole="button" accessibilityLabel={`Edit set ${index+1}`} disabled={manualSetBusy||timed}
                      aria-pressed={active} accessibilityState={{selected:active}} onPress={()=>selectExerciseSlot(slot,true)} style={styles.currentSetMain}>
                      <Text style={styles.currentSetText}>{index+1}</Text>
                      <Text style={styles.currentSetText}>{timed?`${plan?.durationSeconds} seconds`:reading?.weightLb===undefined?"Set weight":`${reading.weightLb.toFixed(1)} lbs`}</Text>
                      {!timed?<Text style={styles.currentSetText}>{reading?.reps===undefined?"Set reps":`${reading.reps} reps`}</Text>:null}
                    </Pressable>
                    <FitCompletion number={index+1} complete={set?.completed===true} disabled={manualSetBusy||timed} onPress={()=>void completeExerciseSlot(slot)}/>
                  </View>;
                })
              )}
            </View>
            </>}
          </ScrollView>

        </View>
      </SafeAreaView>
    );
  }

  function renderExerciseToolsMode() {
    if (!selectedExercise) return null;

    return (
      <ScreenContainer>
        <Card>
          {renderExerciseHeader("exercise")}
          <View style={styles.modeBodySpacing}>
            <View style={styles.toolsBlock}>
              <Text style={styles.cardTitle}>Workout Tools</Text>
              {showOneRepEstimate?<FitOneRepEstimate key={"1rm:"+currentSessionKey}/>:null}
              {maxStrength?<FitSetCalculator key={"setcalc:"+currentSessionKey} records={selectableMaxes}/>:null}
              {!currentTimedMode&&supportsPlateLoad(selectedExercise.exerciseId)?<FitPlateLoad key={currentSessionKey}/>:null}
            </View>
          </View>
        </Card>
      </ScreenContainer>
    );
  }

  function renderCategoryDetail() {
    return (
      <ScreenContainer>
        <Card>
          <View style={styles.simpleTopBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="All categories" onPress={() => { setLibrarySelection([]); setMode("categories"); }} style={styles.iconButton}>
              <Text style={styles.iconButtonText}>{"\u2039"}</Text>
            </Pressable>
            <Text style={styles.simpleTopBarTitle}>{selectedCategory}</Text>
            <View style={styles.simpleTopBarSpacer} />
          </View>
          <FitExerciseSearch label={`Search ${selectedCategory}`} value={librarySearch} onChange={setLibrarySearch}/>
          {librarySelection.length ? (
            <View style={styles.selectionToolbar}>
              <Text style={styles.selectionCount}>{librarySelection.length} selected</Text>
              <Pressable onPress={addSelectedExercises} style={styles.smallActionButton}>
                <Text style={styles.smallActionButtonText}>Add Selected</Text>
              </Pressable>
            </View>
          ) : null}
          {!categoryExercises.length&&selectedCategory===FAVORITES_CATEGORY?<Text style={styles.placeholderText}>{librarySearch.trim()?"No favorite exercises match this search.":"No favorite exercises."}</Text>:null}
          {categoryExercises.map(exercise=><FitFavoriteExerciseRow key={exercise.id} exercise={exercise} favorites={favorites}
            selected={librarySelection.includes(exercise.id)} disabled={dateBusy||switchingExercise}
            onPress={()=>void handleExerciseLibraryTap(exercise)} onLongPress={()=>toggleLibrarySelection(exercise.id)}/>)}
        </Card>
      </ScreenContainer>
    );
  }

  function renderCategories() {
    return (
      <ScreenContainer>
        <Card>
          <FitPickerHeader title="All Exercises" back={{label:"Back from exercise library",icon:"chevron-back",action:()=>{
            if(!dateWrites.current)setMode(libraryReturn);
          }}} onRoutine={()=>openRoutines()} onAdd={()=>setMode("new-exercise")}
            routineItems={[
              {label:"All Exercises",action:()=>{setActiveRoutine(undefined);setLibrarySearch("");}},
              {label:"Create New Routine",icon:"add",action:()=>openRoutines("new")},
              ...routineChoices.map(entry=>({label:`Routine: ${entry.name}`,action:()=>openRoutines(entry.id)}))
            ]}/>
          <FitExerciseSearch label="Search all exercises" value={librarySearch} onChange={setLibrarySearch}/>
          {librarySearch.trim()?<>
            {!globalMatches.length?<Text style={styles.placeholderText}>No matching exercises.</Text>:null}
            {globalMatches.map(exercise=><FitFavoriteExerciseRow key={exercise.id} exercise={exercise} favorites={favorites} sub={exercise.category}
              disabled={dateBusy||switchingExercise} onPress={()=>void handleExerciseLibraryTap(exercise)}/>)}
          </>:null}
          {diaryMessage?<Text accessibilityLiveRegion="polite" style={styles.placeholderText}>{diaryMessage}</Text>:null}
          {favorites.error?<Text accessibilityLiveRegion="polite" style={styles.placeholderText}>{favorites.error}</Text>:null}
          {!librarySearch.trim()&&favorites.ids.size>0?<FitListRow name={FAVORITES_CATEGORY} icon="star" onPress={()=>{
            setSelectedCategory(FAVORITES_CATEGORY);setLibrarySearch("");setLibrarySelection([]);setMode("category-detail");
          }}/>:null}
          {!librarySearch.trim()?exerciseCategoryOrder.map(category=><FitListRow key={category} name={category} onPress={()=>{
            setSelectedCategory(category);setLibrarySearch("");setLibrarySelection([]);setMode("category-detail");
          }}/>):null}
        </Card>
      </ScreenContainer>
    );
  }

  async function applyRoutineDay(day:RoutineDay){
    if(!diaryReady||!day.exercises.length||activities.incomplete)return false;
    const target=selectedDateIso;
    if(Platform.OS==="web"){
      try{
        const [freshNative,freshActivities]=await Promise.all([ownerNativeStore.load(ownerId),loadAccountActivities(ownerId)]);
        if(freshNative.rows.some(row=>row.date===target)||freshActivities.incomplete||freshActivities.rows.some(row=>row.date===target))return false;
      }catch{return false;}
    }
    let ok=false;
    try{
      ok=await withAccountStrengthHistory(ownerId,async imported=>{
        if(!alive.current||imported.some(row=>row.date===target))return false;
        return await writeDay(target,(rows,manual)=>{
          if(datedExercises(target,{[target]:rows},manual).length||
            fitNotesSummary?.recentSessions.some(recent=>recent.date.slice(0,10)===target))throw Error("This date already has a workout. Nothing was overwritten.");
          return day.exercises.map(e=>makeDatedExercise(e.name,e.category,{exerciseId:e.id,sets:e.sets.length,routineSets:e.sets}));
        });
      });
    }catch{return false;}
    if(ok&&alive.current){setDiaryMessage(`${day.name} applied as planned. No sets were marked complete.`);setMode("log");}
    return ok;
  }

  function renderRoutines(){
    return <ScreenContainer><Card>
      <TrainingRoutineEditor scope={"account:"+ownerId} dateLabel={formatHistoryLabel(selectedDateIso)} choices={allExercises} initial={routineInitial}
        onSelect={setActiveRoutine} onBack={()=>{setRoutineInitial(undefined);setMode(routineReturnTo);}}
        onAllExercises={()=>{setActiveRoutine(undefined);setRoutineInitial(undefined);setLibrarySearch("");setMode("categories");}}
        onApply={applyRoutineDay} legacy={routines.some(r=>r.days.length)?<>
          <Text style={styles.cardTitle}>Existing weekly plan</Text>
          {routines.flatMap(r=>r.days).map(day=><FitListRow key={day.id} name={`Apply ${day.dayLabel} to this date`} disabled={dateBusy||!diaryReady}
            onPress={()=>{void applyRoutineDay({id:day.id,name:day.dayLabel,exercises:day.exercises.map(e=>({
              id:e.exerciseId??e.id,name:e.exerciseName,category:e.category,sets:[]
            }))});}}/>)}
        </>:null}/>
    </Card></ScreenContainer>;
  }

  function renderNewExercise() {
    return (
      <ScreenContainer>
        <Card>
          <View style={styles.simpleTopBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Add Exercise" onPress={() => setMode("categories")} style={styles.iconButton}>
              <Text style={styles.iconButtonText}>{"\u2039"}</Text>
            </Pressable>
            <Text style={styles.simpleTopBarTitle}>New Exercise</Text>
            <View style={styles.topBarActions}>
              <Pressable onPress={() => saveNewExercise(true)} style={styles.smallActionButton}>
                <Text style={styles.smallActionButtonText}>Save & New</Text>
              </Pressable>
              <Pressable onPress={() => saveNewExercise(false)} style={styles.smallActionButton}>
                <Text style={styles.smallActionButtonText}>Save</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Name</Text>
          <TextInput value={newExerciseName} onChangeText={setNewExerciseName} placeholder="Exercise name" placeholderTextColor={colors.muted} style={styles.searchInput} />
          <Text style={styles.fieldLabel}>Notes (Optional)</Text>
          <TextInput value={newExerciseNotes} onChangeText={setNewExerciseNotes} placeholder="Notes" placeholderTextColor={colors.muted} style={styles.searchInput} />
          <Text style={styles.fieldLabel}>Category</Text>
          <View style={styles.filterChipRow}>
            {exerciseCategoryOrder.map((category) => (
              <Pressable key={category} accessibilityRole="button" accessibilityState={{selected:newExerciseCategory === category}} onPress={() => setNewExerciseCategory(category)} style={[styles.rangeChip, newExerciseCategory === category && styles.rangeChipActive]}>
                <Text style={[styles.rangeChipText, newExerciseCategory === category && styles.rangeChipTextActive]}>{category}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Type</Text>
          <View style={styles.filterChipRow}>
            {["Weight and Reps", "Distance and Time", "Time Only"].map((option) => (
              <Pressable key={option} accessibilityRole="button" accessibilityState={{selected:newExerciseType === option}} onPress={() => setNewExerciseType(option)} style={[styles.rangeChip, newExerciseType === option && styles.rangeChipActive]}>
                <Text style={[styles.rangeChipText, newExerciseType === option && styles.rangeChipTextActive]}>{option}</Text>
              </Pressable>
            ))}
          </View>
          {newExerciseType==="Weight and Reps"?<><Text style={styles.fieldLabel}>Weight Unit</Text>
          <View style={styles.filterChipRow}>
            {["Default (lbs)", "Metric (kgs)", "Imperial (lbs)"].map((unit) => (
              <Pressable key={unit} accessibilityRole="button" accessibilityState={{selected:newExerciseUnit === unit}} onPress={() => setNewExerciseUnit(unit)} style={[styles.rangeChip, newExerciseUnit === unit && styles.rangeChipActive]}>
                <Text style={[styles.rangeChipText, newExerciseUnit === unit && styles.rangeChipTextActive]}>{unit}</Text>
              </Pressable>
            ))}
          </View>
          </>:null}
        </Card>
      </ScreenContainer>
    );
  }

  const historyCopyScope=mode==="calendar"&&reviewReturn==="exercise"&&selectedExercise&&currentSessionKey
    ?JSON.stringify([ownerId,selectedDateIso,selectedExercise.id,currentSessionKey,currentTimedMode]):null;
  const historyCopyRef=useRef(historyCopyScope);historyCopyRef.current=historyCopyScope;

  function canCopyHistoryFrom(row:BrowseSet,manual:LoggedSetHistory,plan:Journal,timed:TimedHistory){
    if(!historyCopyScope||!selectedExercise||!currentSessionKey||selectedDateIso>localDay()||row.date>localDay()||
      !plausibleHistoryCopy(row,selectedDateIso,currentTimedMode??"strength"))return false;
    const target=plan[selectedDateIso]?.find(e=>e.id===selectedExercise.id&&e.exerciseName===selectedExercise.exerciseName);
    const source=plan[row.date]?.find(e=>e.exerciseName===row.name);
    if(selectedExercise.exerciseId){
      if(target?.exerciseId!==selectedExercise.exerciseId||source?.exerciseId!==selectedExercise.exerciseId||
        target.timedMode!==currentTimedMode||source.timedMode!==currentTimedMode)return false;
    }else{
      // Legacy permits only the same literal manual session, with neither
      // date assigned to a structured exercise or a conflicting name.
      if(currentTimedMode||row.name!==selectedExercise.exerciseName||selectedExercise.id!=="logged:"+row.name||
        !manual[currentSessionKey]?.length||
        [row.date,selectedDateIso].some(day=>plan[day]?.some(e=>exerciseKey(e.exerciseName)===exerciseKey(row.name))))return false;
    }
    const key=makeSessionKey(row.date,row.name);
    if(currentTimedMode){
      const matches=[...(source?.copiedTimed??[]),...(timed[key]??[])].filter(set=>set.id===row.historySetId);
      return matches.length===1&&matchesTimedCopy(matches[0],row);
    }
    return row.unit==="lb"&&!!manual[key]?.some(set=>set.id===row.historySetId&&set.completed&&
      set.weightLb===row.weight&&set.reps===row.reps&&set.comment===row.detail);
  }
  function canCopyHistory(row:BrowseSet){return canCopyHistoryFrom(row,trackSets,journal,timedHistory);}

  async function copyHistory(items:readonly BrowseSet[]){
    const failure="The exercise or source sets changed. Reopen History to try again.";
    if(!historyCopyScope||!currentSessionKey||!alive.current||!validHistoryCopyBatch(items,canCopyHistory))throw Error(failure);
    const makeId=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
    const validate=async(manual:LoggedSetHistory,timed:TimedHistory)=>{
      const plan=readDatedJournal(await appStorage.getItem(dateWorkoutKey(ownerId)));
      if(!alive.current||historyCopyRef.current!==historyCopyScope||
        !validHistoryCopyBatch(items,row=>canCopyHistoryFrom(row,manual,plan,timed)))throw Error(failure);
    };
    if(currentTimedMode){
      if(!timedReady||!alive.current||busy.current||dateWrites.current)throw Error("The current workout is not ready.");
      busy.current=true;setManualSetBusy(true);
      try{
        const next=await withHistoryCopyLayoutFence(dateWorkoutKey(ownerId),()=>saveTimedChange(appStorage,timedScope,currentSessionKey,{type:"add-many",sets:items.map(r=>({
          id:makeId(),seconds:r.seconds!,meters:r.meters,complete:false,note:r.detail
        }))},freshTimed=>validate({},freshTimed)));
        if(alive.current)setTimedHistory(next);
      }finally{busy.current=false;if(alive.current)setManualSetBusy(false);}
    }else if(!await withHistoryCopyLayoutFence(dateWorkoutKey(ownerId),()=>persistManualSet(currentSessionKey,{type:"add-many",sets:items.map(r=>({
      id:makeId(),weightLb:r.weight!,reps:r.reps!,completed:false,comment:r.detail
    }))},undefined,freshManual=>validate(freshManual,{}))))throw Error(failure);
  }

  async function editHistory(row:BrowseSet,value:HistoryMeasurements){
    if(!alive.current||!validWorkoutDate(row.date)||dateWrites.current||busy.current)throw Error("The selected workout is not ready.");
    if(row.nativeStrengthId!==undefined){
      if(row.weight===undefined||row.reps===undefined||value.weight===undefined||value.reps===undefined)throw Error("This backup set has missing measurements.");
      const next=await ownerNativeStore.saveStrengthEdit(ownerId,{date:row.date,exercise:row.name,sourceSetId:row.nativeStrengthId,
        expected:{storedKg:row.weight,reps:row.reps,complete:row.completed!==false},patch:{storedKg:value.weight,reps:value.reps}});
      if(alive.current)setNativeRows(next.rows);
      return;
    }
    if(!row.historySetId)throw Error("This source does not allow editing.");
    const key=makeSessionKey(row.date,row.name);
    if(row.historySetKind==="timed"){
      if(!timedReady||row.seconds===undefined||value.seconds===undefined)throw Error("This set has missing measurements.");
      const copied=journal[row.date]?.find(r=>r.copiedTimed?.some(t=>t.id===row.historySetId));
      if(copied){if(!await saveCopiedTimed(row.date,copied,{type:"edit",id:row.historySetId,seconds:value.seconds,meters:value.meters,expected:{seconds:row.seconds,meters:row.meters}}))throw Error("Could not save the set.");return;}
      busy.current=true;setManualSetBusy(true);
      try{const next=await saveTimedChange(appStorage,timedScope,key,{type:"edit",id:row.historySetId,seconds:value.seconds,meters:value.meters,
        expected:{seconds:row.seconds,meters:row.meters}});if(alive.current)setTimedHistory(next);}
      finally{busy.current=false;if(alive.current)setManualSetBusy(false);}
      return;
    }
    if(row.historySetKind!=="strength"||row.weight===undefined||row.reps===undefined||value.weight===undefined||value.reps===undefined)
      throw Error("This set has missing measurements.");
    if(!await persistManualSet(key,{type:"edit",id:row.historySetId,fields:{weightLb:value.weight,reps:value.reps},
      expected:{weightLb:row.weight,reps:row.reps}}))throw Error("This set could not be updated. Reopen its history before retrying.");
  }

  function renderCalendar(){
    return <ScreenContainer>
      <WorkoutBrowser goalScope={"account:"+ownerId} rows={browseRows} initialDate={selectedDateIso} initialReviewDate={reviewDate} initialExercise={reviewExercise}
        incomplete={!diaryReady||activities.incomplete}
        manualTimedDistance={reviewReturn==="exercise"&&currentTimedMode==="distance-time"&&selectedExercise?{name:selectedExercise.exerciseName,unit:MANUAL_TIMED_DISTANCE_UNIT}:undefined}
        manualHistoryIdentity={reviewReturn==="exercise"&&selectedExercise?.exerciseId&&!currentTimedMode&&
          journal[selectedDateIso]?.some(e=>e.id===selectedExercise.id&&e.exerciseId===selectedExercise.exerciseId&&e.exerciseName===selectedExercise.exerciseName)
          ?{id:selectedExercise.exerciseId,name:selectedExercise.exerciseName,matches:row=>
            journal[row.date]?.some(e=>e.exerciseId===selectedExercise.exerciseId&&e.exerciseName===row.name&&!e.timedMode)===true
              &&trackSets[makeSessionKey(row.date,row.name)]?.some(set=>set.id===row.historySetId&&set.completed)===true}
          :undefined}
        exerciseShell={reviewReturn==="exercise"&&reviewExercise?renderExerciseHeader("log"):undefined}
        onTrack={reviewReturn==="exercise"?()=>setMode("exercise"):undefined}
        onNativeStrengthEdit={async change=>{
          if(!alive.current||change.date!==selectedDateIso)throw Error("Return to this workout day to edit the set.");
          const next=await ownerNativeStore.saveStrengthEdit(ownerId,change);
          if(alive.current)setNativeRows(next.rows);
        }}
        onHistoryEdit={editHistory} onHistoryCopy={copyHistory} canHistoryCopy={canCopyHistory}
        onClose={()=>setMode(reviewReturn)} onEditDay={openLogDate}
        onCopySource={browseCopy?copyWorkout:undefined}/>
    </ScreenContainer>;
  }

  if (mode === "analysis") return <ScreenContainer><FitWorkoutAnalysis key={ownerId+selectedDateIso} rows={browseRows} date={selectedDateIso} scope={"account:"+ownerId} back={()=>setMode("log")} openDay={openLogDate} incomplete={!diaryReady||activities.incomplete}/></ScreenContainer>;
  if (mode === "body") return <ScreenContainer><Card><FitBodyTracker key={ownerId} scope={"account:"+ownerId} day={selectedDateIso} manualWeight={weightHistory} onBack={()=>setMode("log")}/></Card></ScreenContainer>;
  if (mode === "native-history") return <ScreenContainer>
    <Card>
      <Pressable accessibilityRole="button" onPress={() => setMode("log")} style={styles.secondaryActionButton}>
        <Text style={styles.secondaryActionButtonText}>Back to training</Text>
      </Pressable>
      <NativeFitNotes accountId={ownerId} mode="history" store={ownerNativeStore}/>
    </Card>
  </ScreenContainer>;
  if (mode === "categories") return renderCategories();
  if (mode === "category-detail") return renderCategoryDetail();
  if (mode === "routines") return renderRoutines();
  if (mode === "new-exercise") return renderNewExercise();
  if (mode === "calendar") return renderCalendar();
  if (mode === "exercise") return renderExerciseMode();
  if (mode === "exercise-tools") return renderExerciseToolsMode();

  return renderLogScreen();
}

const table = workoutTableColors(colors);
const styles = StyleSheet.create({
  dateNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginBottom: spacing.sm
  },
  dateNavLabel: {
    flex: 1,
    textAlign: "center",
    color: colors.text,
    fontSize: 18,
    fontWeight: "800"
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  iconButtonText: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800"
  },
  secondaryActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  secondaryActionButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceMuted
  },
  secondaryActionButtonText: {
    color: colors.text,
    fontWeight: "700"
  },
  selectionToolbar: {
    gap: spacing.sm
  },
  selectionCount: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 16
  },
  selectionActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  smallActionButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surfaceMuted
  },
  smallActionButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  smallActionButtonText: {
    color: colors.text,
    fontWeight: "700"
  },
  smallActionButtonTextActive: {
    color: colors.surface
  },
  deleteActionButton: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.danger
  },
  deleteActionButtonText: {
    color: colors.surface,
    fontWeight: "800"
  },
  emptyStateText: {
    color: colors.muted,
    lineHeight: 22
  },
  linkButton: {
    alignSelf: "flex-start",
    marginTop: spacing.sm
  },
  linkButtonText: {
    color: colors.accent,
    fontWeight: "700"
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    marginBottom: spacing.sm
  },
  supersetBlock: {
    marginBottom: spacing.md,
    gap: spacing.xs
  },
  supersetTitle: {
    color: colors.accent,
    fontWeight: "800"
  },
  supersetExercise: {
    color: colors.text,
    lineHeight: 20
  },
  workoutTable: {
    backgroundColor: table.surface, borderColor: table.edge, borderWidth: 1.5, borderRadius: 5,overflow:"hidden",
  },
  workoutTableHeader: {
    flexDirection:"row",alignItems:"center",paddingHorizontal:8,paddingTop:6,paddingBottom:5,
    borderBottomWidth:1,borderBottomColor:table.rule,backgroundColor:table.header,
  },
  workoutTableBanner: {
    backgroundColor:table.header,paddingHorizontal:8,paddingVertical:6,
    borderBottomWidth:1,borderBottomColor:table.rule,
  },
  exerciseCard: {
    backgroundColor:table.surface,borderColor:table.edge,borderWidth:1.5,borderRadius:5,
    overflow:"hidden",
  },
  exerciseCardSelected: {
    backgroundColor: colors.surfaceMuted,borderColor: "#88A5FF",
  },
  exerciseCardContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md
  },
  exerciseCardTextColumn: {
    flex: 1
  },
  exerciseCardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: spacing.xs
  },
  placeholderText: {
    color: colors.muted,
    lineHeight: 20
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,paddingHorizontal:8,borderBottomWidth:1,borderBottomColor:table.rule,
  },
  setRowText: {
    color: colors.text,
    fontWeight: "700",
    flex: 1
  },
  setCheckButton: {
    width: 28,
    alignItems: "center",
    justifyContent: "center"
  },
  setCheckButtonText: {
    color: colors.accent,
    fontSize: 20,
    fontWeight: "800"
  },
  exerciseSafeArea: {
    flex: 1,
    backgroundColor: colors.background
  },
  exerciseRoot: {
    flex: 1
  },
  exerciseHeaderBar: {
    paddingHorizontal: spacing.md,
    paddingTop: 2,
    paddingBottom: 6
  },
  exerciseHeaderTarget: {width:44,height:44},
  exerciseOptionsButton: {minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},
  muscleMapWrap: {
    width: 55,
    marginHorizontal: 8,
    flexShrink: 0
  },
  exerciseMenuWrap: {
    position: "relative",
    zIndex: 1000
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  menuButtonText: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800"
  },
  menuModalBackdrop: {
    flex: 1
  },
  menuDropdown: {
    position: "absolute",
    right: spacing.md,
    top: spacing.xl * 2,
    zIndex: 1000,
    elevation: 10,
    backgroundColor: "white",
    borderRadius: 8,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    minWidth: 180,
    shadowOffset: { width: 0, height: 4 }
  },
  menuItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  menuItemText: {
    color: colors.text,
    fontWeight: "700"
  },
  menuItemDanger: {
    color: colors.danger
  },
  exerciseScrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: 32,
    gap: 8
  },
  trackEntry: {gap:6},
  trackStatus: {color:colors.text,padding:8,fontSize:13},
  dimReferenceCard: {
    opacity: 0.45
  },
  historyDateLabel: {
    color: colors.accent,
    fontWeight: "800",
    marginBottom: spacing.sm
  },
  readonlySetRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingVertical: spacing.xs
  },
  readonlySetText: {
    flex: 1,
    color: colors.text,
    fontWeight: "700"
  },
  currentSessionLabel: {
    color: colors.text,
    fontWeight: "800",
    marginBottom: spacing.sm
  },
  currentSetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal:6,borderBottomWidth:1,borderBottomColor:table.rule,
  },
  currentSetMain: {
    flex: 1,
    flexDirection: "row",
    gap: spacing.sm
  },
  currentSetText: {
    flex: 1,
    color: colors.text,
    fontWeight: "700"
  },
  fixedInputArea: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md
  },
  inputFieldsRow: {
    flexDirection: "row",
    gap: spacing.md
  },
  metricInputBlock: {
    flex: 1,
    gap: spacing.xs
  },
  metricInputLabel: {
    color: colors.muted,
    fontWeight: "700"
  },
  metricFieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  metricInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    color: colors.text,
    fontSize: 24,
    fontWeight: "800"
  },
  metricSuffix: {
    color: colors.text,
    fontWeight: "700"
  },
  bottomActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md
  },
  addSetButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  addSetButtonText: {
    color: colors.surface,
    fontWeight: "800"
  },
  cancelLink: {
    paddingVertical: spacing.sm
  },
  cancelLinkText: {
    color: colors.muted,
    fontWeight: "700"
  },
  modeBodySpacing: {
    gap: spacing.md
  },
  rangeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  rangeChip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted
  },
  rangeChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  rangeChipText: {
    color: colors.text,
    fontWeight: "700"
  },
  rangeChipTextActive: {
    color: "#FFFFFF"
  },
  graph: {
    minHeight: 180,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    marginTop: spacing.md
  },
  graphColumn: {
    flex: 1,
    minHeight: 140,
    justifyContent: "flex-end"
  },
  graphBar: {
    width: "100%",
    minHeight: 6,
    backgroundColor: colors.accent,
    borderRadius: radius.sm
  },
  toolsBlock: {
    gap: spacing.xs
  },
  toolText: {
    color: colors.text,
    lineHeight: 20
  },
  simpleTopBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md
  },
  simpleTopBarTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 20,
    fontWeight: "800"
  },
  simpleTopBarSpacer: {
    width: 36
  },
  topBarActions: {
    flexDirection: "row",
    gap: spacing.sm
  },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    color: colors.text,
    marginBottom: spacing.md
  },
  exerciseListRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md
  },
  exerciseListRowSelected: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm
  },
  exerciseListContent: {
    flex: 1,
    gap: spacing.xs
  },
  exerciseListRight: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs
  },
  exerciseTitle: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 16
  },
  aliasText: {
    color: colors.muted,
    lineHeight: 18
  },
  mutedLink: {
    color: colors.accent,
    fontWeight: "700"
  },
  rowMuscleMapWrap: {
    width: 50,
  },
  categoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  categoryRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  categoryRowText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 16
  },
  categoryDot: {
    width: 12,
    height: 12,
    borderRadius: 999
  },
  routineBlock: {
    gap: spacing.sm
  },
  routineDayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  routineDayTitle: {
    color: colors.text,
    fontWeight: "700"
  },
  routineDayCount: {
    color: colors.muted
  },
  filterChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md
  },
  fieldLabel: {
    color: colors.text,
    fontWeight: "800",
    marginBottom: spacing.xs
  },
  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
    gap: spacing.sm
  },
  calendarWeekHeader: {
    flexDirection: "row",
    marginBottom: spacing.sm
  },
  calendarWeekLabel: {
    flex: 1,
    textAlign: "center",
    color: colors.muted,
    fontWeight: "700"
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  calendarCell: {
    width: "14.2857%",
    minHeight: 64,
    alignItems: "center",
    paddingVertical: spacing.xs,
    gap: spacing.xs
  },
  calendarCellSelected: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md
  },
  calendarCellText: {
    color: colors.text,
    fontWeight: "700"
  },
  calendarCellTextActive: {
    color: colors.accent
  },
  calendarCellMuted: {
    color: colors.muted
  },
  calendarDots: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    justifyContent: "center"
  },
  calendarDot: {
    width: 6,
    height: 6,
    borderRadius: 999
  },
  inlineDots: {
    flexDirection: "row",
    gap: 4,
    flexWrap: "wrap",
    justifyContent: "flex-end"
  },
  historyBlock: {
    marginBottom: spacing.md,
    gap: spacing.xs
  }
});

