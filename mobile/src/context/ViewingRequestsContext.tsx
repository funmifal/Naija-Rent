import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from './AuthContext';
import { viewingRequestService } from '../services/api/viewingRequest.service';
import {
  ViewingRequestResponse,
  CreateViewingRequestInput,
} from '../types/viewing-request.types';

export interface ViewingRequestsContextType {
  tenantRequests: ViewingRequestResponse[];
  inboundRequests: ViewingRequestResponse[];
  requests: ViewingRequestResponse[]; // Role-contextual active list
  isLoading: boolean;
  error: string | null;
  isMutating: (id: string) => boolean;
  refresh: () => Promise<void>;
  createRequest: (
    input: CreateViewingRequestInput
  ) => Promise<{ success: boolean; data?: ViewingRequestResponse; error?: string }>;
  acceptRequest: (
    id: string,
    hostNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  rejectRequest: (
    id: string,
    hostNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  cancelRequest: (id: string) => Promise<{ success: boolean; error?: string }>;
  completeRequest: (
    id: string,
    hostNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  getRequestById: (id: string) => Promise<ViewingRequestResponse | null>;
}

const ViewingRequestsContext = createContext<ViewingRequestsContextType | undefined>(undefined);

export const ViewingRequestsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const { user } = useAuth();

  const [tenantRequests, setTenantRequests] = useState<ViewingRequestResponse[]>([]);
  const [inboundRequests, setInboundRequests] = useState<ViewingRequestResponse[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mutatingSet, setMutatingSet] = useState<Set<string>>(new Set());

  const isMutating = useCallback(
    (id: string) => mutatingSet.has(id),
    [mutatingSet]
  );

  // Fetch role-appropriate viewing requests from backend
  const refresh = useCallback(async () => {
    if (!user) {
      setTenantRequests([]);
      setInboundRequests([]);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (user.role === 'TENANT') {
        const res = await viewingRequestService.getTenantRequests({ page: 1, limit: 50 });
        if (res.success && res.data) {
          setTenantRequests(res.data);
        } else {
          setError(res.error?.message || 'Failed to load viewing requests');
        }
      } else if (['LANDLORD', 'AGENT'].includes(user.role)) {
        const res = await viewingRequestService.getInboundRequests({ page: 1, limit: 50 });
        if (res.success && res.data) {
          setInboundRequests(res.data);
        } else {
          setError(res.error?.message || 'Failed to load inbound viewing requests');
        }
      } else if (user.role === 'ADMIN') {
        const [tenantRes, inboundRes] = await Promise.all([
          viewingRequestService.getTenantRequests({ page: 1, limit: 50 }),
          viewingRequestService.getInboundRequests({ page: 1, limit: 50 }),
        ]);
        if (tenantRes.success && tenantRes.data) setTenantRequests(tenantRes.data);
        if (inboundRes.success && inboundRes.data) setInboundRequests(inboundRes.data);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading requests';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  // Synchronize with auth state changes (clears stale state on logout / switching accounts)
  useEffect(() => {
    if (user) {
      refresh();
    } else {
      setTenantRequests([]);
      setInboundRequests([]);
      setError(null);
    }
  }, [user, refresh]);

  // Role-contextual active requests list
  const requests = useMemo(() => {
    if (!user) return [];
    if (user.role === 'TENANT') return tenantRequests;
    if (['LANDLORD', 'AGENT'].includes(user.role)) return inboundRequests;
    return [...tenantRequests, ...inboundRequests];
  }, [user, tenantRequests, inboundRequests]);

  // Create Viewing Request (Tenant action)
  const createRequest = useCallback(
    async (
      input: CreateViewingRequestInput
    ): Promise<{ success: boolean; data?: ViewingRequestResponse; error?: string }> => {
      if (!user) {
        Alert.alert('Sign In Required', 'Please sign in to request a property viewing.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign In', onPress: () => router.push('/(auth)/login') },
        ]);
        return { success: false, error: 'Authentication required' };
      }

      if (user.role !== 'TENANT') {
        Alert.alert('Tenant Only', 'Only tenant accounts can request property viewings.');
        return { success: false, error: 'Only tenants can create viewing requests' };
      }

      const res = await viewingRequestService.createViewingRequest(input);

      if (res.success && res.data) {
        const created = res.data;
        setTenantRequests((prev) => [created, ...prev]);
        return { success: true, data: created };
      } else {
        const errorMsg = res.error?.message || 'Failed to create viewing request';
        return { success: false, error: errorMsg };
      }
    },
    [user, router]
  );

  // Accept Request (Host action: PENDING -> ACCEPTED)
  const acceptRequest = useCallback(
    async (
      id: string,
      hostNotes?: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));

      const res = await viewingRequestService.acceptRequest(id, { hostNotes });

      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setInboundRequests((prev) =>
          prev.map((r) =>
            r.id === id ? { ...r, status: 'ACCEPTED', hostNotes: hostNotes || r.hostNotes } : r
          )
        );
        return { success: true };
      } else {
        // If conflict or error, refresh to sync state
        refresh();
        return { success: false, error: res.error?.message || 'Failed to accept viewing request' };
      }
    },
    [mutatingSet, refresh]
  );

  // Reject Request (Host action: PENDING -> REJECTED)
  const rejectRequest = useCallback(
    async (
      id: string,
      hostNotes?: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));

      const res = await viewingRequestService.rejectRequest(id, { hostNotes });

      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setInboundRequests((prev) =>
          prev.map((r) =>
            r.id === id ? { ...r, status: 'REJECTED', hostNotes: hostNotes || r.hostNotes } : r
          )
        );
        return { success: true };
      } else {
        refresh();
        return { success: false, error: res.error?.message || 'Failed to decline viewing request' };
      }
    },
    [mutatingSet, refresh]
  );

  // Cancel Request (Tenant action: PENDING/ACCEPTED -> CANCELLED)
  const cancelRequest = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));

      const res = await viewingRequestService.cancelRequest(id);

      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setTenantRequests((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'CANCELLED',
                  property: r.property
                    ? {
                        ...r.property,
                        exactAddress: undefined,
                        exactLatitude: null,
                        exactLongitude: null,
                        owner: r.property.owner
                          ? { ...r.property.owner, phone: null, email: null }
                          : undefined,
                      }
                    : undefined,
                }
              : r
          )
        );
        return { success: true };
      } else {
        refresh();
        return { success: false, error: res.error?.message || 'Failed to cancel viewing request' };
      }
    },
    [mutatingSet, refresh]
  );

  // Complete Request (Host action: ACCEPTED -> COMPLETED)
  const completeRequest = useCallback(
    async (
      id: string,
      hostNotes?: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));

      const res = await viewingRequestService.completeRequest(id, { hostNotes });

      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setInboundRequests((prev) =>
          prev.map((r) =>
            r.id === id ? { ...r, status: 'COMPLETED', hostNotes: hostNotes || r.hostNotes } : r
          )
        );
        return { success: true };
      } else {
        refresh();
        return { success: false, error: res.error?.message || 'Failed to complete viewing request' };
      }
    },
    [mutatingSet, refresh]
  );

  // Get Single Request (fetches latest from server)
  const getRequestById = useCallback(
    async (id: string): Promise<ViewingRequestResponse | null> => {
      const res = await viewingRequestService.getRequestById(id);
      if (res.success && res.data) {
        return res.data;
      }
      return null;
    },
    []
  );

  const value = useMemo(
    () => ({
      tenantRequests,
      inboundRequests,
      requests,
      isLoading,
      error,
      isMutating,
      refresh,
      createRequest,
      acceptRequest,
      rejectRequest,
      cancelRequest,
      completeRequest,
      getRequestById,
    }),
    [
      tenantRequests,
      inboundRequests,
      requests,
      isLoading,
      error,
      isMutating,
      refresh,
      createRequest,
      acceptRequest,
      rejectRequest,
      cancelRequest,
      completeRequest,
      getRequestById,
    ]
  );

  return (
    <ViewingRequestsContext.Provider value={value}>
      {children}
    </ViewingRequestsContext.Provider>
  );
};

export const useViewingRequests = (): ViewingRequestsContextType => {
  const context = useContext(ViewingRequestsContext);
  if (!context) {
    throw new Error('useViewingRequests must be used within a ViewingRequestsProvider');
  }
  return context;
};
