import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { AuthUser } from '../types/auth.types';

export interface GuardEvaluationInput {
  user: AuthUser | null;
  isLoading: boolean;
  segments: readonly string[] | string[];
  isOffline?: boolean;
}

export type GuardAction =
  | { type: 'LOADING' }
  | { type: 'NONE' }
  | { type: 'REDIRECT'; target: string };

/**
 * Pure evaluation function for Expo Router navigation guard.
 * Can be unit tested with 100% determinism across all 8 lifecycle states.
 */
export function evaluateNavigationGuard(input: GuardEvaluationInput): GuardAction {
  const { user, isLoading, segments, isOffline } = input;

  if (isLoading) {
    return { type: 'LOADING' };
  }

  // If in offline recovery mode, suspend route redirection until reconnected
  if (isOffline) {
    return { type: 'NONE' };
  }

  const currentGroup = segments[0] as string | undefined;
  const currentSubRoute = segments[1] as string | undefined;

  const inAuthGroup = currentGroup === '(auth)';
  const inTenantGroup = currentGroup === '(tenant)';
  const inLandlordGroup = currentGroup === '(landlord)';
  const inAdminGroup = currentGroup === '(admin)';
  const isPublicRoute = currentGroup === 'property' || currentGroup === '(public)';

  // 1. Unauthenticated or Expired Session or Logout
  if (!user) {
    if (!inAuthGroup && !isPublicRoute) {
      return { type: 'REDIRECT', target: '/(auth)/welcome' };
    }
    return { type: 'NONE' };
  }

  // 2. Suspended Account
  if (user.isSuspended) {
    if (!inAuthGroup || currentSubRoute !== 'suspended') {
      return { type: 'REDIRECT', target: '/(auth)/suspended' };
    }
    return { type: 'NONE' };
  }

  const role = user.role;

  // 3. Authenticated user inside (auth) group
  if (inAuthGroup) {
    // Allow onboarding and verification/password-reset transitions to complete cleanly
    if (
      currentSubRoute === 'onboarding' ||
      currentSubRoute === 'reset-password' ||
      currentSubRoute === 'verify-email'
    ) {
      return { type: 'NONE' };
    }

    if (role === 'TENANT') {
      return { type: 'REDIRECT', target: '/(tenant)/(tabs)' };
    }
    if (role === 'LANDLORD' || role === 'AGENT') {
      return { type: 'REDIRECT', target: '/(landlord)/(tabs)' };
    }
    if (role === 'ADMIN') {
      return { type: 'REDIRECT', target: '/(admin)' };
    }
  }

  // 4. Role Isolation Enforcement
  if (role === 'TENANT') {
    if (inLandlordGroup || inAdminGroup) {
      return { type: 'REDIRECT', target: '/(tenant)/(tabs)' };
    }
  } else if (role === 'LANDLORD' || role === 'AGENT') {
    if (inTenantGroup || inAdminGroup) {
      return { type: 'REDIRECT', target: '/(landlord)/(tabs)' };
    }
  } else if (role === 'ADMIN') {
    if (inTenantGroup || inLandlordGroup) {
      return { type: 'REDIRECT', target: '/(admin)' };
    }
  }

  return { type: 'NONE' };
}

/**
 * Reactive custom hook for Expo Router Root Layout.
 */
export function useProtectedRoute(
  user: AuthUser | null,
  isLoading: boolean,
  isOffline?: boolean
) {
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const action = evaluateNavigationGuard({ user, isLoading, segments, isOffline });

    if (action.type === 'REDIRECT') {
      const timer = setTimeout(() => {
        router.replace(action.target as unknown as Parameters<typeof router.replace>[0]);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [user, isLoading, segments, isOffline, router]);
}
