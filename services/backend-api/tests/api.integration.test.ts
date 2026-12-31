import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fo-integration-test-'));
const tempDbPath = path.join(tmpDir, 'fo-test.sqlite');

process.env.FO_DISABLE_LISTEN = '1';
process.env.DB_PATH = tempDbPath;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '../../..');

interface ApiResponse<T> {
  status: number;
  headers: Headers;
  data: T;
  rawText: string;
}

let server: Server;
let baseUrl = '';
let closeDbFn: (() => void) | null = null;
let closeSseFn: (() => void) | null = null;

async function requestJson<T>(
  endpoint: string,
  options: {
    method?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const rawText = await res.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }
  return {
    status: res.status,
    headers: res.headers,
    data: parsed as T,
    rawText,
  };
}

function extractSessionCookie(headers: Headers): string {
  const raw = headers.get('set-cookie') ?? '';
  const match = /(fo_session=[^;]+)/.exec(raw);
  assert.ok(match?.[1], `Expected Set-Cookie with fo_session, got: ${raw}`);
  assert.ok(raw.toLowerCase().includes('httponly'), 'Session cookie must be HttpOnly');
  return match[1];
}

async function loginAs(identifier: string, password = 'Fo@2026'): Promise<string> {
  const res = await requestJson<{ user: { username: string; role: string } }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: { identifier, password },
    },
  );
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${res.rawText}`);
  return extractSessionCookie(res.headers);
}

function collectFilesRecursively(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(full));
    } else if (/\.(ts|tsx|js|html|css)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('FO Food Traceability System — Full Integration & Security Test Suite', () => {
  before(async () => {
    const dbMod = await import('../src/db/connection.js');
    closeDbFn = dbMod.closeDatabase;
    dbMod.resetDatabase();
    dbMod.seedDatabase();

    const serverMod = await import('../src/server.js');
    const sseMod = await import('../src/services/realtimeEventBus.js');
    closeSseFn = sseMod.closeAllRealtimeClients;
    await new Promise<void>((resolve) => {
      server = serverMod.app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (closeSseFn) {
      closeSseFn();
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (closeDbFn) {
      closeDbFn();
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors on Windows
    }
  });

  it('1. Public QR trace endpoint & Frontend bundle credential hygiene check', async () => {
    const health = await requestJson<{ status: string }>('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

    // Public QR scan works without session cookie
    const trace = await requestJson<{
      batchCode: string;
      foodName: string;
      traceabilitySteps: unknown[];
    }>('/api/public/trace/LO-2026-0891');
    assert.equal(trace.status, 200);
    assert.equal(trace.data.batchCode, 'LO-2026-0891');
    assert.ok(trace.data.traceabilitySteps.length >= 2);

    // Scan frontend source & built bundle for zero leaked credentials / bypass headers
    const feFiles = [
      ...collectFilesRecursively(path.join(repoRoot, 'apps/web/src')),
      ...collectFilesRecursively(path.join(repoRoot, 'apps/web/dist')),
    ];
    assert.ok(feFiles.length > 10, 'Expected frontend files to exist');
    for (const file of feFiles) {
      const text = fs.readFileSync(file, 'utf-8');
      assert.ok(
        !text.includes('Fo@2026'),
        `Leaked dev password found in frontend file: ${file}`,
      );
      assert.ok(
        !text.includes('demoPasswordHint'),
        `Forbidden demoPasswordHint found in frontend file: ${file}`,
      );
      assert.ok(
        !text.includes('x-user-id'),
        `Forbidden x-user-id header found in frontend file: ${file}`,
      );
    }
  });

  it('2. Salted Scrypt auth, password change session revocation & brute-force rate limit (429)', async () => {
    const adminCookie = await loginAs('admin');

    // Create a dedicated test user
    const createRes = await requestJson<{ id: string; username: string }>('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'kiemthu_sec',
        password: 'OldPass#123',
        fullName: 'Cán bộ Kiểm thử Bảo mật',
        email: 'sec.test@fo.edu.vn',
        role: 'INSPECTOR',
        organization: 'Đoàn Giám sát Kiểm thử',
      },
    });
    assert.equal(createRes.status, 201, createRes.rawText);

    const oldCookie = await loginAs('kiemthu_sec', 'OldPass#123');
    const meBefore = await requestJson<{ user: { username: string } }>('/api/auth/me', {
      cookie: oldCookie,
    });
    assert.equal(meBefore.status, 200);

    // Change password -> increments session_version & issues new cookie
    const changeRes = await requestJson<{ message: string }>(
      '/api/auth/change-password',
      {
        method: 'POST',
        cookie: oldCookie,
        body: {
          currentPassword: 'OldPass#123',
          newPassword: 'NewPass#456',
        },
      },
    );
    assert.equal(changeRes.status, 200, changeRes.rawText);
    const newCookie = extractSessionCookie(changeRes.headers);

    // Old cookie MUST immediately fail with 401
    const oldSessionCheck = await requestJson('/api/auth/me', { cookie: oldCookie });
    assert.equal(oldSessionCheck.status, 401);

    // New cookie works
    const newSessionCheck = await requestJson('/api/auth/me', { cookie: newCookie });
    assert.equal(newSessionCheck.status, 200);

    // Brute-force login rate limit on an isolated username -> 429 after 6 failures
    let lastStatus = 0;
    for (let attempt = 1; attempt <= 7; attempt++) {
      const failRes = await requestJson('/api/auth/login', {
        method: 'POST',
        body: { identifier: 'bruteforce_probe_account', password: 'WrongPassword!' },
      });
      lastStatus = failRes.status;
    }
    assert.equal(lastStatus, 429, 'Expected HTTP 429 after repeated failed login attempts');
  });

  it('3. RBAC & Anti-IDOR tenant isolation enforcement across roles', async () => {
    const parentCookie = await loginAs('ph_giabao');
    const schoolAdmin01Cookie = await loginAs('bgh_dongdo'); // bound to sch-01

    // PARENT blocked from creating batches, orders, AI verification, or listing users
    const parentBatchAttempt = await requestJson('/api/batches', {
      method: 'POST',
      cookie: parentCookie,
      body: {
        foodName: 'Thịt giả mạo',
        categoryId: 'cat-meat',
        supplierId: 'sup-01',
        schoolId: 'sch-01',
        originLocation: 'Hà Nội',
        quantity: 10,
        unit: 'kg',
        totalValueVnd: 500000,
        expiryDate: '2026-12-30T18:00:00.000Z',
        certificateNumber: 'CERT-FAKE-01',
      },
    });
    assert.equal(parentBatchAttempt.status, 403);

    const parentUsersAttempt = await requestJson('/api/users', {
      cookie: parentCookie,
    });
    assert.equal(parentUsersAttempt.status, 403);

    // SCHOOL_ADMIN of sch-01 blocked from creating order for sch-02 (IDOR check)
    const crossTenantOrder = await requestJson('/api/orders', {
      method: 'POST',
      cookie: schoolAdmin01Cookie,
      body: {
        schoolId: 'sch-02',
        supplierId: 'sup-01',
        deliveryDate: '2026-12-28T06:00:00.000Z',
        notes: 'Cross-school IDOR probe',
        items: [
          {
            categoryId: 'cat-meat',
            foodName: 'Thịt heo sạch',
            quantity: 50,
            unit: 'kg',
            unitPriceVnd: 120000,
          },
        ],
      },
    });
    assert.equal(crossTenantOrder.status, 403);

    // PARENT feedback ignores spoofed parentName and binds authenticated identity
    const portal = await requestJson<{ menu: { id: string } }>('/api/parent-portal', {
      cookie: parentCookie,
    });
    assert.equal(portal.status, 200);
    const fbRes = await requestJson<{ parentName: string; parentUserId: string }>(
      '/api/parent-portal/feedback',
      {
        method: 'POST',
        cookie: parentCookie,
        body: {
          menuId: portal.data.menu.id,
          rating: 5,
          comment: 'Bữa ăn đầy đủ dinh dưỡng và minh bạch nguồn gốc.',
          parentName: 'Tên Giả Mạo Spoofed',
        },
      },
    );
    assert.equal(fbRes.status, 201);
    assert.notEqual(fbRes.data.parentName, 'Tên Giả Mạo Spoofed');
  });

  it('4. Closed-loop Order -> Batch -> Upload -> Delivery -> Kitchen Intake -> FEFO Stock Issue', async () => {
    const schoolCookie = await loginAs('bgh_dongdo'); // sch-01
    const supplierCookie = await loginAs('ncc_dongque'); // sup-01
    const driverCookie = await loginAs('giaohang_01');
    const kitchenCookie = await loginAs('bep_dongdo'); // sch-01
    const adminCookie = await loginAs('admin');

    // Step A: School creates multi-item order for sup-01
    const orderRes = await requestJson<{
      id: string;
      orderCode: string;
      status: string;
      totalAmountVnd: number;
      items: Array<{ foodName: string }>;
    }>('/api/orders', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        supplierId: 'sup-01',
        deliveryDate: '2026-12-28T06:00:00.000Z',
        notes: 'Đơn hàng kiểm thử khép kín',
        items: [
          {
            categoryId: 'cat-veg',
            foodName: 'Bông cải xanh VietGAP',
            quantity: 40,
            unit: 'kg',
            unitPriceVnd: 35000,
          },
          {
            categoryId: 'cat-veg',
            foodName: 'Cà rốt Đà Lạt hữu cơ',
            quantity: 30,
            unit: 'kg',
            unitPriceVnd: 25000,
          },
        ],
      },
    });
    assert.equal(orderRes.status, 201, orderRes.rawText);
    assert.equal(orderRes.data.totalAmountVnd, 40 * 35000 + 30 * 25000);
    assert.equal(orderRes.data.items.length, 2);
    assert.equal(orderRes.data.status, 'PENDING');

    // Invalid state transition PENDING -> COMPLETED must fail (400)
    const invalidJump = await requestJson(`/api/orders/${orderRes.data.id}/status`, {
      method: 'PATCH',
      cookie: schoolCookie,
      body: { status: 'COMPLETED' },
    });
    assert.equal(invalidJump.status, 400);

    // Approve order: PENDING -> APPROVED
    const approveRes = await requestJson<{ status: string }>(
      `/api/orders/${orderRes.data.id}/status`,
      {
        method: 'PATCH',
        cookie: schoolCookie,
        body: { status: 'APPROVED' },
      },
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.status, 'APPROVED');

    // Step B: Validate magic-byte file upload (reject fake PNG, accept real 1x1 PNG)
    const fakeUpload = await requestJson('/api/uploads', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        fileName: 'fake.png',
        mimeType: 'image/png',
        base64Data: Buffer.from('MZ-fake-executable-header').toString('base64'),
      },
    });
    assert.equal(fakeUpload.status, 400);

    const realPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const validUpload = await requestJson<{ url: string }>('/api/uploads', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        fileName: 'vietgap-cert.png',
        mimeType: 'image/png',
        base64Data: `data:image/png;base64,${realPngBase64}`,
      },
    });
    assert.equal(validUpload.status, 201, validUpload.rawText);
    assert.ok(validUpload.data.url.startsWith('/uploads/'));

    // Step C: Supplier creates batch linked to orderId -> order auto-transitions APPROVED -> DELIVERING
    const futureExpiry = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const batchRes = await requestJson<{
      id: string;
      batchCode: string;
      status: string;
      aiStatus: string;
    }>('/api/batches', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        foodName: 'Bông cải xanh VietGAP',
        categoryId: 'cat-veg',
        supplierId: 'sup-01',
        schoolId: 'sch-01',
        orderId: orderRes.data.id,
        assignedDeliveryUserId: 'usr-delivery',
        originLocation: 'HTX Rau sạch Đông Anh, Hà Nội',
        quantity: 40,
        unit: 'kg',
        totalValueVnd: 1400000,
        temperatureC: 6.5,
        expiryDate: futureExpiry,
        certificateNumber: 'VG-DA-2026-5512',
        attachmentUrl: validUpload.data.url,
        ocrText: 'GIAY CHUNG NHAN VIETGAP SO VG-DA-2026-5512 DONG ANH HA NOI',
      },
    });
    assert.equal(batchRes.status, 201, batchRes.rawText);

    const ordersAfterBatch = await requestJson<Array<{ id: string; status: string }>>(
      '/api/orders',
      { cookie: schoolCookie },
    );
    const updatedOrder = ordersAfterBatch.data.find((o) => o.id === orderRes.data.id);
    assert.equal(updatedOrder?.status, 'DELIVERING');

    // Step D: Driver logs checkpoint
    const deliveryRes = await requestJson<{ status: string }>(
      `/api/batches/${batchRes.data.id}/delivery-log`,
      {
        method: 'POST',
        cookie: driverCookie,
        body: {
          location: 'Cổng tiếp nhận bếp Trường Tiểu học Đông Đô',
          temperatureC: 6.8,
          notes: 'Đã bàn giao nguyên niêm phong.',
          arrivedAtSchool: true,
          attachmentUrl: validUpload.data.url,
        },
      },
    );
    assert.equal(deliveryRes.status, 200);

    // Step E: Kitchen receives batch -> batch VALID, order COMPLETED, FEFO stock IN
    const intakeRes = await requestJson<{
      status: string;
      remainingQuantity: number;
    }>(`/api/batches/${batchRes.data.id}/kitchen-receive`, {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        warehouseId: 'wh-01',
        measuredTempC: 6.4,
        accepted: true,
        notes: 'Đạt chuẩn kiểm thực 3 bước.',
      },
    });
    assert.equal(intakeRes.status, 200, intakeRes.rawText);
    assert.equal(intakeRes.data.status, 'VALID');
    assert.equal(intakeRes.data.remainingQuantity, 40);

    const ordersAfterIntake = await requestJson<Array<{ id: string; status: string }>>(
      '/api/orders',
      { cookie: schoolCookie },
    );
    assert.equal(
      ordersAfterIntake.data.find((o) => o.id === orderRes.data.id)?.status,
      'COMPLETED',
    );

    // Step F: FEFO stock issue for cooking (40kg -> issue 15kg -> 25kg remaining)
    const issueRes = await requestJson<{ remainingQuantity: number }>(
      '/api/inventory/issue',
      {
        method: 'POST',
        cookie: kitchenCookie,
        body: {
          batchId: batchRes.data.id,
          quantity: 15,
          notes: 'Xuất nấu bữa trưa bán trú',
        },
      },
    );
    assert.equal(issueRes.status, 200, issueRes.rawText);
    assert.equal(issueRes.data.remainingQuantity, 25);

    // Over-issuing beyond remaining 25kg must be rejected (400)
    const overIssue = await requestJson('/api/inventory/issue', {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        batchId: batchRes.data.id,
        quantity: 99,
      },
    });
    assert.equal(overIssue.status, 400);

    // Step G: Monotonic sequence_counters — deleting a temporary batch never reuses batchCode
    const tempBatch1 = await requestJson<{ id: string; batchCode: string }>(
      '/api/batches',
      {
        method: 'POST',
        cookie: supplierCookie,
        body: {
          foodName: 'Lô kiểm thử sequence 1',
          categoryId: 'cat-grain',
          supplierId: 'sup-01',
          schoolId: 'sch-01',
          originLocation: 'Hà Nội',
          quantity: 10,
          unit: 'kg',
          totalValueVnd: 250000,
          expiryDate: futureExpiry,
          certificateNumber: 'SEQ-TEST-001',
        },
      },
    );
    assert.equal(tempBatch1.status, 201);
    const delRes = await requestJson(`/api/batches/${tempBatch1.data.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delRes.status, 204);

    const tempBatch2 = await requestJson<{ id: string; batchCode: string }>(
      '/api/batches',
      {
        method: 'POST',
        cookie: supplierCookie,
        body: {
          foodName: 'Lô kiểm thử sequence 2',
          categoryId: 'cat-grain',
          supplierId: 'sup-01',
          schoolId: 'sch-01',
          originLocation: 'Hà Nội',
          quantity: 10,
          unit: 'kg',
          totalValueVnd: 250000,
          expiryDate: futureExpiry,
          certificateNumber: 'SEQ-TEST-002',
        },
      },
    );
    assert.equal(tempBatch2.status, 201);
    assert.notEqual(tempBatch2.data.batchCode, tempBatch1.data.batchCode);
  });

  it('5. Category temp/shelf-life rules, AI OCR mismatch & Kitchen blocked on ANOMALY batch', async () => {
    const supplierCookie = await loginAs('ncc_dongque');
    const inspectorCookie = await loginAs('giamsat');
    const kitchenCookie = await loginAs('bep_dongdo');

    // Create meat batch (cat-thit requires 0..4°C) with 14.5°C + mismatched OCR cert -> flagged!
    const badBatch = await requestJson<{
      id: string;
      status: string;
      aiStatus: string;
    }>('/api/batches', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        foodName: 'Thịt bò tươi kiểm thử vi phạm nhiệt',
        categoryId: 'cat-meat',
        supplierId: 'sup-01',
        schoolId: 'sch-01',
        originLocation: 'Ba Vì, Hà Nội',
        quantity: 25,
        unit: 'kg',
        totalValueVnd: 5200000,
        temperatureC: 14.5,
        expiryDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        certificateNumber: 'KD-BV-2026-9001',
        ocrText: 'GIAY KIEM DICH SO KD-SAI-LECH-0000',
      },
    });
    assert.equal(badBatch.status, 201);
    assert.ok(
      badBatch.data.aiStatus === 'WARNING' || badBatch.data.aiStatus === 'REJECTED',
      `Expected AI warning/rejected for 14.5°C meat + cert mismatch, got ${badBatch.data.aiStatus}`,
    );

    // Inspector rejects via AI decision -> ANOMALY / REJECTED
    const rejectDecision = await requestJson<{ status: string; aiStatus: string }>(
      `/api/batches/${badBatch.data.id}/ai-decision`,
      {
        method: 'PATCH',
        cookie: inspectorCookie,
        body: {
          decision: 'REQUEST_RECHECK',
          inspectorNote: 'Sai mã kiểm dịch và vượt ngưỡng nhiệt độ bảo quản thịt tươi.',
        },
      },
    );
    assert.equal(rejectDecision.status, 200);
    assert.equal(rejectDecision.data.status, 'ANOMALY');

    // Kitchen MUST be blocked (400) from accepting an ANOMALY batch
    const blockedIntake = await requestJson(
      `/api/batches/${badBatch.data.id}/kitchen-receive`,
      {
        method: 'POST',
        cookie: kitchenCookie,
        body: {
          warehouseId: 'wh-01',
          measuredTempC: 4.0,
          accepted: true,
          notes: 'Cố tình nhận lô bất thường',
        },
      },
    );
    assert.equal(blockedIntake.status, 400);
  });

  it('6. Multi-batch Menu Dish, AI Meal Review, 2-way Parent Feedback Reply & CSV Report Export', async () => {
    const kitchenCookie = await loginAs('bep_dongdo');
    const schoolCookie = await loginAs('bgh_dongdo');
    const parentCookie = await loginAs('ph_giabao');
    const regulatorCookie = await loginAs('quanly');

    // Find 2 VALID batches in sch-01
    const batchesList = await requestJson<{
      items: Array<{ id: string; status: string }>;
    }>('/api/batches?search=&status=VALID&schoolId=sch-01&page=1&pageSize=10', {
      cookie: kitchenCookie,
    });
    assert.equal(batchesList.status, 200);
    const validIds = batchesList.data.items.slice(0, 2).map((b) => b.id);
    assert.ok(validIds.length >= 2, 'Expected at least 2 valid batches in sch-01');

    // Add dish linked to multiple batches on 2026-12-25
    const addDishRes = await requestJson<{
      menu: {
        id: string;
        aiMealReview: { traceabilityCoveragePercent: number } | null;
        dishes: Array<{ id: string; name: string; ingredients: unknown[] }>;
      };
    }>('/api/menus/dishes', {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        schoolId: 'sch-01',
        menuDate: '2026-12-25',
        name: 'Thịt heo áp chảo xào bông cải xanh',
        mealPeriod: 'Bữa trưa',
        calories: 460,
        proteinG: 26,
        carbsG: 48,
        fatG: 14,
        description: 'Kết hợp 2 lô nguyên liệu truy xuất QR.',
        batchIds: validIds,
      },
    });
    assert.equal(addDishRes.status, 201, addDishRes.rawText);
    const createdDish = addDishRes.data.menu.dishes.find(
      (d) => d.name === 'Thịt heo áp chảo xào bông cải xanh',
    );
    assert.ok(createdDish);
    assert.equal(createdDish.ingredients.length, 2);
    assert.ok(addDishRes.data.menu.aiMealReview !== null);

    // Parent submits feedback -> School Admin replies -> Reply visible on Parent Portal
    const fb = await requestJson<{ id: string }>('/api/parent-portal/feedback', {
      method: 'POST',
      cookie: parentCookie,
      body: {
        menuId: addDishRes.data.menu.id,
        rating: 4,
        comment: 'Món xào ngon, đề nghị bếp giảm nhẹ lượng muối cho các bé lớp 1.',
      },
    });
    assert.equal(fb.status, 201);

    const reply = await requestJson<{ replyText: string; repliedBy: string }>(
      `/api/parent-portal/feedback/${fb.data.id}/reply`,
      {
        method: 'POST',
        cookie: schoolCookie,
        body: {
          replyText:
            'Cảm ơn phụ huynh! Ban giám hiệu và Bếp trưởng đã điều chỉnh định lượng muối giảm 15% từ bữa trưa mai.',
        },
      },
    );
    assert.equal(reply.status, 200, reply.rawText);
    assert.ok(reply.data.replyText.includes('giảm 15%'));

    // Regulator fetches Inter-Agency Report, UTF-8 BOM CSV Export, AI Anomalies & Audit Logs
    const report = await requestJson<{
      totalBatches: number;
      supplierBreakdown: Array<{ riskScore: number }>;
    }>('/api/reports/summary?fromDate=2026-12-01&toDate=2026-12-31&schoolId=ALL', {
      cookie: regulatorCookie,
    });
    assert.equal(report.status, 200);
    assert.ok(report.data.totalBatches > 0);
    assert.ok(report.data.supplierBreakdown.length > 0);

    const csvExport = await requestJson<string>(
      '/api/reports/export?fromDate=2026-12-01&toDate=2026-12-31&schoolId=ALL',
      { cookie: regulatorCookie },
    );
    assert.equal(csvExport.status, 200);
    assert.ok(
      csvExport.headers.get('content-type')?.includes('text/csv'),
      'Expected CSV content-type',
    );
    assert.ok(
      csvExport.rawText.startsWith('\uFEFF') || csvExport.rawText.includes('LO-2026-'),
      'Expected UTF-8 CSV batch rows',
    );

    const anomalies = await requestJson<{
      alerts: unknown[];
      supplierRiskScores: unknown[];
    }>('/api/ai/anomalies', { cookie: regulatorCookie });
    assert.equal(anomalies.status, 200);
    assert.ok(anomalies.data.alerts.length > 0);
    assert.ok(anomalies.data.supplierRiskScores.length > 0);

    const audits = await requestJson<Array<{ action: string }>>('/api/audit-logs', {
      cookie: regulatorCookie,
    });
    assert.equal(audits.status, 200);
    assert.ok(audits.data.length >= 5);
  });

  it('7. Sổ Kiểm thực 3 bước & Sổ Lưu mẫu 24h (QĐ 1246/QĐ-BYT) + RBAC', async () => {
    const kitchenCookie = await loginAs('bep_dongdo');
    const parentCookie = await loginAs('ph_giabao');

    // Parent blocked from recording kitchen inspection
    const blocked = await requestJson('/api/kitchen-compliance/inspections', {
      method: 'POST',
      cookie: parentCookie,
      body: {
        schoolId: 'sch-01',
        inspectionDate: '2026-12-26',
        stepNumber: 1,
        checkTime: '06:30',
        sensoryResult: 'PASS',
        hygieneStatus: 'PASS',
        notes: 'Phụ huynh không có quyền ghi sổ',
      },
    });
    assert.equal(blocked.status, 403);

    // Kitchen staff records 3 steps
    const stepRes = await requestJson<{ id: string; stepNumber: number }>(
      '/api/kitchen-compliance/inspections',
      {
        method: 'POST',
        cookie: kitchenCookie,
        body: {
          schoolId: 'sch-01',
          inspectionDate: '2026-12-26',
          stepNumber: 2,
          dishName: 'Canh bí đỏ hầm xương',
          checkTime: '09:40',
          sensoryResult: 'PASS',
          tempC: 91.5,
          hygieneStatus: 'PASS',
          notes: 'Nhiệt độ tâm món đạt > 75°C, khu chế biến sạch sẽ.',
        },
      },
    );
    assert.equal(stepRes.status, 201, stepRes.rawText);
    assert.equal(stepRes.data.stepNumber, 2);

    // Kitchen seals a 24h food sample and then marks DESTROYED
    const sampleRes = await requestJson<{
      id: string;
      status: string;
      destroyDueAt: string;
    }>('/api/kitchen-compliance/samples', {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        schoolId: 'sch-01',
        sampleDate: '2026-12-26',
        dishName: 'Thịt thăn rim mắm nhĩ',
        mealPeriod: 'Bữa trưa',
        weightGrams: 160,
        sealCode: 'LM-2612-01',
        cabinetTempC: 3.6,
      },
    });
    assert.equal(sampleRes.status, 201, sampleRes.rawText);
    assert.equal(sampleRes.data.status, 'SEALED');
    assert.ok(sampleRes.data.destroyDueAt);

    const destroyRes = await requestJson<{ status: string; destroyedBy: string }>(
      `/api/kitchen-compliance/samples/${sampleRes.data.id}/status`,
      {
        method: 'PATCH',
        cookie: kitchenCookie,
        body: { status: 'DESTROYED', notes: 'Đủ 24h an toàn.' },
      },
    );
    assert.equal(destroyRes.status, 200);
    assert.equal(destroyRes.data.status, 'DESTROYED');
    assert.ok(destroyRes.data.destroyedBy);
  });

  it('8. 1-Click Impact Trace, Emergency Recall, Stock Lock & Public QR Recall Banner', async () => {
    const inspectorCookie = await loginAs('giamsat');
    const kitchenCookie = await loginAs('bep_dongdo');

    // Trace impact of batch-001 (LO-2026-0891, used in menu-2026-12-24 dishes, remaining stock > 0)
    const impactRes = await requestJson<{
      batchCode: string;
      remainingQuantity: number;
      affectedMenus: Array<{ menuId: string; dishNames: string[] }>;
      affectedClasses: string[];
    }>('/api/recalls/impact/LO-2026-0891', { cookie: inspectorCookie });
    assert.equal(impactRes.status, 200, impactRes.rawText);
    assert.equal(impactRes.data.batchCode, 'LO-2026-0891');
    assert.ok(impactRes.data.affectedMenus.length >= 1);
    assert.ok(impactRes.data.affectedClasses.length >= 1);

    // Initiate emergency recall
    const recallRes = await requestJson<{
      id: string;
      recallCode: string;
      lockedQuantity: number;
      status: string;
    }>('/api/recalls', {
      method: 'POST',
      cookie: inspectorCookie,
      body: {
        batchIdOrCode: 'LO-2026-0891',
        severity: 'CRITICAL',
        reason: 'Kiểm nghiệm nhanh phát hiện dấu hiệu vi sinh vượt ngưỡng.',
        notifyParents: true,
      },
    });
    assert.equal(recallRes.status, 201, recallRes.rawText);
    assert.ok(recallRes.data.recallCode.startsWith('TH-'));
    assert.equal(recallRes.data.status, 'ACTIVE');

    // Kitchen MUST be blocked from issuing recalled batch
    const issueBlocked = await requestJson('/api/inventory/issue', {
      method: 'POST',
      cookie: kitchenCookie,
      body: { batchId: 'batch-001', quantity: 1 },
    });
    assert.equal(issueBlocked.status, 400);

    // Public QR endpoint MUST show isRecalled = true
    const publicTrace = await requestJson<{ isRecalled: boolean; recallReason: string }>(
      '/api/public/trace/LO-2026-0891',
    );
    assert.equal(publicTrace.status, 200);
    assert.equal(publicTrace.data.isRecalled, true);
    assert.ok(publicTrace.data.recallReason.includes('vi sinh'));

    // Resolve recall
    const resolveRes = await requestJson<{ status: string }>(
      `/api/recalls/${recallRes.data.id}/resolve`,
      {
        method: 'PATCH',
        cookie: inspectorCookie,
        body: { resolutionNote: 'Đã niêm phong tiêu hủy toàn bộ lô hàng thu hồi.' },
      },
    );
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.data.status, 'RESOLVED');
  });

  it('9. Partial Delivery Reconciliation, Server-Side Pagination & Live Dynamic Dashboard Trend', async () => {
    const schoolCookie = await loginAs('bgh_dongdo');
    const supplierCookie = await loginAs('ncc_dongque');
    const kitchenCookie = await loginAs('bep_dongdo');
    const regulatorCookie = await loginAs('quanly');

    // Create order & approve
    const ord = await requestJson<{ id: string }>('/api/orders', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        supplierId: 'sup-01',
        deliveryDate: '2026-12-29T06:00:00.000Z',
        notes: 'Kiểm thử giao hàng từng phần',
        items: [
          {
            categoryId: 'cat-veg',
            foodName: 'Su hào hữu cơ',
            quantity: 100,
            unit: 'kg',
            unitPriceVnd: 20000,
          },
        ],
      },
    });
    assert.equal(ord.status, 201);
    await requestJson(`/api/orders/${ord.data.id}/status`, {
      method: 'PATCH',
      cookie: schoolCookie,
      body: { status: 'APPROVED' },
    });

    // Supplier sends 60kg batch linked to order
    const futureExp = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const batch = await requestJson<{ id: string }>('/api/batches', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        foodName: 'Su hào hữu cơ',
        categoryId: 'cat-veg',
        supplierId: 'sup-01',
        schoolId: 'sch-01',
        orderId: ord.data.id,
        originLocation: 'Đông Anh, Hà Nội',
        quantity: 60,
        unit: 'kg',
        totalValueVnd: 1200000,
        temperatureC: 6.0,
        expiryDate: futureExp,
        certificateNumber: 'VG-PARTIAL-01',
      },
    });
    assert.equal(batch.status, 201);

    // Kitchen accepts 55kg, rejects 5kg, marks isPartialDelivery = true
    const partialIntake = await requestJson<{
      remainingQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
    }>(`/api/batches/${batch.data.id}/kitchen-receive`, {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        warehouseId: 'wh-01',
        measuredTempC: 6.2,
        accepted: true,
        acceptedQuantity: 55,
        rejectedQuantity: 5,
        rejectionReason: '5kg bị dập khi vận chuyển',
        isPartialDelivery: true,
        notes: 'Nhận đợt 1, chờ giao đợt 2.',
      },
    });
    assert.equal(partialIntake.status, 200, partialIntake.rawText);
    assert.equal(partialIntake.data.remainingQuantity, 55);
    assert.equal(partialIntake.data.acceptedQuantity, 55);
    assert.equal(partialIntake.data.rejectedQuantity, 5);

    // Paginated orders endpoint verifies order stayed DELIVERING & fulfillmentPercent === 55%
    const pagedOrders = await requestJson<{
      items: Array<{ id: string; status: string; fulfillmentPercent: number; acceptedValueVnd: number }>;
      total: number;
      page: number;
    }>('/api/orders?paginated=true&page=1&pageSize=10', { cookie: schoolCookie });
    assert.equal(pagedOrders.status, 200);
    assert.ok(pagedOrders.data.total >= 1);
    const foundOrd = pagedOrders.data.items.find((o) => o.id === ord.data.id);
    assert.equal(foundOrd?.status, 'DELIVERING');
    assert.equal(foundOrd?.fulfillmentPercent, 55);
    assert.equal(foundOrd?.acceptedValueVnd, 55 * 20000);

    // Paginated inventory movements & audit logs
    const pagedMovements = await requestJson<{ items: unknown[]; total: number }>(
      '/api/inventory/movements?page=1&pageSize=5',
      { cookie: kitchenCookie },
    );
    assert.equal(pagedMovements.status, 200);
    assert.ok(pagedMovements.data.total >= 1);

    const pagedAudits = await requestJson<{ items: unknown[]; total: number }>(
      '/api/audit-logs?paginated=true&page=1&pageSize=5',
      { cookie: regulatorCookie },
    );
    assert.equal(pagedAudits.status, 200);
    assert.ok(pagedAudits.data.total >= 5);

    // Dynamic 7-day dashboard trend
    const dash = await requestJson<{ weeklyTrend: Array<{ dayLabel: string }> }>(
      '/api/dashboard?schoolId=ALL',
      { cookie: regulatorCookie },
    );
    assert.equal(dash.status, 200);
    assert.equal(dash.data.weeklyTrend.length, 7);
    assert.ok(dash.data.weeklyTrend[0]?.dayLabel.includes('/'));
  });

  it('10. Students & Food Allergy Matching + Protected Private vs Public File Uploads', async () => {
    const parentCookie = await loginAs('ph_giabao'); // parent of stu-01 & stu-02
    const schoolCookie = await loginAs('bgh_dongdo');
    const supplierCookie = await loginAs('ncc_dongque');

    // Parent fetches portal -> sees linked children & allergy alert for milk (Sữa chua matches Sữa bò!)
    const portal = await requestJson<{
      children: Array<{ id: string; allergens: string[] }>;
      allergyAlerts: Array<{ studentName: string; matchedAllergens: string[] }>;
    }>('/api/parent-portal?menuDate=2026-12-24', { cookie: parentCookie });
    assert.equal(portal.status, 200, portal.rawText);
    assert.ok(portal.data.children.length >= 2);
    assert.ok(
      portal.data.allergyAlerts.some((a) => a.matchedAllergens.includes('Sữa bò')),
      'Expected milk allergy alert on menu containing Sữa chua',
    );

    // Parent can update own child's allergens, but blocked (403) from updating another student (stu-03)
    const ownUpdate = await requestJson<{ allergens: string[] }>(
      '/api/students/stu-01/allergens',
      {
        method: 'PATCH',
        cookie: parentCookie,
        body: { allergens: ['Hải sản', 'Đậu phộng', 'Gluten'], dietaryNotes: 'Bổ sung dị ứng gluten' },
      },
    );
    assert.equal(ownUpdate.status, 200);
    assert.ok(ownUpdate.data.allergens.includes('Gluten'));

    const otherUpdate = await requestJson('/api/students/stu-03/allergens', {
      method: 'PATCH',
      cookie: parentCookie,
      body: { allergens: ['Hải sản'] },
    });
    assert.equal(otherUpdate.status, 403);

    // Protected PRIVATE document upload vs PUBLIC meal photo upload
    const realPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const privUpload = await requestJson<{ url: string; visibility: string }>('/api/uploads', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        fileName: 'hoa-don-nhap-hang.png',
        mimeType: 'image/png',
        base64Data: `data:image/png;base64,${realPngBase64}`,
        visibility: 'PRIVATE',
        category: 'DOCUMENT',
      },
    });
    assert.equal(privUpload.status, 201);
    assert.ok(privUpload.data.url.startsWith('/uploads/private/'));

    // Unauthenticated request to private doc -> 401
    const unauthGet = await fetch(`${baseUrl}${privUpload.data.url}`);
    assert.equal(unauthGet.status, 401);

    // PARENT request to private supplier invoice -> 403
    const parentGet = await fetch(`${baseUrl}${privUpload.data.url}`, {
      headers: { Cookie: parentCookie },
    });
    assert.equal(parentGet.status, 403);

    // Authorized supplier/school staff -> 200
    const supplierGet = await fetch(`${baseUrl}${privUpload.data.url}`, {
      headers: { Cookie: supplierCookie },
    });
    assert.equal(supplierGet.status, 200);

    // PUBLIC meal photo -> accessible without auth (200)
    const pubUpload = await requestJson<{ url: string }>('/api/uploads', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        fileName: 'khay-an-trua.png',
        mimeType: 'image/png',
        base64Data: `data:image/png;base64,${realPngBase64}`,
        visibility: 'PUBLIC',
        category: 'MEAL_PHOTO',
      },
    });
    assert.equal(pubUpload.status, 201);
    assert.ok(pubUpload.data.url.startsWith('/uploads/public/'));
    const pubGet = await fetch(`${baseUrl}${pubUpload.data.url}`);
    assert.equal(pubGet.status, 200);
  });

  it('11. Alert Center, Global Quick Search, Profile Update, Login History & Forgot Password Queue', async () => {
    const adminCookie = await loginAs('admin');
    const schoolCookie = await loginAs('bgh_dongdo');

    // Alert center fetch + mark read + read-all
    const alertsRes = await requestJson<{
      alerts: Array<{ key: string; isRead: boolean }>;
      unreadCount: number;
    }>('/api/alerts/center', { cookie: schoolCookie });
    assert.equal(alertsRes.status, 200, alertsRes.rawText);
    assert.ok(Array.isArray(alertsRes.data.alerts));
    if (alertsRes.data.alerts.length > 0) {
      const readOne = await requestJson('/api/alerts/read', {
        method: 'POST',
        cookie: schoolCookie,
        body: { alertKey: alertsRes.data.alerts[0].key },
      });
      assert.equal(readOne.status, 204);
    }
    const readAll = await requestJson('/api/alerts/read-all', {
      method: 'POST',
      cookie: schoolCookie,
      body: {},
    });
    assert.equal(readAll.status, 204);
    const afterReadAll = await requestJson<{ unreadCount: number }>('/api/alerts/center', {
      cookie: schoolCookie,
    });
    assert.equal(afterReadAll.data.unreadCount, 0);

    // Quick Search (Ctrl+K)
    const searchRes = await requestJson<{
      batches: Array<{ batchCode: string }>;
      orders: unknown[];
      suppliers: unknown[];
      students: unknown[];
    }>('/api/search/quick?q=LO-2026', { cookie: schoolCookie });
    assert.equal(searchRes.status, 200, searchRes.rawText);
    assert.ok(searchRes.data.batches.length >= 1);

    // Own profile update & login history
    const meBefore = await requestJson<{ user: { fullName: string; email: string } }>(
      '/api/profile',
      { cookie: schoolCookie },
    );
    assert.equal(meBefore.status, 200);
    const profPatch = await requestJson<{ user: { phone: string } }>('/api/profile', {
      method: 'PATCH',
      cookie: schoolCookie,
      body: {
        fullName: meBefore.data.user.fullName,
        email: meBefore.data.user.email,
        phone: '0912345678',
      },
    });
    assert.equal(profPatch.status, 200, profPatch.rawText);
    assert.equal(profPatch.data.user.phone, '0912345678');

    const histRes = await requestJson<Array<{ action: string }>>(
      '/api/profile/login-history',
      { cookie: schoolCookie },
    );
    assert.equal(histRes.status, 200);
    assert.ok(histRes.data.length >= 1);

    // Public Forgot Password returns identical generic 200 message (no enumeration)
    const fpExisting = await requestJson<{ message: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: { identifier: 'bgh_dongdo', reason: 'Quên mật khẩu kiểm thử' },
      },
    );
    const fpUnknown = await requestJson<{ message: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: { identifier: 'khong_ton_tai_999@fo.vn', reason: 'Thử nghiệm' },
      },
    );
    assert.equal(fpExisting.status, 200);
    assert.equal(fpUnknown.status, 200);
    assert.equal(fpExisting.data.message, fpUnknown.data.message);

    // Admin sees and resolves password reset request
    const queue = await requestJson<
      Array<{ id: string; identifierSubmitted: string; status: string }>
    >('/api/admin/password-requests', { cookie: adminCookie });
    assert.equal(queue.status, 200, queue.rawText);
    const targetReq = queue.data.find((r) => r.identifierSubmitted === 'bgh_dongdo');
    assert.ok(targetReq, 'Expected password reset request in admin queue');

    const resolved = await requestJson<{ status: string }>(
      `/api/admin/password-requests/${targetReq.id}`,
      {
        method: 'PATCH',
        cookie: adminCookie,
        body: { status: 'COMPLETED' },
      },
    );
    assert.equal(resolved.status, 200);
    assert.equal(resolved.data.status, 'COMPLETED');

    // Verify alert center routing never returns a section outside the user's allowedSections
    const adminMe = await requestJson<{ user: { allowedSections: string[] } }>(
      '/api/auth/me',
      { cookie: adminCookie },
    );
    const adminAlerts = await requestJson<{
      alerts: Array<{ category: string; targetSection: string }>;
    }>('/api/alerts/center', { cookie: adminCookie });
    assert.equal(adminAlerts.status, 200);
    for (const al of adminAlerts.data.alerts) {
      assert.ok(
        adminMe.data.user.allowedSections.includes(al.targetSection),
        `Admin alert ${al.category} routed to forbidden section: ${al.targetSection}`,
      );
    }

    // Verify SYSTEM_ADMIN can upload private compliance PDF/image (no 403 bug)
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const adminUpload = await requestJson<{ url: string }>('/api/uploads', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fileName: 'ho-so-phap-ly-admin.png',
        mimeType: 'image/png',
        base64Data: tinyPng,
        visibility: 'PRIVATE',
        category: 'DOCUMENT',
      },
    });
    assert.equal(adminUpload.status, 201, adminUpload.rawText);

    // Verify cross-school / wrong warehouse sensor creation is blocked (400)
    const mismatchSensor = await requestJson('/api/iot/sensors', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Cảm biến gắn sai trường',
        schoolId: 'sch-01',
        warehouseId: 'wh-04', // belongs to sch-02
      },
    });
    assert.equal(mismatchSensor.status, 400);

    // Verify check-before-mutate IDOR protection on dish edit/delete & feedback reply
    const createSch2User = await requestJson<{ id: string }>('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'bgh_cva_idor',
        password: 'Test@Password1',
        fullName: 'BGH Chu Văn An Test',
        email: 'bgh_cva_idor@fo.vn',
        role: 'SCHOOL_ADMIN',
        organization: 'THCS Chu Văn An',
        schoolId: 'sch-02',
      },
    });
    assert.equal(createSch2User.status, 201, createSch2User.rawText);
    const sch2Cookie = await loginAs('bgh_cva_idor', 'Test@Password1');

    const createSch2Dish = await requestJson<{
      menu: { dishes: Array<{ id: string; name: string }> };
    }>('/api/menus/dishes', {
      method: 'POST',
      cookie: sch2Cookie,
      body: {
        schoolId: 'sch-02',
        menuDate: '2026-12-27',
        name: 'Món kiểm thử IDOR sch-02',
        mealPeriod: 'Bữa trưa',
        calories: 380,
        batchIds: ['batch-001'],
      },
    });
    assert.equal(createSch2Dish.status, 201, createSch2Dish.rawText);
    const sch2Dish = createSch2Dish.data.menu.dishes.find(
      (d) => d.name === 'Món kiểm thử IDOR sch-02',
    );
    assert.ok(sch2Dish);
    const crossDelete = await requestJson(`/api/menus/dishes/${sch2Dish.id}`, {
      method: 'DELETE',
      cookie: schoolCookie, // sch-01 trying to delete sch-02 dish
    });
    assert.equal(crossDelete.status, 403);
    // Ensure dish was NOT deleted
    const sch2PortalAfter = await requestJson<{
      menu: { dishes: Array<{ id: string }> } | null;
    }>('/api/parent-portal?schoolId=sch-02&menuDate=2026-12-27', {
      cookie: sch2Cookie,
    });
    assert.ok(
      sch2PortalAfter.data.menu?.dishes.some((d) => d.id === sch2Dish.id),
      'Cross-school dish must NOT be deleted when 403 is returned',
    );
  });

  it('12. Recipes Library, Weekly Menu Planner, Procurement, Attendance, Price Contracts & Reconciliation', async () => {
    const schoolCookie = await loginAs('bgh_dongdo');
    const kitchenCookie = await loginAs('bep_dongdo');

    // Create recipe
    const recipe = await requestJson<{ id: string; code: string; name: string }>(
      '/api/recipes',
      {
        method: 'POST',
        cookie: kitchenCookie,
        body: {
          code: 'MA-TEST-99',
          name: 'Cá hồi sốt cam chuẩn bán trú',
          mealPeriod: 'Bữa trưa',
          calories: 440,
          proteinG: 28,
          carbsG: 36,
          fatG: 16,
          allergenTags: ['Hải sản'],
          ingredientsPer100: [
            { itemName: 'Phi lê cá hồi', quantityPer100: 8, unit: 'kg', categoryId: 'cat-meat' },
            { itemName: 'Cam tươi', quantityPer100: 4, unit: 'kg', categoryId: 'cat-veg' },
          ],
          description: 'Món kiểm thử định mức tuần.',
        },
      },
    );
    assert.equal(recipe.status, 201, recipe.rawText);

    // Add recipe to Monday 2026-12-28
    const addWeek = await requestJson<{ menuId: string; dishId: string }>(
      '/api/menus/week/add-recipe',
      {
        method: 'POST',
        cookie: kitchenCookie,
        body: {
          schoolId: 'sch-01',
          menuDate: '2026-12-28',
          recipeId: recipe.data.id,
          totalServings: 1000,
        },
      },
    );
    assert.equal(addWeek.status, 201, addWeek.rawText);

    // Fetch weekly grid
    const weekGrid = await requestJson<Array<{ date: string; dishes: unknown[] }>>(
      '/api/menus/week?schoolId=sch-01&weekStartDate=2026-12-28',
      { cookie: schoolCookie },
    );
    assert.equal(weekGrid.status, 200);
    assert.equal(weekGrid.data.length, 5);

    // Procurement suggestion should include Phi lê cá hồi (8 * 10 = 80 kg)
    const proc = await requestJson<{
      items: Array<{ itemName: string; totalQuantity: number }>;
    }>('/api/menus/week/procurement?schoolId=sch-01&weekStartDate=2026-12-28', {
      cookie: schoolCookie,
    });
    assert.equal(proc.status, 200, proc.rawText);
    const salmon = proc.data.items.find((i) => i.itemName === 'Phi lê cá hồi');
    assert.ok(salmon && salmon.totalQuantity >= 80);

    // Clone week to 2027-01-04 & publish
    const cloneRes = await requestJson<{ clonedMenus: number; clonedDishes: number }>(
      '/api/menus/week/clone',
      {
        method: 'POST',
        cookie: schoolCookie,
        body: {
          schoolId: 'sch-01',
          sourceWeekStart: '2026-12-28',
          targetWeekStart: '2027-01-04',
        },
      },
    );
    assert.equal(cloneRes.status, 200, cloneRes.rawText);
    assert.ok(cloneRes.data.clonedMenus >= 1);

    const publishRes = await requestJson<{ publishedMenus: number }>(
      '/api/menus/week/publish',
      {
        method: 'POST',
        cookie: schoolCookie,
        body: { schoolId: 'sch-01', weekStartDate: '2026-12-28' },
      },
    );
    assert.equal(publishRes.status, 200);
    assert.ok(publishRes.data.publishedMenus >= 1);

    // Attendance upsert
    const att = await requestJson<{ confirmedServings: number }>('/api/attendance', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        attendanceDate: '2026-12-28',
        gradeGroup: 'Khối 1 – 5 (Bán trú)',
        enrolledCount: 1200,
        absentCount: 35,
        unitMealBudgetVnd: 35000,
        notes: 'Chốt sĩ số 8h00',
      },
    });
    assert.equal(att.status, 201, att.rawText);
    assert.equal(att.data.confirmedServings, 1165);

    // Supplier Price Contract CRUD
    const pc = await requestJson<{ id: string }>('/api/price-contracts', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        supplierId: 'sup-01',
        schoolId: 'sch-01',
        categoryId: 'cat-meat',
        itemName: 'Cá hồi phi lê',
        unit: 'kg',
        contractPriceVnd: 360000,
        effectiveFrom: '2026-12-01',
        effectiveTo: '2027-06-30',
      },
    });
    assert.equal(pc.status, 201, pc.rawText);
    const delPc = await requestJson(`/api/price-contracts/${pc.data.id}`, {
      method: 'DELETE',
      cookie: schoolCookie,
    });
    assert.equal(delPc.status, 204);

    // Monthly reconciliation
    const recon = await requestJson<{
      month: string;
      totalConfirmedServings: number;
      supplierRows: unknown[];
    }>('/api/finance/reconciliation?month=2026-12&schoolId=sch-01', {
      cookie: schoolCookie,
    });
    assert.equal(recon.status, 200, recon.rawText);
    assert.ok(recon.data.totalConfirmedServings >= 1165);
    assert.ok(Array.isArray(recon.data.supplierRows));
  });

  it('13. Compliance Documents Expiry Tracking & Inspection Audits Scoring/Corrective Workflow', async () => {
    const regulatorCookie = await loginAs('quanly');
    const schoolCookie = await loginAs('bgh_dongdo');

    const soonDate = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const pastDate = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
    const validDate = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);

    const docValid = await requestJson<{ id: string; expiryStatus: string }>(
      '/api/compliance-docs',
      {
        method: 'POST',
        cookie: schoolCookie,
        body: {
          schoolId: 'sch-01',
          docType: 'STAFF_HEALTH',
          title: 'Khám sức khỏe test VALID',
          holderName: 'Cô Nguyễn Lan',
          docNumber: 'KSK-T-01',
          issuedDate: '2026-09-01',
          expiryDate: validDate,
        },
      },
    );
    const docSoon = await requestJson<{ id: string; expiryStatus: string }>(
      '/api/compliance-docs',
      {
        method: 'POST',
        cookie: schoolCookie,
        body: {
          schoolId: 'sch-01',
          docType: 'STAFF_TRAINING',
          title: 'Tập huấn ATTP sắp hết hạn',
          docNumber: 'TH-T-02',
          issuedDate: '2026-01-01',
          expiryDate: soonDate,
        },
      },
    );
    const docExpired = await requestJson<{ id: string; expiryStatus: string }>(
      '/api/compliance-docs',
      {
        method: 'POST',
        cookie: schoolCookie,
        body: {
          schoolId: 'sch-01',
          docType: 'CONTRACT',
          title: 'Hợp đồng cũ hết hạn',
          docNumber: 'HD-T-03',
          issuedDate: '2025-01-01',
          expiryDate: pastDate,
        },
      },
    );
    assert.equal(docValid.data.expiryStatus, 'VALID');
    assert.equal(docSoon.data.expiryStatus, 'EXPIRING_SOON');
    assert.equal(docExpired.data.expiryStatus, 'EXPIRED');

    // Create Inspection Audit (score 75/100 -> CONDITIONAL, OPEN)
    const audit = await requestJson<{
      id: string;
      auditCode: string;
      totalScore: number;
      conclusion: string;
      correctiveStatus: string;
    }>('/api/inspection-audits', {
      method: 'POST',
      cookie: regulatorCookie,
      body: {
        schoolId: 'sch-01',
        auditType: 'SURPRISE',
        auditDate: '2026-12-28',
        checklist: [
          { criterion: 'Vệ sinh khu sơ chế', score: 20, maxScore: 25 },
          { criterion: 'Nhiệt độ kho & tủ mẫu', score: 18, maxScore: 25 },
          { criterion: 'Hồ sơ kiểm thực 3 bước', score: 19, maxScore: 25 },
          { criterion: 'Bảo hộ nhân viên bếp', score: 18, maxScore: 25 },
        ],
        correctiveDeadline: '2027-01-10',
        correctiveNote: 'Cần bổ sung nhiệt kế điện tử dự phòng.',
      },
    });
    assert.equal(audit.status, 201, audit.rawText);
    assert.ok(/^TT-\d{4}-\d{4}$/.test(audit.data.auditCode));
    assert.equal(audit.data.totalScore, 75);
    assert.equal(audit.data.conclusion, 'CONDITIONAL');
    assert.equal(audit.data.correctiveStatus, 'OPEN');

    // Resolve corrective action
    const resolved = await requestJson<{ correctiveStatus: string }>(
      `/api/inspection-audits/${audit.data.id}/corrective`,
      {
        method: 'PATCH',
        cookie: schoolCookie,
        body: {
          correctiveStatus: 'RESOLVED',
          correctiveNote: 'Đã trang bị thêm 02 nhiệt kế điện tử hiệu chuẩn.',
        },
      },
    );
    assert.equal(resolved.status, 200);
    assert.equal(resolved.data.correctiveStatus, 'RESOLVED');
  });

  it('14. Bulk Student CSV Import, Multi-Sheet .xlsx Export & Batch Sorting/Date/Expiry Filters', async () => {
    const schoolCookie = await loginAs('bgh_dongdo');
    const regulatorCookie = await loginAs('quanly');

    // Bulk import students
    const imp = await requestJson<{
      importedCount: number;
      skippedCount: number;
      errors: string[];
    }>('/api/import/students', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        rows: [
          {
            studentCode: 'HS-IMP-901',
            fullName: 'Trần Minh Thư',
            className: '4A1',
            allergens: ['Hải sản'],
          },
          {
            studentCode: 'HS-IMP-902',
            fullName: 'Lê Hoàng Nam',
            className: '4A2',
            allergens: [],
          },
        ],
      },
    });
    assert.equal(imp.status, 200, imp.rawText);
    assert.equal(imp.data.importedCount, 2);

    // Multi-sheet .xlsx export (verify HTTP 200, MIME type, PKZIP magic bytes 0x50 0x4B 0x03 0x04)
    const xlsxRes = await fetch(
      `${baseUrl}/api/reports/export-xlsx?fromDate=2026-12-01&toDate=2026-12-31&schoolId=ALL`,
      { headers: { Cookie: regulatorCookie } },
    );
    assert.equal(xlsxRes.status, 200);
    assert.ok(
      xlsxRes.headers
        .get('content-type')
        ?.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    );
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    assert.ok(buf.length > 500, 'Expected non-empty xlsx payload');
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);
    assert.equal(buf[2], 0x03);
    assert.equal(buf[3], 0x04);

    // Batch sorting & date/expiry filters
    const sorted = await requestJson<{
      items: Array<{ totalValueVnd: number }>;
    }>(
      '/api/batches?sortBy=total_value_vnd&sortDir=desc&expiryFilter=ALL&page=1&pageSize=10',
      { cookie: regulatorCookie },
    );
    assert.equal(sorted.status, 200);
    assert.ok(sorted.data.items.length >= 2);
    assert.ok(sorted.data.items[0].totalValueVnd >= sorted.data.items[1].totalValueVnd);

    const expiryFiltered = await requestJson<{ items: unknown[]; total: number }>(
      '/api/batches?fromDate=2026-01-01&toDate=2027-12-31&expiryFilter=EXPIRING_48H&page=1&pageSize=10',
      { cookie: regulatorCookie },
    );
    assert.equal(expiryFiltered.status, 200);
    assert.ok(Array.isArray(expiryFiltered.data.items));
  });

  it('15. IoT Sensor API-Key Telemetry, Notification Channels & External AI Document Extract Fallback', async () => {
    const adminCookie = await loginAs('admin');
    const schoolCookie = await loginAs('bgh_dongdo');
    const supplierCookie = await loginAs('ncc_dongque');

    // Create IoT sensor & get one-time plain API key
    const createdSensor = await requestJson<{
      sensor: { id: string; status: string };
      plainApiKey: string;
    }>('/api/iot/sensors', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Cảm biến test kho lạnh',
        schoolId: 'sch-01',
        warehouseId: 'wh-01',
      },
    });
    assert.equal(createdSensor.status, 201, createdSensor.rawText);
    assert.ok(createdSensor.data.plainApiKey.length >= 20);

    // Valid key telemetry ingest -> 200
    const goodIngest = await requestJson<{ warehouseId: string; status: string }>(
      '/api/iot/telemetry',
      {
        method: 'POST',
        headers: { 'x-sensor-key': createdSensor.data.plainApiKey },
        body: { temperatureC: 3.1, humidityPercent: 60 },
      },
    );
    assert.equal(goodIngest.status, 200, goodIngest.rawText);
    assert.equal(goodIngest.data.warehouseId, 'wh-01');

    // Invalid key -> 401
    const badIngest = await requestJson('/api/iot/telemetry', {
      method: 'POST',
      headers: { 'x-sensor-key': 'invalid-sensor-key-xyz' },
      body: { temperatureC: 3.5, humidityPercent: 60 },
    });
    assert.equal(badIngest.status, 401);

    // Revoke sensor key -> subsequent telemetry returns 401
    const revoke = await requestJson<{ status: string }>(
      `/api/iot/sensors/${createdSensor.data.sensor.id}/revoke`,
      { method: 'PATCH', cookie: adminCookie },
    );
    assert.equal(revoke.status, 200);
    assert.equal(revoke.data.status, 'REVOKED');

    const revokedIngest = await requestJson('/api/iot/telemetry', {
      method: 'POST',
      headers: { 'x-sensor-key': createdSensor.data.plainApiKey },
      body: { temperatureC: 3.1, humidityPercent: 60 },
    });
    assert.equal(revokedIngest.status, 401);

    // Upsert Webhook notification channel & trigger simulated delivery via parent notification
    const ch = await requestJson<{ id: string; enabled: boolean }>('/api/channels', {
      method: 'PUT',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        channelType: 'WEBHOOK',
        endpointOrAddress: 'https://hooks.example.test/fo-alerts',
        enabled: true,
      },
    });
    assert.equal(ch.status, 200, ch.rawText);
    assert.equal(ch.data.enabled, true);

    const notif = await requestJson<{ id: string }>('/api/notifications', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        title: 'Thông báo kiểm thử đa kênh',
        message: 'Kiểm thử ghi log chuyển tiếp Zalo OA / Email / Webhook.',
        severity: 'INFO',
      },
    });
    assert.equal(notif.status, 201);

    const deliveries = await requestJson<Array<{ channelType: string; title: string }>>(
      '/api/channels/deliveries?schoolId=sch-01',
      { cookie: schoolCookie },
    );
    assert.equal(deliveries.status, 200);
    assert.ok(deliveries.data.some((d) => d.title === 'Thông báo kiểm thử đa kênh'));

    // External AI Document Extraction adapter (deterministic local fallback without API key)
    const aiExt = await requestJson<{
      provider: string;
      extracted: {
        certificateNumber?: string;
        quantity?: number;
        unit?: string;
        expiryDate?: string;
      };
      confidence: number;
    }>('/api/ai/extract-document', {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        fileName: 'chung-tu-vietgap.txt',
        mimeType: 'text/plain',
        rawText:
          'GIẤY KIỂM DỊCH SỐ: KD-TY-2026-55881\nTên hàng: Thịt gà ta sạch\nSố lượng: 45 kg\nHSD: 2027-01-15',
      },
    });
    assert.equal(aiExt.status, 200, aiExt.rawText);
    assert.equal(aiExt.data.extracted.certificateNumber, 'KD-TY-2026-55881');
    assert.equal(aiExt.data.extracted.quantity, 45);
    assert.equal(aiExt.data.extracted.unit, 'kg');
    assert.equal(aiExt.data.extracted.expiryDate, '2027-01-15');
  });

  it('16. Live Command Center Map, Route Replay & Real-Time SSE Push', async () => {
    const regulatorCookie = await loginAs('quanly');

    const mapRes = await requestJson<{
      schools: Array<{ id: string; lat: number; lng: number }>;
      suppliers: Array<{ id: string }>;
      activeRoutes: Array<{ batchId: string; points: unknown[] }>;
    }>('/api/command-center/map', { cookie: regulatorCookie });
    assert.equal(mapRes.status, 200, mapRes.rawText);
    assert.ok(mapRes.data.schools.length >= 4);
    assert.ok(mapRes.data.suppliers.length >= 5);
    assert.ok(mapRes.data.activeRoutes.length >= 3);

    const replayRes = await requestJson<{
      batchCode: string;
      points: Array<{ temperatureC: number }>;
    }>('/api/command-center/routes/batch-002/replay', { cookie: regulatorCookie });
    assert.equal(replayRes.status, 200, replayRes.rawText);
    assert.ok(replayRes.data.points.length >= 4);
    assert.ok(replayRes.data.points.some((p) => p.temperatureC > 10));

    // Open real SSE stream and verify live TEMP_ALERT delivery
    const controller = new AbortController();
    const ssePromise = fetch(`${baseUrl}/api/events/stream`, {
      headers: { Cookie: regulatorCookie },
      signal: controller.signal,
    }).then(async (res) => {
      assert.equal(res.status, 200);
      assert.ok(res.headers.get('content-type')?.includes('text/event-stream'));
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const timeout = Date.now() + 4000;
      while (Date.now() < timeout) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        if (buffer.includes('event: fo-event') && buffer.includes('TEMP_ALERT')) {
          break;
        }
      }
      controller.abort();
      return buffer;
    });

    // Give stream a brief moment to register
    await new Promise((r) => setTimeout(r, 120));

    const pingRes = await requestJson<{ status: string }>(
      '/api/command-center/telemetry',
      {
        method: 'POST',
        cookie: regulatorCookie,
        body: {
          batchId: 'batch-001',
          lat: 21.055,
          lng: 105.798,
          speedKmh: 15,
          temperatureC: 13.8,
          locationLabel: 'Kiểm thử SSE cảnh báo nhiệt độ cao',
        },
      },
    );
    assert.equal(pingRes.status, 201, pingRes.rawText);
    assert.equal(pingRes.data.status, 'WARNING');

    const streamOutput = await ssePromise.catch((err: unknown) => {
      if (err instanceof Error && err.name === 'AbortError') return 'ABORTED';
      throw err;
    });
    assert.ok(
      streamOutput.includes('TEMP_ALERT') && streamOutput.includes('LO-2026-0891'),
      `Expected live TEMP_ALERT over SSE, got: ${streamOutput}`,
    );
  });

  it('17. Tamper-Evident SHA-256 Hash Chain + ECDSA & Direct-SQLite Tamper Detection', async () => {
    const regulatorCookie = await loginAs('quanly');
    const kitchenCookie = await loginAs('bep_dongdo');

    // Public QR trace includes cryptographic ledgerProof
    const pub = await requestJson<{
      ledgerProof?: { intact: boolean; blockCount: number; algorithm: string };
    }>('/api/public/trace/LO-2026-0891');
    assert.equal(pub.status, 200);
    assert.ok(pub.data.ledgerProof, 'Expected ledgerProof in public trace');
    assert.equal(pub.data.ledgerProof.intact, true);
    assert.ok(pub.data.ledgerProof.blockCount >= 2);

    // Baseline chain verify must be 100% intact
    const cleanVerify = await requestJson<{
      intact: boolean;
      totalBlocks: number;
      tamperedBlocks: number;
      issues: Array<{ seqNo: number; recordType: string; recordId: string; tamperType: string; message: string }>;
    }>('/api/ledger/verify', { cookie: regulatorCookie });
    assert.equal(cleanVerify.status, 200);
    assert.equal(
      cleanVerify.data.intact,
      true,
      `Expected clean ledger before tamper test, got issues: ${JSON.stringify(cleanVerify.data.issues)}`,
    );
    assert.equal(cleanVerify.data.tamperedBlocks, 0);

    // Create a new kitchen inspection (automatically sealed into integrity_ledger)
    const insp = await requestJson<{ id: string }>('/api/kitchen-compliance/inspections', {
      method: 'POST',
      cookie: kitchenCookie,
      body: {
        schoolId: 'sch-01',
        inspectionDate: '2026-12-27',
        stepNumber: 1,
        dishName: 'Thịt heo kiểm chứng sổ cái',
        checkTime: '06:20',
        sensoryResult: 'PASS',
        tempC: 3.0,
        hygieneStatus: 'PASS',
        notes: 'Bản ghi gốc trước khi giả mạo trực tiếp SQLite.',
      },
    });
    assert.equal(insp.status, 201, insp.rawText);

    // Tamper directly in SQLite behind the API's back!
    const { openDatabase } = await import('../src/db/connection.js');
    const db = openDatabase();
    db.prepare(`UPDATE kitchen_inspections SET notes = ? WHERE id = ?`).run(
      'ĐÃ BỊ SỬA TRÁI PHÉP TRONG SQLITE!',
      insp.data.id,
    );

    const tamperedVerify = await requestJson<{
      intact: boolean;
      tamperedBlocks: number;
      issues: Array<{ recordId: string; tamperType: string }>;
    }>('/api/ledger/verify', { cookie: regulatorCookie });
    assert.equal(tamperedVerify.status, 200);
    assert.equal(tamperedVerify.data.intact, false);
    assert.ok(tamperedVerify.data.tamperedBlocks >= 1);
    assert.ok(
      tamperedVerify.data.issues.some(
        (i) => i.recordId === insp.data.id && i.tamperType === 'SOURCE_MODIFIED',
      ),
      'Expected verifier to pinpoint exact tampered inspection row',
    );

    // Restore original row so chain returns to clean intact state for subsequent tests
    db.prepare(`UPDATE kitchen_inspections SET notes = ? WHERE id = ?`).run(
      'Bản ghi gốc trước khi giả mạo trực tiếp SQLite.',
      insp.data.id,
    );
    const restoredVerify = await requestJson<{ intact: boolean }>('/api/ledger/verify', {
      cookie: regulatorCookie,
    });
    assert.equal(restoredVerify.data.intact, true);
  });

  it('18. Incident War-Room Multi-School Trace Graph (±72h) & 1-Click Lockdown', async () => {
    const regulatorCookie = await loginAs('quanly');
    const parentCookie = await loginAs('ph_giabao');

    // Parent blocked from War-Room
    const parentBlocked = await requestJson('/api/incidents', { cookie: parentCookie });
    assert.equal(parentBlocked.status, 403);

    // Create a fresh incident at sch-01 linked to batch-001 (sup-01 also supplied batch-006 to sch-03)
    const inc = await requestJson<{ id: string; incidentCode: string }>('/api/incidents', {
      method: 'POST',
      cookie: regulatorCookie,
      body: {
        schoolId: 'sch-01',
        mealDate: '2026-12-24',
        affectedClasses: ['4A2', '4A3'],
        affectedCount: 6,
        symptoms: 'Kiểm thử truy vết chéo đa trường và phong tỏa hàng loạt.',
        severity: 'CRITICAL',
        suspectedBatchIds: ['batch-001'],
      },
    });
    assert.equal(inc.status, 201, inc.rawText);

    const graph = await requestJson<{
      nodes: Array<{ type: string; label: string }>;
      impactSummary: { siblingSchoolCount: number; batchCount: number };
      candidateLockdownBatchIds: string[];
    }>(`/api/incidents/${inc.data.id}/trace-graph`, { cookie: regulatorCookie });
    assert.equal(graph.status, 200, graph.rawText);
    assert.ok(graph.data.impactSummary.batchCount >= 1);
    assert.ok(
      graph.data.impactSummary.siblingSchoolCount >= 1,
      'Expected sibling school sharing sup-01 within 72h',
    );
    assert.ok(graph.data.candidateLockdownBatchIds.includes('batch-001'));
    assert.ok(graph.data.candidateLockdownBatchIds.includes('batch-006'));

    // Execute 1-click multi-school lockdown
    const locked = await requestJson<{
      status: string;
      lockdownApplied: boolean;
      lockdownSummary: { lockedBatchCodes: string[]; heldSampleCodes: string[] };
    }>(`/api/incidents/${inc.data.id}/lockdown`, {
      method: 'POST',
      cookie: regulatorCookie,
    });
    assert.equal(locked.status, 200, locked.rawText);
    assert.equal(locked.data.status, 'CONTAINED');
    assert.equal(locked.data.lockdownApplied, true);
    assert.ok(locked.data.lockdownSummary.lockedBatchCodes.includes('LO-2026-0891'));
    assert.ok(locked.data.lockdownSummary.lockedBatchCodes.includes('LO-2026-0896'));
    assert.ok(locked.data.lockdownSummary.heldSampleCodes.length >= 1);
  });

  it('19. MOH Nutrition Audit & Budget Optimizer + Apply to Weekly Planner', async () => {
    const schoolCookie = await loginAs('bgh_dongdo');

    const audit = await requestJson<{
      nutritionScore: number;
      standard: { tier: string };
      days: unknown[];
    }>('/api/nutrition/audit-week?schoolId=sch-01&weekStartDate=2026-12-21&ageTier=PRIMARY', {
      cookie: schoolCookie,
    });
    assert.equal(audit.status, 200, audit.rawText);
    assert.equal(audit.data.standard.tier, 'PRIMARY');
    assert.equal(audit.data.days.length, 5);

    const opt = await requestJson<{
      appliedToPlanner: boolean;
      appliedMenusCount: number;
      fitnessScore: number;
      days: Array<{ date: string; totalKcal: number; recipes: Array<{ name: string }> }>;
    }>('/api/nutrition/optimize-week', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        weekStartDate: '2027-01-04',
        ageTier: 'PRIMARY',
        targetBudgetVnd: 35000,
        avoidAllergens: ['Hải sản'],
        applyToPlanner: true,
      },
    });
    assert.equal(opt.status, 200, opt.rawText);
    assert.equal(opt.data.appliedToPlanner, true);
    assert.equal(opt.data.appliedMenusCount, 5);
    assert.equal(opt.data.days.length, 5);

    // Ensure persisted into weekly planner
    const weekly = await requestJson<Array<{ date: string; dishes: unknown[] }>>(
      '/api/menus/week?schoolId=sch-01&weekStartDate=2027-01-04',
      { cookie: schoolCookie },
    );
    assert.equal(weekly.status, 200, weekly.rawText);
    assert.ok(weekly.data.every((d) => d.dishes.length >= 2));
  });

  it('20. BI Supplier Scorecard, Price Anomaly Radar, Demand Forecast & Custom Report .xlsx', async () => {
    const regulatorCookie = await loginAs('quanly');

    const scorecard = await requestJson<
      Array<{ supplierId: string; slaScore: number; grade: string }>
    >('/api/bi/scorecard', { cookie: regulatorCookie });
    assert.equal(scorecard.status, 200, scorecard.rawText);
    assert.ok(scorecard.data.length >= 5);
    assert.ok(['A', 'B', 'C', 'D'].includes(scorecard.data[0].grade));

    const radar = await requestJson<
      Array<{ orderCode: string; flag: string; variancePct: number }>
    >('/api/bi/price-radar', { cookie: regulatorCookie });
    assert.equal(radar.status, 200, radar.rawText);
    assert.ok(
      radar.data.some((r) => r.orderCode === 'DH-2026-1208' && r.flag === 'ANOMALY'),
      'Expected Price Anomaly Radar to flag seeded DH-2026-1208 variance >= +15%',
    );

    const forecast = await requestJson<{
      horizonDays: number;
      forecastTotalServings: number;
      dailyPoints: unknown[];
      ingredientForecast: unknown[];
    }>('/api/bi/forecast?schoolId=ALL&horizonDays=7', { cookie: regulatorCookie });
    assert.equal(forecast.status, 200, forecast.rawText);
    assert.equal(forecast.data.dailyPoints.length, 7);
    assert.ok(forecast.data.forecastTotalServings > 0);
    assert.ok(forecast.data.ingredientForecast.length > 0);

    const customPreview = await requestJson<{
      columns: Array<{ key: string }>;
      totalRows: number;
    }>('/api/bi/custom-report', {
      method: 'POST',
      cookie: regulatorCookie,
      body: {
        dataset: 'batches',
        columns: ['batchCode', 'foodName', 'temperatureC', 'status'],
      },
    });
    assert.equal(customPreview.status, 200, customPreview.rawText);
    assert.equal(customPreview.data.columns.length, 4);
    assert.ok(customPreview.data.totalRows >= 5);

    const xlsxRes = await fetch(`${baseUrl}/api/bi/custom-report/export-xlsx`, {
      method: 'POST',
      headers: {
        Cookie: regulatorCookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dataset: 'suppliers',
        columns: ['supplierCode', 'supplierName', 'slaScore', 'grade'],
      }),
    });
    assert.equal(xlsxRes.status, 200);
    assert.ok(xlsxRes.headers.get('content-type')?.includes('spreadsheetml'));
    const bytes = new Uint8Array(await xlsxRes.arrayBuffer());
    assert.equal(bytes[0], 0x50); // 'P'
    assert.equal(bytes[1], 0x4b); // 'K'
  });

  it('21. E-Procurement RFQ Tender, Sealed Bid, SLA+Price Scoring & Award -> Price Contracts', async () => {
    const schoolCookie = await loginAs('bgh_dongdo');
    const supplierCookie = await loginAs('ncc_dongque');

    // School opens a new RFQ tender
    const created = await requestJson<{
      id: string;
      tenderCode: string;
      status: string;
    }>('/api/procurement/tenders', {
      method: 'POST',
      cookie: schoolCookie,
      body: {
        schoolId: 'sch-01',
        title: 'Gói chào giá gạo & rau kiểm thử tự động',
        periodLabel: 'Quý II/2027',
        deadlineDate: '2027-03-20',
        priceWeight: 60,
        slaWeight: 40,
        items: [
          {
            itemName: 'Gạo ST25 kiểm thử',
            categoryId: 'cat-grain',
            unit: 'kg',
            estimatedQty: 500,
            ceilingPriceVnd: 35000,
          },
        ],
      },
    });
    assert.equal(created.status, 201, created.rawText);
    assert.equal(created.data.status, 'OPEN');

    // Supplier submits a bid
    const bidRes = await requestJson<{
      bids: Array<{
        id: string;
        supplierId: string;
        compositeScore: number;
        slaScore: number;
        priceScore: number;
      }>;
    }>(`/api/procurement/tenders/${created.data.id}/bids`, {
      method: 'POST',
      cookie: supplierCookie,
      body: {
        prices: [{ itemName: 'Gạo ST25 kiểm thử', unitPriceVnd: 31000 }],
        notes: 'Cam kết giao hàng đúng 06:00 hằng ngày.',
      },
    });
    assert.equal(bidRes.status, 201, bidRes.rawText);
    const supBid = bidRes.data.bids.find((b) => b.supplierId === 'sup-01');
    assert.ok(supBid);
    assert.ok(supBid.compositeScore > 0);
    assert.equal(supBid.priceScore, 100);

    // Supplier cannot award tender (RBAC 403)
    const supplierAwardAttempt = await requestJson(
      `/api/procurement/tenders/${created.data.id}/award`,
      {
        method: 'POST',
        cookie: supplierCookie,
        body: { bidId: supBid.id },
      },
    );
    assert.equal(supplierAwardAttempt.status, 403);

    // School Admin awards tender -> automatically inserts into supplier_price_contracts
    const awardRes = await requestJson<{
      tender: { status: string; awardedSupplierId: string };
      createdContractsCount: number;
    }>(`/api/procurement/tenders/${created.data.id}/award`, {
      method: 'POST',
      cookie: schoolCookie,
      body: { bidId: supBid.id },
    });
    assert.equal(awardRes.status, 200, awardRes.rawText);
    assert.equal(awardRes.data.tender.status, 'AWARDED');
    assert.equal(awardRes.data.tender.awardedSupplierId, 'sup-01');
    assert.equal(awardRes.data.createdContractsCount, 1);

    const contracts = await requestJson<
      Array<{ itemName: string; contractPriceVnd: number; status: string }>
    >('/api/price-contracts?schoolId=sch-01', { cookie: schoolCookie });
    assert.equal(contracts.status, 200);
    assert.ok(
      contracts.data.some(
        (c) =>
          c.itemName === 'Gạo ST25 kiểm thử' &&
          c.contractPriceVnd === 31000 &&
          c.status === 'ACTIVE',
      ),
      'Expected awarded tender item to auto-create ACTIVE supplier_price_contracts entry',
    );
  });
});
