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

async function requestJson<T>(
  endpoint: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
  } = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {};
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
    await new Promise<void>((resolve) => {
      server = serverMod.app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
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
});
