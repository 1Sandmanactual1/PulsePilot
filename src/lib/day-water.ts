import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { validWorkoutDate } from "./account-training-days";
import { localDay } from "./guest-workout";
import { appStorage } from "./storage";
import { getAccountClient } from "./supabase";

export const waterQuickAddOz = 8;
const maxQuickAddOz = 2000;
export type WaterScope = { kind: "guest" } | { kind: "account"; owner: string };
function keyFor(scope: WaterScope, day: string) {
  if (!validWorkoutDate(day)) throw new Error("Invalid water log date.");
  if (scope.kind === "guest") return "pulsepilot.water-quick-add.v1.guest." + day;
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(scope.owner)) throw new Error("Sign in again to log water.");
  return "pulsepilot.water-quick-add.v1.account." + scope.owner + "." + day;
}
function readAmount(raw: string | null) {
  if (raw === null) return undefined;
  if (!/^[1-9]\d{0,3}$/.test(raw)) throw new Error("Couldn’t read water saved on this device.");
  const parsed = Number(raw);
  if (parsed > maxQuickAddOz || parsed % waterQuickAddOz !== 0) throw new Error("Couldn’t read water saved on this device.");
  return parsed;
}
async function appendWater(key: string, day: string, current: () => boolean) {
  const guard = () => {
    if (!current() || localDay() !== day) throw new Error("The active day or account changed. Nothing was added.");
  };
  const write = async () => {
    guard();
    const ledger = readAmount(await appStorage.getItem(key)) ?? 0;
    guard();
    const next = ledger + waterQuickAddOz;
    if (next > maxQuickAddOz) throw new Error("This day’s local water log has reached its limit.");
    await appStorage.setItem(key, String(next));
    if (readAmount(await appStorage.getItem(key)) !== next) throw new Error("Couldn’t verify the addition. Reload before trying again.");
    return next;
  };
  if (typeof window !== "undefined") {
    if (!navigator.locks) throw new Error("This browser can’t safely add water in this view.");
    return navigator.locks.request(key, { ifAvailable: true }, lock => {
      if (!lock) throw new Error("Water is being logged in another tab. Try again once it finishes.");
      return write();
    });
  }
  if (nativeWrites.has(key)) throw new Error("Water is being logged. Wait for it to finish.");
  nativeWrites.add(key);
  try { return await write(); }
  finally { nativeWrites.delete(key); }
}
const nativeWrites = new Set<string>();

type WaterReading = { key: string; amount?: number; failed?: boolean };
export function useDayWater(scope: WaterScope | undefined, day: string, enabled: boolean) {
  let key: string | undefined;
  try { key = scope && keyFor(scope, day); } catch { /* Fail closed without a verified key. */ }
  const [reading, setReading] = useState<WaterReading>();
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const focus = useRef<string | undefined>(undefined);
  const currentKey = useRef(key);
  currentKey.current = key;
  useFocusEffect(useCallback(() => {
    let active = true;
    focus.current = key;
    setNotice("");
    if (key) {
      void appStorage.getItem(key).then(readAmount).then(amount => {
        if (active && !locked.current) setReading({ key, amount });
      }).catch(() => {
        if (active && !locked.current) setReading({ key, failed: true });
      });
    }
    return () => { active = false; focus.current = undefined; };
  }, [key]));
  const current = reading?.key === key ? reading : undefined;
  const writable = !!key && !!current && !current.failed && enabled && localDay() === day && !saving;
  async function add() {
    if (!writable || !key || locked.current || focus.current !== key) return;
    locked.current = true;
    setSaving(true);
    setNotice("");
    try {
      if (scope?.kind === "account") {
        const response = await getAccountClient()?.auth.getUser();
        if (response?.error || response?.data.user?.id !== scope.owner) {
          throw new Error("Couldn’t verify the signed-in account. No water was added.");
        }
      }
      const next = await appendWater(key, day, () => focus.current === key && currentKey.current === key);
      if (currentKey.current === key) { setReading({ key, amount: next }); setNotice("Added 8 fl oz on this device."); }
    } catch (why) {
      if (currentKey.current === key) setNotice(why instanceof Error ? why.message : "Couldn’t add water.");
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  return { ...current, missing: !current, writable, saving, notice, add };
}
