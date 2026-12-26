import { type Request, type Response, Router } from 'express';
import {
  isValidEmail,
  isValidUsername,
  parseFiniteTemp,
  sanitizeText,
} from '../auth/validation.js';
import { getActor, hasPermission } from '../middleware/authMiddleware.js';
import {
  foodSupplyRepository,
  type SupplierCertDetailDto,
} from '../repositories/foodSupplyRepository.js';

export const adminRoutes = Router();

// ---------------- USERS & DRIVERS ----------------
adminRoutes.get('/users/drivers', (_req: Request, res: Response) => {
  const actor = getActor(res);
  const supId = actor.supplierId ?? null;
  res.json(foodSupplyRepository.listDeliveryDrivers(supId));
});

adminRoutes.get('/users', (_req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền xem danh sách tài khoản.' });
    return;
  }
  res.json(foodSupplyRepository.listUsers());
});

adminRoutes.post('/users', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền tạo tài khoản mới.' });
    return;
  }
  try {
    const body = req.body as {
      username?: string;
      password?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      role?: string;
      organization?: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    };
    const username = sanitizeText(body.username, 40);
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 150);
    const organization = sanitizeText(body.organization, 200);
    const role = sanitizeText(body.role, 32);

    if (
      !isValidUsername(username) ||
      !body.password ||
      body.password.length < 6 ||
      fullName.length < 2 ||
      !isValidEmail(email) ||
      !role ||
      organization.length < 2
    ) {
      res.status(400).json({
        message:
          'Vui lòng nhập username hợp lệ (3–40 ký tự), email đúng định dạng, họ tên, đơn vị và mật khẩu từ 6 ký tự.',
      });
      return;
    }

    const created = foodSupplyRepository.createUser({
      username,
      password: body.password,
      fullName,
      email,
      phone: sanitizeText(body.phone, 24) || undefined,
      role,
      organization,
      schoolId: body.schoolId || null,
      supplierId: body.supplierId || null,
      vehiclePlate: sanitizeText(body.vehiclePlate, 24) || null,
      childClassInfo: sanitizeText(body.childClassInfo, 120) || null,
    });

    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'USER_CREATED',
      entityType: 'users',
      entityId: created.id,
      details: { username: created.username, role: created.role },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message:
        err instanceof Error
          ? err.message
          : 'Không thể tạo tài khoản (có thể trùng username hoặc email).',
    });
  }
});

adminRoutes.patch('/users/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa tài khoản.' });
    return;
  }
  try {
    const body = req.body as {
      fullName?: string;
      email?: string;
      phone?: string | null;
      role?: string;
      organization?: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    };
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 150);
    const organization = sanitizeText(body.organization, 200);
    const role = sanitizeText(body.role, 32);

    if (fullName.length < 2 || !isValidEmail(email) || !role || organization.length < 2) {
      res.status(400).json({ message: 'Thông tin cập nhật nhân sự chưa hợp lệ.' });
      return;
    }

    const updated = foodSupplyRepository.updateUser(String(req.params.id), {
      fullName,
      email,
      phone: sanitizeText(body.phone, 24) || null,
      role,
      organization,
      schoolId: body.schoolId || null,
      supplierId: body.supplierId || null,
      vehiclePlate: sanitizeText(body.vehiclePlate, 24) || null,
      childClassInfo: sanitizeText(body.childClassInfo, 120) || null,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
      return;
    }
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'USER_UPDATED',
      entityType: 'users',
      entityId: updated.id,
      details: { role: updated.role, organization: updated.organization },
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.',
    });
  }
});

adminRoutes.post('/users/:id/reset-password', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền cấp lại mật khẩu.' });
    return;
  }
  const body = req.body as { newPassword?: string };
  if (!body.newPassword || body.newPassword.length < 6) {
    res.status(400).json({ message: 'Mật khẩu mới phải từ 6 ký tự trở lên.' });
    return;
  }
  const ok = foodSupplyRepository.resetUserPassword(
    String(req.params.id),
    body.newPassword,
  );
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'USER_PASSWORD_RESET',
    entityType: 'users',
    entityId: String(req.params.id),
  });
  res.json({ message: 'Đã cấp lại mật khẩu mới và thu hồi phiên đăng nhập cũ.' });
});

adminRoutes.patch('/users/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền khóa/mở khóa tài khoản.' });
    return;
  }
  const targetId = String(req.params.id);
  if (targetId === actor.id) {
    res.status(400).json({ message: 'Không thể tự khóa tài khoản đang đăng nhập.' });
    return;
  }
  const body = req.body as { status?: 'ACTIVE' | 'LOCKED' };
  if (body.status !== 'ACTIVE' && body.status !== 'LOCKED') {
    res.status(400).json({ message: 'Trạng thái tài khoản không hợp lệ.' });
    return;
  }
  const ok = foodSupplyRepository.updateUserStatus(targetId, body.status);
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: body.status === 'LOCKED' ? 'USER_LOCKED' : 'USER_UNLOCKED',
    entityType: 'users',
    entityId: targetId,
  });
  res.json({ id: targetId, status: body.status });
});

// ---------------- BOOTSTRAP, CATEGORIES, SCHOOLS & SUPPLIERS ----------------
adminRoutes.get('/bootstrap', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.getBootstrapData());
});

adminRoutes.get('/categories', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listCategories());
});

adminRoutes.post('/categories', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm danh mục thực phẩm.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 120);
    const allowedUnits = ['kg', 'lít', 'suất', 'lô'];
    if (!code || !name || !body.defaultUnit || !allowedUnits.includes(body.defaultUnit)) {
      res.status(400).json({ message: 'Vui lòng nhập mã, tên danh mục và đơn vị tính chuẩn.' });
      return;
    }
    const tMin = parseFiniteTemp(body.storageTempMin);
    const tMax = parseFiniteTemp(body.storageTempMax);
    if (tMin !== null && tMax !== null && tMin > tMax) {
      res.status(400).json({ message: 'Nhiệt độ tối thiểu không được lớn hơn nhiệt độ tối đa.' });
      return;
    }
    const created = foodSupplyRepository.createCategory({
      code,
      name,
      storageTempMin: tMin,
      storageTempMax: tMax,
      minShelfLifeDays: Math.max(1, Number(body.minShelfLifeDays ?? 1) || 1),
      defaultUnit: body.defaultUnit,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CATEGORY_CREATED',
      entityType: 'food_categories',
      entityId: created.id,
      details: { code: created.code, name: created.name },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo danh mục thực phẩm.',
    });
  }
});

adminRoutes.patch('/categories/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền sửa danh mục thực phẩm.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 120);
    const allowedUnits = ['kg', 'lít', 'suất', 'lô'];
    if (!code || !name || !body.defaultUnit || !allowedUnits.includes(body.defaultUnit)) {
      res.status(400).json({ message: 'Thông tin danh mục không hợp lệ.' });
      return;
    }
    const tMin = parseFiniteTemp(body.storageTempMin);
    const tMax = parseFiniteTemp(body.storageTempMax);
    if (tMin !== null && tMax !== null && tMin > tMax) {
      res.status(400).json({ message: 'Nhiệt độ tối thiểu không được lớn hơn nhiệt độ tối đa.' });
      return;
    }
    const updated = foodSupplyRepository.updateCategory(String(req.params.id), {
      code,
      name,
      storageTempMin: tMin,
      storageTempMax: tMax,
      minShelfLifeDays: Math.max(1, Number(body.minShelfLifeDays ?? 1) || 1),
      defaultUnit: body.defaultUnit,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy danh mục.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật danh mục.',
    });
  }
});

adminRoutes.delete('/categories/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền xóa danh mục thực phẩm.' });
    return;
  }
  try {
    const ok = foodSupplyRepository.deleteCategory(String(req.params.id));
    if (!ok) {
      res.status(404).json({ message: 'Không tìm thấy danh mục.' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể xóa danh mục.',
    });
  }
});

adminRoutes.get('/schools', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listSchools(true));
});

adminRoutes.post('/schools', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'school:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm trường học.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      address?: string;
      district?: string;
      studentCount?: number;
      kitchenCapacity?: number;
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 200);
    const address = sanitizeText(body.address, 250);
    const district = sanitizeText(body.district, 100);
    if (!code || !name || !address || !district) {
      res.status(400).json({
        message: 'Vui lòng nhập đầy đủ mã, tên trường, địa chỉ và quận/huyện.',
      });
      return;
    }
    const created = foodSupplyRepository.createSchool({
      code,
      name,
      address,
      district,
      studentCount: Math.max(1, Number(body.studentCount ?? 500) || 500),
      kitchenCapacity: Math.max(1, Number(body.kitchenCapacity ?? 600) || 600),
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SCHOOL_CREATED',
      entityType: 'schools',
      entityId: created.id,
      schoolId: created.id,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể thêm trường học mới.',
    });
  }
});

adminRoutes.patch('/schools/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'school:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa trường học.' });
    return;
  }
  const body = req.body as {
    name?: string;
    address?: string;
    district?: string;
    studentCount?: number;
    kitchenCapacity?: number;
    status?: 'ACTIVE' | 'INACTIVE';
  };
  const name = sanitizeText(body.name, 200);
  const address = sanitizeText(body.address, 250);
  const district = sanitizeText(body.district, 100);
  const status = body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  if (!name || !address || !district) {
    res.status(400).json({ message: 'Vui lòng nhập đủ tên trường, địa chỉ và quận/huyện.' });
    return;
  }
  const updated = foodSupplyRepository.updateSchool(String(req.params.id), {
    name,
    address,
    district,
    studentCount: Math.max(0, Number(body.studentCount ?? 500) || 0),
    kitchenCapacity: Math.max(0, Number(body.kitchenCapacity ?? 600) || 0),
    status,
  });
  if (!updated) {
    res.status(404).json({ message: 'Không tìm thấy trường học.' });
    return;
  }
  res.json(updated);
});

adminRoutes.get('/suppliers', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listSuppliers());
});

adminRoutes.post('/suppliers', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm nhà cung cấp.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      taxCode?: string;
      address?: string;
      phone?: string;
      certificationsDetail?: SupplierCertDetailDto[];
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 200);
    const taxCode = sanitizeText(body.taxCode, 32);
    const address = sanitizeText(body.address, 250);
    const phone = sanitizeText(body.phone, 32);
    if (!code || !name || !taxCode || !address || !phone) {
      res.status(400).json({
        message: 'Vui lòng nhập đầy đủ mã, tên, MST, địa chỉ và SĐT nhà cung cấp.',
      });
      return;
    }
    const certs: SupplierCertDetailDto[] = Array.isArray(body.certificationsDetail)
      ? body.certificationsDetail
          .map((c) => ({
            name: sanitizeText(c.name, 80),
            code: sanitizeText(c.code, 80) || 'ATTP',
            expiryDate: sanitizeText(c.expiryDate, 20) || '2027-12-31',
          }))
          .filter((c) => c.name.length > 0)
      : [{ name: 'VSATTP', code: 'ATTP-MOI', expiryDate: '2027-12-31' }];

    const created = foodSupplyRepository.createSupplier({
      code,
      name,
      taxCode,
      address,
      phone,
      certificationsDetail: certs,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SUPPLIER_CREATED',
      entityType: 'suppliers',
      entityId: created.id,
      details: { code: created.code, name: created.name },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message:
        err instanceof Error
          ? err.message
          : 'Không thể tạo nhà cung cấp (có thể trùng mã hoặc MST).',
    });
  }
});

adminRoutes.patch('/suppliers/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa hồ sơ nhà cung cấp.' });
    return;
  }
  try {
    const body = req.body as {
      name?: string;
      taxCode?: string;
      address?: string;
      phone?: string;
      certificationsDetail?: SupplierCertDetailDto[];
      status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
    };
    const name = sanitizeText(body.name, 200);
    const taxCode = sanitizeText(body.taxCode, 32);
    const address = sanitizeText(body.address, 250);
    const phone = sanitizeText(body.phone, 32);
    if (!name || !taxCode || !address || !phone) {
      res.status(400).json({ message: 'Thông tin hồ sơ nhà cung cấp không hợp lệ.' });
      return;
    }
    const certs: SupplierCertDetailDto[] = Array.isArray(body.certificationsDetail)
      ? body.certificationsDetail
          .map((c) => ({
            name: sanitizeText(c.name, 80),
            code: sanitizeText(c.code, 80) || 'ATTP',
            expiryDate: sanitizeText(c.expiryDate, 20) || '2027-12-31',
          }))
          .filter((c) => c.name.length > 0)
      : [];

    const updated = foodSupplyRepository.updateSupplier(String(req.params.id), {
      name,
      taxCode,
      address,
      phone,
      certificationsDetail: certs,
      status: body.status,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy nhà cung cấp.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật nhà cung cấp.',
    });
  }
});

adminRoutes.patch('/suppliers/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền cập nhật trạng thái nhà cung cấp.' });
    return;
  }
  const body = req.body as { status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED' };
  if (
    body.status !== 'ACTIVE' &&
    body.status !== 'WARNING' &&
    body.status !== 'SUSPENDED'
  ) {
    res.status(400).json({ message: 'Trạng thái nhà cung cấp không hợp lệ.' });
    return;
  }
  const ok = foodSupplyRepository.updateSupplierStatus(String(req.params.id), body.status);
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy nhà cung cấp.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'SUPPLIER_STATUS_CHANGED',
    entityType: 'suppliers',
    entityId: String(req.params.id),
    details: { status: body.status },
  });
  res.json({ id: req.params.id, status: body.status });
});
