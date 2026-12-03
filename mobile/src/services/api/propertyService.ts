import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  PublicPropertyDto,
  PrivatePropertyDto,
  PropertyAmenityDto,
  PropertyFilterParams,
  PropertyImageDto,
  StagedPropertyImageDto,
  CreatePropertyInput,
  UpdateDraftPropertyInput,
  SubmitPendingEditsInput,
  BackendPropertyStatus,
} from '../../types/property.types';
import {
  HostContactInfo,
  ContactHostRequest,
  ContactHostResponse,
} from '../../types/contact.types';

/**
 * Serializes property filter parameters into a query string matching backend propertyQuerySchema
 */
export function buildPropertyQueryString(params: PropertyFilterParams = {}): string {
  const queryParts: string[] = [];

  if (params.page !== undefined && params.page > 0) {
    queryParts.push(`page=${encodeURIComponent(params.page.toString())}`);
  }
  if (params.limit !== undefined && params.limit > 0) {
    queryParts.push(`limit=${encodeURIComponent(params.limit.toString())}`);
  }
  if (params.q !== undefined && params.q.trim().length > 0) {
    queryParts.push(`q=${encodeURIComponent(params.q.trim())}`);
  }
  if (params.search !== undefined && params.search.trim().length > 0) {
    queryParts.push(`search=${encodeURIComponent(params.search.trim())}`);
  }
  if (params.location !== undefined && params.location.trim().length > 0) {
    queryParts.push(`location=${encodeURIComponent(params.location.trim())}`);
  }
  if (params.city !== undefined && params.city.trim().length > 0) {
    queryParts.push(`city=${encodeURIComponent(params.city.trim())}`);
  }
  if (params.neighborhood !== undefined && params.neighborhood.trim().length > 0) {
    queryParts.push(`neighborhood=${encodeURIComponent(params.neighborhood.trim())}`);
  }
  if (params.state !== undefined && params.state.trim().length > 0) {
    queryParts.push(`state=${encodeURIComponent(params.state.trim())}`);
  }
  if (params.propertyType !== undefined) {
    queryParts.push(`propertyType=${encodeURIComponent(params.propertyType)}`);
  }
  if (params.rentalPeriod !== undefined) {
    queryParts.push(`rentalPeriod=${encodeURIComponent(params.rentalPeriod)}`);
  }
  if (params.minPrice !== undefined && params.minPrice >= 0) {
    queryParts.push(`minPrice=${encodeURIComponent(params.minPrice.toString())}`);
  }
  if (params.maxPrice !== undefined && params.maxPrice >= 0) {
    queryParts.push(`maxPrice=${encodeURIComponent(params.maxPrice.toString())}`);
  }
  if (params.bedrooms !== undefined && params.bedrooms >= 0) {
    queryParts.push(`bedrooms=${encodeURIComponent(params.bedrooms.toString())}`);
  }
  if (params.bathrooms !== undefined && params.bathrooms >= 0) {
    queryParts.push(`bathrooms=${encodeURIComponent(params.bathrooms.toString())}`);
  }
  if (params.isFurnished !== undefined) {
    queryParts.push(`isFurnished=${encodeURIComponent(params.isFurnished ? 'true' : 'false')}`);
  }
  if (params.isServiced !== undefined) {
    queryParts.push(`isServiced=${encodeURIComponent(params.isServiced ? 'true' : 'false')}`);
  }
  if (params.amenities !== undefined && params.amenities.trim().length > 0) {
    queryParts.push(`amenities=${encodeURIComponent(params.amenities.trim())}`);
  }
  if (params.amenityIds !== undefined && params.amenityIds.trim().length > 0) {
    queryParts.push(`amenityIds=${encodeURIComponent(params.amenityIds.trim())}`);
  }
  if (params.sortBy !== undefined) {
    queryParts.push(`sortBy=${encodeURIComponent(params.sortBy)}`);
  }
  if (params.sortOrder !== undefined) {
    queryParts.push(`sortOrder=${encodeURIComponent(params.sortOrder)}`);
  }

  return queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
}

/**
 * Property Discovery & Public Catalog API Service
 */
export const propertyService = {
  /**
   * GET /api/v1/properties
   * Public search and filtered listing feed
   */
  async listPublicProperties(
    params: PropertyFilterParams = {}
  ): Promise<ApiResponse<PublicPropertyDto[]>> {
    const qs = buildPropertyQueryString(params);
    return apiClient.request<PublicPropertyDto[]>(`/properties${qs}`, {
      method: 'GET',
      requiresAuth: false,
    });
  },

  /**
   * GET /api/v1/properties/:id
   * Single property retrieval with address privacy
   */
  async getPropertyById(id: string): Promise<ApiResponse<PublicPropertyDto>> {
    const cleanId = id.trim();
    return apiClient.request<PublicPropertyDto>(`/properties/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      requiresAuth: false,
    });
  },

  /**
   * GET /api/v1/properties/amenities
   * Public master amenity catalog
   */
  async listAmenities(): Promise<ApiResponse<PropertyAmenityDto[]>> {
    return apiClient.request<PropertyAmenityDto[]>('/properties/amenities', {
      method: 'GET',
      requiresAuth: false,
    });
  },

  /**
   * GET /api/v1/properties/:id/contact
   * Discloses permitted host contact info for published properties only (FR-11)
   */
  async getPropertyContactInfo(id: string): Promise<ApiResponse<HostContactInfo>> {
    const cleanId = id.trim();
    return apiClient.request<HostContactInfo>(`/properties/${encodeURIComponent(cleanId)}/contact`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * POST /api/v1/properties/:id/contact
   * Dispatches an in-app inquiry notification to the property owner (FR-11)
   */
  async contactHost(
    id: string,
    data: ContactHostRequest
  ): Promise<ApiResponse<ContactHostResponse>> {
    const cleanId = id.trim();
    return apiClient.request<ContactHostResponse>(`/properties/${encodeURIComponent(cleanId)}/contact`, {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  // ============================================================================
  // Landlord & Agent Property Management Endpoints (Slice 6)
  // ============================================================================

  /**
   * GET /api/v1/properties/my-listings
   * Retrieves landlord/agent's portfolio listings with status filters
   */
  async listOwnerProperties(
    params: PropertyFilterParams = {}
  ): Promise<ApiResponse<PrivatePropertyDto[]>> {
    const qs = buildPropertyQueryString(params);
    return apiClient.request<PrivatePropertyDto[]>(`/properties/my-listings${qs}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * POST /api/v1/properties
   * Creates a new property listing in DRAFT status
   */
  async createProperty(
    data: CreatePropertyInput
  ): Promise<ApiResponse<PrivatePropertyDto>> {
    return apiClient.request<PrivatePropertyDto>('/properties', {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /**
   * PATCH /api/v1/properties/:id
   * Directly updates fields on an editable draft or rejected listing
   */
  async updateDraftProperty(
    id: string,
    data: UpdateDraftPropertyInput
  ): Promise<ApiResponse<PrivatePropertyDto>> {
    const cleanId = id.trim();
    return apiClient.request<PrivatePropertyDto>(`/properties/${encodeURIComponent(cleanId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /**
   * POST /api/v1/properties/:id/submit
   * Submits a DRAFT or REJECTED listing for administrator review (DRAFT -> PENDING_REVIEW)
   */
  async submitForReview(
    id: string
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}/submit`,
      {
        method: 'POST',
        requiresAuth: true,
      }
    );
  },

  /**
   * POST /api/v1/properties/:id/withdraw
   * Withdraws a submitted listing back to DRAFT (PENDING_REVIEW -> DRAFT)
   */
  async withdrawSubmission(
    id: string
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}/withdraw`,
      {
        method: 'POST',
        requiresAuth: true,
      }
    );
  },

  /**
   * PATCH /api/v1/properties/:id/status
   * Updates operational status (PUBLISHED, RENTED, UNAVAILABLE)
   */
  async updatePropertyStatus(
    id: string,
    status: BackendPropertyStatus
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
        requiresAuth: true,
      }
    );
  },

  /**
   * DELETE /api/v1/properties/:id
   * Soft-deletes (archives) property listing
   */
  async archiveProperty(
    id: string
  ): Promise<ApiResponse<{ success: boolean; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}`,
      {
        method: 'DELETE',
        requiresAuth: true,
      }
    );
  },

  /**
   * POST /api/v1/properties/:id/images
   * Uploads an image to a DRAFT or REJECTED listing's gallery
   */
  async uploadPropertyImage(
    propertyId: string,
    formData: FormData
  ): Promise<ApiResponse<PropertyImageDto>> {
    const cleanId = propertyId.trim();
    return apiClient.upload<PropertyImageDto>(
      `/properties/${encodeURIComponent(cleanId)}/images`,
      formData,
      { requiresAuth: true }
    );
  },

  /**
   * POST /api/v1/properties/:id/images/stage
   * Stages an image upload for a PUBLISHED/RENTED listing undergoing edit proposals
   */
  async stagePropertyImage(
    propertyId: string,
    formData: FormData
  ): Promise<ApiResponse<StagedPropertyImageDto>> {
    const cleanId = propertyId.trim();
    return apiClient.upload<StagedPropertyImageDto>(
      `/properties/${encodeURIComponent(cleanId)}/images/stage`,
      formData,
      { requiresAuth: true }
    );
  },

  /**
   * PATCH /api/v1/properties/:id/images/:imageId/cover
   * Sets a photo as the primary cover photo for the property
   */
  async setCoverImage(
    propertyId: string,
    imageId: string
  ): Promise<ApiResponse<PropertyImageDto>> {
    const cleanPropId = propertyId.trim();
    const cleanImgId = imageId.trim();
    return apiClient.request<PropertyImageDto>(
      `/properties/${encodeURIComponent(cleanPropId)}/images/${encodeURIComponent(cleanImgId)}/cover`,
      {
        method: 'PATCH',
        requiresAuth: true,
      }
    );
  },

  /**
   * DELETE /api/v1/properties/:id/images/:imageId
   * Removes an image from a draft property gallery
   */
  async deletePropertyImage(
    propertyId: string,
    imageId: string
  ): Promise<ApiResponse<{ success: boolean; message: string }>> {
    const cleanPropId = propertyId.trim();
    const cleanImgId = imageId.trim();
    return apiClient.request<{ success: boolean; message: string }>(
      `/properties/${encodeURIComponent(cleanPropId)}/images/${encodeURIComponent(cleanImgId)}`,
      {
        method: 'DELETE',
        requiresAuth: true,
      }
    );
  },

  /**
   * POST /api/v1/properties/:id/pending-edits
   * Submits proposed staged edits for a published listing for administrative moderation
   */
  async submitPendingEdits(
    propertyId: string,
    data: SubmitPendingEditsInput
  ): Promise<ApiResponse<{ success: boolean; submissionId: string; message: string }>> {
    const cleanId = propertyId.trim();
    return apiClient.request<{ success: boolean; submissionId: string; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}/pending-edits`,
      {
        method: 'POST',
        body: JSON.stringify(data),
        requiresAuth: true,
      }
    );
  },

  /**
   * POST /api/v1/properties/:id/pending-edits/withdraw
   * Withdraws previously submitted staged edits from moderation queue
   */
  async withdrawPendingEdits(
    propertyId: string,
    submissionId: string
  ): Promise<ApiResponse<{ success: boolean; message: string }>> {
    const cleanId = propertyId.trim();
    return apiClient.request<{ success: boolean; message: string }>(
      `/properties/${encodeURIComponent(cleanId)}/pending-edits/withdraw`,
      {
        method: 'POST',
        body: JSON.stringify({ expectedSubmissionId: submissionId }),
        requiresAuth: true,
      }
    );
  },
};
