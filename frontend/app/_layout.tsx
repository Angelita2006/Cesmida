import { Redirect, Stack, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/lib/auth";
import { theme } from "../src/constants/theme";

function AppNavigation() {
  const { enabled, ready, session } = useAuth();
  const segments = useSegments();
  const isLoginScreen = segments[0] === "login";
  const isPublicScreen = isLoginScreen || segments[0] === "downloads";

  if (enabled && !ready) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.canvas }}><ActivityIndicator color={theme.colors.green} /></View>;
  }
  if (enabled && !session && !isPublicScreen) return <Redirect href="/login" />;
  if (enabled && session && isLoginScreen) return <Redirect href="/(tabs)" />;
  if (!enabled && isLoginScreen) return <Redirect href="/(tabs)" />;

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}

export default function RootLayout() {
  return <AuthProvider><SafeAreaProvider><StatusBar style="dark" backgroundColor={theme.colors.canvas} /><AppNavigation /></SafeAreaProvider></AuthProvider>;
}