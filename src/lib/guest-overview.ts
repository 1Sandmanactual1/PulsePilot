import { AppState } from "react-native";
import { useEffect, useState } from "react";
import { appStorage } from "@/lib/storage";
import { foodForDay, GUEST_FOOD_KEY, readGuestFood, type GuestFood } from "@/lib/guest-food";
import { GUEST_WORKOUT_KEY, localDay, readGuestSets, stepGuestDay, type GuestSet } from "@/lib/guest-workout";

export function useGuestOverview() {
  const [date, setDate] = useState(() => localDay());
  const [food, setFood] = useState<GuestFood | null | undefined>();
  const [workouts, setWorkouts] = useState<GuestSet[] | null | undefined>();
  useEffect(() => {
    let active = true;
    let request = 0;
    function load() {
      const revision = ++request;
      setDate(localDay());
      void appStorage.getItem(GUEST_FOOD_KEY).then(readGuestFood)
        .then((value) => { if (active && revision === request) setFood(value); })
        .catch(() => { if (active && revision === request) setFood(null); });
      void appStorage.getItem(GUEST_WORKOUT_KEY).then(readGuestSets)
        .then((value) => { if (active && revision === request) setWorkouts(value); })
        .catch(() => { if (active && revision === request) setWorkouts(null); });
    }
    load();
    const timer = setInterval(() => setDate(localDay()), 15_000);
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") load(); });
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return { date, food, workouts };
}

export function weekOverview(date: string, food: GuestFood | null | undefined, workouts: GuestSet[] | null | undefined) {
  const result = [];
  for (let offset = 0, day = date; offset < 7; offset++, day = stepGuestDay(day, -1)) {
    const diary = food ? foodForDay(food.entries, day) : null;
    const completed = workouts?.filter((set) => set.date === day && set.completed !== false);
    result.push({
      date: day,
      calories: diary && diary.rows.length > 0 ? diary.total.calories : null,
      completed: completed?.length ?? null
    });
  }
  return result;
}

export const guestNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });

export function guestDayParameter(value: string | undefined, current = localDay()): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > current) return null;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value && value !== current ? value : null;
}
