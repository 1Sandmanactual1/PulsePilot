import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";

import { AuthProvider, useAuth } from "@/providers/AuthProvider";
import { AppStateProvider } from "@/providers/AppStateProvider";
import { OwnerCoachLauncher } from "@/components/OwnerCoachLauncher";
import { colors } from "@/theme/theme";

function RootNavigator() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <View style={{ alignItems: "center", backgroundColor: colors.background, flex: 1, justifyContent: "center" }}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

function AccountWorkspace() {
  const { session } = useAuth();
  return (
    <AppStateProvider key={session?.user.id ?? "signed-out"}>
      <RootNavigator />
      <OwnerCoachLauncher />
    </AppStateProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AccountWorkspace />
    </AuthProvider>
  );
}
