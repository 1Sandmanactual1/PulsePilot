import { useEffect, useState } from "react";
import { ActivityIndicator, Platform } from "react-native";

import { GuestAppearance } from "@/components/GuestAppearance";
import { GuestToday } from "@/components/GuestToday";
import { getAccountClient } from "@/lib/supabase";

let accountReturnPending = false;

async function hasRestoredAccount() {
  try {
    const result = await getAccountClient()?.auth.getSession();
    return Boolean(!result?.error && result?.data.session);
  } catch {
    return false;
  }
}

async function finishAccountReturn() {
  const nextPath = await hasRestoredAccount() ? "/today" : "/sign-in";
  // Supabase removes its callback hash after consuming it. Finish outside the
  // React navigation lifecycle so a hash-triggered remount cannot cancel this.
  window.location.replace(nextPath);
}

export default function Index() {
  const [guestReady, setGuestReady] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const query = new URLSearchParams(window.location.search);
      if (accountReturnPending) return;
      if (hash.has("access_token") || hash.has("error_description") || query.has("code")) {
        accountReturnPending = true;
        void finishAccountReturn();
        return;
      }
      let active = true;
      void hasRestoredAccount().then((signedIn) => {
        if (!active) return;
        if (signedIn) window.location.replace("/today");
        else setGuestReady(true);
      });
      return () => { active = false; };
    }
    setGuestReady(true);
  }, []);
  return guestReady ? <GuestAppearance><GuestToday /></GuestAppearance> : <ActivityIndicator accessibilityLabel="Opening PulsePilot" />;
}
