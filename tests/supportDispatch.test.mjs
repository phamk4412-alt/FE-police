import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';

const base = process.env.DISPATCH_TEST_API_URL;

test('support dispatch modal APIs: context, reinforcement order, cancel, fake_spam auto-cancel, RBAC & SignalR', { skip: !base, timeout: 60000 }, async () => {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.databaseProvider, 'inmemory');

  async function req(path, token, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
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

  async function waitFor(predicate, timeoutMs = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = predicate();
      if (val) return val;
      await new Promise((r) => setTimeout(r, 40));
    }
    return null;
  }

  const admin = await ensureAccount('Admin Disp', 'disp-admin@example.invalid', 'DispTest2026!', 'admin');
  const user = await ensureAccount('Người Dân Disp', 'disp-user@example.invalid', 'DispTest2026!', 'user', admin.Token);
  const support = await ensureAccount('Hỗ Trợ Disp', 'disp-support@example.invalid', 'DispTest2026!', 'support', admin.Token);
  const policeA = await ensureAccount('Cảnh Sát A (Gần)', 'disp-police-a@example.invalid', 'DispTest2026!', 'police', admin.Token);
  const policeB = await ensureAccount('Cảnh Sát B (Xa)', 'disp-police-b@example.invalid', 'DispTest2026!', 'police', admin.Token);

  // Police A va B vao ca + chia se GPS (A gan, B xa)
  assert.equal((await req('/api/police/online/shift', policeA.Token, { Status: 'on-duty' }, 'PUT')).status, 200);
  assert.equal((await req('/api/police/online/shift', policeB.Token, { Status: 'on-duty' }, 'PUT')).status, 200);
  assert.equal((await req('/api/police/me/location', policeA.Token, { Latitude: 10.7770, Longitude: 106.7010, Status: 'Đang trong ca', DisplayName: 'Cảnh Sát A (Gần)' })).status, 200);
  assert.equal((await req('/api/police/me/location', policeB.Token, { Latitude: 10.8200, Longitude: 106.6300, Status: 'Đang trong ca', DisplayName: 'Cảnh Sát B (Xa)' })).status, 200);

  // Tao 1 vu viec va cho Police A nhan chinh truoc
  const form = new FormData();
  form.set('title', 'Sự cố kiểm thử Điều phối Hỗ trợ');
  form.set('detail', 'Mô tả hiện trường kiểm thử điều phối bổ sung.');
  form.set('category', 'Gây rối trật tự');
  form.set('latitude', '10.7769');
  form.set('longitude', '106.7009');
  form.set('address', 'Quận 1, TP.HCM');
  form.set('submissionId', randomUUID());
  const createRes = await fetch(`${base}/api/incidents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${user.Token}` },
    body: form,
  });
  assert.equal(createRes.status, 200);
  const incident = (await createRes.json()).Incident;
  const incidentId = incident.Id;

  // Police A nhan chinh vu viec
  assert.equal((await req(`/api/police/cases/${incidentId}/accept`, policeA.Token, {})).status, 200);

  const hubB = makeHub(policeB.Token);
  const hubSup = makeHub(support.Token);
  const issuedB = [];
  const cancelledB = [];
  const supUpdated = [];

  hubB.on('PoliceDispatchOrderIssued', (p) => { issuedB.push(p); });
  hubB.on('PoliceDispatchOrderCancelled', (p) => { cancelledB.push(p); });
  hubSup.on('SupportDispatchUpdated', (p) => { supUpdated.push(p); });

  await Promise.all([hubB.start(), hubSup.start()]);

  try {
    // Kich ban 5: User / Police goi API dieu phoi cua Ho tro bi chan 403
    for (const token of [user.Token, policeA.Token]) {
      assert.equal((await req(`/api/support/incidents/${incidentId}/dispatch-context`, token)).status, 403);
      assert.equal((await req(`/api/support/incidents/${incidentId}/dispatch-orders`, token, { policeAccountId: policeB.User.Id })).status, 403);
      assert.equal((await req(`/api/support/incidents/${incidentId}/verification`, token, { status: 'verified_real' }, 'PUT')).status, 403);
    }

    // Kich ban 1: dispatch-context thay dung Cong an dang trong ca, sap theo khoang cach (A truoc B)
    const ctx1 = await req(`/api/support/incidents/${incidentId}/dispatch-context`, support.Token);
    assert.equal(ctx1.status, 200);
    assert.equal(ctx1.data.incident.acceptedPoliceId, policeA.User.Id);
    assert.equal(ctx1.data.suggestedOrderType, 'reinforcement');
    const officers = ctx1.data.availableOfficers;
    const idxA = officers.findIndex((o) => o.policeAccountId === policeA.User.Id);
    const idxB = officers.findIndex((o) => o.policeAccountId === policeB.User.Id);
    assert.ok(idxA >= 0 && idxB >= 0 && idxA < idxB, 'Closer officer A must be ranked before farther officer B');
    assert.equal(officers[idxA].isAcceptedOfficer, true);
    assert.equal(officers[idxB].hasActiveOrder, false);

    // Kich ban 2: Ra lenh chi vien cho Police B (khong mat AcceptedPoliceId = A), gui trung lan 2 tra 409, B nhan SignalR Issued
    const order1 = await req(`/api/support/incidents/${incidentId}/dispatch-orders`, support.Token, {
      policeAccountId: policeB.User.Id,
      orderType: 'reinforcement',
      note: 'Cán bộ A kẹt xe, cần chi viện ngay',
    });
    assert.equal(order1.status, 200);
    assert.equal(order1.data.order.orderType, 'reinforcement');
    assert.equal(order1.data.order.status, 'dispatched');
    assert.ok(await waitFor(() => issuedB.find((e) => e.order?.id === order1.data.order.id)), 'Police B must receive PoliceDispatchOrderIssued');
    assert.ok(await waitFor(() => supUpdated.find((e) => e.action === 'order_created')), 'Support must receive SupportDispatchUpdated');

    // Khong mat AcceptedPoliceId = A
    const ctxAfterOrder = await req(`/api/support/incidents/${incidentId}/dispatch-context`, support.Token);
    assert.equal(ctxAfterOrder.data.incident.acceptedPoliceId, policeA.User.Id);

    // Gui trung cho Police B lan 2 => 409
    const dupOrder = await req(`/api/support/incidents/${incidentId}/dispatch-orders`, support.Token, {
      policeAccountId: policeB.User.Id,
      note: 'Trùng lệnh',
    });
    assert.equal(dupOrder.status, 409);

    // Kich ban 3: Huy lenh Police B => 200, status = cancelled, B nhan PoliceDispatchOrderCancelled, sau do ra lenh moi lai cho B => 200
    const cancel1 = await req(`/api/support/incidents/${incidentId}/dispatch-orders/${order1.data.order.id}/cancel`, support.Token, {
      reason: 'Điều chuyển sang khu vực khác',
    });
    assert.equal(cancel1.status, 200);
    assert.equal(cancel1.data.order.status, 'cancelled');
    assert.ok(await waitFor(() => cancelledB.find((e) => e.order?.id === order1.data.order.id)), 'Police B must receive PoliceDispatchOrderCancelled');

    // Huy lai lan 2 => 409
    assert.equal((await req(`/api/support/incidents/${incidentId}/dispatch-orders/${order1.data.order.id}/cancel`, support.Token, {})).status, 409);

    // Ra lenh moi lai cho B sau khi huy => 200
    const order2 = await req(`/api/support/incidents/${incidentId}/dispatch-orders`, support.Token, {
      policeAccountId: policeB.User.Id,
      orderType: 'reinforcement',
      note: 'Điều phối lại lần 2',
    });
    assert.equal(order2.status, 200);

    // Kich ban 4: fake_spam thieu ly do => 400; du ly do => 200 + tu huy lenh dang mo + chan tao lenh moi 409
    const spamNoReason = await req(`/api/support/incidents/${incidentId}/verification`, support.Token, {
      status: 'fake_spam',
      note: '   ',
    }, 'PUT');
    assert.equal(spamNoReason.status, 400);

    const spamOk = await req(`/api/support/incidents/${incidentId}/verification`, support.Token, {
      status: 'fake_spam',
      note: 'Gọi xác minh 3 lần số thuê bao ảo',
      cancelActiveOrders: true,
    }, 'PUT');
    assert.equal(spamOk.status, 200);
    assert.equal(spamOk.data.verification.status, 'fake_spam');
    assert.equal(spamOk.data.cancelledOrders.length, 1);
    assert.equal(spamOk.data.cancelledOrders[0].id, order2.data.order.id);
    assert.equal(spamOk.data.activeDispatchCount, 0);
    assert.ok(await waitFor(() => cancelledB.find((e) => e.order?.id === order2.data.order.id)), 'Police B must receive auto-cancel on fake_spam');

    // Chan tao lenh moi khi dang la fake_spam => 409
    const blockedOrder = await req(`/api/support/incidents/${incidentId}/dispatch-orders`, support.Token, {
      policeAccountId: policeB.User.Id,
    });
    assert.equal(blockedOrder.status, 409);

    console.log('PASS: all 5 support dispatch scenarios verified');
  } finally {
    await Promise.all([hubB.stop(), hubSup.stop()]);
  }
});
