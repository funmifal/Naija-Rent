import { useState, useEffect, useCallback, useRef } from 'react';
import { propertyService } from '../services/api/propertyService';
import {
  PublicPropertyDto,
  PaginationMeta,
  PropertyFilterParams,
} from '../types/property.types';

export interface UsePropertiesState {
  properties: PublicPropertyDto[];
  meta: PaginationMeta | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  error: string | null;
  params: PropertyFilterParams;
  activeFilterCount: number;
}

export interface UsePropertiesActions {
  setParams: (updater: (prev: PropertyFilterParams) => PropertyFilterParams) => void;
  setSearchQuery: (query: string) => void;
  setFilters: (newFilters: Partial<PropertyFilterParams>) => void;
  resetFilters: () => void;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  retry: () => Promise<void>;
}

export function countActiveFilters(params: PropertyFilterParams): number {
  let count = 0;
  if (params.city && params.city.trim().length > 0) count++;
  if (params.state && params.state.trim().length > 0) count++;
  if (params.neighborhood && params.neighborhood.trim().length > 0) count++;
  if (params.propertyType) count++;
  if (params.rentalPeriod) count++;
  if (params.minPrice !== undefined && params.minPrice > 0) count++;
  if (params.maxPrice !== undefined && params.maxPrice > 0) count++;
  if (params.bedrooms !== undefined && params.bedrooms > 0) count++;
  if (params.bathrooms !== undefined && params.bathrooms > 0) count++;
  if (params.isFurnished !== undefined) count++;
  if (params.isServiced !== undefined) count++;
  if (params.amenities && params.amenities.trim().length > 0) count++;
  if (params.amenityIds && params.amenityIds.trim().length > 0) count++;
  return count;
}

export function useProperties(
  initialParams: PropertyFilterParams = {}
): UsePropertiesState & UsePropertiesActions {
  const [properties, setProperties] = useState<PublicPropertyDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [params, setParamsState] = useState<PropertyFilterParams>({
    page: 1,
    limit: 20,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    ...initialParams,
  });

  // Track active request ID to avoid race conditions
  const currentRequestIdRef = useRef<number>(0);

  const fetchPage = useCallback(
    async (
      targetParams: PropertyFilterParams,
      mode: 'initial' | 'refresh' | 'loadMore'
    ) => {
      const requestId = ++currentRequestIdRef.current;

      if (mode === 'initial') {
        setIsLoading(true);
        setError(null);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
        setError(null);
      } else if (mode === 'loadMore') {
        setIsLoadingMore(true);
      }

      try {
        const response = await propertyService.listPublicProperties(targetParams);

        // Ignore response if newer request dispatched
        if (requestId !== currentRequestIdRef.current) return;

        if (response.success && response.data) {
          if (mode === 'loadMore') {
            setProperties((prev) => {
              // Deduplicate in case of overlapping pages
              const existingIds = new Set(prev.map((p) => p.id));
              const fresh = (response.data || []).filter((p) => !existingIds.has(p.id));
              return [...prev, ...fresh];
            });
          } else {
            setProperties(response.data);
          }

          if (response.meta) {
            setMeta(response.meta);
          } else {
            setMeta({
              page: targetParams.page || 1,
              limit: targetParams.limit || 20,
              total: response.data.length,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            });
          }
          setError(null);
        } else {
          setError(
            response.error?.message ||
              'Unable to load rental listings. Please check your connection and try again.'
          );
        }
      } catch (err) {
        if (requestId !== currentRequestIdRef.current) return;
        const msg = err instanceof Error ? err.message : 'Network error. Please try again.';
        setError(msg);
      } finally {
        if (requestId === currentRequestIdRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
          setIsLoadingMore(false);
        }
      }
    },
    []
  );

  // Initial load and whenever core params change
  useEffect(() => {
    fetchPage(params, 'initial');
  }, [params, fetchPage]);

  const setParams = useCallback(
    (updater: (prev: PropertyFilterParams) => PropertyFilterParams) => {
      setParamsState((prev) => {
        const next = updater(prev);
        return { ...next, page: 1 };
      });
    },
    []
  );

  const setSearchQuery = useCallback((query: string) => {
    setParamsState((prev) => ({
      ...prev,
      q: query.trim() ? query.trim() : undefined,
      page: 1,
    }));
  }, []);

  const setFilters = useCallback((newFilters: Partial<PropertyFilterParams>) => {
    setParamsState((prev) => ({
      ...prev,
      ...newFilters,
      page: 1,
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setParamsState({
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  }, []);

  const refresh = useCallback(async () => {
    const refreshedParams = { ...params, page: 1 };
    setParamsState(refreshedParams);
    await fetchPage(refreshedParams, 'refresh');
  }, [params, fetchPage]);

  const loadMore = useCallback(async () => {
    if (isLoading || isRefreshing || isLoadingMore || !meta?.hasNextPage) {
      return;
    }
    const nextPage = (params.page || 1) + 1;
    const nextParams = { ...params, page: nextPage };
    setParamsState(nextParams);
    await fetchPage(nextParams, 'loadMore');
  }, [isLoading, isRefreshing, isLoadingMore, meta?.hasNextPage, params, fetchPage]);

  const retry = useCallback(async () => {
    await fetchPage(params, 'initial');
  }, [params, fetchPage]);

  const activeFilterCount = countActiveFilters(params);

  return {
    properties,
    meta,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    params,
    activeFilterCount,
    setParams,
    setSearchQuery,
    setFilters,
    resetFilters,
    refresh,
    loadMore,
    retry,
  };
}
