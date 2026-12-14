import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="guest" />
        <Stack.Screen name="guest-settings" />
        <Stack.Screen name="food-log" />
        <Stack.Screen name="progress" />
        <Stack.Screen name="(account)" />
      </Stack>
    </>
  );
}
