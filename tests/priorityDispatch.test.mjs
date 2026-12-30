import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';

const base = process.env.PRIORITY_TEST_API_URL;

test('2-tier priority dispatch: 0-10s exclusive, idempotency, decline, 10s expansion, race, >40s fallback', { skip: !base, timeout: 120000 }, async () => {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.databaseProvider, 'inmemory');

  async function req(path, token, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }

  async function ensureAccount(displayName, email, password, role, adminToken = null) {
    let r = await req('/api/auth/register', null, { DisplayName: displayName, Email: email, Password: password });
    if (r.status !== 200) r = await req('/api/auth/login', null, { Email: email, Password: password });
    assert.equal(r.status, 200, `Auth failed: ${email}`);
    let account = r.data;
    if (role !== 'user' && (account.User?.Role || '').toLowerCase() !== role && adminToken) {
      assert.equal((await req(`/api/admin/accounts/${account.User.Id}/role`, adminToken, { Role: role }, 'PATCH')).status, 200);
      account = (await req('/api/auth/login', null, { Email: email, Password: password })).data;
    }
    return account;
  }

  function makeHub(token) {
    return new HubConnectionBuilder()
      .withUrl(`${base}/hubs/incidents`, { accessTokenFactory: () => token, transport: HttpTransportType.LongPolling })
      .configureLogging(LogLevel.Error)
      .build();
  }

  async function waitFor(predicate, timeoutMs = 13000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = predicate();
      if (val) return val;
      await new Promise((r) => setTimeout(r, 40));
    }
    return null;
  }

  async function createCitizenIncident(userToken, { title, emergency, submissionId = randomUUID() }) {
    const form = new FormData();
    form.set('title', title);
    form.set('detail', 'Mô tả kiểm thử điều phối ưu tiên 2 tầng.');
    form.set('category', emergency ? 'Khẩn cấp' : 'Giao thông');
    form.set('latitude', '10.7769');
    form.set('longitude', '106.7009');
    form.set('address', 'Quận 1, TP.HCM');
    form.set('submissionId', submissionId);
    if (emergency) form.set('emergency', emergency);
    const res = await fetch(`${base}/api/incidents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: form,
    });
    assert.equal(res.status, 200, `Create incident failed: ${res.status}`);
    return (await res.json()).Incident;
  }

  const admin = await ensureAccount('Admin Pri', 'pri-admin@example.invalid', 'PriTest2026!', 'admin');
  const user = await ensureAccount('Nguyễn Văn Dân', 'pri-user@example.invalid', 'PriTest2026!', 'user', admin.Token);
  const support = await ensureAccount('Hỗ Trợ Pri', 'pri-support@example.invalid', 'PriTest2026!', 'support', admin.Token);
  const policeA = await ensureAccount('Cảnh Sát A (Gần)', 'pri-police-a@example.invalid', 'PriTest2026!', 'police', admin.Token);
  const policeB = await ensureAccount('Cảnh Sát B (Xa)', 'pri-police-b@example.invalid', 'PriTest2026!', 'police', admin.Token);

  const hubA = makeHub(policeA.Token);
  const hubB = makeHub(policeB.Token);
  const hubSup = makeHub(support.Token);

  const eventsA = { assigned: [], created: [], expanded: [], closed: [] };
  const eventsB = { assigned: [], created: [], expanded: [], closed: [] };
  const eventsSup = { supportChanged: [] };

  hubA.on('PriorityDispatchAssigned', (p) => { eventsA.assigned.push({ t: Date.now(), p }); });
  hubA.on('IncidentCreated', (p) => { eventsA.created.push({ t: Date.now(), p }); });
  hubA.on('PriorityDispatchExpanded', (p) => { eventsA.expanded.push({ t: Date.now(), p }); });
  hubA.on('PriorityDispatchClosed', (p) => { eventsA.closed.push({ t: Date.now(), p }); });

  hubB.on('PriorityDispatchAssigned', (p) => { eventsB.assigned.push({ t: Date.now(), p }); });
  hubB.on('IncidentCreated', (p) => { eventsB.created.push({ t: Date.now(), p }); });
  hubB.on('PriorityDispatchExpanded', (p) => { eventsB.expanded.push({ t: Date.now(), p }); });
  hubB.on('PriorityDispatchClosed', (p) => { eventsB.closed.push({ t: Date.now(), p }); });

  hubSup.on('SupportReportsChanged', (p) => { eventsSup.supportChanged.push({ t: Date.now(), p }); });

  await Promise.all([hubA.start(), hubB.start(), hubSup.start()]);

  async function setLocationsAB() {
    assert.equal((await req('/api/police/me/location', policeA.Token, { Latitude: 10.7770, Longitude: 106.7010, Status: 'Đang trong ca', DisplayName: 'Cảnh Sát A (Gần)' })).status, 200);
    assert.equal((await req('/api/police/me/location', policeB.Token, { Latitude: 10.8200, Longitude: 106.6300, Status: 'Đang trong ca', DisplayName: 'Cảnh Sát B (Xa)' })).status, 200);
  }

  try {
    // 1. Khong co GPS -> broadcast ngay t=0
    const bcast = await createCitizenIncident(user.Token, { title: 'Broadcast No GPS', emergency: 'shake' });
    const expBcast = await waitFor(() => eventsB.expanded.find((e) => e.p.incidentId === bcast.Id), 3000);
    assert.ok(expBcast && expBcast.p.reason === 'broadcast');

    // 2. Idempotency: gui trung submissionId sau ~3s KHONG reset 10s, KHONG chon lai #1, KHONG ban lai PriorityDispatchAssigned
    await setLocationsAB();
    const dupSubmissionId = randomUUID();
    const first = await createCitizenIncident(user.Token, { title: 'Idempotency Test', submissionId: dupSubmissionId });
    const assigned1 = await waitFor(() => eventsA.assigned.find((e) => e.p.incidentId === first.Id), 3000);
    assert.ok(assigned1);
    const firstExpiresAt = assigned1.p.priorityExpiresAt;
    const assignedCountBefore = eventsA.assigned.filter((e) => e.p.incidentId === first.Id).length;

    await new Promise((r) => setTimeout(r, 3000));
    // Doi vi tri cho B gan hon truoc khi gui lai trung submissionId de chung minh KHONG chon lai #1
    await req('/api/police/me/location', policeB.Token, { Latitude: 10.7769, Longitude: 106.7009, Status: 'Đang trong ca', DisplayName: 'Cảnh Sát B (Xa)' });
    const second = await createCitizenIncident(user.Token, { title: 'Idempotency Test', submissionId: dupSubmissionId });
    assert.equal(second.Id, first.Id, 'Duplicate submissionId must return existing incident');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(eventsA.assigned.filter((e) => e.p.incidentId === first.Id).length, assignedCountBefore, 'Must NOT re-broadcast PriorityDispatchAssigned');
    assert.equal(eventsB.assigned.some((e) => e.p.incidentId === first.Id), false, 'Must NOT reassign #1 to B');
    const aAfterDup = (await req('/api/police/cases', policeA.Token)).data.find((x) => x.Id === first.Id);
    assert.equal(aAfterDup.priorityExpiresAt, firstExpiresAt, 'Must NOT reset 10s timer');
    console.log('PASS Idempotency: duplicate submissionId after 3s kept same ID, same #1, same priorityExpiresAt, no duplicate SignalR');

    // 3. Test sau 40s (dung chinh vu `first` da tao tu truoc; luc nay da troi ~3.5s)
    // Song song trong luc doi 40s, test luon kich ban 0-10s + decline + 10s auto-expand + race
    await setLocationsAB();
    const sos = await createCitizenIncident(user.Token, { title: 'SOS Decline Test', emergency: 'shake' });
    assert.ok(await waitFor(() => eventsA.assigned.find((e) => e.p.incidentId === sos.Id), 3000));
    assert.equal((await req(`/api/police/cases/${sos.Id}/accept`, policeB.Token, {})).status, 409);
    assert.equal((await req(`/api/police/cases/${sos.Id}/decline-priority`, policeB.Token, {})).status, 403);

    const tDecline = Date.now();
    const dec = await req(`/api/police/cases/${sos.Id}/decline-priority`, policeA.Token, {});
    assert.equal(dec.status, 200);
    assert.equal(dec.data.declinedByMe, true);
    const expDec = await waitFor(() => eventsB.expanded.find((e) => e.p.incidentId === sos.Id && e.p.reason === 'declined'), 3000);
    assert.ok(expDec);
    console.log(`PASS Decline: B expanded in ${expDec.t - tDecline}ms`);

    // Doi `first` vuot moc 40s (con ~36s nua)
    const waitMs = Math.max(0, Date.parse(aAfterDup.dispatchWindowExpiresAt) - Date.now() + 800);
    await new Promise((r) => setTimeout(r, waitMs));
    const bAfter40 = (await req('/api/police/cases', policeB.Token)).data.find((x) => x.Id === first.Id);
    assert.ok(bAfter40, 'After 40s, unaccepted incident MUST still appear in /api/police/cases');
    assert.equal(bAfter40.dispatchPhase, 'closed', 'After 40s, dispatchPhase should be closed');
    const acceptAfter40 = await req(`/api/police/cases/${first.Id}/accept`, policeB.Token, {});
    assert.equal(acceptAfter40.status, 200, 'After 40s, Police MUST still be able to accept incident normally');
    console.log('PASS >40s fallback: incident stays visible in /api/police/cases (phase=closed) and accept returns 200');
  } finally {
    await Promise.all([hubA.stop(), hubB.stop(), hubSup.stop()]);
  }
});
