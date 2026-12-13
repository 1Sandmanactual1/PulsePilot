import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";

import { Card } from "@/components/Card";
import { MuscleMap } from "@/components/MuscleMap";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { exerciseLibrary } from "@/data/exercise-library";
import { GUEST_WORKOUT_KEY, GuestSet, guestSetValues, localDay, readGuestSets } from "@/lib/guest-workout";
import { appStorage } from "@/lib/storage";
import { colors, radius } from "@/theme/theme";

const exercises = exerciseLibrary.filter((exercise) => exercise.category !== "Cardio");
const exercisesById = new Map(exercises.map((entry) => [entry.id, entry]));
const suggested = ["barbell-bench-press", "seated-cable-row", "rope-pushdown"]
  .map((id) => exercisesById.get(id))
  .filter((entry) => entry !== undefined);

export default function GuestScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [unit, setUnit] = useState<GuestSet["unit"]>("lb");
  const [side, setSide] = useState<"front" | "back">("front");
  const [rows, setRows] = useState<GuestSet[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [readStatus, setReadStatus] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    appStorage.getItem(GUEST_WORKOUT_KEY)
      .then(readGuestSets)
      .then((data) => {
        if (!active) return;
        setRows(data);
        setReadStatus("ready");
      })
      .catch(() => { if (active) setReadStatus("error"); });
    return () => { active = false; };
  }, []);

  const selected = exerciseId ? exercisesById.get(exerciseId) : undefined;
  const results = useMemo(() => {
    const phrase = query.trim().toLowerCase();
    if (!phrase) return suggested;
    return exercises.filter((entry) => [entry.name, ...entry.aliases]
      .some((name) => name.toLowerCase().includes(phrase))).slice(0, 12);
  }, [query]);

  async function save(next: GuestSet[], done: () => void) {
    if (readStatus !== "ready" || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await appStorage.setItem(GUEST_WORKOUT_KEY, JSON.stringify(next));
      setRows(next);
      done();
    } catch {
      setNotice("Couldn’t save on this device. Your prior log and current inputs haven’t changed.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function pick(id: string) {
    setEditing(null);
    setExerciseId(id);
    setSide("front");
  }

  function addOrEdit() {
    const values = guestSetValues(weight, reps);
    if (!selected || !values) {
      setNotice("Choose an exercise and enter a nonnegative weight and a whole number of reps. Use 0 for bodyweight.");
      return;
    }
    const previous = rows.find((row) => row.id === editing);
    const row: GuestSet = {
      ...values,
      id: previous?.id ?? (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`),
      date: previous?.date ?? localDay(),
      unit,
      exerciseId: selected.id
    };
    const next = previous ? rows.map((existing) => existing.id === row.id ? row : existing) : [row, ...rows];
    void save(next, () => {
      setEditing(null);
      setWeight("");
      setReps("");
      setNotice(previous ? "Set updated." : "Set saved on this device.");
    });
  }

  return (
    <ScreenContainer>
      <SectionHeader eyebrow="PulsePilot • Guest mode" title="Workout log" description="Workouts stay on this device. Anyone using this browser or app can see the guest log. Nothing is shared with your account." />

      <Card>
        <Text style={styles.heading}>Choose a strength exercise</Text>
        <TextInput accessibilityLabel="Search exercises" placeholder="Search exercises" value={query} onChangeText={setQuery} style={styles.input} />
        {results.map((entry) => (
          <Action key={entry.id} label={entry.name} disabled={saving} onPress={() => pick(entry.id)} />
        ))}
        {!results.length ? <Text>No exercises match this search.</Text> : null}
      </Card>

      {selected ? (
        <Card>
          <Text accessibilityRole="header" style={styles.heading}>{selected.name}</Text>
          <Text>Primary: {selected.primaryMuscles.join(", ") || "Not listed"}</Text>
          {selected.secondaryMuscles.length ? <Text>Secondary: {selected.secondaryMuscles.join(", ")}</Text> : null}
          <View style={styles.row}>
            <Action label="Front muscles" onPress={() => setSide("front")} selected={side === "front"} />
            <Action label="Back muscles" onPress={() => setSide("back")} selected={side === "back"} />
          </View>
          <View style={{ alignItems: "center" }}>
            <MuscleMap primaryMuscles={selected.primaryMuscles} secondaryMuscles={selected.secondaryMuscles} view={side} width={87} />
          </View>
          <View style={styles.row}>
            <TextInput accessibilityLabel="Weight" editable={!saving} placeholder="Weight" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" style={[styles.input, styles.flex]} />
            <TextInput accessibilityLabel="Reps" editable={!saving} placeholder="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" style={[styles.input, styles.flex]} />
          </View>
          <View style={styles.row}>
            <Action label="lb" disabled={saving} onPress={() => setUnit("lb")} selected={unit === "lb"} />
            <Action label="kg" disabled={saving} onPress={() => setUnit("kg")} selected={unit === "kg"} />
          </View>
          <Action label={editing ? "Update set" : "Save set"} disabled={readStatus !== "ready" || saving} onPress={addOrEdit} primary />
          {editing ? <Action label="Cancel edit" disabled={saving} onPress={() => { setEditing(null); setWeight(""); setReps(""); }} /> : null}
          {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
        </Card>
      ) : null}

      <Card>
        <Text accessibilityRole="header" style={styles.heading}>Saved guest sets</Text>
        {readStatus === "loading" ? <Text>Loading guest sets…</Text> : null}
        {readStatus === "error" ? <Text accessibilityRole="alert">Guest storage could not be read. Nothing was changed. Reload to try again.</Text> : null}
        {readStatus === "ready" && !rows.length ? <Text>No guest sets yet.</Text> : null}
        {rows.map((row) => {
          const name = exercisesById.get(row.exerciseId)?.name;
          return (
            <View style={styles.setRow} key={row.id}>
              <Text>{name ?? "Previously logged exercise"}: {row.weight} {row.unit} × {row.reps} reps</Text>
              <Text style={styles.muted}>{row.date}</Text>
              <View style={styles.row}>
                {name ? <Action label="Edit set" disabled={saving} onPress={() => {
                  pick(row.exerciseId); setQuery(name); setEditing(row.id);
                  setWeight(String(row.weight)); setReps(String(row.reps)); setUnit(row.unit); setNotice("Edit this set in the exercise card above.");
                }} /> : null}
                <Action label="Remove set" disabled={saving} onPress={() => setPendingDelete(row.id)} />
              </View>
              {pendingDelete === row.id ? (
                <View style={styles.row}>
                  <Action label="Cancel removal" disabled={saving} onPress={() => setPendingDelete(null)} />
                  <Action label="Confirm removal" disabled={saving} onPress={() => void save(rows.filter((entry) => entry.id !== row.id), () => {
                    setPendingDelete(null);
                    if (editing === row.id) { setEditing(null); setWeight(""); setReps(""); }
                    setNotice("Guest set removed.");
                  })} />
                </View>
              ) : null}
            </View>
          );
        })}
        {notice && !selected ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
      </Card>
      <Action label="Account sign-in (optional)" disabled={saving} onPress={() => router.replace("/sign-in")} />
    </ScreenContainer>
  );
}

function Action({ label, onPress, disabled = false, primary = false, selected }: {
  label: string; onPress: () => void; disabled?: boolean; primary?: boolean; selected?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
      style={[styles.button, (primary || selected) && styles.buttonAccent, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, (primary || selected) && styles.buttonTextAccent]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: "800", color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { minHeight: 44, minWidth: 80, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, color: colors.text },
  button: { minHeight: 44, borderRadius: radius.sm, justifyContent: "center", backgroundColor: colors.surfaceMuted, paddingVertical: 8, paddingHorizontal: 12 },
  buttonAccent: { backgroundColor: colors.accent },
  buttonText: { color: colors.text, fontWeight: "700" },
  buttonTextAccent: { color: "white" },
  disabled: { opacity: 0.45 },
  muted: { color: colors.muted },
  flex: { flex: 1 },
  setRow: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }
});
