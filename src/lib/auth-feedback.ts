export type SignupOutcome = { status: "signed-in" | "confirmation-needed" } | { status: "error"; message: string };

type AuthFailure = { code?: string; status?: number };

const serviceUnavailable = "Sign-in is temporarily unavailable. Please try again later.";

export function authErrorMessage(mode: "sign-in" | "sign-up", error: AuthFailure | null | undefined) {
  if (error?.code === "email_not_confirmed") {
    return "Confirm your email before signing in. Check your inbox or spam folder for the verification link.";
  }
  if (error?.code === "invalid_credentials") {
    return "The email or password didn’t match. Check both and try again.";
  }
  if (error?.code === "weak_password" && mode === "sign-up") {
    return "Choose a stronger password and try again.";
  }
  if (error?.status === 429 || error?.code === "over_email_send_rate_limit") {
    return "Too many attempts. Wait a few minutes before trying again.";
  }
  if (mode === "sign-up" && (error?.code === "user_already_exists" || error?.code === "email_exists")) {
    return "We couldn’t complete account setup with those details. If you’ve already registered, switch to Sign in.";
  }
  return mode === "sign-in" ? serviceUnavailable : "Account setup couldn’t be completed. Please try again later.";
}

export function signupOutcome(hasSession: boolean, error?: AuthFailure | null): SignupOutcome {
  if (error) return { status: "error", message: authErrorMessage("sign-up", error) };
  return { status: hasSession ? "signed-in" : "confirmation-needed" };
}

export const signupConfirmationNotice = "Check your inbox or spam folder for a confirmation link. If one arrives, open it, then return to PulsePilot to sign in. If you already have an account, switch to Sign in.";
