import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/password';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding House Rental database (dev.db)...');

  // 1. Amenities Master Catalog
  const amenityNames = [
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
  ];

  const amenitiesMap = new Map<string, string>();
  for (const item of amenityNames) {
    const amenity = await prisma.amenity.upsert({
      where: { name: item.name },
      update: { icon: item.icon },
      create: { name: item.name, icon: item.icon },
    });
    amenitiesMap.set(item.name, amenity.id);
  }
  console.log(`✓ Seeded ${amenityNames.length} master amenities`);

  // 2. Demo Users
  const defaultPassword = await hashPassword('Password123!');

  // Landlord
  const landlord = await prisma.user.upsert({
    where: { email: 'landlord@example.com' },
    update: { isEmailVerified: true },
    create: {
      email: 'landlord@example.com',
      passwordHash: defaultPassword,
      name: 'Chief Babatunde Adeleke',
      phone: '+2348031234567',
      role: 'LANDLORD',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    },
  });

  // Agent
  const agent = await prisma.user.upsert({
    where: { email: 'agent@example.com' },
    update: { isEmailVerified: true },
    create: {
      email: 'agent@example.com',
      passwordHash: defaultPassword,
      name: 'Amaka Okafor Properties',
      phone: '+2348029876543',
      role: 'AGENT',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
    },
  });

  // Tenant
  const tenant = await prisma.user.upsert({
    where: { email: 'tenant@example.com' },
    update: { isEmailVerified: true },
    create: {
      email: 'tenant@example.com',
      passwordHash: defaultPassword,
      name: 'Chidi Nnamdi',
      phone: '+2348095551234',
      role: 'TENANT',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    },
  });

  // Admin
  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: { isEmailVerified: true },
    create: {
      email: 'admin@example.com',
      passwordHash: defaultPassword,
      name: 'System Administrator',
      phone: '+2348010000000',
      role: 'ADMIN',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=80',
    },
  });
  console.log('✓ Seeded 4 demo users: landlord@example.com, agent@example.com, tenant@example.com, admin@example.com');

  // 3. Properties Definition
  const propertiesData = [
    {
      ownerId: landlord.id,
      title: 'Luxury 3-Bedroom Waterfront Apartment with Ocean View',
      description:
        'A stunning waterfront 3-bedroom luxury apartment overlooking the Lekki shoreline. Features floor-to-ceiling panoramic windows, all ensuite bedrooms, an ultra-modern Italian fitted kitchen, private balcony, Olympic-sized infinity pool, 24/7 dedicated generator power, and round-the-clock armed security personnel.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 8500000,
      displayAddress: 'Admiralty Way, Lekki Phase 1, Lagos',
      exactAddress: 'Flat 4B, Admiralty Heights, Plot 14 Admiralty Way, Lekki Phase 1',
      neighborhood: 'Lekki Phase 1',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.452,
      approxLongitude: 3.473,
      exactLatitude: 6.45214,
      exactLongitude: 3.47308,
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 2,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 3,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'Treated Water',
        'Swimming Pool',
        'Fully Equipped Gym',
        '24/7 Uniformed Security',
        'CCTV Surveillance',
        'Fitted Kitchen',
        'Private Balcony',
        'Air Conditioning',
      ],
    },
    {
      ownerId: agent.id,
      title: 'Contemporary 4-Bedroom Semi-Detached Duplex with BQ',
      description:
        'Brand new master-crafted 4-bedroom semi-detached duplex located in the serene and prestigious diplomatic zone of Ikoyi. Offers ample parking for up to 4 vehicles, a self-contained Boys Quarter, high-efficiency solar hybrid inverter backup, smart home automation, and an expansive family lounge.',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      price: 18000000,
      displayAddress: 'Bourdillon Road, Ikoyi, Lagos',
      exactAddress: 'House 6, Palm Grove Gated Estate, off Bourdillon Road, Ikoyi',
      neighborhood: 'Ikoyi',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.455,
      approxLongitude: 3.435,
      exactLatitude: 6.45521,
      exactLongitude: 3.43542,
      bedrooms: 4,
      bathrooms: 4,
      toilets: 5,
      isFurnished: false,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 2,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'Treated Water',
        'Dedicated Parking Space',
        '24/7 Uniformed Security',
        'CCTV Surveillance',
        'Fitted Kitchen',
        'Private Balcony',
        'Children Play Area',
      ],
    },
    {
      ownerId: landlord.id,
      title: 'Modern Serviced 1-Bedroom Studio in Yaba Tech Hub',
      description:
        'Smart, compact, and energy-efficient 1-bedroom serviced studio apartment tailored for tech professionals and creatives. Located 5 minutes from Sabo tech district. Comes with ultra-fast optic fiber internet, guaranteed 24/7 electricity, air conditioning, and laundry services available on-site.',
      propertyType: 'STUDIO',
      rentalPeriod: 'MONTHLY',
      price: 280000,
      displayAddress: 'Commercial Avenue, Sabo, Yaba, Lagos',
      exactAddress: 'Apt 12, The Silicon Residences, 42 Commercial Avenue, Sabo Yaba',
      neighborhood: 'Yaba',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.512,
      approxLongitude: 3.376,
      exactLatitude: 6.51234,
      exactLongitude: 3.37612,
      bedrooms: 1,
      bathrooms: 1,
      toilets: 1,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      featured: false,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'High-Speed Fiber Internet',
        'Air Conditioning',
        '24/7 Uniformed Security',
        'CCTV Surveillance',
      ],
    },
    {
      ownerId: agent.id,
      title: 'Spacious 3-Bedroom Terrace Duplex with Private Garden',
      description:
        'Impeccably finished 3-bedroom terrace home in a quiet gated close off Ahmadu Bello Way. Boasts a private rear garden, modern kitchen with built-in microwave and gas cooker, treated water supply, clubhouse swimming pool, and dedicated security guards.',
      propertyType: 'TERRACE',
      rentalPeriod: 'YEARLY',
      price: 12500000,
      displayAddress: 'Ahmadu Bello Way, Victoria Island, Lagos',
      exactAddress: 'Unit 3, Victoria Crest Terraces, off Ahmadu Bello Way, VI',
      neighborhood: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.428,
      approxLongitude: 3.422,
      exactLatitude: 6.42812,
      exactLongitude: 3.42255,
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: false,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1507089947368-19c1da9775ae?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 2,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'Treated Water',
        'Swimming Pool',
        'Dedicated Parking Space',
        '24/7 Uniformed Security',
        'Fitted Kitchen',
        'Private Balcony',
      ],
    },
    {
      ownerId: landlord.id,
      title: 'Executive 5-Bedroom Detached Mansion with Private Pool',
      description:
        'Magnificent 5-bedroom private mansion situated in the leafy and exclusive Ikeja GRA neighbourhood. Features a private heated swimming pool, 2-bedroom staff quarters, bulletproof entry doors, private gym pavilion, manicured lawns, and covered garage for 6 vehicles.',
      propertyType: 'HOUSE',
      rentalPeriod: 'YEARLY',
      price: 22000000,
      displayAddress: 'Isaac John Street, Ikeja GRA, Lagos',
      exactAddress: 'Plot 28, Royal Haven Close, off Isaac John Street, Ikeja GRA',
      neighborhood: 'Ikeja GRA',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.592,
      approxLongitude: 3.355,
      exactLatitude: 6.59218,
      exactLongitude: 3.35532,
      bedrooms: 5,
      bathrooms: 5,
      toilets: 6,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 2,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'Treated Water',
        'Swimming Pool',
        'Fully Equipped Gym',
        'Dedicated Parking Space',
        '24/7 Uniformed Security',
        'CCTV Surveillance',
        'Fitted Kitchen',
        'Private Balcony',
        'Air Conditioning',
      ],
    },
    {
      ownerId: agent.id,
      title: 'Cozy & Affordable 2-Bedroom Flat in Gated Community',
      description:
        'Neatly renovated and budget-friendly 2-bedroom apartment located in a secure gated estate in Surulere. Features prepaid electricity meter, constant municipal and borehole water, tiled floors throughout, fitted wardrobes, and easy access to Western Avenue and Lagos Island.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 3500000,
      displayAddress: 'Bode Thomas Street, Surulere, Lagos',
      exactAddress: 'Block C, Flat 6, Harmony Court, Bode Thomas, Surulere',
      neighborhood: 'Surulere',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.498,
      approxLongitude: 3.358,
      exactLatitude: 6.49845,
      exactLongitude: 3.35812,
      bedrooms: 2,
      bathrooms: 2,
      toilets: 2,
      isFurnished: false,
      isServiced: false,
      status: 'PUBLISHED',
      featured: false,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
      ],
      amenities: [
        'Treated Water',
        'Dedicated Parking Space',
        '24/7 Uniformed Security',
        'Private Balcony',
      ],
    },
    {
      ownerId: landlord.id,
      title: 'Ultra-Luxury 4-Bedroom Waterfront Penthouse',
      description:
        'The pinnacle of luxury living in West Africa. A palatial 4-bedroom penthouse perched on the 18th floor with uninterrupted 360-degree views of the Atlantic Ocean and Lagos Marina. Features private elevator access, rooftop heated jacuzzi, imported marble finishes, smart voice automation, and concierge services.',
      propertyType: 'PENTHOUSE',
      rentalPeriod: 'YEARLY',
      price: 40000000,
      displayAddress: 'Eko Atlantic Boulevard, Victoria Island, Lagos',
      exactAddress: 'Penthouse A, Ocean View Tower 2, Eko Atlantic City, VI',
      neighborhood: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      approxLatitude: 6.415,
      approxLongitude: 3.408,
      exactLatitude: 6.41512,
      exactLongitude: 3.40833,
      bedrooms: 4,
      bathrooms: 4,
      toilets: 5,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
          isCover: true,
          displayOrder: 0,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 1,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 2,
        },
        {
          imageUrl: 'https://images.unsplash.com/photo-1507089947368-19c1da9775ae?auto=format&fit=crop&w=1200&q=80',
          isCover: false,
          displayOrder: 3,
        },
      ],
      amenities: [
        '24/7 Power Supply',
        'Treated Water',
        'Swimming Pool',
        'Fully Equipped Gym',
        'High-Speed Fiber Internet',
        'Dedicated Parking Space',
        '24/7 Uniformed Security',
        'CCTV Surveillance',
        'Fitted Kitchen',
        'Private Balcony',
        'Air Conditioning',
      ],
    },
  ];

  const createdProperties = [];
  for (const item of propertiesData) {
    const { images, amenities, ...propertyFields } = item;

    let property = await prisma.property.findFirst({
      where: { title: item.title },
    });

    if (!property) {
      property = await prisma.property.create({
        data: {
          ...propertyFields,
          images: {
            create: images,
          },
          amenities: {
            create: amenities
              .map((name) => amenitiesMap.get(name))
              .filter((id): id is string => Boolean(id))
              .map((amenityId) => ({ amenityId })),
          },
        },
      });
      console.log(`✓ Created property: "${property.title}" (${property.neighborhood}, ₦${property.price.toLocaleString()})`);
    } else {
      console.log(`✓ Property already exists: "${property.title}"`);
    }
    createdProperties.push(property);
  }

  // 4. Seed a favourite for the tenant so the "Saved" tab displays data
  if (createdProperties.length > 0) {
    await prisma.favourite.upsert({
      where: {
        userId_propertyId: {
          userId: tenant.id,
          propertyId: createdProperties[0].id,
        },
      },
      update: {},
      create: {
        userId: tenant.id,
        propertyId: createdProperties[0].id,
      },
    });

    if (createdProperties.length > 3) {
      await prisma.favourite.upsert({
        where: {
          userId_propertyId: {
            userId: tenant.id,
            propertyId: createdProperties[3].id,
          },
        },
        update: {},
        create: {
          userId: tenant.id,
          propertyId: createdProperties[3].id,
        },
      });
    }
    console.log('✓ Seeded tenant favourites');

    // 5. Seed a sample viewing request for the tenant
    const viewingDate = new Date();
    viewingDate.setDate(viewingDate.getDate() + 3); // 3 days from now
    viewingDate.setHours(14, 0, 0, 0); // 2:00 PM

    const existingRequest = await prisma.viewingRequest.findFirst({
      where: {
        propertyId: createdProperties[0].id,
        tenantId: tenant.id,
      },
    });

    if (!existingRequest) {
      await prisma.viewingRequest.create({
        data: {
          propertyId: createdProperties[0].id,
          tenantId: tenant.id,
          requestedAt: viewingDate,
          status: 'PENDING',
          message: 'Looking forward to viewing the waterfront apartment this Saturday.',
        },
      });
      console.log('✓ Seeded sample viewing request');
    }
  }

  console.log('\n======================================================');
  console.log('🎉 SEED COMPLETED SUCCESSFULLY!');
  console.log(`Total Properties: ${createdProperties.length}`);
  console.log('Demo Credentials (All Passwords: Password123!):');
  console.log('  - Tenant:   tenant@example.com');
  console.log('  - Landlord: landlord@example.com');
  console.log('  - Agent:    agent@example.com');
  console.log('  - Admin:    admin@example.com');
  console.log('======================================================\n');
}

main()
  .catch((e) => {
    console.error('Error during database seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
