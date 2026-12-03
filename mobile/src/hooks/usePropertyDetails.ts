import { useState, useEffect, useCallback } from 'react';
import { propertyService } from '../services/api/propertyService';
import { PublicPropertyDto } from '../types/property.types';

export interface UsePropertyDetailsResult {
  property: PublicPropertyDto | null;
  isLoading: boolean;
  error: string | null;
  isNotFound: boolean;
  refetch: () => Promise<void>;
}

export function usePropertyDetails(id: string | undefined): UsePropertyDetailsResult {
  const [property, setProperty] = useState<PublicPropertyDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);

  const fetchProperty = useCallback(async () => {
    if (!id || id.trim().length === 0) {
      setError('Invalid property identifier');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setIsNotFound(false);

    try {
      const response = await propertyService.getPropertyById(id);

      if (response.success && response.data) {
        setProperty(response.data);
        setError(null);
        setIsNotFound(false);
      } else {
        const status = response.error?.status;
        const code = response.error?.code;
        if (status === 404 || code === 'NOT_FOUND') {
          setIsNotFound(true);
          setError(response.error?.message || 'Property not found or is no longer publicly available.');
        } else {
          setError(response.error?.message || 'Failed to load property details. Please try again.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network connection error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProperty();
  }, [fetchProperty]);

  return {
    property,
    isLoading,
    error,
    isNotFound,
    refetch: fetchProperty,
  };
}
