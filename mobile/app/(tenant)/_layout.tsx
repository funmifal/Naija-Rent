import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { AppSplashScreen } from '../../src/components/ui/AppSplashScreen';
import { useTheme } from '../../src/context/ThemeContext';

export default function TenantLayout() {
  const { user, isLoading, isSuspended } = useAuth();
  const { colors } = useTheme();

  if (isLoading) {
    return <AppSplashScreen message="Loading tenant portal..." />;
  }

  if (!user || isSuspended) {
    return <Redirect href="/(auth)/welcome" />;
  }

  // Tenant or Admin permitted
  if (user.role !== 'TENANT' && user.role !== 'ADMIN') {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}
