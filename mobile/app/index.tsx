import React from 'react';
import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/context/AuthContext';
import { AppSplashScreen } from '../src/components/ui/AppSplashScreen';

/**
 * Root index route
 * Inspects authentication state and declaratively redirects to the appropriate
 * screen once session bootstrap completes, preventing hanging splash screens.
 */
export default function Index() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <AppSplashScreen message="Initializing House Rental..." />;
  }

  if (!user) {
    // Phase 4: web visitors land on public discovery feed; native keeps welcome flow.
    if (Platform.OS === 'web') {
      return <Redirect href="/(public)" />;
    }
    return <Redirect href="/(auth)/welcome" />;
  }

  if (user.isSuspended) {
    return <Redirect href="/(auth)/suspended" />;
  }


  if (user.role === 'TENANT') {
    return <Redirect href="/(tenant)/(tabs)" />;
  }

  if (user.role === 'LANDLORD' || user.role === 'AGENT') {
    return <Redirect href="/(landlord)/(tabs)" />;
  }

  if (user.role === 'ADMIN') {
    return <Redirect href="/(admin)" />;
  }

  return <Redirect href="/(auth)/welcome" />;
}

