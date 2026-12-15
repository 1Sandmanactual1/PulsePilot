import { createElement, useCallback, useState } from "react";
import { Platform, View } from "react-native";
import { ReportArchiveImport } from "./ReportArchiveImport";
import { GuestApple } from "./GuestApple";
import { GuestFit } from "./GuestFit";
import { GuestTcx } from "./GuestTcx";
import { WeightHistoryImport } from "./WeightHistoryImport";
import { MealHistoryImport } from "./MealHistoryImport";
import type { NutritionFoodEntry } from "@/types/domain";
import { NativeFitNotes } from "./NativeFitNotes";
import { StrengthHistoryImport } from "./StrengthHistoryImport";
import { GuestText as Text } from "./GuestFrame";
import { guestNativeStore, ownerNativeStore } from "@/lib/fitnotes-native-browser";

type Format = "csv" | "backup" | "fit" | "tcx" | "apple" | "zip";
type Selection = { kind: Format; file?: File; revision: number };

export function HealthHistoryImport({ ownerId, onOwnerFoods }: { ownerId?: string; onOwnerFoods?: (rows: NutritionFoodEntry[]) => void }) {
  const [selected, setSelected] = useState<Selection>();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [zipKind, setZipKind] = useState<"" | "apple" | "reports">("");
  const [csvKind, setCsvKind] = useState<"" | "strength" | "meals" | "weight">("");
  const releaseApple = useCallback((file: File) =>
    setSelected((prior) => prior?.file === file ? { ...prior, file: undefined } : prior), []);
  function choose(file: File) {
    if (saving) return;
    setMessage("");
    setCsvKind("");
    setZipKind("");
    const name = file.name.toLowerCase();
    const kind: Format | null = name.endsWith(".csv") ? "csv" : name.endsWith(".fitnotes") ? "backup" :
      name.endsWith(".fit") ? "fit" : name.endsWith(".tcx") ? "tcx" : name.endsWith(".xml") ? "apple" : name.endsWith(".zip") ? "zip" : null;
    if (!kind || !file.size) {
      setSelected(undefined);
      setMessage("This file is empty or the format isn’t supported. Nothing was added.");
      return;
    }
    const limit = kind === "backup" ? 32 * 1024 * 1024 : kind === "csv" ? 5_000_000 :
      kind === "zip" ? 30_000_000 : kind === "apple" ? 12_000_000 : kind === "tcx" ? 4_000_000 : 25_000_000;
    if (file.size > limit) {
      setSelected(undefined);
      setMessage("This file is larger than the limit for its format. Try a shorter export date range.");
      return;
    }
    setSelected((prior) => ({ kind, file, revision: (prior?.revision ?? 0) + 1 }));
  }
  const file = selected?.file;
  return <View style={{ gap: 10 }}>
    <Text accessibilityRole="header" style={{ fontSize: 19, fontWeight: "800" }}>Import health & fitness history</Text>
    <Text>Choose an export or backup. Review what PulsePilot can read before you add it to your history.</Text>
    <Text>Currently supported: meal totals, weight history, and strength workout CSVs, workout database backups (.fitnotes), completed activity files (.fit or .tcx), workouts in Apple Health export.xml or ZIP, and compatible MyFitnessPal ZIP reports. Unsupported records aren’t guessed or added.</Text>
    <Text>{ownerId ? "Adds to this signed-in profile on this browser. It isn’t synced to another device." :
      "Adds to the guest log on this browser only. It doesn’t add anything to a signed-in profile."}</Text>
    {Platform.OS === "web" ? createElement("input", {
      type: "file", style: { maxWidth: "100%" }, "aria-label": "Choose history file", disabled: saving,
      onChange: (event: { currentTarget: HTMLInputElement }) => { const next = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (next) choose(next); }
    }) : <Text>Open PulsePilot in your web browser to import history.</Text>}
    {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
    {selected?.kind === "csv" && file ? <>
      <Text>What kind of history is in this CSV?</Text>
      {createElement("select", {
        "aria-label": "CSV history type", value: csvKind, disabled: saving, style: { minHeight:44,maxWidth:"100%" },
        onChange: (event: { currentTarget: HTMLSelectElement }) => setCsvKind(event.currentTarget.value as typeof csvKind)
      }, [["","Choose CSV contents"],["strength","Strength workout sets"],["meals","Nutrition totals by meal"],["weight","Weight history"]]
        .map(([value, label]) => createElement("option", { key: value, value }, label)))}
      {csvKind === "strength" ? <StrengthHistoryImport key={selected.revision} file={file} owner={ownerId} onSaving={setSaving}/> : null}
      {csvKind === "weight" ? <WeightHistoryImport key={selected.revision} file={file} owner={ownerId} onSaving={setSaving}/> : null}
      {csvKind === "meals" ? <MealHistoryImport key={selected.revision} file={file} owner={ownerId} onSaving={setSaving} onOwnerFoods={onOwnerFoods}/> : null}
    </> : null}
    {selected?.kind === "backup" ? <NativeFitNotes key={selected.revision} accountId={ownerId ?? "guest"}
      mode="import" store={ownerId ? ownerNativeStore : guestNativeStore} sourceFile={file}/> : null}
    {selected?.kind === "fit" ? <GuestFit key={selected.revision} ownerId={ownerId} mode="import" sourceFile={file}/> : null}
    {selected?.kind === "tcx" ? <GuestTcx key={selected.revision} ownerId={ownerId} mode="import" sourceFile={file}/> : null}
    {selected?.kind === "zip" ? <>
      <Text>What kind of archive did you choose?</Text>
      {createElement("select",{
        "aria-label":"ZIP history type",value:zipKind,disabled:saving,style:{minHeight:44,maxWidth:"100%"},
        onChange:(e:{currentTarget:HTMLSelectElement})=>setZipKind(e.currentTarget.value as typeof zipKind)
      }, [["","Choose archive contents"],["apple","Apple Health export"],["reports","MyFitnessPal / CSV report archive"]]
        .map(([value,label])=>createElement("option",{key:value,value},label)))}
      {zipKind === "apple" ? <GuestApple key={selected.revision} ownerId={ownerId} mode="import" sourceFile={file}/> : null}
      {zipKind === "reports" && file ? <ReportArchiveImport key={selected.revision} file={file} owner={ownerId} onSaving={setSaving} onOwnerFoods={onOwnerFoods}/> : null}
    </> : null}
    {selected?.kind === "apple" ? <GuestApple key={selected.revision} ownerId={ownerId} mode="import" sourceFile={file} onFileRead={releaseApple}/> : null}
  </View>;
}
