import { createElement, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { GuestText as Text } from "./GuestFrame";
import { commitMealTotals, previewMealTotals, readMealTotalsCsv, type ImportedMealTotal, type MealTotalPreview } from "@/lib/meal-history-import";
import type { DateFormat } from "@/lib/mapped-strength-csv";
import { mealLabel } from "@/lib/diary-meals";
import { localDay } from "@/lib/guest-workout";
import type { NutritionFoodEntry } from "@/types/domain";

export function MealHistoryImport({ file, owner, onSaving, onOwnerFoods }: {
  file: File; owner?: string; onSaving: (saving: boolean) => void; onOwnerFoods?: (rows: NutritionFoodEntry[]) => void;
}) {
  const [format, setFormat] = useState<DateFormat>("");
  const [review, setReview] = useState<{ input: ImportedMealTotal[]; preview: MealTotalPreview }>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function operate(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); onSaving(true); setNotice("");
    try { await work(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Couldn’t read or save this meal history."); }
    finally { setBusy(false); onSaving(false); pending.current = false; }
  }
  const action = (label: string, press: () => void, disabled: boolean) => <Pressable accessibilityRole="button" onPress={press}
    accessibilityState={{ disabled }} disabled={disabled} style={{ minHeight: 44, padding: 10, opacity: disabled ? 0.55 : 1 }}><Text>{label}</Text></Pressable>;
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header">Meal totals CSV</Text>
    <Text>Imports a compatible meal-level nutrition CSV, including compatible MyFitnessPal exports. It backs up calories and macros as one total per meal, not individual foods, recipes, or saved meals. Meals with existing food are skipped.</Text>
    <Text>Choose the format shown in the file’s Date column. Amounts must be calories (kcal) and grams.</Text>
    {createElement("select", {
      "aria-label": "Meal CSV date format", value: format, disabled: busy, style: {minHeight:44,maxWidth:"100%"},
      onChange: (event: { currentTarget: HTMLSelectElement }) => { setFormat(event.currentTarget.value as DateFormat); setReview(undefined); setNotice(""); }
    }, [
      ["","Choose date format"],["iso","YYYY-MM-DD"],["mdy","Month/day/year (M/D/YYYY)"],
      ["dmy","Day/month/year (D/M/YYYY)"],["offset","ISO time with UTC or explicit offset"]
    ].map(([value, label]) => createElement("option", { key: value, value }, label)))}
    {action("Preview meal totals", () => void operate(async () => {
      setReview(undefined);
      const input = readMealTotalsCsv(await file.text(), format, localDay());
      setReview({ input, preview: await previewMealTotals(owner, input) });
    }), !format || busy)}
    {review ? <>
      <Text>{review.preview.rows.length} meal totals ready to add; {review.preview.skipped} already logged and skipped.</Text>
      {review.preview.rows.slice(0,5).map((row) => <Text key={row.date+row.meal}>{row.date} · {mealLabel(row.meal)} · {row.calories} kcal</Text>)}
      {action(`Import ${review.preview.rows.length} meal totals`, () => void operate(async () => {
        const receipt = await commitMealTotals(owner, review.input, review.preview);
        if (receipt.account) onOwnerFoods?.(receipt.account);
        setReview(undefined);
        setNotice(`Imported ${receipt.count} meal totals on their original dates.`);
      }), busy || !review.preview.rows.length)}
    </> : null}
    {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
  </View>;
}
