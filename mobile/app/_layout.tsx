import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { SavedPropertiesProvider } from '../src/context/SavedPropertiesContext';
import { ViewingRequestsProvider } from '../src/context/ViewingRequestsContext';
import { HostPropertiesProvider } from '../src/context/HostPropertiesContext';
import { NotificationProvider } from '../src/context/NotificationContext';
import { useProtectedRoute } from '../src/hooks/useProtectedRoute';
import { AppSplashScreen } from '../src/components/ui/AppSplashScreen';
import { OfflineRecoveryScreen } from '../src/components/ui/OfflineRecoveryScreen';
import { AppDialogProvider } from '../src/components/ui/AppDialog';

function NavigationRoot() {
  const { colors, isDark } = useTheme();
  const { user, isLoading, isOffline, retryBootstrap } = useAuth();

  // Centralized Navigation Guard handling all 8 lifecycle states
  useProtectedRoute(user, isLoading, isOffline);

  if (isLoading) {
    return (
      <>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AppSplashScreen message="Checking your session..." />
      </>
    );
  }

  if (isOffline) {
    return (
      <>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <OfflineRecoveryScreen onRetry={retryBootstrap} />
      </>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(public)" options={{ headerShown: false }} />
        <Stack.Screen name="(tenant)" options={{ headerShown: false }} />
        <Stack.Screen name="(landlord)" options={{ headerShown: false }} />
        <Stack.Screen name="(admin)" options={{ headerShown: false }} />
        <Stack.Screen
          name="property/[id]"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="modals/contact-host"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="modals/request-viewing"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="viewing-request/[id]"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="notifications"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="modals/report"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="modals/subscription-checkout"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <ThemeProvider>
        <AppSplashScreen message="Loading typography and assets..." />
      </ThemeProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppDialogProvider>
          <AuthProvider>
            <SavedPropertiesProvider>
              <ViewingRequestsProvider>
                <HostPropertiesProvider>
                  <NotificationProvider>
                    <NavigationRoot />
                  </NotificationProvider>
                </HostPropertiesProvider>
              </ViewingRequestsProvider>
            </SavedPropertiesProvider>
          </AuthProvider>
        </AppDialogProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
