import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";

import { GuestAppearance } from "@/components/GuestAppearance";
import { GuestToday } from "@/components/GuestToday";
import { getAccountClient } from "@/lib/supabase";

let accountReturnPending = false;

async function finishAccountReturn() {
  let nextPath = "/sign-in";
  try {
    const supabase = getAccountClient();
    const result = await supabase?.auth.getSession();
    if (result?.data.session) nextPath = "/today";
  } catch {
    // An unusable confirmation should return to account sign-in, not change guest data.
  }
  // Supabase removes its callback hash after consuming it. Finish outside the
  // React navigation lifecycle so a hash-triggered remount cannot cancel this.
  window.location.replace(nextPath);
}

export default function Index() {
  const [guestReady, setGuestReady] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const query = new URLSearchParams(window.location.search);
      if (accountReturnPending) return;
      if (hash.has("access_token") || hash.has("error_description") || query.has("code")) {
        accountReturnPending = true;
        void finishAccountReturn();
        return;
      }
    }
    setGuestReady(true);
  }, []);
  return guestReady ? <GuestAppearance><GuestToday /></GuestAppearance> : <ActivityIndicator accessibilityLabel="Opening PulsePilot" />;
}
