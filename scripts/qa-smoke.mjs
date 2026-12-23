const API = (process.env.QA_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const AUTH_API = `${(process.env.QA_AUTH_URL || 'http://localhost:3000').replace(/\/+$/, '')}/api/auth`;
const CLIENT_ORIGIN = (process.env.QA_CLIENT_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
const ADMIN_EMAIL = process.env.QA_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD;

const results = [];
const stamp = Date.now();

function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function check(name, fn) {
  try {
    const result = await fn();
    record(name, result.passed, result.detail);
    return result;
  } catch (error) {
    record(name, false, error instanceof Error ? error.message : String(error));
    return { passed: false };
  }
}

async function api(path, options = {}) {
  const { method = 'GET', token, body, headers = {} } = options;
  const resolvedHeaders = { ...headers };
  if (body !== undefined) resolvedHeaders['Content-Type'] = 'application/json';
  if (token) resolvedHeaders.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API}${path}`, {
    method,
    headers: resolvedHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json, headers: response.headers };
}

function mergeCookies(existing, response) {
  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);
  const cookies = new Map(
    existing
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf('=');
        return [part.slice(0, separator), part.slice(separator + 1)];
      })
  );

  for (const setCookie of setCookies) {
    const pair = setCookie.split(';', 1)[0];
    const separator = pair.indexOf('=');
    if (separator < 0) continue;
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);
    if (/max-age=0/i.test(setCookie)) cookies.delete(name);
    else cookies.set(name, value);
  }

  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}

async function betterAuthRequest(path, body, cookie = '') {
  const response = await fetch(`${AUTH_API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return {
    status: response.status,
    json,
    cookie: mergeCookies(cookie, response),
  };
}

async function issueBetterAuthToken(cookie) {
  const response = await betterAuthRequest('/token', undefined, cookie);
  if (response.status !== 200 || typeof response.json?.token !== 'string') {
    throw new Error(`Better Auth token request failed: ${response.status}`);
  }
  return response.json.token;
}

async function signIn(email, password) {
  const response = await betterAuthRequest('/sign-in/email', { email, password });
  if (response.status !== 200) {
    throw new Error(`Better Auth sign-in failed: ${response.status}`);
  }
  return issueBetterAuthToken(response.cookie);
}

function expectStatus(name, response, expected) {
  record(
    name,
    response.status === expected,
    `expected ${expected}, got ${response.status}${
      response.json?.message ? ` (${response.json.message})` : ''
    }`
  );
}

function makeRegistration(label) {
  return {
    name: `QA ${label}`,
    email: `qa-${label}-${stamp}@example.com`,
    password: 'QaPass12345',
    bloodGroup: 'O+',
    district: 'Dhaka',
    upazila: 'Dhanmondi',
  };
}

async function register(label) {
  const payload = makeRegistration(label);
  const response = await betterAuthRequest('/sign-up/email', payload);
  if (response.status !== 200 || !response.json?.user?.id) {
    throw new Error(`Better Auth sign-up ${label} failed: ${response.status}`);
  }
  return {
    ...payload,
    token: await issueBetterAuthToken(response.cookie),
    id: response.json.user.id,
  };
}

function requestPayload(label) {
  return {
    recipientName: `QA Recipient ${label}`,
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Dhanmondi',
    hospitalName: 'Dhaka Medical College Hospital',
    fullAddress: 'Zahir Raihan Rd, Dhaka',
    bloodGroup: 'A+',
    donationDate: '2026-12-31',
    donationTime: '10:30',
    requestMessage: `QA verification request ${label}`,
  };
}

async function createRequest(token, label) {
  const response = await api('/donation-requests', {
    method: 'POST',
    token,
    body: requestPayload(label),
  });
  if (response.status !== 201 || !response.json?.data?.id) {
    throw new Error(`create request ${label} failed: ${response.status}`);
  }
  return response.json.data.id;
}

async function run() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error('Set QA_ADMIN_EMAIL and QA_ADMIN_PASSWORD before running this smoke test.');
    process.exitCode = 2;
    return;
  }

  await check('health endpoint is connected', async () => {
    const response = await api('/health');
    return { passed: response.status === 200, detail: `status ${response.status}` };
  });

  await check('unknown API route returns JSON 404', async () => {
    const response = await api('/qa-missing-route');
    return {
      passed: response.status === 404 && response.json?.message === 'Route not found',
      detail: `status ${response.status}`,
    };
  });

  await check('allowed-origin preflight returns CORS headers', async () => {
    const response = await fetch(`${API}/profile/me`, {
      method: 'OPTIONS',
      headers: {
        Origin: CLIENT_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization',
      },
    });
    const allowOrigin = response.headers.get('access-control-allow-origin');
    return {
      passed: [200, 204].includes(response.status) && allowOrigin === CLIENT_ORIGIN,
      detail: `status ${response.status}, ACAO ${allowOrigin ?? 'missing'}`,
    };
  });

  await check('disallowed-origin preflight has no CORS grant', async () => {
    const response = await fetch(`${API}/profile/me`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://qa-invalid-origin.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization',
      },
    });
    const allowOrigin = response.headers.get('access-control-allow-origin');
    return { passed: !allowOrigin, detail: `status ${response.status}, ACAO ${allowOrigin ?? 'missing'}` };
  });

  const jwksResponse = await fetch(`${AUTH_API}/jwks`);
  const jwksBody = await jwksResponse.json();
  if (jwksResponse.status !== 200 || !Array.isArray(jwksBody?.keys)) {
    record('Better Auth JWKS endpoint', false, `status ${jwksResponse.status}`);
    return;
  }
  record('Better Auth JWKS endpoint', true);

  let adminToken;
  try {
    adminToken = await signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
  } catch (error) {
    record('admin login', false, error instanceof Error ? error.message : String(error));
    return;
  }
  record('admin login', true);

  const donor = await register('donor');
  const blockedDonor = await register('blocked-donor');
  const volunteer = await register('volunteer');
  const blockedVolunteer = await register('blocked-volunteer');
  const roleTarget = await register('role-target');
  record('QA users registered', true, `${stamp}`);

  const volunteerRole = await api(`/users/${volunteer.id}/role`, {
    method: 'PATCH',
    token: adminToken,
    body: { role: 'volunteer' },
  });
  expectStatus('admin promotes QA volunteer', volunteerRole, 200);

  const blockedVolunteerRole = await api(`/users/${blockedVolunteer.id}/role`, {
    method: 'PATCH',
    token: adminToken,
    body: { role: 'volunteer' },
  });
  expectStatus('admin promotes QA blocked volunteer', blockedVolunteerRole, 200);

  const roleChange = await api(`/users/${roleTarget.id}/role`, {
    method: 'PATCH',
    token: adminToken,
    body: { role: 'volunteer' },
  });
  expectStatus('admin can change user role', roleChange, 200);

  const volunteerRoleChange = await api(`/users/${roleTarget.id}/role`, {
    method: 'PATCH',
    token: volunteer.token,
    body: { role: 'donor' },
  });
  expectStatus('volunteer cannot change user role', volunteerRoleChange, 403);

  const volunteerList = await api('/users', { token: volunteer.token });
  expectStatus('volunteer cannot list users', volunteerList, 403);

  const volunteerDonors = await api('/users/donors', { token: volunteer.token });
  expectStatus('volunteer cannot call users/donors', volunteerDonors, 403);

  const volunteerUnknownUsers = await api('/users/qa-unknown', { token: volunteer.token });
  expectStatus('volunteer gets 403 on any /api/users/* path', volunteerUnknownUsers, 403);

  const blockVolunteerResponse = await api(`/users/${blockedVolunteer.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'blocked' },
  });
  expectStatus('admin can block user', blockVolunteerResponse, 200);

  const blockDonorResponse = await api(`/users/${blockedDonor.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'blocked' },
  });
  expectStatus('admin can block donor', blockDonorResponse, 200);

  await check('blocked volunteer session cannot access protected API', async () => {
    const token = await signIn(blockedVolunteer.email, blockedVolunteer.password);
    const response = await api('/profile/me', { token });
    return { passed: response.status === 403, detail: `status ${response.status}` };
  });

  await check('blocked donor can still sign in (assignment rule)', async () => {
    const token = await signIn(blockedDonor.email, blockedDonor.password);
    blockedDonor.token = token;
    return { passed: Boolean(token), detail: 'Better Auth session and JWT issued' };
  });

  const requestId = await createRequest(donor.token, 'donor');

  await check('donor full CRUD', async () => {
    const patch = await api(`/donation-requests/${requestId}`, {
      method: 'PATCH',
      token: donor.token,
      body: { recipientName: 'QA Recipient Updated' },
    });
    const remove = await api(`/donation-requests/${requestId}`, {
      method: 'DELETE',
      token: donor.token,
    });
    return {
      passed: patch.status === 200 && remove.status === 200,
      detail: `patch ${patch.status}, delete ${remove.status}`,
    };
  });

  const pledgeRequestId = await createRequest(donor.token, 'pledge');

  const blockedCreate = await api('/donation-requests', {
    method: 'POST',
    token: blockedDonor.token,
    body: requestPayload('blocked-create'),
  });
  expectStatus('blocked user cannot create request', blockedCreate, 403);

  const blockedPatch = await api(`/donation-requests/${pledgeRequestId}`, {
    method: 'PATCH',
    token: blockedDonor.token,
    body: { recipientName: 'Blocked edit' },
  });
  expectStatus('blocked user cannot edit request', blockedPatch, 403);

  const blockedDelete = await api(`/donation-requests/${pledgeRequestId}`, {
    method: 'DELETE',
    token: blockedDonor.token,
  });
  expectStatus('blocked user cannot delete request', blockedDelete, 403);

  const blockedFunding = await api('/funding/create-checkout-session', {
    method: 'POST',
    token: blockedDonor.token,
    body: { amount: 10 },
  });
  expectStatus('blocked user cannot start checkout', blockedFunding, 403);

  const blockedPledge = await api(`/donation-requests/${pledgeRequestId}/donate`, {
    method: 'POST',
    token: blockedDonor.token,
  });
  expectStatus('blocked donor may pledge on another request', blockedPledge, 200);

  const blockedVolunteerPledge = await api(`/donation-requests/${pledgeRequestId}/donate`, {
    method: 'POST',
    token: blockedVolunteer.token,
  });
  expectStatus('blocked volunteer cannot pledge', blockedVolunteerPledge, 403);

  const volunteerCreate = await api('/donation-requests', {
    method: 'POST',
    token: volunteer.token,
    body: requestPayload('volunteer-create'),
  });
  expectStatus('volunteer cannot create request', volunteerCreate, 403);

  const volunteerPatch = await api(`/donation-requests/${pledgeRequestId}`, {
    method: 'PATCH',
    token: volunteer.token,
    body: { recipientName: 'Volunteer edit' },
  });
  expectStatus('volunteer cannot edit request fields', volunteerPatch, 403);

  const volunteerDelete = await api(`/donation-requests/${pledgeRequestId}`, {
    method: 'DELETE',
    token: volunteer.token,
  });
  expectStatus('volunteer cannot delete request', volunteerDelete, 403);

  const volunteerReadAll = await api('/donation-requests?page=1&limit=10', {
    token: volunteer.token,
  });
  expectStatus('volunteer can read all requests', volunteerReadAll, 200);

  const volunteerStatus = await api(`/donation-requests/${pledgeRequestId}/status`, {
    method: 'PATCH',
    token: volunteer.token,
    body: { status: 'done' },
  });
  expectStatus('volunteer can update status', volunteerStatus, 200);

  const volunteerStats = await api('/stats/dashboard', { token: volunteer.token });
  expectStatus('volunteer can read dashboard stats', volunteerStats, 200);

  const volunteerDashboardStats = await api('/dashboard/stats', { token: volunteer.token });
  expectStatus('volunteer can read scoped dashboard stats', volunteerDashboardStats, 200);

  const unblockResponse = await api(`/users/${blockedVolunteer.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active' },
  });
  expectStatus('admin can unblock user', unblockResponse, 200);

  const adminRequestId = await createRequest(adminToken, 'admin');

  await check('admin full donation-request CRUD', async () => {
    const patch = await api(`/donation-requests/${adminRequestId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { recipientName: 'QA Admin Updated' },
    });
    const remove = await api(`/donation-requests/${adminRequestId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    return {
      passed: patch.status === 200 && remove.status === 200,
      detail: `patch ${patch.status}, delete ${remove.status}`,
    };
  });

  const failed = results.filter((item) => !item.passed);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) process.exitCode = 1;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
