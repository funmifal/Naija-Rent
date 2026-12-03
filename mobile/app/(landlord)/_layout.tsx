import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { AppSplashScreen } from '../../src/components/ui/AppSplashScreen';
import { useTheme } from '../../src/context/ThemeContext';

export default function LandlordLayout() {
  const { user, isLoading, isSuspended } = useAuth();
  const { colors } = useTheme();

  if (isLoading) {
    return <AppSplashScreen message="Loading host portal..." />;
  }

  if (!user || isSuspended) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (user.role !== 'LANDLORD' && user.role !== 'AGENT' && user.role !== 'ADMIN') {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="property/create"
        options={{
          headerShown: false,
          presentation: 'card',
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="property/[id]/edit"
        options={{
          headerShown: false,
          presentation: 'card',
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="property/[id]/photos"
        options={{
          headerShown: false,
          presentation: 'card',
          animation: 'slide_from_right',
        }}
      />
    </Stack>
  );
}
