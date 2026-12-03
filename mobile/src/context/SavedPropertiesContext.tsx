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
import { favouriteService } from '../services/api/favourite.service';
import { FavouriteItem } from '../types/favourite.types';
import { PublicPropertyDto } from '../types/property.types';
import { Property } from '../types';

export type PropertyInput = Property | PublicPropertyDto | { id: string; title?: string };

export interface SavedPropertiesContextType {
  savedIds: string[];
  favouriteItems: FavouriteItem[];
  favouriteIdMap: Record<string, string>; // propertyId -> favouriteId
  isLoading: boolean;
  error: string | null;
  isSaved: (propertyId: string) => boolean;
  isMutating: (propertyId: string) => boolean;
  toggleSave: (propertyOrId: PropertyInput | string) => Promise<boolean>;
  saveProperty: (propertyOrId: PropertyInput | string) => Promise<boolean>;
  removeSaved: (propertyId: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const SavedPropertiesContext = createContext<SavedPropertiesContextType | undefined>(undefined);

export const SavedPropertiesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const { user } = useAuth();

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [favouriteItems, setFavouriteItems] = useState<FavouriteItem[]>([]);
  const [favouriteIdMap, setFavouriteIdMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mutatingSet, setMutatingSet] = useState<Set<string>>(new Set());

  // Check if a property is saved
  const isSaved = useCallback(
    (propertyId: string) => savedIds.includes(propertyId),
    [savedIds]
  );

  // Check if a property mutation is in flight (per-property mutation lock)
  const isMutating = useCallback(
    (propertyId: string) => mutatingSet.has(propertyId),
    [mutatingSet]
  );

  // Fetch favourites from backend
  const refresh = useCallback(async () => {
    if (!user || user.role !== 'TENANT') {
      setSavedIds([]);
      setFavouriteItems([]);
      setFavouriteIdMap({});
      return;
    }

    setIsLoading(true);
    setError(null);

    const res = await favouriteService.getFavourites(1, 50);

    if (res.success && res.data) {
      const items = res.data;
      setFavouriteItems(items);
      const ids = items.map((item) => item.propertyId);
      setSavedIds(ids);

      const idMap: Record<string, string> = {};
      items.forEach((item) => {
        idMap[item.propertyId] = item.id;
      });
      setFavouriteIdMap(idMap);
    } else {
      setError(res.error?.message || 'Failed to load saved properties');
    }

    setIsLoading(false);
  }, [user]);

  // Synchronize on authentication changes
  useEffect(() => {
    if (user && user.role === 'TENANT') {
      refresh();
    } else {
      setSavedIds([]);
      setFavouriteItems([]);
      setFavouriteIdMap({});
      setError(null);
    }
  }, [user, refresh]);

  // Toggle Save (Optimistic Heart Toggle with Rollback)
  const toggleSave = useCallback(
    async (propertyOrId: PropertyInput | string): Promise<boolean> => {
      const propertyId = typeof propertyOrId === 'string' ? propertyOrId : propertyOrId.id;

      // 1. Guard: Check Authentication
      if (!user) {
        Alert.alert(
          'Sign In Required',
          'Please sign in to save your favorite rental properties.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Sign In',
              style: 'default',
              onPress: () => router.push('/(auth)/login'),
            },
          ]
        );
        return false;
      }

      if (user.role !== 'TENANT') {
        Alert.alert(
          'Tenant Feature',
          'Only tenant accounts can save properties to favourites.'
        );
        return false;
      }

      // 2. Guard: Per-property mutation lock to prevent rapid duplicate clicks
      if (mutatingSet.has(propertyId)) {
        return false;
      }

      const alreadySaved = savedIds.includes(propertyId);

      // Lock this specific property
      setMutatingSet((prev) => new Set(prev).add(propertyId));

      if (!alreadySaved) {
        // --- OPTIMISTIC ADD ---
        const previousSavedIds = [...savedIds];
        const previousItems = [...favouriteItems];
        const previousIdMap = { ...favouriteIdMap };

        // Optimistically apply state
        setSavedIds((prev) => [...prev, propertyId]);

        // Synthesize temporary favourite item for UI if full property object passed
        const propObj = typeof propertyOrId === 'object' ? (propertyOrId as PublicPropertyDto) : undefined;
        if (propObj) {
          const tempFav: FavouriteItem = {
            id: `temp_${Date.now()}`,
            userId: user.id,
            propertyId,
            createdAt: new Date().toISOString(),
            property: propObj,
          };
          setFavouriteItems((prev) => [tempFav, ...prev]);
        }

        const res = await favouriteService.addFavourite(propertyId);

        if (res.success && res.data) {
          // Success: Store actual backend favourite ID
          const backendFav = res.data;
          setFavouriteIdMap((prev) => ({
            ...prev,
            [propertyId]: backendFav.id,
          }));
          setFavouriteItems((prev) =>
            prev.map((item) =>
              item.propertyId === propertyId
                ? { ...backendFav }
                : item
            )
          );
          setMutatingSet((prev) => {
            const next = new Set(prev);
            next.delete(propertyId);
            return next;
          });
          return true;
        } else {
          // Failure: Rollback optimistic state
          setSavedIds(previousSavedIds);
          setFavouriteItems(previousItems);
          setFavouriteIdMap(previousIdMap);
          setMutatingSet((prev) => {
            const next = new Set(prev);
            next.delete(propertyId);
            return next;
          });

          const errorMsg = res.error?.message || 'Could not save property. Please try again.';
          Alert.alert('Unable to Save Property', errorMsg);
          return false;
        }
      } else {
        // --- OPTIMISTIC REMOVE ---
        const previousSavedIds = [...savedIds];
        const previousItems = [...favouriteItems];
        const previousIdMap = { ...favouriteIdMap };

        // Optimistically remove
        setSavedIds((prev) => prev.filter((id) => id !== propertyId));
        setFavouriteItems((prev) => prev.filter((item) => item.propertyId !== propertyId));
        setFavouriteIdMap((prev) => {
          const next = { ...prev };
          delete next[propertyId];
          return next;
        });

        const res = await favouriteService.removeFavourite(propertyId);

        if (res.success) {
          // Success: Keep removed
          setMutatingSet((prev) => {
            const next = new Set(prev);
            next.delete(propertyId);
            return next;
          });
          return true;
        } else {
          // Failure: Rollback optimistic removal
          setSavedIds(previousSavedIds);
          setFavouriteItems(previousItems);
          setFavouriteIdMap(previousIdMap);
          setMutatingSet((prev) => {
            const next = new Set(prev);
            next.delete(propertyId);
            return next;
          });

          const errorMsg = res.error?.message || 'Could not remove property. Please try again.';
          Alert.alert('Unable to Remove Property', errorMsg);
          return false;
        }
      }
    },
    [user, mutatingSet, savedIds, favouriteItems, favouriteIdMap, router]
  );

  const saveProperty = useCallback(
    async (propertyOrId: PropertyInput | string) => {
      const propertyId = typeof propertyOrId === 'string' ? propertyOrId : propertyOrId.id;
      if (savedIds.includes(propertyId)) return true;
      return toggleSave(propertyOrId);
    },
    [savedIds, toggleSave]
  );

  const removeSaved = useCallback(
    async (propertyId: string) => {
      if (!savedIds.includes(propertyId)) return true;
      return toggleSave(propertyId);
    },
    [savedIds, toggleSave]
  );

  const value = useMemo(
    () => ({
      savedIds,
      favouriteItems,
      favouriteIdMap,
      isLoading,
      error,
      isSaved,
      isMutating,
      toggleSave,
      saveProperty,
      removeSaved,
      refresh,
    }),
    [
      savedIds,
      favouriteItems,
      favouriteIdMap,
      isLoading,
      error,
      isSaved,
      isMutating,
      toggleSave,
      saveProperty,
      removeSaved,
      refresh,
    ]
  );

  return (
    <SavedPropertiesContext.Provider value={value}>
      {children}
    </SavedPropertiesContext.Provider>
  );
};

export const useSavedProperties = (): SavedPropertiesContextType => {
  const context = useContext(SavedPropertiesContext);
  if (!context) {
    throw new Error('useSavedProperties must be used within a SavedPropertiesProvider');
  }
  return context;
};
