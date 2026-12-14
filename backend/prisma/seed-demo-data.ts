export const DEMO_TENANT_EMAIL = process.env.DEMO_TENANT_EMAIL?.trim().toLowerCase() || 'demo-tenant@houserental.ng';
export const DEMO_LANDLORD_EMAIL = process.env.DEMO_LANDLORD_EMAIL?.trim().toLowerCase() || 'demo-landlord@houserental.ng';

export const demoAmenityNames = [
  { name: '24/7 Power Supply', icon: 'zap' },
  { name: 'Treated Water', icon: 'droplet' },
  { name: 'Swimming Pool', icon: 'waves' },
  { name: 'Fully Equipped Gym', icon: 'activity' },
  { name: '24/7 Uniformed Security', icon: 'shield' },
  { name: 'CCTV Surveillance', icon: 'video' },
  { name: 'Fitted Kitchen', icon: 'utensils' },
  { name: 'Private Balcony', icon: 'maximize-2' },
  { name: 'Dedicated Parking Space', icon: 'truck' },
  { name: 'High-Speed Fiber Internet', icon: 'wifi' },
  { name: 'Air Conditioning', icon: 'wind' },
  { name: 'Children Play Area', icon: 'smile' },
] as const;

export function buildDemoProperties(ownerId: string) {
  return [
    {
      id: 'demo-prop-lagos-1',
      ownerId,
      title: '[DEMO] Luxury 3-Bedroom Waterfront Apartment in Lekki',
      description: 'Demo listing: Bright 3-bedroom apartment with fitted kitchen, balcony, and reliable estate security. Ideal for showcasing search and viewing flows.',
      propertyType: 'APARTMENT', rentalPeriod: 'YEARLY', price: 8500000,
      displayAddress: 'Admiralty Way, Lekki Phase 1, Lagos', exactAddress: 'Demo Address (Private), Lekki Phase 1',
      neighborhood: 'Lekki Phase 1', city: 'Lagos', state: 'Lagos',
      approxLatitude: 6.452, approxLongitude: 3.473, exactLatitude: 6.45214, exactLongitude: 3.47308,
      bedrooms: 3, bathrooms: 3, toilets: 4, isFurnished: true, isServiced: true, status: 'PUBLISHED', featured: true, verified: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80', isCover: true, displayOrder: 0 },
        { imageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80', isCover: false, displayOrder: 1 },
      ],
      amenities: ['24/7 Power Supply', 'Treated Water', 'Swimming Pool', '24/7 Uniformed Security', 'Fitted Kitchen', 'Private Balcony'],
    },
    {
      id: 'demo-prop-abuja-2',
      ownerId,
      title: '[DEMO] Spacious 2-Bedroom Serviced Apartment in Wuse 2',
      description: 'Demo listing: Serviced 2-bedroom in Abuja with fast internet, parking, and easy access to business districts.',
      propertyType: 'APARTMENT', rentalPeriod: 'YEARLY', price: 6500000,
      displayAddress: 'Adetokunbo Ademola Crescent, Wuse 2, Abuja', exactAddress: 'Demo Address (Private), Wuse 2 Abuja',
      neighborhood: 'Wuse 2', city: 'Abuja', state: 'FCT',
      approxLatitude: 9.0765, approxLongitude: 7.4815, exactLatitude: 9.07652, exactLongitude: 7.48152,
      bedrooms: 2, bathrooms: 2, toilets: 3, isFurnished: true, isServiced: true, status: 'PUBLISHED', featured: false, verified: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80', isCover: true, displayOrder: 0 },
        { imageUrl: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80', isCover: false, displayOrder: 1 },
      ],
      amenities: ['24/7 Power Supply', 'High-Speed Fiber Internet', 'Air Conditioning', 'Dedicated Parking Space', '24/7 Uniformed Security'],
    },
    {
      id: 'demo-prop-ph-3',
      ownerId,
      title: '[DEMO] Family 4-Bedroom Duplex in Port Harcourt GRA',
      description: 'Demo listing: Family-friendly duplex with parking, play area, and secure gated compound.',
      propertyType: 'DUPLEX', rentalPeriod: 'YEARLY', price: 12000000,
      displayAddress: 'GRA Phase 2, Port Harcourt, Rivers', exactAddress: 'Demo Address (Private), GRA Port Harcourt',
      neighborhood: 'GRA Phase 2', city: 'Port Harcourt', state: 'Rivers',
      approxLatitude: 4.8156, approxLongitude: 7.0498, exactLatitude: 4.81562, exactLongitude: 7.04982,
      bedrooms: 4, bathrooms: 4, toilets: 5, isFurnished: false, isServiced: false, status: 'PUBLISHED', featured: false, verified: true,
      images: [
        { imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80', isCover: true, displayOrder: 0 },
      ],
      amenities: ['Treated Water', 'Dedicated Parking Space', '24/7 Uniformed Security', 'Children Play Area', 'Fitted Kitchen'],
    },
  ];
}
