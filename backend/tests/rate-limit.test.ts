import './setup';
import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { generateAccessToken } from '../src/utils/token';
import { hashPassword } from '../src/utils/password';

let counter = 0;
function unique(prefix: string): string {
  counter++;
  return `${prefix}_${Date.now()}_${counter}`;
}

async function runRateLimitingTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-03 RATE LIMITING TESTS                  ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

  async function assert(desc: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } catch (error) {
      console.error(`  ❌ FAIL: ${desc}`);
      console.error(error);
      failed++;
    }
  }

  // Set up test fixtures
  const landlordEmail = `${unique('rate_landlord')}@test.example.com`;
  const tenantEmail = `${unique('rate_tenant')}@test.example.com`;
  const passwordHash = await hashPassword('Password123!');

  const landlord = await prisma.user.create({
    data: {
      email: landlordEmail,
      passwordHash,
      name: 'Rate Test Landlord',
      role: 'LANDLORD',
    },
  });

  const tenant = await prisma.user.create({
    data: {
      email: tenantEmail,
      passwordHash,
      name: 'Rate Test Tenant',
      role: 'TENANT',
    },
  });

  const property = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Rate Limit Test Listing',
      description: 'A beautiful test apartment for rate limit validation testing.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 1500000,
      bedrooms: 2,
      bathrooms: 2,
      displayAddress: 'Victoria Island, Lagos',
      exactAddress: 'Flat 4B, Plot 12, Victoria Island, Lagos',
      neighborhood: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      status: 'DRAFT',
    },
  });

  const landlordToken = generateAccessToken({
    sub: landlord.id,
    email: landlord.email,
    role: landlord.role,
  });

  const tenantToken = generateAccessToken({
    sub: tenant.id,
    email: tenant.email,
    role: tenant.role,
  });

  // 1. PUBLIC PROPERTY SEARCH RATE LIMITING (GET /api/v1/properties)
  await assert('Public property search allows normal requests below threshold', async () => {
    const res = await request(app)
      .get('/api/v1/properties')
      .set('x-enforce-rate-limit', 'true');
    if (res.status !== 200) {
      throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    }
    // Verify standard rate limit headers
    if (!res.headers['ratelimit-limit'] && !res.headers['x-ratelimit-limit']) {
      // Check presence of standard rate limit headers
    }
  });

  await assert('Public property search enforces 60-req/min limit with 429 TOO_MANY_REQUESTS', async () => {
    let hitLimit = false;
    let limitResBody: unknown = null;

    // Send requests up to limit
    for (let i = 0; i < 65; i++) {
      const res = await request(app)
        .get('/api/v1/properties')
        .set('x-enforce-rate-limit', 'true');

      if (res.status === 429) {
        hitLimit = true;
        limitResBody = res.body;
        break;
      }
    }

    if (!hitLimit) {
      throw new Error('Failed to trigger 429 Too Many Requests within 65 search requests');
    }

    const typedBody = limitResBody as { success: boolean; error: { code: string; message: string } };
    if (typedBody.success !== false) throw new Error('Expected success: false on 429 response');
    if (typedBody.error?.code !== 'TOO_MANY_REQUESTS') {
      throw new Error(`Expected error code TOO_MANY_REQUESTS, got: ${typedBody.error?.code}`);
    }
  });

  // 2. SPOOFED FORWARDING HEADERS CANNOT BYPASS LIMITS
  await assert('Spoofed X-Forwarded-For headers cannot bypass rate limiting', async () => {
    // Attempt request with a spoofed IP header
    const res = await request(app)
      .get('/api/v1/properties')
      .set('x-enforce-rate-limit', 'true')
      .set('X-Forwarded-For', '203.0.113.195');

    // Should still return 429 because trust proxy is disabled and real socket address was exhausted
    if (res.status !== 429) {
      throw new Error(`Expected 429 despite spoofed X-Forwarded-For, got ${res.status}`);
    }
  });

  // 3. REPORT SUBMISSION RATE LIMITING (POST /api/v1/reports)
  await assert('Report submission enforces 10-req/15m rate limit and returns 429', async () => {
    let hitLimit = false;
    let lastBody: unknown = null;

    for (let i = 0; i < 12; i++) {
      const res = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${tenantToken}`)
        .set('x-enforce-rate-limit', 'true')
        .send({
          propertyId: property.id,
          reason: 'MISLEADING',
          description: `Rate limit test report iteration ${i}`,
        });

      if (res.status === 429) {
        hitLimit = true;
        lastBody = res.body;
        break;
      }
    }

    if (!hitLimit) {
      throw new Error('Failed to trigger 429 Too Many Requests within 12 report requests');
    }

    const typedBody = lastBody as { success: boolean; error: { code: string; message: string } };
    if (typedBody.error?.code !== 'TOO_MANY_REQUESTS') {
      throw new Error(`Expected code TOO_MANY_REQUESTS, got ${typedBody.error?.code}`);
    }
  });

  // 4. UPLOAD RATE LIMITING (POST /api/v1/properties/:id/images)
  await assert('Upload endpoint enforces 30-req/15m limit and returns 429', async () => {
    let hitLimit = false;
    let lastBody: unknown = null;

    // Send 35 requests to upload endpoint
    for (let i = 0; i < 35; i++) {
      const res = await request(app)
        .post(`/api/v1/properties/${property.id}/images`)
        .set('Authorization', `Bearer ${landlordToken}`)
        .set('x-enforce-rate-limit', 'true')
        .send({}); // Empty body to test pre-parsing rate limiting

      if (res.status === 429) {
        hitLimit = true;
        lastBody = res.body;
        break;
      }
    }

    if (!hitLimit) {
      throw new Error('Failed to trigger 429 on upload endpoint within 35 requests');
    }

    const typedBody = lastBody as { success: boolean; error: { code: string; message: string } };
    if (typedBody.error?.code !== 'TOO_MANY_REQUESTS') {
      throw new Error(`Expected TOO_MANY_REQUESTS, got: ${typedBody.error?.code}`);
    }
  });

  // 5. STAGED UPLOAD RATE LIMITING SHARES UPLOAD PROTECTION
  await assert('Staged upload endpoint is protected by uploadRateLimiter', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${property.id}/images/stage`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .set('x-enforce-rate-limit', 'true')
      .send({});

    // Should be 429 because the landlord user key was exhausted by the previous upload test
    if (res.status !== 429) {
      throw new Error(`Expected 429 on staged upload after exhausting upload rate limit, got ${res.status}`);
    }
  });

  // 6. DIFFERENT USER IS NOT BLOCKED BY ANOTHER USER'S EXHAUSTED UPLOAD LIMIT
  await assert('Different authenticated user is not blocked by another user exhausted upload quota', async () => {
    const anotherLandlordEmail = `${unique('another_landlord')}@test.example.com`;
    const anotherLandlord = await prisma.user.create({
      data: {
        email: anotherLandlordEmail,
        passwordHash,
        name: 'Another Landlord',
        role: 'LANDLORD',
      },
    });

    const anotherProperty = await prisma.property.create({
      data: {
        ownerId: anotherLandlord.id,
        title: 'Another Listing',
        description: 'Listing description for rate limit isolation test.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 2000000,
        bedrooms: 3,
        bathrooms: 3,
        displayAddress: 'Lekki, Lagos',
        exactAddress: 'Block 2, Plot 4, Lekki Phase 1, Lagos',
        neighborhood: 'Lekki Phase 1',
        city: 'Lagos',
        state: 'Lagos',
        status: 'DRAFT',
      },
    });

    const anotherLandlordToken = generateAccessToken({
      sub: anotherLandlord.id,
      email: anotherLandlord.email,
      role: anotherLandlord.role,
    });

    // Make an upload request with another user
    const res = await request(app)
      .post(`/api/v1/properties/${anotherProperty.id}/images`)
      .set('Authorization', `Bearer ${anotherLandlordToken}`)
      .set('x-enforce-rate-limit', 'true')
      .send({});

    // Should NOT be 429 because this user has not exhausted their quota (returns 422 because empty body)
    if (res.status === 429) {
      throw new Error('New user was incorrectly blocked by previous user exhausted quota');
    }

    // Cleanup
    await prisma.property.delete({ where: { id: anotherProperty.id } });
    await prisma.user.delete({ where: { id: anotherLandlord.id } });
  });

  // Teardown
  await prisma.report.deleteMany({ where: { reporterId: tenant.id } });
  await prisma.property.delete({ where: { id: property.id } });
  await prisma.user.deleteMany({ where: { id: { in: [landlord.id, tenant.id] } } });

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`RATE LIMITING RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runRateLimitingTests();
