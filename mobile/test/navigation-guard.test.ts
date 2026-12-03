import { evaluateNavigationGuard } from '../src/hooks/useProtectedRoute';
import { AuthUser } from '../src/types/auth.types';

export async function runNavigationGuardTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const tenantUser: AuthUser = {
      id: 't1',
      name: 'Tenant User',
      email: 'tenant@test.com',
      phone: null,
      role: 'TENANT',
      avatarUrl: null,
      isSuspended: false,
    };

    const landlordUser: AuthUser = {
      id: 'l1',
      name: 'Landlord User',
      email: 'landlord@test.com',
      phone: null,
      role: 'LANDLORD',
      avatarUrl: null,
      isSuspended: false,
    };

    const agentUser: AuthUser = {
      id: 'ag1',
      name: 'Agent User',
      email: 'agent@test.com',
      phone: null,
      role: 'AGENT',
      avatarUrl: null,
      isSuspended: false,
    };

    const adminUser: AuthUser = {
      id: 'a1',
      name: 'Admin User',
      email: 'admin@test.com',
      phone: null,
      role: 'ADMIN',
      avatarUrl: null,
      isSuspended: false,
    };

    const suspendedUser: AuthUser = {
      id: 's1',
      name: 'Suspended User',
      email: 'suspended@test.com',
      phone: null,
      role: 'TENANT',
      avatarUrl: null,
      isSuspended: true,
    };

    // State 1: Initial Loading Gate
    const loadingAction = evaluateNavigationGuard({ user: null, isLoading: true, segments: ['(tenant)'] });
    if (loadingAction.type !== 'LOADING') {
      throw new Error(`Expected LOADING action when isLoading=true, got ${JSON.stringify(loadingAction)}`);
    }

    // State 2: Unauthenticated outside (auth) group
    const unauthRedirect = evaluateNavigationGuard({ user: null, isLoading: false, segments: ['(tenant)', '(tabs)'] });
    if (unauthRedirect.type !== 'REDIRECT' || unauthRedirect.target !== '/(auth)/welcome') {
      throw new Error(`Expected redirect to welcome, got ${JSON.stringify(unauthRedirect)}`);
    }

    // State 3: Unauthenticated inside (auth) group (permitted)
    const unauthPermitted = evaluateNavigationGuard({ user: null, isLoading: false, segments: ['(auth)', 'login'] });
    if (unauthPermitted.type !== 'NONE') {
      throw new Error(`Expected NONE for unauthenticated user on login, got ${JSON.stringify(unauthPermitted)}`);
    }

    // State 4: Suspended User routed to suspended screen
    const suspendedRedirect = evaluateNavigationGuard({ user: suspendedUser, isLoading: false, segments: ['(tenant)', '(tabs)'] });
    if (suspendedRedirect.type !== 'REDIRECT' || suspendedRedirect.target !== '/(auth)/suspended') {
      throw new Error(`Expected redirect to suspended, got ${JSON.stringify(suspendedRedirect)}`);
    }

    // State 5: Suspended User on suspended screen (permitted)
    const suspendedOnScreen = evaluateNavigationGuard({ user: suspendedUser, isLoading: false, segments: ['(auth)', 'suspended'] });
    if (suspendedOnScreen.type !== 'NONE') {
      throw new Error(`Expected NONE when suspended user is on suspended screen, got ${JSON.stringify(suspendedOnScreen)}`);
    }

    // State 6: Authenticated TENANT on auth screens redirected to (tenant)/(tabs)
    const tenantOnAuth = evaluateNavigationGuard({ user: tenantUser, isLoading: false, segments: ['(auth)', 'login'] });
    if (tenantOnAuth.type !== 'REDIRECT' || tenantOnAuth.target !== '/(tenant)/(tabs)') {
      throw new Error(`Expected redirect to tenant tabs, got ${JSON.stringify(tenantOnAuth)}`);
    }

    // State 7: Authenticated LANDLORD on auth screens redirected to (landlord)/(tabs)
    const landlordOnAuth = evaluateNavigationGuard({ user: landlordUser, isLoading: false, segments: ['(auth)', 'login'] });
    if (landlordOnAuth.type !== 'REDIRECT' || landlordOnAuth.target !== '/(landlord)/(tabs)') {
      throw new Error(`Expected redirect to landlord tabs, got ${JSON.stringify(landlordOnAuth)}`);
    }

    // State 8: Authenticated AGENT on auth screens redirected to (landlord)/(tabs)
    const agentOnAuth = evaluateNavigationGuard({ user: agentUser, isLoading: false, segments: ['(auth)', 'login'] });
    if (agentOnAuth.type !== 'REDIRECT' || agentOnAuth.target !== '/(landlord)/(tabs)') {
      throw new Error(`Expected redirect to landlord tabs for agent, got ${JSON.stringify(agentOnAuth)}`);
    }

    // State 9: Authenticated ADMIN on auth screens redirected to (admin)
    const adminOnAuth = evaluateNavigationGuard({ user: adminUser, isLoading: false, segments: ['(auth)', 'login'] });
    if (adminOnAuth.type !== 'REDIRECT' || adminOnAuth.target !== '/(admin)') {
      throw new Error(`Expected redirect to admin root, got ${JSON.stringify(adminOnAuth)}`);
    }

    // State 10: Role Isolation - TENANT attempting to enter landlord or admin group
    const tenantInLandlord = evaluateNavigationGuard({ user: tenantUser, isLoading: false, segments: ['(landlord)', '(tabs)'] });
    if (tenantInLandlord.type !== 'REDIRECT' || tenantInLandlord.target !== '/(tenant)/(tabs)') {
      throw new Error(`Expected cross-role redirect for tenant in landlord group, got ${JSON.stringify(tenantInLandlord)}`);
    }

    const tenantInAdmin = evaluateNavigationGuard({ user: tenantUser, isLoading: false, segments: ['(admin)'] });
    if (tenantInAdmin.type !== 'REDIRECT' || tenantInAdmin.target !== '/(tenant)/(tabs)') {
      throw new Error(`Expected cross-role redirect for tenant in admin group, got ${JSON.stringify(tenantInAdmin)}`);
    }

    // State 11: Role Isolation - LANDLORD attempting to enter tenant or admin group
    const landlordInTenant = evaluateNavigationGuard({ user: landlordUser, isLoading: false, segments: ['(tenant)', '(tabs)'] });
    if (landlordInTenant.type !== 'REDIRECT' || landlordInTenant.target !== '/(landlord)/(tabs)') {
      throw new Error(`Expected cross-role redirect for landlord in tenant group, got ${JSON.stringify(landlordInTenant)}`);
    }

    // State 12: Role Isolation - ADMIN attempting to enter user groups
    const adminInTenant = evaluateNavigationGuard({ user: adminUser, isLoading: false, segments: ['(tenant)', '(tabs)'] });
    if (adminInTenant.type !== 'REDIRECT' || adminInTenant.target !== '/(admin)') {
      throw new Error(`Expected cross-role redirect for admin in tenant group, got ${JSON.stringify(adminInTenant)}`);
    }

    // State 13: Deep link reset-password allowed for authenticated users
    const resetPasswordPermitted = evaluateNavigationGuard({ user: tenantUser, isLoading: false, segments: ['(auth)', 'reset-password'] });
    if (resetPasswordPermitted.type !== 'NONE') {
      throw new Error(`Expected NONE for deep-linked reset-password, got ${JSON.stringify(resetPasswordPermitted)}`);
    }

    // State 14: Real-time Role Change
    // User role updated from TENANT to LANDLORD while on tenant screen
    const roleChangedAction = evaluateNavigationGuard({ user: landlordUser, isLoading: false, segments: ['(tenant)', '(tabs)'] });
    if (roleChangedAction.type !== 'REDIRECT' || roleChangedAction.target !== '/(landlord)/(tabs)') {
      throw new Error(`Expected role change redirect to landlord tabs, got ${JSON.stringify(roleChangedAction)}`);
    }

    // State 15: Unauthenticated guest accessing (public) discovery
    const guestPublicAction = evaluateNavigationGuard({ user: null, isLoading: false, segments: ['(public)'] });
    if (guestPublicAction.type !== 'NONE') {
      throw new Error(`Expected NONE for unauthenticated guest on (public), got ${JSON.stringify(guestPublicAction)}`);
    }

    // State 16: Unauthenticated guest accessing public property details
    const guestPropertyDetailsAction = evaluateNavigationGuard({ user: null, isLoading: false, segments: ['property', 'some-uuid'] });
    if (guestPropertyDetailsAction.type !== 'NONE') {
      throw new Error(`Expected NONE for unauthenticated guest on property/[id], got ${JSON.stringify(guestPropertyDetailsAction)}`);
    }

    // State 17: Authenticated users (TENANT, LANDLORD, ADMIN) accessing property details
    const tenantPropAction = evaluateNavigationGuard({ user: tenantUser, isLoading: false, segments: ['property', 'some-uuid'] });
    if (tenantPropAction.type !== 'NONE') {
      throw new Error(`Expected NONE for authenticated tenant on property/[id], got ${JSON.stringify(tenantPropAction)}`);
    }
    const landlordPropAction = evaluateNavigationGuard({ user: landlordUser, isLoading: false, segments: ['property', 'some-uuid'] });
    if (landlordPropAction.type !== 'NONE') {
      throw new Error(`Expected NONE for authenticated landlord on property/[id], got ${JSON.stringify(landlordPropAction)}`);
    }
    const adminPropAction = evaluateNavigationGuard({ user: adminUser, isLoading: false, segments: ['property', 'some-uuid'] });
    if (adminPropAction.type !== 'NONE') {
      throw new Error(`Expected NONE for authenticated admin on property/[id], got ${JSON.stringify(adminPropAction)}`);
    }

    // State 18: Newly registered / unverified users may complete onboarding and land on dashboard verification gate
    const unverifiedUser: AuthUser = {
      ...tenantUser,
      isEmailVerified: false,
    };
    const unverifiedOnOnboarding = evaluateNavigationGuard({
      user: unverifiedUser,
      isLoading: false,
      segments: ['(auth)', 'onboarding'],
    });
    if (unverifiedOnOnboarding.type !== 'NONE') {
      throw new Error(
        `Expected NONE for unverified user on onboarding, got ${JSON.stringify(unverifiedOnOnboarding)}`
      );
    }

    const unverifiedToDashboard = evaluateNavigationGuard({
      user: unverifiedUser,
      isLoading: false,
      segments: ['(tenant)', '(tabs)'],
    });
    if (unverifiedToDashboard.type !== 'NONE') {
      throw new Error(
        `Expected NONE for unverified user entering dashboard verification gate, got ${JSON.stringify(unverifiedToDashboard)}`
      );
    }

    const unverifiedOnVerifyScreen = evaluateNavigationGuard({
      user: unverifiedUser,
      isLoading: false,
      segments: ['(auth)', 'verify-email'],
    });
    if (unverifiedOnVerifyScreen.type !== 'NONE') {
      throw new Error(
        `Expected NONE for unverified user on verify-email, got ${JSON.stringify(unverifiedOnVerifyScreen)}`
      );
    }

    return { name: 'Expo Router Navigation Guard (All 8 Lifecycle States & Public Discovery)', passed: true };
  } catch (err) {
    return { name: 'Expo Router Navigation Guard (All 8 Lifecycle States)', passed: false, error: (err as Error).message };
  }
}
