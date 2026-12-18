import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { localDiaryDay } from "./owner-app-state-key";
import { loadImportedWeights, readManualWeights, type WeightUnit } from "./weight-history-import";

type Reading = { day: string; value: number; unit: WeightUnit; instant?: number };
type Scope = { kind: "guest" } | { kind: "account"; owner: string };
type Display = { value?: string; detail: string };

function chooseReading(rows: Reading[], day: string, now: number) {
  const eligible = rows.filter(row => row.day <= day && (row.instant === undefined || row.instant <= now));
  const latestDay = eligible.reduce((latest, row) => row.day > latest ? row.day : latest, "");
  const newest = eligible.filter(row => row.day === latestDay);
  const lastManual = newest.filter(row => row.instant !== undefined)
    .sort((a, b) => b.instant! - a.instant!)[0];
  const possible = lastManual
    ? newest.filter(row => row.instant === undefined || row.instant === lastManual.instant)
    : newest;
  const candidate = lastManual ?? possible[0];
  if (!candidate) return { kind: "empty" as const };
  const pounds = (row: Reading) => Math.round((row.unit === "kg" ? row.value / 0.45359237 : row.value) * 1000);
  if (possible.some(row => pounds(row) !== pounds(candidate))) return { kind: "ambiguous" as const, day: latestDay };
  return { kind: "reading" as const, row: candidate };
}

async function loadReading(owner: string | undefined, day: string) {
  const [manual, imported] = await Promise.all([readManualWeights(owner), loadImportedWeights(owner)]);
  const rows: Reading[] = imported.map(row => ({ day: row.date, value: row.value, unit: row.unit }));
  for (const row of manual) {
    const date = new Date(row.loggedAt);
    // Current weigh-ins use timestamp IDs. Never surface seeded demo rows.
    if (!/^weight-\d{13}$/.test(row.id) || !Number.isFinite(+date) || row.weightLb <= 0 || row.weightLb > 1500) continue;
    rows.push({ day: localDiaryDay(date), value: row.weightLb, unit: "lb", instant: +date });
  }
  return chooseReading(rows, day, Date.now());
}

const dateLabel = (day: string) => new Date(day + "T12:00:00").toLocaleDateString(undefined, {
  year: "numeric", month: "short", day: "numeric"
});

export function useTodayWeight(scope: Scope | undefined, day: string, today: string): Display {
  const owner = scope?.kind === "account" ? scope.owner : undefined;
  const key = scope ? JSON.stringify([scope.kind, owner, day, today]) : null;
  const [state, setState] = useState<{
    key: string; result?: Awaited<ReturnType<typeof loadReading>>;
  }>();
  useFocusEffect(useCallback(() => {
    let active = true;
    setState(undefined);
    if (key && day <= today) void loadReading(owner, day).then(
      result => { if (active) setState({ key, result }); },
      () => { if (active) setState({ key }); }
    );
    return () => { active = false; };
  }, [key, owner, day, today]));
  if (day > today) return { detail: "No weigh-ins for a future date." };
  if (!key || state?.key !== key) return { detail: "Checking saved weigh-ins…" };
  if (!state.result) return { detail: "Couldn’t read saved weigh-ins." };
  if (state.result.kind === "empty") return { detail: "No weigh-ins logged on or before this date." };
  if (state.result.kind === "ambiguous") return { detail: "Multiple weigh-ins on " + dateLabel(state.result.day) + " without a clear latest entry." };
  const { row } = state.result;
  return {
    value: row.value.toLocaleString(undefined, { maximumFractionDigits: 3 }) + " " + row.unit,
    detail: "Recorded " + dateLabel(row.day)
  };
}
