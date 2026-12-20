import { CopyDiaryMeal } from "@/components/CopyDiaryMeal";
import { confirmMealCopy, copyErrors, copiedGuestFood, guestCopyRow, isCopyMealError, type CopyMealReview, type CopyMealAnchor, canCopyMealTo, reviewMatchesMealAnchor } from "@/lib/copy-diary-meal";
import { FitSwipeDay } from "@/components/FitTrainingShell";
import { validWorkoutDate } from "@/lib/account-training-days";
import { workoutTableColors } from "@/theme/guest-theme";
import { GuestDefinedPanel as Card } from "@/components/DefinedPanel";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";

import { DiaryPortionEditor } from "@/components/DiaryPortionEditor";
import { portionTotals, readFoodPortion, type FoodPortion } from "@/lib/branded-food-label";
import { FoodPicker } from "@/components/FoodPicker";
import { BrandedFoodLookup } from "@/components/BrandedFoodLookup";
import { GuestFrame, GuestText as Text } from "@/components/GuestFrame";
import {
  EMPTY_FOOD_FIELDS, foodForDay, GUEST_FOOD_KEY, nutrientFields, parseFoodFields, parseTargetFields, readGuestFood,
  type FoodEntry, type FoodStrings, type GuestFood
} from "@/lib/guest-food";
import { diaryMeals, mealLabel, type DiaryMeal } from "@/lib/diary-meals";
import { hasImportedMealTotal } from "@/lib/meal-history-import";
import { labelGuestDay, localDay, stepGuestDay } from "@/lib/guest-workout";
import { guestDayParameter } from "@/lib/guest-overview";
import { appStorage } from "@/lib/storage";
import { radius, type GuestColors } from "@/theme/guest-theme";
import { GuestAppearance, useGuestAppearance } from "@/components/GuestAppearance";

const prettyNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const numberText = (value: number) => prettyNumber.format(value);

export default function GuestFoodLogRoute() {
  return <GuestAppearance><GuestFoodLog /></GuestAppearance>;
}

function GuestFoodLog() {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  const router = useRouter();
  const { entry, day: requestedDay, visit } = useLocalSearchParams<{ entry?: string; day?: string; visit?: string }>();
  const handledVisit = useRef<string | undefined>(undefined);
  const [showFoodForm, setShowFoodForm] = useState(() => entry === "food");
  const [logAnchor, setLogAnchor] = useState<DiaryMeal>();
  const [today, setToday] = useState(() => localDay());
  const [selectedDay, setSelectedDay] = useState<string | null>(() => guestDayParameter(requestedDay));
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [copyAnchor,setCopyAnchor]=useState<CopyMealAnchor>();
  const copyLive=useRef<CopyMealAnchor|undefined>(undefined);
  const [editingPortion, setEditingPortion] = useState<FoodEntry>();
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [meal, setMeal] = useState<DiaryMeal>();
  const [fields, setFields] = useState<FoodStrings>(EMPTY_FOOD_FIELDS);
  const [targetFields, setTargetFields] = useState<FoodStrings>(EMPTY_FOOD_FIELDS);
  const [editingTargets, setEditingTargets] = useState(false);
  const [diary, setDiary] = useState<GuestFood | null>(null);
  const [failedRead, setFailedRead] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);
  const date = draftDay ?? selectedDay ?? today;
  const locked = Boolean(copyAnchor) || saving || draftDay !== null || editingTargets || Boolean(editingPortion);
  const future = date > today;
  useFocusEffect(useCallback(() => {
    if (!visit || handledVisit.current === visit || locked || savingRef.current) return;
    const current = localDay();
    const requested = requestedDay === current ? current : guestDayParameter(requestedDay, current);
    if (!requested) return;
    handledVisit.current = visit;
    setToday(current);
    setSelectedDay(requested === current ? null : requested);
    setRemoveId(null);
    setNotice("");
    if (entry === "food") setShowFoodForm(true);
  }, [entry, requestedDay, visit, locked]));

  const day = diary ? foodForDay(diary.entries, date) : null;

  useEffect(() => {
    const refreshDay = () => setToday(localDay());
    const timer = setInterval(refreshDay, 15_000);
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") refreshDay(); });
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", refreshDay);
    return () => {
      clearInterval(timer);
      listener.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", refreshDay);
    };
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    void appStorage.getItem(GUEST_FOOD_KEY).then(readGuestFood).then((value) => {
      if (active && !savingRef.current) { setDiary(value); setFailedRead(false); }
    }).catch(() => { if (active) { setDiary(null); setFailedRead(true); } });
    return () => { active = false; copyLive.current=undefined;setCopyAnchor(undefined);if (!savingRef.current) setEditingPortion(undefined); };
  }, []));

  useEffect(() => {
    if (editingPortion && !diary?.entries.some(entry => JSON.stringify(entry) === JSON.stringify(editingPortion))) {
      setEditingPortion(undefined);
    }
  }, [editingPortion, diary]);

  function navigate(offset: -1 | 0 | 1) {
    if (locked) return;
    const current = localDay();
    const next = offset === 0 ? current : stepGuestDay(selectedDay ?? current, offset);
    if (!validWorkoutDate(next)) return;
    setToday(current);
    setSelectedDay(next === current ? null : next);
    setRemoveId(null);
    setNotice("");
  }

  function changeFood(nextName: string, nextFields: FoodStrings) {
    setName(nextName);
    setFields(nextFields);
    if (!editId) {
      const actual = localDay();
      setToday(actual);
      if (!draftDay) setDraftDay(selectedDay ?? actual);
    }
  }

  function openMealLog(nextMeal: DiaryMeal) {
    if (locked || savingRef.current) return;
    setRemoveId(null);
    setNotice("");
    setMeal(nextMeal);
    setLogAnchor(nextMeal);
    setDraftDay(date);
    setShowFoodForm(true);
  }

  function clearFood() {
    setLogAnchor(undefined);
    setEditId(null);
    setDraftDay(null);
    setName("");
    setMeal(undefined);
    setFields(EMPTY_FOOD_FIELDS);
  }

  async function save(update: (current: GuestFood) => GuestFood | null, done: () => void) {
    if (!diary || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      async function apply() {
        const current = readGuestFood(await appStorage.getItem(GUEST_FOOD_KEY));
        const next = update(current);
        if (!next) { setDiary(current); setNotice("That entry changed elsewhere. Reopen it before editing."); return false; }
        await appStorage.setItem(GUEST_FOOD_KEY, JSON.stringify(next));
        done();
        setDiary(next);
        return true;
      }
      if (typeof navigator !== "undefined" && navigator.locks) return await navigator.locks.request(GUEST_FOOD_KEY, apply);
      return await apply();
    } catch (error) {
      setNotice(error instanceof Error && (error.message.startsWith("That meal already has an imported total.") || isCopyMealError(error)) ? error.message
        : "Couldn’t save on this device. Your saved log and current inputs are unchanged.");
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function openMealCopy(meal:DiaryMeal,direction:CopyMealAnchor["direction"]="from") {
    if(locked||showFoodForm||savingRef.current||copyLive.current)return;
    const anchor={direction,slot:{date,meal}};copyLive.current=anchor;setCopyAnchor(anchor);setNotice("");
  }

  function closeMealCopy() {copyLive.current=undefined;setCopyAnchor(undefined);setNotice("");}

  function copyMeal(review:CopyMealReview,operation:string) {
    const anchor=copyLive.current;
    if(!anchor||!reviewMatchesMealAnchor(review,anchor))return Promise.resolve(false);
    if(Platform.OS==="web"&&(typeof navigator==="undefined"||!navigator.locks)) {setNotice(copyErrors.lock);return Promise.resolve(false);}
    return save(current=>{
      if(copyLive.current!==anchor)throw Error(copyErrors.session);
      try {
        const additions=confirmMealCopy(current.entries.map(guestCopyRow),review,localDay(),operation).map(copiedGuestFood);
        return {...current,entries:[...additions,...current.entries]};
      } catch(error) {if(isCopyMealError(error))setDiary(current);throw error;}
    },()=>{
      if(copyLive.current===anchor) {closeMealCopy();setNotice(anchor.direction==="from"?"Meal copied to this date.":`Meal copied to ${mealLabel(review.target.meal)} on ${labelGuestDay(review.target.date)}.`);}
    });
  }

  function saveFood(picked?: {name: string; fields: FoodStrings; portion?: FoodPortion}) {
    const values = parseFoodFields(picked?.fields ?? fields);
    const label = (picked?.name ?? name).trim();
    if (!label || !values) {
      setNotice("Enter a food name and all four amounts. Enter 0 only for an actual zero; blank is not zero. Use up to three decimal places.");
      return;
    }
    const actual = localDay();
    const old = editId ? diary?.entries.find((entry) => entry.id === editId) : undefined;
    const entryDate = old?.date ?? draftDay ?? selectedDay ?? actual;
    if (!old && entryDate > actual) { setNotice("Choose today or a past date to log a food."); return; }
    const entry: FoodEntry = {
      id: old?.id ?? (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`),
      name: label, date: entryDate, ...(meal ? { meal } : {}), ...values, ...(picked?.portion ? { portion: picked.portion } : {})
    };
    return save((current) => {
      if (old && !current.entries.some((item) => item.id === old.id && JSON.stringify(item) === JSON.stringify(old))) return null;
      const otherRows = foodForDay(current.entries.filter((item) => item.id !== old?.id), entryDate).rows;
      if (hasImportedMealTotal(otherRows, meal))
        throw Error("That meal already has an imported total. Remove the total before replacing it with individual foods.");
      return { ...current, entries: old ? current.entries.map((item) => item.id === old.id ? entry : item) : [entry, ...current.entries] };
    }, () => {
      setToday(actual);
        setSelectedDay(entryDate === actual ? null : entryDate);
        clearFood();
        setShowFoodForm(false);
        setNotice(old ? "Food entry updated." : "Food logged for this date.");
      });
  }

  function editFood(entry: FoodEntry) {
    setLogAnchor(entry.meal);
    setRemoveId(null);
    setEditId(entry.id);
    setDraftDay(entry.date);
    setName(entry.name);
    setMeal(entry.meal);
    setShowFoodForm(true);
    setFields({
      calories: String(entry.calories), protein: String(entry.protein),
      carbohydrates: String(entry.carbohydrates), fat: String(entry.fat)
    });
    setNotice("Edit this entry in the form above.");
  }

  function editTargets() {
    if (!diary || locked) return;
    setRemoveId(null);
    const targets = diary.targets;
    setTargetFields({
      calories: targets.calories === null ? "" : String(targets.calories),
      protein: targets.protein === null ? "" : String(targets.protein),
      carbohydrates: targets.carbohydrates === null ? "" : String(targets.carbohydrates),
      fat: targets.fat === null ? "" : String(targets.fat)
    });
    setEditingTargets(true);
    setNotice("");
  }

  function saveTargets() {
    const targets = parseTargetFields(targetFields);
    if (!targets) { setNotice("Targets must be nonnegative amounts with up to three decimal places, or blank to leave them unset."); return; }
    void save((current) => ({ ...current, targets }), () => {
      setEditingTargets(false);
      setNotice("Daily targets saved on this device.");
    });
  }

  const renderFoodRow = (entry: FoodEntry) => {
    const portion = entry.id.startsWith("meal-total:") ? undefined : readFoodPortion(entry.portion, entry);
    return <View style={styles.entry} key={entry.id}>
          {portion ? <Pressable accessibilityRole="button" accessibilityLabel={`Edit portion: ${entry.name}`} disabled={locked}
            onPress={() => {setEditingPortion(entry);setRemoveId(null);setNotice("");}} style={{minHeight:44,justifyContent:"center"}}>
            <Text style={styles.label}>{entry.name}</Text>
            <Text style={styles.muted}>{portion.amount} × {portion.label}</Text>
          </Pressable> : <Text style={styles.label}>{entry.name}</Text>}
          <Text style={styles.muted}>{mealLabel(entry.meal)}</Text>
          <Text>{numberText(entry.calories)} kcal · {numberText(entry.protein)} g protein · {numberText(entry.carbohydrates)} g carbohydrates · {numberText(entry.fat)} g fat</Text>
          <View style={styles.row}>
            {!portion && !entry.id.startsWith("meal-total:") ? <Action label={`Edit ${entry.name}`} disabled={locked} onPress={() => editFood(entry)} /> : null}
            <Action label={`Remove ${entry.name}`} disabled={locked} onPress={() => setRemoveId(entry.id)} />
          </View>
          {portion && editingPortion?.id === entry.id
            ? <DiaryPortionEditor name={entry.name} portion={portion} busy={saving}
                onCancel={() => {setEditingPortion(undefined);setNotice("");}}
                onSave={amount => {
                  const scaled = portionTotals(portion.perPortion, amount);
                  const totals = scaled && parseFoodFields(scaled);
                  if (!totals) return;
                  void save(current => current.entries.some(row => row.id === entry.id && JSON.stringify(row) === JSON.stringify(editingPortion))
                    ? { ...current, entries: current.entries.map(row => row.id === entry.id
                      ? { ...row, ...totals, portion: { ...portion, amount:Number(amount) } } : row) } : null,
                    () => {setEditingPortion(undefined);setNotice("Food portion updated.");});
                }}/> : null}
          {removeId === entry.id ? <View style={styles.row}>
            <Action label="Cancel removal" disabled={locked} onPress={() => setRemoveId(null)} />
            <Action label="Confirm removal" disabled={locked} onPress={() => { void save((current) =>
              current.entries.some((item) => item.id === entry.id && JSON.stringify(item) === JSON.stringify(entry))
                ? { ...current, entries: current.entries.filter((item) => item.id !== entry.id) } : null,
              () => { setRemoveId(null); setNotice("Food entry removed."); }); }} />
          </View> : null}
        </View>;
  };
  const renderFoodForm = (inPicker = false) => <>
        {!inPicker ? <Text accessibilityRole="header" style={styles.heading}>{editId ? "Edit food entry" : "Log a food"}</Text> : null}
        <Text style={styles.muted}>Enter the totals for the portion eaten, not per serving unless you ate one serving. Enter 0 only if the listed amount is zero.</Text>
        {!inPicker ? <Text style={styles.label}>Logging to {mealLabel(meal)} · {labelGuestDay(date)}</Text> : null}
        {!logAnchor || editId ? <View style={styles.row}>
          {diaryMeals.map(({value, label}) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ selected: meal === value, disabled: saving }} aria-pressed={meal === value}
            disabled={saving} onPress={() => { setMeal(meal === value ? undefined : value); setDraftDay(date); }}
            style={[styles.button, meal === value && styles.primary, saving && styles.disabled]}>
            <Text style={[styles.label, meal === value && styles.inverse]}>{label}</Text>
          </Pressable>)}
        </View> : null}
        {!inPicker && !editId && Platform.OS === "web" ? <BrandedFoodLookup key={date} disabled={saving} initiallyOpen={Boolean(logAnchor)}
          onOpen={() => setDraftDay(date)} onApply={(label, amounts) => {
          changeFood(label, amounts);
          setNotice("Label amounts filled in. Review your portion, then save the food entry.");
        }} /> : null}
        <Text style={styles.label}>Food name</Text>
        <TextInput accessibilityLabel="Food name" value={name} onChangeText={(value) => changeFood(value, fields)}
          editable={!saving} maxLength={120} placeholderTextColor={colors.muted} placeholder="Name on label or your own description" style={styles.input} />
        <Nutrients values={fields} onChange={(key, value) => changeFood(name, { ...fields, [key]: value })} saving={saving} />
        <Action label={editId ? "Update food entry" : "Save food entry"} primary disabled={saving} onPress={() => saveFood()} />
        {!inPicker ? <Action label={editId ? "Cancel food edit" : draftDay ? "Clear food inputs" : "Cancel food entry"} disabled={saving}
          onPress={() => { clearFood(); setShowFoodForm(false); setNotice(""); }} /> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
  </>;

  return <GuestFrame tab="diary" title="Diary" subtitle="Food log · only the amounts you enter are counted" locked={locked} entryDate={future ? today : date}>
    <FitSwipeDay testID="guest-diary-day-swipe" gap={14} enabled={!locked} previous={() => navigate(-1)} next={() => navigate(1)}>

    <Card>
      <Text accessibilityRole="header" style={styles.heading}>Diary date</Text>
      <Text accessibilityLiveRegion="polite" style={styles.date}>{date === today ? "Today · " : ""}{labelGuestDay(date)}</Text>
      <View style={styles.row}>
        <Action label="Previous day" disabled={locked || date <= "1900-01-01"} onPress={() => navigate(-1)} />
        <Action label="Today" disabled={locked || date === today} onPress={() => navigate(0)} />
        <Action label="Next day" disabled={locked || date >= "2099-12-31"} onPress={() => navigate(1)} />
      </View>
      {locked && !saving ? <Text style={styles.muted}>Save or cancel your changes before leaving this date.</Text> : null}
    </Card>

    {future ? <Card><Text style={styles.muted}>Future date. Food can be logged on today or a past date.</Text></Card> : <>
    {failedRead ? <Text accessibilityRole="alert">Food log could not be read. Nothing was changed. Reload to try again.</Text> : null}
    {!diary && !failedRead ? <Text>Loading the food log…</Text> : null}
    {diary && day ? <>
      {!showFoodForm && !copyAnchor && notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      {!editingTargets && showFoodForm && !logAnchor ? <Card>{renderFoodForm()}</Card> : null}
      <Card>
        <View style={styles.sectionBar}>
          <Ionicons name="restaurant-outline" size={22} color={colors.accentDark} />
          <Text accessibilityRole="header" style={styles.heading}>Logged intake vs daily targets</Text>
        </View>
        {day.rows.length === 0 ? <Text>No food logged for this date. Unlogged intake is unknown.</Text> : null}
        {nutrientFields.map(({ key, label, unit }) => <View key={key} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text>{numberText(day.total[key])} {unit} logged</Text>
          <Text style={styles.muted}>{diary.targets[key] === null ? "No target set" : `Target: ${numberText(diary.targets[key])} ${unit}`}</Text>
        </View>)}

      </Card>
      {diaryMeals.map(({value, label}) => {
        const mealName = value === "snack" ? "Snacks" : label;
        const rows = day.rows.filter((entry) => entry.meal === value);
        const composing = showFoodForm && logAnchor === value;
        return <Card key={value}>
          <View style={[styles.row, { justifyContent: "space-between" }]}>
            <Text accessibilityRole="header" style={styles.heading}>{mealName}</Text>
            {composing ? null : <Action label="Log food" accessibilityLabel={`Log food for ${mealName}`}
              disabled={locked} onPress={() => openMealLog(value)} />}
            <Action label="Copy from" accessibilityLabel={`Copy from another day for ${mealName}`}
              disabled={locked||showFoodForm} onPress={()=>openMealCopy(value)}/>
            {canCopyMealTo(rows.map(guestCopyRow))?<Action label="Copy to" accessibilityLabel={`Copy ${mealName} to another day`}
              disabled={locked||showFoodForm} onPress={()=>openMealCopy(value,"to")}/>:null}
          </View>
          {composing && editId ? renderFoodForm() : null}
          {rows.map(renderFoodRow)}
        </Card>;
      })}
      {day.rows.some((entry) => !diaryMeals.some(({value}) => value === entry.meal)) ? <Card>
        <Text accessibilityRole="header" style={styles.heading}>Unassigned foods</Text>
        {day.rows.filter((entry) => !diaryMeals.some(({value}) => value === entry.meal)).map(renderFoodRow)}
      </Card> : null}
      <Card>
        <Text accessibilityRole="header" style={styles.heading}>More diary tools</Text>
        {editingTargets ? <>
          <Text>Enter only the daily targets you want displayed. Leave any target blank to remove it. Targets are your own and apply to the comparison on all dates.</Text>
          <Nutrients prefix="Daily target" values={targetFields} onChange={(key, value) => setTargetFields((current) => ({ ...current, [key]: value }))} saving={saving} />
          <Action label="Save daily targets" primary disabled={saving} onPress={saveTargets} />
          <Action label="Cancel target changes" disabled={saving} onPress={() => { setEditingTargets(false); setNotice(""); }} />
        </> : <Action label="Set or edit daily targets" disabled={locked} onPress={editTargets} />}
        <Action label="View nutrition report" disabled={locked} onPress={() => router.push({ pathname: "/progress", params: { day: date } })} />
      </Card>
    </> : null}
    </>}
    </FitSwipeDay>
    {copyAnchor&&diary?<CopyDiaryMeal anchor={copyAnchor} today={today} rows={diary.entries.map(guestCopyRow)}
      busy={saving} error={notice} onReview={()=>setNotice("")} onClose={closeMealCopy} onConfirm={copyMeal}/>:null}
    {showFoodForm && !editId && logAnchor && draftDay && diary ? <FoodPicker key={draftDay + ":" + logAnchor}
      busy={saving} destination={`Logging to ${mealLabel(logAnchor)} on ${labelGuestDay(draftDay)}`}
      throughDay={draftDay}
      recent={diary.entries.map(row=>({id:row.id,name:row.name,date:row.date,portion:row.portion,
        amounts:{calories:row.calories,protein:row.protein,carbohydrates:row.carbohydrates,fat:row.fat}}))}
      error={notice} manual={renderFoodForm(true)} onManual={() => setNotice("")}
      onClose={() => { clearFood(); setShowFoodForm(false); setNotice(""); }}
      onSave={(name,fields,portion) => saveFood({name,fields,portion})?.then(()=>undefined)}/> : null}
  </GuestFrame>;
}

function Nutrients({ prefix, values, onChange, saving }: {
  prefix?: string; values: FoodStrings; onChange: (key: keyof FoodStrings, value: string) => void; saving: boolean;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  return <>{nutrientFields.map(({ key, label, unit }) => {
    const title = `${prefix ? `${prefix}: ` : ""}${label} (${unit})`;
    return <View key={key} style={styles.field}>
      <Text style={styles.label}>{title}</Text>
      <TextInput accessibilityLabel={title} value={values[key]} onChangeText={(value) => onChange(key, value)}
        editable={!saving} maxLength={12} keyboardType="decimal-pad" style={styles.input} />
    </View>;
  })}</>;
}

function Action({ label, accessibilityLabel, onPress, disabled = false, primary = false }: {
  label: string; accessibilityLabel?: string; onPress: () => void; disabled?: boolean; primary?: boolean;
}) {
  const { colors } = useGuestAppearance();
  const styles = makeStyles(colors);
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}
    style={[styles.button, primary && styles.primary, disabled && styles.disabled]}>
    <Text style={[styles.label, primary && styles.inverse]}>{label}</Text>
  </Pressable>;
}

const makeStyles = (colors: GuestColors) => StyleSheet.create({
  heading: { color: colors.text, fontSize: 18, fontWeight: "900", flexShrink: 1 },
  sectionBar: { flexDirection: "row", alignItems: "center", gap: 8 },
  date: { color: colors.text, fontSize: 16 },
  label: { color: colors.text, fontWeight: "700" },
  muted: { color: colors.muted },
  notice: { color: colors.text, padding: 10, backgroundColor: colors.accentSoft, borderRadius: radius.sm },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  field: { gap: 4 },
  input: { color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, minHeight: 44, padding: 10 },
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
  primary: { backgroundColor: colors.action },
  inverse: { color: "#fff" },
  disabled: { opacity: 0.45 },
  entry: { borderTopColor: workoutTableColors(colors).rule, borderTopWidth: 1, paddingVertical: 12, gap: 8 }
});
