import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect } from "expo-router";

import { Card } from "@/components/Card";
import { ScreenContainer } from "@/components/ScreenContainer";
import { SectionHeader } from "@/components/SectionHeader";
import { ToggleRow } from "@/components/ToggleRow";
import { useAuth } from "@/providers/AuthProvider";
import { authErrorMessage, signupConfirmationNotice } from "@/lib/auth-feedback";
import { colors, radius, spacing } from "@/theme/theme";

export default function SignInScreen() {
  const { session, signInWithEmail, signUpWithEmail, rememberEmail, savedEmail } = useAuth();
  const [email, setEmail] = useState(savedEmail);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(rememberEmail);
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [showSignInHelp, setShowSignInHelp] = useState(false);

  if (session) {
    return <Redirect href="/(tabs)" />;
  }

  function chooseMode(next: "sign-in" | "sign-up") {
    if (next === mode || submitting.current) return;
    setMode(next);
    setPassword("");
    setErrorMessage(null);
    setNotice(null);
    setShowSignInHelp(false);
  }

  async function handleSubmit() {
    if (submitting.current) return;
    setErrorMessage(null);
    setNotice(null);
    const enteredEmail = email.trim();
    if (!enteredEmail || !password) {
      setErrorMessage("Enter your email and password.");
      return;
    }

    submitting.current = true;
    setPending(true);
    try {
      if (mode === "sign-in") {
        setErrorMessage(await signInWithEmail(enteredEmail, password, remember));
      } else {
        const outcome = await signUpWithEmail(enteredEmail, password);
        if (outcome.status === "error") {
          setErrorMessage(outcome.message);
        } else if (outcome.status === "confirmation-needed") {
          setPassword("");
          setNotice(signupConfirmationNotice);
        }
      }
    } catch {
      setErrorMessage(authErrorMessage(mode, null));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <ScreenContainer>
      <SectionHeader
        eyebrow="PulsePilot"
        title="Sign in to PulsePilot"
        description="Sign in with your email to see your account. Workout logs and imported set details stay on the device where you saved them."
      />

      <Card>
        <View style={styles.modeRow}>
          <Pressable disabled={pending} onPress={() => chooseMode("sign-in")} style={[styles.modeButton, mode === "sign-in" && styles.modeButtonActive]}>
            <Text style={[styles.modeText, mode === "sign-in" && styles.modeTextActive]}>Sign in</Text>
          </Pressable>
          <Pressable disabled={pending} onPress={() => chooseMode("sign-up")} style={[styles.modeButton, mode === "sign-up" && styles.modeButtonActive]}>
            <Text style={[styles.modeText, mode === "sign-up" && styles.modeTextActive]}>Create account</Text>
          </Pressable>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            editable={!pending}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            style={styles.input}
            value={email}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            editable={!pending}
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            placeholderTextColor={colors.muted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
        </View>

        {mode === "sign-in" ? (
          <ToggleRow
            description="Fill in the email next time on this device. Sign out when using a shared device."
            label="Remember email on this device"
            onValueChange={setRemember}
            value={remember}
          />
        ) : null}

        {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}

        <Pressable accessibilityRole="button" disabled={pending} onPress={handleSubmit} style={[styles.submit, pending && styles.disabled]}>
          <Text style={styles.submitText}>
            {pending ? mode === "sign-in" ? "Signing in…" : "Submitting account request…" : mode === "sign-in" ? "Sign in to PulsePilot" : "Create PulsePilot account"}
          </Text>
        </Pressable>

        {mode === "sign-in" ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => setShowSignInHelp((visible) => !visible)}>
              <Text style={styles.helpLink}>{showSignInHelp ? "Hide sign-in help" : "Need help signing in?"}</Text>
            </Pressable>
            {showSignInHelp ? (
              <Text style={styles.notice}>
                If you haven’t confirmed your email, look for the verification link in your inbox or spam folder. This build doesn’t send password reset links yet.
              </Text>
            ) : null}
          </>
        ) : null}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  modeRow: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    flexDirection: "row",
    padding: 4
  },
  modeButton: {
    alignItems: "center",
    borderRadius: radius.pill,
    flex: 1,
    paddingVertical: 10
  },
  modeButtonActive: {
    backgroundColor: colors.card
  },
  modeText: {
    color: colors.muted,
    fontWeight: "700"
  },
  modeTextActive: {
    color: colors.text
  },
  fieldGroup: {
    gap: 8
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700"
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 14
  },
  error: {
    color: colors.danger,
    fontWeight: "600"
  },
  notice: {
    color: colors.text,
    lineHeight: 21
  },
  helpLink: {
    color: colors.accent,
    fontWeight: "700",
    paddingVertical: 8
  },
  disabled: {
    opacity: 0.7
  },
  submit: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 14
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800"
  }
});
