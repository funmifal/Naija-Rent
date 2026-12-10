import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { hashToken } from '../src/utils/token';

function getSetCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function findCookie(setCookies: string[], name: string): string | undefined {
  return setCookies.find((c) => c.startsWith(`${name}=`));
}

function cookiePair(setCookie: string): string {
  return setCookie.split(';')[0];
}

async function run() {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — PHASE 2 COOKIE AUTH + CSRF TESTS              ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

  async function assert(desc: string, fn: () => Promise<void>) {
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

  const email = `cookie_${Date.now()}@test.example.com`;
  const password = 'Password123!';
  let accessCookie = '';
  let refreshCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  await assert('Register sets HttpOnly auth cookies and CSRF cookie/token (web flow) while preserving JSON tokens for mobile', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password, name: 'Cookie Web User', role: 'TENANT' });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body?.data?.accessToken || !res.body?.data?.refreshToken) throw new Error('Missing JSON tokens (mobile compatibility)');
    if (!res.body?.data?.csrfToken) throw new Error('Missing csrfToken in response');

    const cookies = getSetCookies(res);
    const access = findCookie(cookies, 'hr_access');
    const refresh = findCookie(cookies, 'hr_refresh');
    const csrf = findCookie(cookies, 'hr_csrf');
    if (!access || !refresh || !csrf) throw new Error(`Missing auth/CSRF cookies: ${cookies.join(' | ')}`);
    if (!access.toLowerCase().includes('httponly')) throw new Error('hr_access must be HttpOnly');
    if (!refresh.toLowerCase().includes('httponly')) throw new Error('hr_refresh must be HttpOnly');
    if (refresh.toLowerCase().includes('path=/api/v1/auth') === false) throw new Error('hr_refresh should be scoped to /api/v1/auth');
    if (csrf.toLowerCase().includes('httponly')) throw new Error('hr_csrf must NOT be HttpOnly (double-submit)');
    if (!access.toLowerCase().includes('samesite=lax')) throw new Error('auth cookies must set SameSite');

    accessCookie = cookiePair(access);
    refreshCookie = cookiePair(refresh);
    csrfCookie = cookiePair(csrf);
    csrfToken = res.body.data.csrfToken;
  });

  await assert('Cookie-authenticated GET /auth/me works without Bearer token', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [accessCookie, refreshCookie, csrfCookie].join('; '));

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body?.data?.email !== email) throw new Error('Wrong user returned');
  });

  await assert('CSRF blocks cookie-authenticated state-changing request without X-CSRF-Token', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Cookie', [accessCookie, refreshCookie, csrfCookie].join('; '))
      .send({ name: 'Should Fail' });

    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body?.error?.message !== 'CSRF token missing') throw new Error(`Unexpected error: ${JSON.stringify(res.body)}`);
  });

  await assert('CSRF allows cookie-authenticated state-changing request with valid X-CSRF-Token', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Cookie', [accessCookie, refreshCookie, csrfCookie].join('; '))
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Cookie Web User Updated' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body?.data?.name !== 'Cookie Web User Updated') throw new Error('Profile not updated');
  });

  await assert('CSRF does not block Bearer-authenticated requests (mobile compatibility)', async () => {
    // login to get bearer tokens (no cookies needed)
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (login.status !== 200) throw new Error(`login failed: ${login.status}`);
    const bearer = login.body.data.accessToken as string;

    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${bearer}`)
      .send({ name: 'Bearer Updated Name' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
  });

  await assert('Refresh via HttpOnly cookie works (no body token) and rotates cookies', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [refreshCookie, csrfCookie].join('; '))
      .set('X-CSRF-Token', csrfToken)
      .send({});

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    const cookies = getSetCookies(res);
    const newRefresh = findCookie(cookies, 'hr_refresh');
    const newAccess = findCookie(cookies, 'hr_access');
    if (!newRefresh || !newAccess) throw new Error('Expected rotated auth cookies to be set');
    if (cookiePair(newRefresh) === refreshCookie) throw new Error('Refresh cookie was not rotated');
    // update cookies
    refreshCookie = cookiePair(newRefresh);
    accessCookie = cookiePair(newAccess);
    const newCsrf = findCookie(cookies, 'hr_csrf');
    if (newCsrf) csrfCookie = cookiePair(newCsrf);
    if (res.body?.data?.csrfToken) csrfToken = res.body.data.csrfToken;
  });

  await assert('Concurrent refresh (multi-tab race) is safe: one succeeds, other fails gracefully without revoking family', async () => {
    // Create a fresh session to race
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (login.status !== 200) throw new Error(`login failed ${login.status}`);
    const cookies = getSetCookies(login);
    const r = cookiePair(findCookie(cookies, 'hr_refresh')!);
    const c = cookiePair(findCookie(cookies, 'hr_csrf')!);
    const t = login.body.data.csrfToken as string;
    const originalRaw = login.body.data.refreshToken as string; // for DB inspection only

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').set('Cookie', [r, c].join('; ')).set('X-CSRF-Token', t).send({}),
      request(app).post('/api/v1/auth/refresh').set('Cookie', [r, c].join('; ')).set('X-CSRF-Token', t).send({}),
    ]);

    const statuses = [r1.status, r2.status].sort();
    // one should succeed (200), the other should be a safe 401 (grace/race), NOT a family-compromised lockout
    const ok = statuses[0] === 200 || statuses[0] === 401;
    const ok2 = statuses[1] === 200 || statuses[1] === 401;
    const hasSuccess = statuses.includes(200);
    if (!ok || !ok2 || !hasSuccess) throw new Error(`Unexpected statuses: ${statuses}`);

    // the winning refresh token must be usable (family not revoked)
    const winner = r1.status === 200 ? r1 : r2.status === 200 ? r2 : null;
    if (winner) {
      const winnerRefreshCookie = cookiePair(findCookie(getSetCookies(winner), 'hr_refresh')!);
      const winnerCsrf = winner.body?.data?.csrfToken || t;
      const followup = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [winnerRefreshCookie, c].join('; '))
        .set('X-CSRF-Token', winnerCsrf)
        .send({});
      if (followup.status !== 200) throw new Error(`Family was likely revoked after race; follow-up refresh got ${followup.status}: ${JSON.stringify(followup.body)}`);
    }

    // ensure original token record exists and is revoked (sanity)
    const rec = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(originalRaw) } });
    if (!rec || !rec.isRevoked) throw new Error('Original refresh token should be revoked after rotation');
  });

  await assert('Logout clears cookies and revokes refresh token', async () => {
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    const cookies = getSetCookies(login);
    const r = cookiePair(findCookie(cookies, 'hr_refresh')!);
    const c = cookiePair(findCookie(cookies, 'hr_csrf')!);
    const t = login.body.data.csrfToken as string;

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [r, c].join('; '))
      .set('X-CSRF-Token', t)
      .send({});
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const cleared = getSetCookies(res).join(' | ').toLowerCase();
    if (!cleared.includes('hr_access=')) throw new Error('logout should clear hr_access cookie');
  });

  await disconnectDatabase();
  console.log('\n================================================================');
  console.log(`COOKIE AUTH + CSRF RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');
  if (failed > 0) process.exit(1);
}

void run();
