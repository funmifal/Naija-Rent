/**
 * House Rental — Contact Host Domain Types
 * Matches backend contracts in backend/src/modules/property/property.types.ts
 */

export interface HostContactInfo {
  propertyId: string;
  propertyTitle: string;
  displayAddress: string;
  price: number;
  rentalPeriod: string;
  host: {
    id: string;
    name: string;
    role: string;
    avatarUrl?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  contactChannels: {
    phone?: string | null;
    email?: string | null;
    hasPhone: boolean;
    hasEmail: boolean;
    inAppActionAvailable: boolean;
  };
}

export interface ContactHostRequest {
  message: string;
  phone?: string;
}

export interface ContactHostResponse {
  success: boolean;
  message: string;
}
