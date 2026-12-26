import { Building2, Edit3, Loader2, Plus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { hasPermission } from '@/config/rbac';
import { formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { SchoolRecord, SupplierCertDetail, SupplierRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

export function SuppliersView({
  currentUser,
  schools,
  onRefreshBootstrap,
}: {
  currentUser: AuthenticatedUser;
  schools: readonly SchoolRecord[];
  onRefreshBootstrap: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<readonly SupplierRecord[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  // Supplier create/edit modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supTax, setSupTax] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [certRows, setCertRows] = useState<SupplierCertDetail[]>([
    { name: 'VietGAP', code: 'VG-HN-2026-01', expiryDate: '2027-12-31' },
  ]);

  // School create/edit modal
  const [schoolModalOpen, setSchoolModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<SchoolRecord | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [students, setStudents] = useState('950');
  const [capacity, setCapacity] = useState('1100');
  const [schoolStatus, setSchoolStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [saving, setSaving] = useState(false);

  const canManageSupplier = hasPermission(currentUser, 'supplier:manage');
  const canManageSchool = hasPermission(currentUser, 'school:manage');

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const data = await foodSupplyService.listSuppliers();
      setState({
        status: data.length === 0 ? 'empty' : 'success',
        data,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Lỗi tải danh sách nhà cung cấp.',
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupCode('');
    setSupName('');
    setSupTax('');
    setSupAddress('');
    setSupPhone('');
    setCertRows([{ name: 'VietGAP', code: '', expiryDate: '2027-12-31' }]);
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (sup: SupplierRecord) => {
    setEditingSupplier(sup);
    setSupCode(sup.code);
    setSupName(sup.name);
    setSupTax(sup.taxCode);
    setSupAddress(sup.address);
    setSupPhone(sup.phone);
    setCertRows(
      sup.certificationsDetail && sup.certificationsDetail.length > 0
        ? [...sup.certificationsDetail]
        : sup.certifications.map((c, idx) => ({
            name: c,
            code: `${sup.code}-C${idx + 1}`,
            expiryDate: '2027-06-30',
          })),
    );
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supName.trim() || !supTax.trim() || !supAddress.trim()) {
      showToast('Vui lòng nhập đủ tên đơn vị, mã số thuế và địa chỉ.', 'error');
      return;
    }
    setSaving(true);
    try {
      const validCerts = certRows.filter((c) => c.name.trim().length > 0);
      if (editingSupplier) {
        await foodSupplyService.updateSupplier(editingSupplier.id, {
          name: supName.trim(),
          taxCode: supTax.trim(),
          address: supAddress.trim(),
          phone: supPhone.trim(),
          certificationsDetail: validCerts,
          status: editingSupplier.status,
        });
        showToast(`Đã cập nhật nhà cung cấp ${supName.trim()}.`, 'success');
      } else {
        await foodSupplyService.createSupplier({
          code: supCode.trim() || `NCC-${Date.now().toString().slice(-4)}`,
          name: supName.trim(),
          taxCode: supTax.trim(),
          address: supAddress.trim(),
          phone: supPhone.trim(),
          certificationsDetail: validCerts,
        });
        showToast(`Đã thêm nhà cung cấp ${supName.trim()}.`, 'success');
      }
      setSupplierModalOpen(false);
      await load();
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể lưu nhà cung cấp.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    supplierId: string,
    status: 'ACTIVE' | 'WARNING' | 'SUSPENDED',
  ) => {
    try {
      await foodSupplyService.updateSupplierStatus(supplierId, status);
      showToast('Đã cập nhật trạng thái tuân thủ nhà cung cấp.', 'success');
      await load();
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Lỗi cập nhật trạng thái.',
        'error',
      );
    }
  };

  const openCreateSchool = () => {
    setEditingSchool(null);
    setCode('');
    setName('');
    setAddress('');
    setDistrict('');
    setStudents('950');
    setCapacity('1100');
    setSchoolStatus('ACTIVE');
    setSchoolModalOpen(true);
  };

  const openEditSchool = (sch: SchoolRecord) => {
    setEditingSchool(sch);
    setCode(sch.code);
    setName(sch.name);
    setAddress(sch.address);
    setDistrict(sch.district);
    setStudents(String(sch.studentCount));
    setCapacity(String(sch.kitchenCapacity));
    setSchoolStatus(sch.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
    setSchoolModalOpen(true);
  };

  const handleSaveSchool = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !district.trim()) {
      showToast('Vui lòng nhập đầy đủ tên trường, quận/huyện và địa chỉ.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingSchool) {
        await foodSupplyService.updateSchool(editingSchool.id, {
          name: name.trim(),
          address: address.trim(),
          district: district.trim(),
          studentCount: Number(students) || 800,
          kitchenCapacity: Number(capacity) || 1000,
          status: schoolStatus,
        });
        showToast(`Đã cập nhật thông tin ${name.trim()}.`, 'success');
      } else {
        if (!code.trim()) {
          showToast('Vui lòng nhập mã trường học.', 'error');
          setSaving(false);
          return;
        }
        await foodSupplyService.createSchool({
          code: code.trim(),
          name: name.trim(),
          address: address.trim(),
          district: district.trim(),
          studentCount: Number(students) || 800,
          kitchenCapacity: Number(capacity) || (Number(students) || 800) + 150,
        });
        showToast(`Đã thêm trường học ${name.trim()}.`, 'success');
      }
      setSchoolModalOpen(false);
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể lưu trường học.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={3} />;
  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải dữ liệu.'}
        onRetry={() => void load()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Suppliers Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Quản lý Nhà cung cấp & Hạn Chứng nhận VSATTP
            </h2>
          </div>
          {canManageSupplier ? (
            <button
              type="button"
              onClick={openCreateSupplier}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm Nhà cung cấp</span>
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Đơn vị cung ứng</th>
                <th className="px-4 py-3">Chứng nhận & Hiệu lực</th>
                <th className="px-4 py-3 text-right">Tuân thủ</th>
                <th className="px-4 py-3">Trạng thái</th>
                {canManageSupplier ? <th className="px-4 py-3 text-right">Thao tác</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(state.data ?? []).map((sup) => {
                const details = sup.certificationsDetail ?? [];
                return (
                  <tr key={sup.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{sup.name}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {sup.code} • MST: {sup.taxCode} • {sup.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {details.length > 0
                          ? details.map((cert) => {
                              const expired =
                                cert.expiryDate &&
                                new Date(cert.expiryDate).getTime() < Date.now();
                              return (
                                <span
                                  key={`${cert.name}-${cert.code}`}
                                  className={`rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums ${
                                    expired
                                      ? 'border-red-200 bg-red-50 text-[#B91C1C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                  title={`Mã: ${cert.code} — HSD: ${cert.expiryDate}`}
                                >
                                  {cert.name} (HSD: {formatDateVN(cert.expiryDate)})
                                </span>
                              );
                            })
                          : sup.certifications.map((cert) => (
                              <span
                                key={cert}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {cert}
                              </span>
                            ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                      {sup.complianceRate}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                      {sup.status === 'ACTIVE' ? (
                        <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[#15803D]">
                          Đủ điều kiện
                        </span>
                      ) : sup.status === 'WARNING' ? (
                        <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[#B45309]">
                          Nhắc nhở / Theo dõi
                        </span>
                      ) : (
                        <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[#B91C1C]">
                          Tạm đình chỉ
                        </span>
                      )}
                    </td>
                    {canManageSupplier ? (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditSupplier(sup)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sửa</span>
                          </button>
                          <select
                            aria-label={`Trạng thái ${sup.name}`}
                            value={sup.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                sup.id,
                                e.target.value as 'ACTIVE' | 'WARNING' | 'SUSPENDED',
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            <option value="ACTIVE">Đủ điều kiện</option>
                            <option value="WARNING">Đặt cảnh báo</option>
                            <option value="SUSPENDED">Đình chỉ</option>
                          </select>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Schools Directory */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Danh sách Trường học kết nối trên địa bàn ({schools.length})
          </h3>
          {canManageSchool ? (
            <button
              type="button"
              onClick={openCreateSchool}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm trường học mới</span>
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã trường</th>
                <th className="px-4 py-3">Tên trường học</th>
                <th className="px-4 py-3">Quận / Huyện</th>
                <th className="px-4 py-3 text-right">Học sinh bán trú</th>
                <th className="px-4 py-3 text-right">Công suất bếp</th>
                <th className="px-4 py-3">Trạng thái</th>
                {canManageSchool ? <th className="px-4 py-3 text-right">Thao tác</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schools.map((sch) => (
                <tr key={sch.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {sch.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{sch.name}</td>
                  <td className="px-4 py-3 text-slate-600">{sch.district}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(sch.studentCount)} HS
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600 tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(sch.kitchenCapacity)} suất
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                    {sch.status === 'INACTIVE' ? (
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-700">
                        Tạm ngưng
                      </span>
                    ) : (
                      <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[#15803D]">
                        Đang hoạt động
                      </span>
                    )}
                  </td>
                  {canManageSchool ? (
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditSchool(sch)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Chỉnh sửa</span>
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onOpenChange={setSupplierModalOpen}
        title={editingSupplier ? `Cập nhật ${editingSupplier.name}` : 'Thêm Nhà cung cấp mới'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã NCC *</label>
              <input
                type="text"
                disabled={Boolean(editingSupplier)}
                value={supCode}
                onChange={(e) => setSupCode(e.target.value)}
                placeholder="VD: NCC-05"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã số thuế *</label>
              <input
                type="text"
                value={supTax}
                onChange={(e) => setSupTax(e.target.value)}
                placeholder="0108829104"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Tên pháp nhân Nhà cung cấp *
              </label>
              <input
                type="text"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Công ty CP Thực phẩm Sạch..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Điện thoại</label>
              <input
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="0243 888 9999"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Địa chỉ *</label>
              <input
                type="text"
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                placeholder="Đông Anh, Hà Nội"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Danh mục Chứng nhận (VietGAP / ISO 22000 / HACCP) & Ngày hết hạn
              </span>
              <button
                type="button"
                onClick={() =>
                  setCertRows((prev) => [
                    ...prev,
                    { name: '', code: '', expiryDate: '2027-12-31' },
                  ])
                }
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                + Thêm chứng nhận
              </button>
            </div>
            {certRows.map((row, index) => (
              <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)),
                    )
                  }
                  placeholder="Tên (VD: VietGAP)"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={row.code}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) => (i === index ? { ...r, code: e.target.value } : r)),
                    )
                  }
                  placeholder="Số giấy CN"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="date"
                  value={row.expiryDate}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) =>
                        i === index ? { ...r, expiryDate: e.target.value } : r,
                      ),
                    )
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>Lưu Nhà cung cấp</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* School Modal */}
      <Modal
        open={schoolModalOpen}
        onOpenChange={setSchoolModalOpen}
        title={editingSchool ? `Cập nhật ${editingSchool.name}` : 'Thêm trường học mới'}
      >
        <form onSubmit={handleSaveSchool} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã trường *</label>
              <input
                type="text"
                disabled={Boolean(editingSchool)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: TH-KL-05"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Quận / Huyện *</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="VD: Đống Đa"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Tên trường *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Trường Tiểu học Kim Liên"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Địa chỉ *</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Số 17 Hoàng Tích Trí"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Số học sinh bán trú
              </label>
              <input
                type="number"
                value={students}
                onChange={(e) => setStudents(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Công suất bếp (suất)
              </label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            {editingSchool ? (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Trạng thái kết nối
                </label>
                <select
                  value={schoolStatus}
                  onChange={(e) => setSchoolStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="INACTIVE">Tạm ngưng hoạt động</option>
                </select>
              </div>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSchoolModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu trường học
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
