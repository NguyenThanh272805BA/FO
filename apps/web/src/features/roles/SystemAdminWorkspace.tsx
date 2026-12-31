import {
  CheckCircle2,
  ClipboardList,
  Edit3,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminExtrasPanel } from './AdminExtrasPanel';
import {
  getAuditActionLabel,
  getEntityTypeLabel,
  getPermissionLabel,
  getRoleLabel,
  getUxModeLabel,
} from '@/config/rbac';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, AuditLogRecord } from '@/types/api';
import type { FoodCategoryRecord, SchoolRecord, SupplierRecord } from '@/types/order';
import type {
  NavSectionId,
  RoleDefinition,
  UserAccountRow,
  UserRole,
} from '@/types/role';

interface SystemAdminWorkspaceProps {
  section: Extract<NavSectionId, 'admin-users' | 'admin-categories' | 'admin-rbac'>;
  currentAdminId: string;
  roles: readonly RoleDefinition[];
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
  onRefreshBootstrap: () => Promise<void>;
}

export function SystemAdminWorkspace({
  section,
  currentAdminId,
  roles,
  schools,
  suppliers,
  categories,
  onRefreshBootstrap,
}: SystemAdminWorkspaceProps) {
  const { showToast } = useToast();
  const [usersState, setUsersState] = useState<AsyncState<readonly UserAccountRow[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [auditLogs, setAuditLogs] = useState<readonly AuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  // Create / Edit user modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccountRow | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('INSPECTOR');
  const [organization, setOrganization] = useState('');
  const [schoolId, setSchoolId] = useState<string>('');
  const [supplierId, setSupplierId] = useState<string>('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [childClassInfo, setChildClassInfo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<UserAccountRow | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');

  // Confirm lock/unlock modal
  const [targetUserToggle, setTargetUserToggle] = useState<UserAccountRow | null>(null);

  // Create / Edit category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<FoodCategoryRecord | null>(null);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [tempMin, setTempMin] = useState('0');
  const [tempMax, setTempMax] = useState('4');
  const [minDays, setMinDays] = useState('2');
  const [defaultUnit, setDefaultUnit] = useState<'kg' | 'lít' | 'suất' | 'lô'>('kg');
  const [catError, setCatError] = useState<string | null>(null);
  const [catToDelete, setCatToDelete] = useState<FoodCategoryRecord | null>(null);

  const loadUsers = useCallback(async () => {
    setUsersState({ status: 'loading', data: null, errorMessage: null });
    try {
      const list = await foodSupplyService.listUsers();
      setUsersState({
        status: list.length === 0 ? 'empty' : 'success',
        data: list,
        errorMessage: null,
      });
    } catch (error) {
      setUsersState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Không thể tải danh sách tài khoản.',
      });
    }
  }, []);

  useEffect(() => {
    if (section === 'admin-users') {
      void loadUsers();
    } else if (section === 'admin-rbac') {
      void foodSupplyService
        .listAuditLogs()
        .then((list) => setAuditLogs(list))
        .catch(() => setAuditLogs([]));
    }
  }, [section, loadUsers]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUsername('');
    setPassword('');
    setFullName('');
    setEmail('');
    setPhone('');
    setRole('INSPECTOR');
    setOrganization('');
    setSchoolId('');
    setSupplierId('');
    setVehiclePlate('');
    setChildClassInfo('');
    setFormError(null);
    setUserModalOpen(true);
  };

  const openEditUser = (u: UserAccountRow) => {
    setEditingUser(u);
    setUsername(u.username);
    setPassword('');
    setFullName(u.fullName);
    setEmail(u.email);
    setPhone(u.phone ?? '');
    setRole(u.role);
    setOrganization(u.organization);
    setSchoolId(u.schoolId ?? '');
    setSupplierId(u.supplierId ?? '');
    setVehiclePlate(u.vehiclePlate ?? '');
    setChildClassInfo(u.childClassInfo ?? '');
    setFormError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !email.trim() || !organization.trim()) {
      setFormError('Vui lòng điền đủ Họ tên, Email và Đơn vị công tác.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingUser) {
        await foodSupplyService.updateUser(editingUser.id, {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          role,
          organization: organization.trim(),
          schoolId: schoolId || null,
          supplierId: supplierId || null,
          vehiclePlate: vehiclePlate.trim() || null,
          childClassInfo: childClassInfo.trim() || null,
        });
        showToast(`Đã cập nhật tài khoản @${editingUser.username}.`, 'success');
      } else {
        if (!username.trim() || password.length < 6) {
          setFormError('Tên đăng nhập là bắt buộc và mật khẩu tối thiểu 6 ký tự.');
          setSubmitting(false);
          return;
        }
        await foodSupplyService.createUser({
          username: username.trim(),
          password,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          role,
          organization: organization.trim(),
          schoolId: schoolId || null,
          supplierId: supplierId || null,
          vehiclePlate: vehiclePlate.trim() || null,
          childClassInfo: childClassInfo.trim() || null,
        });
        showToast(`Đã cấp phát tài khoản @${username.trim()}.`, 'success');
      }
      setUserModalOpen(false);
      await loadUsers();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Không thể lưu tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!resetTarget || newResetPassword.length < 6) {
      showToast('Mật khẩu đặt lại phải tối thiểu 6 ký tự.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await foodSupplyService.resetUserPassword(resetTarget.id, newResetPassword);
      showToast(res.message, 'success');
      setResetTarget(null);
      setNewResetPassword('');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể đặt lại mật khẩu.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!targetUserToggle) return;
    setSubmitting(true);
    try {
      const nextStatus = targetUserToggle.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
      await foodSupplyService.updateUserStatus(targetUserToggle.id, nextStatus);
      showToast(
        nextStatus === 'LOCKED'
          ? `Đã khóa tài khoản @${targetUserToggle.username} & thu hồi phiên đăng nhập.`
          : `Đã mở khóa tài khoản @${targetUserToggle.username}.`,
        'success',
      );
      setTargetUserToggle(null);
      await loadUsers();
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateCategory = () => {
    setEditingCat(null);
    setCatCode('');
    setCatName('');
    setTempMin('0');
    setTempMax('4');
    setMinDays('2');
    setDefaultUnit('kg');
    setCatError(null);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: FoodCategoryRecord) => {
    setEditingCat(cat);
    setCatCode(cat.code);
    setCatName(cat.name);
    setTempMin(cat.storageTempMin !== null ? String(cat.storageTempMin) : '');
    setTempMax(cat.storageTempMax !== null ? String(cat.storageTempMax) : '');
    setMinDays(String(cat.minShelfLifeDays));
    setDefaultUnit(cat.defaultUnit);
    setCatError(null);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCatError(null);
    if (!catCode.trim() || !catName.trim()) {
      setCatError('Vui lòng nhập mã và tên danh mục thực phẩm.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        code: catCode.trim(),
        name: catName.trim(),
        storageTempMin: tempMin !== '' ? Number(tempMin) : null,
        storageTempMax: tempMax !== '' ? Number(tempMax) : null,
        minShelfLifeDays: Number(minDays) || 1,
        defaultUnit,
      };
      if (editingCat) {
        await foodSupplyService.updateCategory(editingCat.id, payload);
        showToast(`Đã cập nhật danh mục ${catName.trim()}.`, 'success');
      } else {
        await foodSupplyService.createCategory(payload);
        showToast(`Đã tạo danh mục ${catName.trim()}.`, 'success');
      }
      setCatModalOpen(false);
      await onRefreshBootstrap();
    } catch (error) {
      setCatError(error instanceof Error ? error.message : 'Lỗi lưu danh mục.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!catToDelete) return;
    setSubmitting(true);
    try {
      await foodSupplyService.deleteCategory(catToDelete.id);
      showToast(`Đã xóa danh mục ${catToDelete.name}.`, 'success');
      setCatToDelete(null);
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể xóa danh mục đang sử dụng.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  // SECTION 1: PERMISSIONS MATRIX + ACTIVITY HISTORY
  if (section === 'admin-rbac') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Phân quyền sử dụng & Lịch sử thao tác
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Quy định rõ giao diện làm việc, trách nhiệm và các quyền thao tác được cấp cho từng nhóm người dùng.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Nhóm người dùng</th>
                <th className="px-4 py-3">Giao diện sử dụng</th>
                <th className="px-4 py-3">Nhiệm vụ chính</th>
                <th className="px-4 py-3">Quyền hạn được cấp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {roles.map((r) => (
                <tr key={r.code} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.label}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {getUxModeLabel(r.uxMode)}
                    </span>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-xs leading-relaxed text-slate-600">
                    {r.goalHint}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {r.permissions.map((perm) => (
                        <span
                          key={perm}
                          className="rounded-md border border-[#BBF7D0] bg-[#DCFCE7]/65 px-2.5 py-0.5 text-xs font-medium text-[#15803D]"
                        >
                          {getPermissionLabel(perm)}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Activity History Table */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900">
              Lịch sử thao tác gần đây
            </h3>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-4 py-2.5">Người thực hiện</th>
                  <th className="px-4 py-2.5">Vai trò</th>
                  <th className="px-4 py-2.5">Hành động</th>
                  <th className="px-4 py-2.5">Đối tượng liên quan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                      {formatDateTimeVN(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {log.actorName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {getRoleLabel(log.actorRole)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#15803D]">
                      {getAuditActionLabel(log.action)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {getEntityTypeLabel(log.entityType)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <AdminExtrasPanel schools={schools} />
      </div>
    );
  }

  // SECTION 2: FOOD CATEGORIES
  if (section === 'admin-categories') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Danh mục Thực phẩm Chuẩn & Ngưỡng An toàn
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Quy định ngưỡng nhiệt độ bảo quản và hạn sử dụng tối thiểu làm cơ sở bắt buộc cho AI phát hiện bất thường.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateCategory}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm danh mục chuẩn</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã chuẩn</th>
                <th className="px-4 py-3">Tên nhóm thực phẩm</th>
                <th className="px-4 py-3">Ngưỡng nhiệt độ chuẩn</th>
                <th className="px-4 py-3 text-right">HSD tối thiểu</th>
                <th className="px-4 py-3">Đơn vị</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {cat.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{cat.name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                    {cat.storageTempMin !== null && cat.storageTempMax !== null
                      ? `${cat.storageTempMin}°C đến ${cat.storageTempMax}°C`
                      : 'Nhiệt độ phòng khô ráo'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">
                    ≥ {cat.minShelfLifeDays} ngày
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {cat.defaultUnit}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditCategory(cat)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatToDelete(cat)}
                        aria-label={`Xóa ${cat.name}`}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Modal
          open={catModalOpen}
          onOpenChange={setCatModalOpen}
          title={editingCat ? `Cập nhật ${editingCat.name}` : 'Thêm danh mục thực phẩm chuẩn'}
        >
          <form onSubmit={handleSaveCategory} className="space-y-4">
            {catError ? (
              <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
                {catError}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Mã danh mục <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="text"
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="VD: CAT-TRUNG"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tên nhóm thực phẩm <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="VD: Trứng gia cầm sạch"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nhiệt độ Min (°C) — để trống nếu đồ khô
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={tempMin}
                  onChange={(e) => setTempMin(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nhiệt độ Max (°C)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={tempMax}
                  onChange={(e) => setTempMax(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  HSD tối thiểu (ngày)
                </label>
                <input
                  type="number"
                  min={1}
                  value={minDays}
                  onChange={(e) => setMinDays(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Đơn vị chuẩn
                </label>
                <select
                  value={defaultUnit}
                  onChange={(e) =>
                    setDefaultUnit(e.target.value as 'kg' | 'lít' | 'suất' | 'lô')
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="kg">kg</option>
                  <option value="lít">lít</option>
                  <option value="suất">suất</option>
                  <option value="lô">lô</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span>Lưu danh mục</span>
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={catToDelete !== null}
          onOpenChange={(open) => {
            if (!open) setCatToDelete(null);
          }}
          title="Xác nhận xóa danh mục thực phẩm"
          maxWidthClass="max-w-md"
        >
          {catToDelete ? (
            <div className="space-y-4 text-sm">
              <p className="text-slate-700">
                Bạn có chắc chắn muốn xóa danh mục{' '}
                <strong>
                  {catToDelete.name} ({catToDelete.code})
                </strong>
                ? Hệ thống sẽ từ chối nếu danh mục này đang gắn với lô hàng thực tế.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatToDelete(null)}
                  className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDeleteCategory()}
                  className="rounded-md bg-[#B91C1C] px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-800"
                >
                  Xóa danh mục
                </button>
              </div>
            </div>
          ) : null}
        </Modal>
      </div>
    );
  }

  // SECTION 3 (DEFAULT): USER ACCOUNTS ACROSS 8 ROLES
  const filteredUsers = (usersState.data ?? []).filter((u) => {
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.organization.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Quản lý tài khoản người dùng
            </h2>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Cấp phát, chỉnh sửa đơn vị công tác, đặt lại mật khẩu băm Salted Scrypt và thu hồi phiên đăng nhập.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateUser}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Tạo tài khoản mới</span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm họ tên, username, email, đơn vị..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          aria-label="Lọc theo nhóm đối tượng"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="ALL">Tất cả nhóm người dùng</option>
          {roles.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {usersState.status === 'loading' ? <TableSkeleton rows={5} /> : null}
      {usersState.status === 'error' ? (
        <ErrorState
          message={usersState.errorMessage ?? 'Lỗi tải người dùng.'}
          onRetry={() => void loadUsers()}
        />
      ) : null}
      {usersState.status === 'success' && filteredUsers.length === 0 ? (
        <EmptyState
          title="Không tìm thấy tài khoản phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc tạo tài khoản mới cho đối tượng này."
          actionLabel="Tạo tài khoản mới"
          onAction={openCreateUser}
        />
      ) : null}

      {usersState.status === 'success' && filteredUsers.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-3">Tài khoản</th>
                <th className="px-3 py-3">Nhóm người dùng</th>
                <th className="px-3 py-3">Đơn vị công tác</th>
                <th className="whitespace-nowrap px-3 py-3">Trạng thái</th>
                <th className="whitespace-nowrap px-3 py-3">Ngày tạo</th>
                <th className="whitespace-nowrap px-3 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentAdminId;
                return (
                  <tr key={u.id} className="align-top hover:bg-slate-50/70">
                    <td className="min-w-[175px] px-3 py-3">
                      <div className="break-words font-semibold leading-snug text-slate-900">
                        {u.fullName}
                      </div>
                      <div className="mt-0.5 whitespace-nowrap font-mono text-xs text-slate-500">
                        @{u.username}
                      </div>
                      <div className="break-words font-mono text-[11px] leading-snug text-slate-500">
                        {u.email}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="rounded-md border border-[#BBF7D0] bg-[#DCFCE7] px-2 py-0.5 text-xs font-semibold text-[#15803D]">
                        {u.roleLabel}
                      </span>
                    </td>
                    <td className="min-w-[160px] max-w-[235px] break-words px-3 py-3 leading-snug text-slate-700">
                      <div>{u.organization}</div>
                      {u.vehiclePlate ? (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          Xe: {u.vehiclePlate}
                        </div>
                      ) : null}
                      {u.childClassInfo ? (
                        <div className="mt-0.5 text-[11px] text-slate-500">{u.childClassInfo}</div>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {u.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#DCFCE7] px-2 py-0.5 text-xs font-medium text-[#15803D]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEE2E2] px-2 py-0.5 text-xs font-medium text-[#B91C1C]">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Đã khóa
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500 tabular-nums">
                      {formatDateTimeVN(u.createdAt)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewResetPassword('');
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                          <span>Đặt lại MK</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setTargetUserToggle(u)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          {u.status === 'ACTIVE' ? (
                            <>
                              <Lock className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                              <span>Khóa</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>Mở</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Create / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onOpenChange={setUserModalOpen}
        title={
          editingUser
            ? `Chỉnh sửa tài khoản @${editingUser.username}`
            : 'Cấp tài khoản mới cho đối tượng'
        }
        description="Mật khẩu được băm một chiều Salted Scrypt an toàn."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {formError ? (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
              {formError}
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tên đăng nhập <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                disabled={Boolean(editingUser)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="VD: bgh_nguyentrai"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            {!editingUser ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Mật khẩu khởi tạo <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Số điện thoại</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912 345 678"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Họ và tên <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Thầy Vũ Minh Tuấn"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Email công vụ <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tuan.vm@nguyentrai.edu.vn"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nhóm người dùng <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tên tổ chức / Đơn vị <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="VD: Trường Tiểu học Nguyễn Trãi"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Gán Trường học (BGH / Bếp / Phụ huynh)
              </label>
              <select
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Không gán trường --</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Gán Nhà cung cấp (NCC / Giao hàng)
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Không gán NCC --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Biển số xe lạnh (nếu là Tài xế)
              </label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="VD: 29C-884.12"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Thông tin lớp học sinh (nếu là Phụ huynh)
              </label>
              <input
                type="text"
                value={childClassInfo}
                onChange={(e) => setChildClassInfo(e.target.value)}
                placeholder="VD: Phụ huynh cháu Gia Bảo - Lớp 3A2"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
        title={`Đặt lại mật khẩu — @${resetTarget?.username ?? ''}`}
        description="Phiên đăng nhập cũ của người dùng này sẽ bị thu hồi ngay sau khi đặt lại mật khẩu."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Mật khẩu mới <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newResetPassword}
              onChange={(e) => setNewResetPassword(e.target.value)}
              placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Xác nhận đặt lại
            </button>
          </div>
        </form>
      </Modal>

      {/* Lock/Unlock Confirmation Modal */}
      <Modal
        open={targetUserToggle !== null}
        onOpenChange={(open) => {
          if (!open) setTargetUserToggle(null);
        }}
        title={
          targetUserToggle?.status === 'ACTIVE'
            ? 'Xác nhận khóa tài khoản'
            : 'Xác nhận mở khóa tài khoản'
        }
        maxWidthClass="max-w-md"
      >
        {targetUserToggle ? (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Bạn có chắc chắn muốn{' '}
              <strong>
                {targetUserToggle.status === 'ACTIVE' ? 'KHÓA' : 'MỞ KHÓA'}
              </strong>{' '}
              tài khoản <strong>@{targetUserToggle.username}</strong> (
              {targetUserToggle.fullName} — {targetUserToggle.roleLabel})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTargetUserToggle(null)}
                className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmToggleStatus()}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-semibold text-white ${
                  targetUserToggle.status === 'ACTIVE'
                    ? 'bg-[#B91C1C] hover:bg-red-800'
                    : 'bg-[#15803D] hover:bg-[#166534]'
                }`}
              >
                <span>Xác nhận</span>
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
