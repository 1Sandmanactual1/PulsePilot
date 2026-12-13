import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { appStorage } from "@/lib/storage";
import { darkGuestColors, lightGuestColors } from "@/theme/guest-theme";

export const GUEST_THEME_KEY = "pulsepilot.guest-appearance.v1";
type Appearance = "dark" | "light";
type AppearanceContext = { appearance: Appearance; toggle: () => void; colors: typeof darkGuestColors };
const Context = createContext<AppearanceContext>({ appearance: "dark", toggle: () => {}, colors: darkGuestColors });
let latestGuestAppearance: Appearance = "dark";

export function GuestAppearance({ children }: PropsWithChildren) {
  const [appearance, setAppearance] = useState<Appearance>(latestGuestAppearance);

  useEffect(() => {
    let active = true;
    const initial = latestGuestAppearance;
    void appStorage.getItem(GUEST_THEME_KEY).then((value) => {
      if (!active || latestGuestAppearance !== initial || (value !== "dark" && value !== "light")) return;
      latestGuestAppearance = value;
      setAppearance(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  function toggle() {
    const next = appearance === "dark" ? "light" : "dark";
    latestGuestAppearance = next;
    setAppearance(next);
    void appStorage.setItem(GUEST_THEME_KEY, next).catch(() => {});
  }

  return <Context.Provider value={{ appearance, toggle, colors: appearance === "dark" ? darkGuestColors : lightGuestColors }}>{children}</Context.Provider>;
}

export function useGuestAppearance() {
  return useContext(Context);
}
