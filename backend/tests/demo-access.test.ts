import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { hashPassword } from '../src/utils/password';
import { generateRawResetToken, hashToken } from '../src/utils/token';

async function run() {
  console.log('=== DEMO ACCESS + VERIFY LINK TESTS ===');
  await connectDatabase();
  let passed = 0; let failed = 0;
  async function assert(name: string, fn: () => Promise<void>) {
    try { await fn(); console.log(`  ✅ ${name}`); passed++; }
    catch (e) { console.log(`  ❌ ${name}`); console.error(e); failed++; }
  }

  const { env } = await import('../src/config/env');
  const originalDemoEnabled = (env as any).DEMO_ACCESS_ENABLED;
  const originalTenantEmail = (env as any).DEMO_TENANT_EMAIL;
  const originalLandlordEmail = (env as any).DEMO_LANDLORD_EMAIL;
  (env as any).DEMO_ACCESS_ENABLED = 'true';
  (env as any).DEMO_TENANT_EMAIL = 'demo-tenant@test.local';
  (env as any).DEMO_LANDLORD_EMAIL = 'demo-landlord@test.local';

  const tenant = await prisma.user.create({
    data: { email: 'demo-tenant@test.local', passwordHash: await hashPassword('DemoPass123!'), name: 'Demo Tenant', role: 'TENANT', isEmailVerified: true, isDemo: true as any } as any,
  });
  const landlord = await prisma.user.create({
    data: { email: 'demo-landlord@test.local', passwordHash: await hashPassword('DemoPass123!'), name: 'Demo Landlord', role: 'LANDLORD', isEmailVerified: true, isDemo: true as any } as any,
  });
  const realLandlord = await prisma.user.create({
    data: { email: 'real-landlord@test.local', passwordHash: await hashPassword('RealPass123!'), name: 'Real Landlord', role: 'LANDLORD', isEmailVerified: true } ,
  });
  const realProperty = await prisma.property.create({
    data: {
      ownerId: realLandlord.id, title: 'Real Listing', description: 'real', propertyType: 'APARTMENT', rentalPeriod: 'YEARLY',
      price: 1000000, displayAddress: 'Real St', exactAddress: 'Secret Real', neighborhood: 'Ikeja', city: 'Lagos', state: 'Lagos',
      bedrooms: 2, bathrooms: 1, toilets: 1, status: 'PUBLISHED',
    } as any,
  });
  const demoProperty = await prisma.property.create({
    data: {
      ownerId: landlord.id, title: '[DEMO] Sample Listing', description: 'demo', propertyType: 'APARTMENT', rentalPeriod: 'YEARLY',
      price: 500000, displayAddress: 'Demo St', exactAddress: 'Demo Secret', neighborhood: 'Lekki', city: 'Lagos', state: 'Lagos',
      bedrooms: 1, bathrooms: 1, toilets: 1, status: 'PUBLISHED',
    } as any,
  });

  await assert('demo login returns session for configured demo tenant', async () => {
    const res = await request(app).post('/api/v1/auth/demo-login').send({ role: 'TENANT' });
    if (res.status !== 200) throw new Error(`status ${res.status} ${JSON.stringify(res.body)}`);
    if (res.body?.data?.user?.email !== 'demo-tenant@test.local') throw new Error('wrong user');
    if (res.body?.data?.user?.isDemo !== true) throw new Error('isDemo missing');
    if (!res.body?.data?.accessToken) throw new Error('missing access token');
  });

  await assert('demo login rejects when disabled', async () => {
    (env as any).DEMO_ACCESS_ENABLED = 'false';
    const res = await request(app).post('/api/v1/auth/demo-login').send({ role: 'TENANT' });
    (env as any).DEMO_ACCESS_ENABLED = 'true';
    if (res.status !== 403) throw new Error(`expected 403 got ${res.status}`);
  });

  await assert('anonymous visitors can see published sample/demo properties (labeled)', async () => {
    const res = await request(app).get('/api/v1/properties').query({ limit: 50 });
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    const items = res.body?.data || [];
    const demo = items.find((p: any) => p.id === demoProperty.id);
    const real = items.find((p: any) => p.id === realProperty.id);
    if (!demo) throw new Error('demo/sample property not visible to anonymous');
    if (!real) throw new Error('real published property missing');
    if (demo.isSampleListing !== true) throw new Error('sample listing not labeled');
    if (demo.exactAddress) throw new Error('exact address leaked on public listing');
  });

  await assert('demo tenant can only see demo properties in list', async () => {
    const login = await request(app).post('/api/v1/auth/demo-login').send({ role: 'TENANT' });
    const token = login.body.data.accessToken;
    const res = await request(app).get('/api/v1/properties').set('Authorization', `Bearer ${token}`).query({ limit: 50 });
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    const items = res.body?.data || [];
    if (!items.find((p: any) => p.id === demoProperty.id)) throw new Error('demo property missing for demo user');
    if (items.find((p: any) => p.id === realProperty.id)) throw new Error('real property leaked to demo user');
  });

  await assert('demo tenant cannot favourite real property (isolation)', async () => {
    const login = await request(app).post('/api/v1/auth/demo-login').send({ role: 'TENANT' });
    const token = login.body.data.accessToken;
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${token}`)
      .send({ propertyId: realProperty.id });
    if (res.status !== 403) throw new Error(`expected 403 got ${res.status} ${JSON.stringify(res.body)}`);
  });

  await assert('GET verify-email-link validates but DOES NOT consume token (scanner-safe)', async () => {
    const user = await prisma.user.create({
      data: { email: `linkscan_${Date.now()}@test.local`, passwordHash: await hashPassword('Pass12345!'), name: 'Link User', role: 'TENANT', isEmailVerified: false },
    });
    const raw = generateRawResetToken();
    await (prisma as any).emailVerificationLinkToken.create({
      data: { userId: user.id, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
    });
    const getRes = await request(app).get('/api/v1/auth/verify-email-link').query({ token: raw });
    if (getRes.status !== 200) throw new Error(`GET status ${getRes.status} ${JSON.stringify(getRes.body)}`);
    if (getRes.body?.data?.requiresConfirmation !== true) throw new Error('GET should require confirmation');
    const afterGet = await prisma.user.findUnique({ where: { id: user.id } });
    if (afterGet?.isEmailVerified) throw new Error('GET consumed token / verified user (scanner risk)');
    const tokenRecord = await (prisma as any).emailVerificationLinkToken.findFirst({ where: { userId: user.id } });
    if (!tokenRecord || tokenRecord.usedAt) throw new Error('token was consumed by GET');

    const postRes = await request(app).post('/api/v1/auth/verify-email-link').send({ token: raw });
    if (postRes.status !== 200) throw new Error(`POST status ${postRes.status} ${JSON.stringify(postRes.body)}`);
    const afterPost = await prisma.user.findUnique({ where: { id: user.id } });
    if (!afterPost?.isEmailVerified) throw new Error('POST did not verify');
  });

  await assert('verify-email-link POST is single-use and rejects reuse', async () => {
    const user = await prisma.user.create({
      data: { email: `linkreuse_${Date.now()}@test.local`, passwordHash: await hashPassword('Pass12345!'), name: 'Link User2', role: 'TENANT', isEmailVerified: false },
    });
    const raw = generateRawResetToken();
    await (prisma as any).emailVerificationLinkToken.create({
      data: { userId: user.id, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
    });
    const res = await request(app).post('/api/v1/auth/verify-email-link').send({ token: raw });
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    const res2 = await request(app).post('/api/v1/auth/verify-email-link').send({ token: raw });
    if (res2.status === 200) throw new Error('token reused');
  });

  await assert('expired verification link is rejected (GET and POST)', async () => {
    const user = await prisma.user.create({
      data: { email: `expired_${Date.now()}@test.local`, passwordHash: await hashPassword('Pass12345!'), name: 'Expired User', role: 'TENANT', isEmailVerified: false },
    });
    const raw = generateRawResetToken();
    await (prisma as any).emailVerificationLinkToken.create({
      data: { userId: user.id, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() - 60 * 1000) },
    });
    const getRes = await request(app).get('/api/v1/auth/verify-email-link').query({ token: raw });
    if (getRes.status !== 400) throw new Error(`GET expected 400 got ${getRes.status}`);
    const postRes = await request(app).post('/api/v1/auth/verify-email-link').send({ token: raw });
    if (postRes.status !== 400) throw new Error(`POST expected 400 got ${postRes.status}`);
  });

  // cleanup
  await prisma.favourite.deleteMany({ where: { userId: { in: [tenant.id] } } });
  await prisma.property.deleteMany({ where: { id: { in: [realProperty.id, demoProperty.id] } } });
  await prisma.user.deleteMany({ where: { id: { in: [tenant.id, landlord.id, realLandlord.id] } } });
  (env as any).DEMO_ACCESS_ENABLED = originalDemoEnabled;
  (env as any).DEMO_TENANT_EMAIL = originalTenantEmail;
  (env as any).DEMO_LANDLORD_EMAIL = originalLandlordEmail;

  await disconnectDatabase();
  console.log(`RESULT: passed=${passed} failed=${failed}`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
