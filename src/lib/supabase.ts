import "react-native-url-polyfill/auto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { appStorage } from "@/lib/storage";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let client: SupabaseClient | null = null;

export function getAccountClient() {
  if (client || !hasSupabaseEnv()) return client;
  // Load the auth SDK only on explicit account routes. Its module initialization can read storage.
  const { createClient } = require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
  client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: true,
      detectSessionInUrl: true,
      storage: appStorage
    }
  });
  return client;
}

export function hasSupabaseEnv() {
  return Boolean(supabaseUrl && supabaseAnonKey);
}
