import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { AppSplashScreen } from '../../src/components/ui/AppSplashScreen';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { EmailVerificationPrompt } from '../../src/components/auth/EmailVerificationPrompt';
import { useTheme } from '../../src/context/ThemeContext';

export default function AdminLayout() {
  const { user, isLoading, isSuspended } = useAuth();
  const { colors } = useTheme();

  if (isLoading) {
    return <AppSplashScreen message="Loading admin console..." />;
  }

  if (!user || isSuspended || user.role !== 'ADMIN') {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (user.isEmailVerified === false) {
    return (
      <ScreenContainer scrollable padded>
        <EmailVerificationPrompt email={user.email} userName={user.name} />
      </ScreenContainer>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="users" options={{ headerShown: false }} />
      <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="reports" options={{ headerShown: false }} />
      <Stack.Screen name="report/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}
