/**
 * Safe, explicit, non-destructive demo seeder.
 * - NEVER runs on server startup.
 * - Refuses production by default.
 * - Requires explicit env flags.
 * - Upserts only deterministic demo accounts/data.
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/password';
import { buildDemoProperties, demoAmenityNames, DEMO_LANDLORD_EMAIL, DEMO_TENANT_EMAIL } from './seed-demo-data';

const prisma = new PrismaClient();

function required(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) throw new Error(`Missing required env var: ${name}`);
  return v.trim();
}

function assertSafeToRun() {
  const allow = process.env.ALLOW_DEMO_SEED === 'true';
  if (!allow) {
    throw new Error('Refusing demo seed: set ALLOW_DEMO_SEED=true to run explicitly.');
  }

  const nodeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
  const dbUrl = (process.env.DATABASE_URL || '').toLowerCase();
  const looksProdDb = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');
  const allowProd = process.env.ALLOW_PROD_DEMO_SEED === 'true';
  const confirm = process.env.DEMO_SEED_CONFIRM || '';

  if (nodeEnv === 'production' && !allowProd) {
    throw new Error('Refusing demo seed in production: ALLOW_PROD_DEMO_SEED=true and DEMO_SEED_CONFIRM are required.');
  }
  if (looksProdDb && !allowProd) {
    throw new Error('Refusing demo seed against a PostgreSQL/remote DB without ALLOW_PROD_DEMO_SEED=true and DEMO_SEED_CONFIRM.');
  }
  if (allowProd && confirm !== 'SEED_DEMO_DATA') {
    throw new Error('Refusing production/remote demo seed: DEMO_SEED_CONFIRM must be exactly SEED_DEMO_DATA.');
  }
}

async function main() {
  assertSafeToRun();
  const dryRun = process.env.DRY_RUN === 'true';
  const tenantPassword = required('DEMO_TENANT_PASSWORD');
  const landlordPassword = required('DEMO_LANDLORD_PASSWORD');

  const summary = {
    dryRun,
    tenantEmail: DEMO_TENANT_EMAIL,
    landlordEmail: DEMO_LANDLORD_EMAIL,
    properties: 0,
  };

  if (dryRun) {
    console.log('[demo-seed] DRY RUN - no changes will be written.');
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const [tenantHash, landlordHash] = await Promise.all([
    hashPassword(tenantPassword),
    hashPassword(landlordPassword),
  ]);

  const landlord = await prisma.user.upsert({
    where: { email: DEMO_LANDLORD_EMAIL },
    update: {
      name: 'Demo Landlord',
      role: 'LANDLORD',
      isEmailVerified: true,
      isSuspended: false,
      passwordHash: landlordHash,
      isDemo: true as any,
      phone: null,
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    },
    create: {
      email: DEMO_LANDLORD_EMAIL,
      passwordHash: landlordHash,
      name: 'Demo Landlord',
      role: 'LANDLORD',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      isDemo: true as any,
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    } as any,
  });

  const tenant = await prisma.user.upsert({
    where: { email: DEMO_TENANT_EMAIL },
    update: {
      name: 'Demo Tenant',
      role: 'TENANT',
      isEmailVerified: true,
      isSuspended: false,
      passwordHash: tenantHash,
      isDemo: true as any,
      phone: null,
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    },
    create: {
      email: DEMO_TENANT_EMAIL,
      passwordHash: tenantHash,
      name: 'Demo Tenant',
      role: 'TENANT',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      isDemo: true as any,
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    } as any,
  });

  // Only touch demo accounts (by known demo emails). No real users/properties are deleted or modified.
  const amenityIds = new Map<string, string>();
  for (const a of demoAmenityNames) {
    const row = await prisma.amenity.upsert({
      where: { name: a.name },
      update: { icon: a.icon },
      create: { name: a.name, icon: a.icon },
    });
    amenityIds.set(a.name, row.id);
  }

  const properties = buildDemoProperties(landlord.id);
  for (const p of properties) {
    const { images, amenities, ...data } = p as any;
    await prisma.property.upsert({
      where: { id: data.id },
      update: { ...data, ownerId: landlord.id, deletedAt: null },
      create: { ...data, ownerId: landlord.id },
    });
    await prisma.propertyImage.deleteMany({ where: { propertyId: data.id } });
    await prisma.propertyImage.createMany({ data: images.map((img: any) => ({ propertyId: data.id, ...img })) });
    await prisma.propertyAmenity.deleteMany({ where: { propertyId: data.id } });
    for (const name of amenities) {
      const amenityId = amenityIds.get(name);
      if (amenityId) {
        await prisma.propertyAmenity.upsert({
          where: { propertyId_amenityId: { propertyId: data.id, amenityId } },
          update: {},
          create: { propertyId: data.id, amenityId },
        });
      }
    }
    summary.properties += 1;
  }

  // Demo favourites/requests (only demo tenant + demo properties)
  for (const prop of properties.slice(0, 2)) {
    await prisma.favourite.upsert({
      where: { userId_propertyId: { userId: tenant.id, propertyId: prop.id } },
      update: {},
      create: { userId: tenant.id, propertyId: prop.id },
    });
  }

  const existingReq = await prisma.viewingRequest.findFirst({
    where: { tenantId: tenant.id, propertyId: properties[0].id, status: { in: ['PENDING', 'ACCEPTED'] } },
  });
  if (!existingReq) {
    await prisma.viewingRequest.create({
      data: {
        propertyId: properties[0].id,
        tenantId: tenant.id,
        requestedAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        message: 'Demo viewing request (seeded).',
        status: 'PENDING',
      },
    });
  }

  console.log('[demo-seed] Completed safely (demo records only).');
  console.log(JSON.stringify({ ...summary, landlordId: landlord.id, tenantId: tenant.id }, null, 2));
}

main().catch((e) => {
  console.error('[demo-seed] FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
