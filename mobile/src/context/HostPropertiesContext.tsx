import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { useAuth } from './AuthContext';
import { propertyService } from '../services/api/propertyService';
import {
  PrivatePropertyDto,
  PropertyImageDto,
  StagedPropertyImageDto,
  CreatePropertyInput,
  UpdateDraftPropertyInput,
  SubmitPendingEditsInput,
  BackendPropertyStatus,
} from '../types/property.types';
import { PickedImageFile } from '../utils/imagePicker';

export interface HostPortfolioMetrics {
  total: number;
  published: number;
  pendingReview: number;
  draft: number;
  rented: number;
  unavailable: number;
  rejected: number;
}

export interface HostPropertiesContextType {
  properties: PrivatePropertyDto[];
  isLoading: boolean;
  error: string | null;
  metrics: HostPortfolioMetrics;
  isMutating: (id: string) => boolean;
  refresh: () => Promise<void>;
  createProperty: (
    data: CreatePropertyInput
  ) => Promise<{ success: boolean; data?: PrivatePropertyDto; error?: string }>;
  updateDraft: (
    id: string,
    data: UpdateDraftPropertyInput
  ) => Promise<{ success: boolean; data?: PrivatePropertyDto; error?: string }>;
  submitForReview: (id: string) => Promise<{ success: boolean; error?: string }>;
  withdrawSubmission: (id: string) => Promise<{ success: boolean; error?: string }>;
  updateStatus: (
    id: string,
    status: BackendPropertyStatus
  ) => Promise<{ success: boolean; error?: string }>;
  archiveProperty: (id: string) => Promise<{ success: boolean; error?: string }>;
  uploadImage: (
    propertyId: string,
    file: PickedImageFile
  ) => Promise<{ success: boolean; data?: PropertyImageDto; error?: string }>;
  stageImage: (
    propertyId: string,
    file: PickedImageFile
  ) => Promise<{ success: boolean; data?: StagedPropertyImageDto; error?: string }>;
  setCoverImage: (
    propertyId: string,
    imageId: string
  ) => Promise<{ success: boolean; error?: string }>;
  deleteImage: (
    propertyId: string,
    imageId: string
  ) => Promise<{ success: boolean; error?: string }>;
  submitPendingEdits: (
    propertyId: string,
    data: SubmitPendingEditsInput
  ) => Promise<{ success: boolean; error?: string }>;
  withdrawPendingEdits: (
    propertyId: string,
    submissionId: string
  ) => Promise<{ success: boolean; error?: string }>;
  getPropertyById: (id: string) => Promise<PrivatePropertyDto | null>;
}

const HostPropertiesContext = createContext<HostPropertiesContextType | undefined>(undefined);

export const HostPropertiesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [properties, setProperties] = useState<PrivatePropertyDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mutatingSet, setMutatingSet] = useState<Set<string>>(new Set());

  const isHost = Boolean(
    user && (user.role === 'LANDLORD' || user.role === 'AGENT' || user.role === 'ADMIN')
  );

  const isMutating = useCallback(
    (id: string) => mutatingSet.has(id),
    [mutatingSet]
  );

  // Fetch landlord's properties from backend
  const refresh = useCallback(async () => {
    if (!isHost) {
      setProperties([]);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await propertyService.listOwnerProperties({ page: 1, limit: 50 });
      if (res.success && res.data) {
        setProperties(res.data);
      } else {
        setError(res.error?.message || 'Failed to load property listings');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading listings';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [isHost]);

  // Synchronize with auth state changes
  useEffect(() => {
    if (isHost) {
      refresh();
    } else {
      setProperties([]);
      setError(null);
    }
  }, [isHost, refresh]);

  // Portfolio metrics computation
  const metrics = useMemo<HostPortfolioMetrics>(() => {
    const counts: HostPortfolioMetrics = {
      total: properties.length,
      published: 0,
      pendingReview: 0,
      draft: 0,
      rented: 0,
      unavailable: 0,
      rejected: 0,
    };

    properties.forEach((p) => {
      switch (p.status) {
        case 'PUBLISHED':
          counts.published += 1;
          break;
        case 'PENDING_REVIEW':
          counts.pendingReview += 1;
          break;
        case 'DRAFT':
          counts.draft += 1;
          break;
        case 'RENTED':
          counts.rented += 1;
          break;
        case 'UNAVAILABLE':
          counts.unavailable += 1;
          break;
        case 'REJECTED':
          counts.rejected += 1;
          break;
      }
    });

    return counts;
  }, [properties]);

  // 1. Create Property
  const createProperty = useCallback(
    async (
      data: CreatePropertyInput
    ): Promise<{ success: boolean; data?: PrivatePropertyDto; error?: string }> => {
      if (!isHost) {
        return { success: false, error: 'Unauthorized role' };
      }

      const res = await propertyService.createProperty(data);

      if (res.success && res.data) {
        const created = res.data;
        setProperties((prev) => [created, ...prev]);
        return { success: true, data: created };
      }

      return {
        success: false,
        error: res.error?.message || 'Failed to create property listing',
      };
    },
    [isHost]
  );

  // 2. Update Draft Property
  const updateDraft = useCallback(
    async (
      id: string,
      data: UpdateDraftPropertyInput
    ): Promise<{ success: boolean; data?: PrivatePropertyDto; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));
      const res = await propertyService.updateDraftProperty(id, data);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success && res.data) {
        const updated = res.data;
        setProperties((prev) => prev.map((p) => (p.id === id ? updated : p)));
        return { success: true, data: updated };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to update draft property',
      };
    },
    [mutatingSet, refresh]
  );

  // 3. Submit Listing for Review
  const submitForReview = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));
      const res = await propertyService.submitForReview(id);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: 'PENDING_REVIEW' } : p))
        );
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to submit listing for review',
      };
    },
    [mutatingSet, refresh]
  );

  // 4. Withdraw Submission
  const withdrawSubmission = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));
      const res = await propertyService.withdrawSubmission(id);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: 'DRAFT' } : p))
        );
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to withdraw submission',
      };
    },
    [mutatingSet, refresh]
  );

  // 5. Update Operational Status
  const updateStatus = useCallback(
    async (
      id: string,
      status: BackendPropertyStatus
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));
      const res = await propertyService.updatePropertyStatus(id, status);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status } : p))
        );
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to update property status',
      };
    },
    [mutatingSet, refresh]
  );

  // 6. Archive Property (Soft Deletion)
  const archiveProperty = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(id)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(id));
      const res = await propertyService.archiveProperty(id);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (res.success) {
        setProperties((prev) => prev.filter((p) => p.id !== id));
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to archive property',
      };
    },
    [mutatingSet, refresh]
  );

  // 7. Upload Gallery Image (DRAFT / REJECTED)
  const uploadImage = useCallback(
    async (
      propertyId: string,
      file: PickedImageFile
    ): Promise<{ success: boolean; data?: PropertyImageDto; error?: string }> => {
      if (mutatingSet.has(propertyId)) {
        return { success: false, error: 'Upload already in progress' };
      }

      setMutatingSet((prev) => new Set(prev).add(propertyId));

      try {
        const formData = new FormData();
        if (file.webFile) {
          formData.append('image', file.webFile, file.name);
        } else {
          // Native RN FormData file payload
          formData.append('image', {
            uri: file.uri,
            name: file.name,
            type: file.type,
          } as unknown as Blob);
        }

        const res = await propertyService.uploadPropertyImage(propertyId, formData);

        setMutatingSet((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });

        if (res.success && res.data) {
          const newImage = res.data;
          setProperties((prev) =>
            prev.map((p) => {
              if (p.id === propertyId) {
                const currentImages = p.images || [];
                const updatedImages = newImage.isCover
                  ? [
                      ...currentImages.map((img) => ({ ...img, isCover: false })),
                      newImage,
                    ]
                  : [...currentImages, newImage];
                return { ...p, images: updatedImages };
              }
              return p;
            })
          );
          return { success: true, data: newImage };
        }

        return {
          success: false,
          error: res.error?.message || 'Failed to upload photo',
        };
      } catch (err) {
        setMutatingSet((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });
        const msg = err instanceof Error ? err.message : 'Network error during upload';
        return { success: false, error: msg };
      }
    },
    [mutatingSet]
  );

  // 8. Stage Image Upload (PUBLISHED / RENTED / UNAVAILABLE)
  const stageImage = useCallback(
    async (
      propertyId: string,
      file: PickedImageFile
    ): Promise<{ success: boolean; data?: StagedPropertyImageDto; error?: string }> => {
      if (mutatingSet.has(propertyId)) {
        return { success: false, error: 'Upload already in progress' };
      }

      setMutatingSet((prev) => new Set(prev).add(propertyId));

      try {
        const formData = new FormData();
        if (file.webFile) {
          formData.append('image', file.webFile, file.name);
        } else {
          // Native RN FormData file payload
          formData.append('image', {
            uri: file.uri,
            name: file.name,
            type: file.type,
          } as unknown as Blob);
        }

        const res = await propertyService.stagePropertyImage(propertyId, formData);

        setMutatingSet((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });

        if (res.success && res.data) {
          return { success: true, data: res.data };
        }

        return {
          success: false,
          error: res.error?.message || 'Failed to stage image upload',
        };
      } catch (err) {
        setMutatingSet((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });
        const msg = err instanceof Error ? err.message : 'Network error staging upload';
        return { success: false, error: msg };
      }
    },
    [mutatingSet]
  );

  // 9. Set Cover Image
  const setCoverImage = useCallback(
    async (
      propertyId: string,
      imageId: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(propertyId)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(propertyId));
      const res = await propertyService.setCoverImage(propertyId, imageId);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(propertyId);
        return next;
      });

      if (res.success) {
        setProperties((prev) =>
          prev.map((p) => {
            if (p.id === propertyId) {
              const updatedImages = (p.images || []).map((img) => ({
                ...img,
                isCover: img.id === imageId,
              }));
              return { ...p, images: updatedImages };
            }
            return p;
          })
        );
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to set cover photo',
      };
    },
    [mutatingSet, refresh]
  );

  // 10. Delete Image
  const deleteImage = useCallback(
    async (
      propertyId: string,
      imageId: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(propertyId)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(propertyId));
      const res = await propertyService.deletePropertyImage(propertyId, imageId);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(propertyId);
        return next;
      });

      if (res.success) {
        setProperties((prev) =>
          prev.map((p) => {
            if (p.id === propertyId) {
              const remainingImages = (p.images || []).filter((img) => img.id !== imageId);
              return { ...p, images: remainingImages };
            }
            return p;
          })
        );
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to delete photo',
      };
    },
    [mutatingSet, refresh]
  );

  // 11. Submit Pending Staged Edits
  const submitPendingEdits = useCallback(
    async (
      propertyId: string,
      data: SubmitPendingEditsInput
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(propertyId)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(propertyId));
      const res = await propertyService.submitPendingEdits(propertyId, data);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(propertyId);
        return next;
      });

      if (res.success) {
        refresh();
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to submit proposed edits',
      };
    },
    [mutatingSet, refresh]
  );

  // 12. Withdraw Pending Staged Edits
  const withdrawPendingEdits = useCallback(
    async (
      propertyId: string,
      submissionId: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (mutatingSet.has(propertyId)) return { success: false, error: 'Action already in progress' };

      setMutatingSet((prev) => new Set(prev).add(propertyId));
      const res = await propertyService.withdrawPendingEdits(propertyId, submissionId);
      setMutatingSet((prev) => {
        const next = new Set(prev);
        next.delete(propertyId);
        return next;
      });

      if (res.success) {
        refresh();
        return { success: true };
      }

      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to withdraw proposed edits',
      };
    },
    [mutatingSet, refresh]
  );

  // 13. Get Property by ID (Latest from server or cache)
  const getPropertyById = useCallback(
    async (id: string): Promise<PrivatePropertyDto | null> => {
      const cached = properties.find((p) => p.id === id);
      const res = await propertyService.getPropertyById(id);
      if (res.success && res.data) {
        return res.data as PrivatePropertyDto;
      }
      return cached || null;
    },
    [properties]
  );

  const value = useMemo(
    () => ({
      properties,
      isLoading,
      error,
      metrics,
      isMutating,
      refresh,
      createProperty,
      updateDraft,
      submitForReview,
      withdrawSubmission,
      updateStatus,
      archiveProperty,
      uploadImage,
      stageImage,
      setCoverImage,
      deleteImage,
      submitPendingEdits,
      withdrawPendingEdits,
      getPropertyById,
    }),
    [
      properties,
      isLoading,
      error,
      metrics,
      isMutating,
      refresh,
      createProperty,
      updateDraft,
      submitForReview,
      withdrawSubmission,
      updateStatus,
      archiveProperty,
      uploadImage,
      stageImage,
      setCoverImage,
      deleteImage,
      submitPendingEdits,
      withdrawPendingEdits,
      getPropertyById,
    ]
  );

  return (
    <HostPropertiesContext.Provider value={value}>
      {children}
    </HostPropertiesContext.Provider>
  );
};

export const useHostProperties = (): HostPropertiesContextType => {
  const context = useContext(HostPropertiesContext);
  if (!context) {
    throw new Error('useHostProperties must be used within a HostPropertiesProvider');
  }
  return context;
};
