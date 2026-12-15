import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { GuestText as Text } from "./GuestFrame";
import { GuestStrengthCsvMap } from "./GuestStrengthCsvMap";
import { parseFitNotes, readCsvGrid, type Batch } from "@/lib/fitnotes-guest-core.mjs";
import { localDay } from "@/lib/guest-workout";
import { isDiaryDay } from "@/lib/diary-meals";
import { commitStrengthImport, previewStrengthImport } from "@/lib/strength-history-import";

type Plan = Awaited<ReturnType<typeof previewStrengthImport>>;
export function StrengthHistoryImport({ file, owner, onSaving }: {
  file: File; owner?: string; onSaving: (saving: boolean) => void;
}) {
  const [mapping, setMapping] = useState(false);
  const [actual, setActual] = useState(false);
  const [review, setReview] = useState<{ batch: Batch; plan: Plan }>();
  const [skip, setSkip] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const active = useRef(false);
  const revision = useRef(0);
  useEffect(() => { active.current = true; return () => { active.current = false; revision.current++; }; }, []);
  function cancelReview() { revision.current++; setReview(undefined); setSkip([]); setPage(0); setNotice(""); setBusy(false); }
  async function preview(load: () => Promise<Batch>) {
    if (inFlight.current) return;
    cancelReview();
    const current = revision.current;
    setBusy(true);
    try {
      const batch = await load();
      const today = localDay();
      if (!batch.rows.length || batch.rows.some((row) => !isDiaryDay(row.date, today))) {
        throw Error("Use a file with completed workouts on valid past or current dates.");
      }
      const plan = await previewStrengthImport(owner, batch);
      if (active.current && revision.current === current) {
        setReview({ batch, plan });
        setSkip(plan.overlaps);
      }
    } catch (error) {
      if (active.current && revision.current === current) setNotice(error instanceof Error ? error.message : "Couldn’t read this strength file.");
    } finally {
      if (active.current && revision.current === current) setBusy(false);
    }
  }
  async function save() {
    if (!review || review.plan.duplicate || inFlight.current) return;
    inFlight.current = true; setBusy(true); onSaving(true); setNotice("");
    try {
      const result = await commitStrengthImport(owner, review.batch, review.plan.overlaps, new Set(skip));
      if (active.current) {
        setReview(undefined);
        setNotice(result.status === "added" ? `Imported ${result.added} completed sets on their original dates.` :
          result.status === "duplicate" ? "This file was already imported. Nothing was changed." : "No rows selected. Nothing was changed.");
      }
    } catch (error) {
      if (active.current) setNotice(error instanceof Error ? error.message : "Couldn’t save this file. Nothing was changed.");
    } finally {
      inFlight.current = false;
      onSaving(false);
      if (active.current) setBusy(false);
    }
  }
  const action = (label: string, run: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label}
    disabled={disabled} accessibilityState={{disabled}} style={{minHeight:44,padding:10,opacity:disabled?0.55:1}} onPress={run}><Text>{label}</Text></Pressable>;
  const overlap = review?.plan.overlaps ?? [];
  const count = (review?.plan.candidates.length ?? 0) - skip.length;
  return <View style={{gap:8}}>
    <Text accessibilityRole="header">Strength workout CSV</Text>
    <Text>Preview a standard workout export, or match its columns to date, exercise, recorded weight and reps. Files are read on this browser.</Text>
    {!mapping ? <>
      <Pressable accessibilityRole="checkbox" accessibilityLabel="This CSV contains completed sets" accessibilityState={{checked:actual,disabled:busy}}
        disabled={busy} onPress={() => { setActual(!actual); cancelReview(); }} style={{minHeight:44,padding:10}}>
        <Text>{actual ? "☑" : "☐"} This CSV contains completed sets, not a planned workout.</Text>
      </Pressable>
      {action("Preview standard workout CSV", () => void preview(async () => {
        if (!actual || file.size > 5_000_000) throw Error("Confirm completed sets and choose a CSV up to 5 MB.");
        const text = await file.text();
        const [header] = readCsvGrid(text);
        if (header?.some((name) => ["status","set status","completed","completion status","is completed","is_completed"].includes(name.trim().toLowerCase())))
          throw Error("This CSV has a completion column. Use Map workout columns to verify it.");
        return parseFitNotes(text);
      }), busy || !actual)}
    </> : null}
    {action(mapping ? "Use standard workout columns" : "Map workout columns", () => { cancelReview(); setMapping(!mapping); }, busy)}
    {mapping ? <GuestStrengthCsvMap disabled={busy} today={localDay()} sourceFile={file}
      onReset={cancelReview} onPreview={(batch) => void preview(() => Promise.resolve(batch))}/> : null}
    {busy ? <Text>Checking the history…</Text> : null}
    {review ? <>
      <Text>{review.plan.candidates.length} completed sets across {new Set(review.plan.candidates.map((row) => row.date)).size} dates.</Text>
      {review.plan.candidates.slice(0,5).map((row) => <Text key={row.id}>{row.date}: {row.exerciseName}, {row.weight} {row.unit}, {row.reps} reps</Text>)}
      {review.plan.duplicate ? <Text>This export was already imported. Nothing was changed.</Text> : <>
        {overlap.length ? <Text>{overlap.length} possible duplicates in this log are skipped by default. Keep only intentional repeats.</Text> : null}
        {overlap.slice(page*20,(page+1)*20).map((i) => {
          const row = review.plan.candidates[i];
          return <View key={row.id}>{action(`${skip.includes(i) ? "Keep" : "Skip"} row ${i+1}: ${row.date}, ${row.exerciseName}, ${row.weight} ${row.unit}, ${row.reps} reps`,
            () => setSkip((now) => now.includes(i) ? now.filter((v) => v !== i) : [...now, i]), busy)}</View>;
        })}
        {overlap.length > 20 ? <>
          {action("Previous matches", () => setPage(page-1), !page || busy)}
          {action("Next matches", () => setPage(page+1), (page+1)*20>=overlap.length || busy)}
        </> : null}
        {action(`Import ${count} completed sets`, () => void save(), busy || count <= 0)}
      </>}
    </> : null}
    {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
  </View>;
}
