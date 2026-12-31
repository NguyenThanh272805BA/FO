import { CheckCircle2, Loader2, Sparkles, Upload } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { CreateBatchPayload, FoodBatch } from '@/types/batch';
import type {
  FoodCategoryRecord,
  PurchaseOrder,
  SchoolRecord,
  SupplierRecord,
} from '@/types/order';
import type { DeliveryDriverOption } from '@/types/role';

interface BatchFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CreateBatchPayload) => Promise<void>;
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
  orders?: readonly PurchaseOrder[];
  initialOrder?: PurchaseOrder | null;
  editingBatch?: FoodBatch | null;
}

interface FormErrors {
  foodName?: string;
  categoryId?: string;
  supplierId?: string;
  schoolId?: string;
  originLocation?: string;
  quantity?: string;
  totalValueVnd?: string;
  expiryDate?: string;
  certificateNumber?: string;
  server?: string;
}

export function BatchFormModal({
  open,
  onOpenChange,
  onSubmit,
  schools,
  suppliers,
  categories,
  orders = [],
  initialOrder = null,
  editingBatch = null,
}: BatchFormModalProps) {
  const [foodName, setFoodName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [schoolId, setSchoolId] = useState(schools[0]?.id ?? '');
  const [orderId, setOrderId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [drivers, setDrivers] = useState<readonly DeliveryDriverOption[]>([]);
  const [originLocation, setOriginLocation] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<CreateBatchPayload['unit']>(
    categories[0]?.defaultUnit ?? 'kg',
  );
  const [totalValueVnd, setTotalValueVnd] = useState('');
  const [temperatureC, setTemperatureC] = useState('2.8');
  const [expiryDate, setExpiryDate] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [extractingAi, setExtractingAi] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    void foodSupplyService
      .listDrivers()
      .then((list) => {
        setDrivers(list);
        if (list[0]) {
          setDriverId((prev) => prev || list[0].id);
        }
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setAiNote(null);

    if (editingBatch) {
      setFoodName(editingBatch.foodName);
      setCategoryId(editingBatch.categoryId);
      setSupplierId(editingBatch.supplierId);
      setSchoolId(editingBatch.schoolId);
      setOrderId(editingBatch.orderId ?? '');
      setDriverId(editingBatch.assignedDeliveryUserId ?? '');
      setOriginLocation(editingBatch.originLocation);
      setQuantity(String(editingBatch.quantity));
      setUnit(editingBatch.unit);
      setTotalValueVnd(String(editingBatch.totalValueVnd));
      setTemperatureC(String(editingBatch.temperatureC ?? 2.8));
      setExpiryDate(editingBatch.expiryDate.slice(0, 10));
      setCertificateNumber(editingBatch.certificateNumber);
      setAttachmentUrl(editingBatch.attachmentUrl ?? '');
      setOcrText('');
      return;
    }

    if (initialOrder) {
      setOrderId(initialOrder.id);
      setSchoolId(initialOrder.schoolId);
      setSupplierId(initialOrder.supplierId);
      const firstItem = initialOrder.items?.[0];
      if (firstItem) {
        setFoodName(firstItem.foodName);
        if (firstItem.categoryId) setCategoryId(firstItem.categoryId);
        setQuantity(String(firstItem.quantity));
        setUnit(firstItem.unit);
        setTotalValueVnd(String(firstItem.lineTotalVnd || initialOrder.totalAmountVnd));
      } else {
        setFoodName('');
        setTotalValueVnd(String(initialOrder.totalAmountVnd));
      }
      setOriginLocation('');
      setExpiryDate('');
      setCertificateNumber('');
      setAttachmentUrl('');
      setOcrText('');
      return;
    }

    // Fresh create mode: reset all stale fields from previous edit/order sessions
    const defaultCat = categories[0];
    setFoodName('');
    setCategoryId(defaultCat?.id ?? '');
    setSupplierId(suppliers[0]?.id ?? '');
    setSchoolId(schools[0]?.id ?? '');
    setOrderId('');
    setOriginLocation('');
    setQuantity('');
    setUnit(defaultCat?.defaultUnit ?? 'kg');
    setTotalValueVnd('');
    setTemperatureC(
      defaultCat && defaultCat.storageTempMin !== null && defaultCat.storageTempMax !== null
        ? String(Math.round(((defaultCat.storageTempMin + defaultCat.storageTempMax) / 2) * 10) / 10)
        : '2.8',
    );
    setExpiryDate('');
    setCertificateNumber('');
    setAttachmentUrl('');
    setOcrText('');
  }, [open, editingBatch, initialOrder, categories, suppliers, schools]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const saved = await foodSupplyService.uploadFile(file);
      setAttachmentUrl(saved.url);
      if (saved.extractedTextSnippet) {
        setOcrText(saved.extractedTextSnippet);
      }
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        server: err instanceof Error ? err.message : 'Không thể tải tệp chứng từ.',
      }));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAiExtract = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractingAi(true);
    setAiNote(null);
    try {
      const base64Data = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          resolve(result.includes(',') ? result.split(',')[1] ?? '' : '');
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      const res = await foodSupplyService.extractDocumentWithAi({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data: base64Data || undefined,
        rawText: ocrText || file.name,
      });
      const f = res.extracted;
      if (f.foodName && !foodName) setFoodName(f.foodName);
      if (f.certificateNumber) setCertificateNumber(f.certificateNumber);
      if (f.quantity && f.quantity > 0) setQuantity(String(f.quantity));
      if (f.unit) setUnit(f.unit);
      if (f.expiryDate) setExpiryDate(f.expiryDate.slice(0, 10));
      if (f.originLocation && !originLocation) setOriginLocation(f.originLocation);
      setAiNote(
        `${res.note} (Nguồn: ${res.provider === 'GEMINI_API' ? 'Gemini AI API' : 'Bộ trích xuất nội bộ'}, độ tin cậy ${res.confidence}%).`,
      );
    } catch (err) {
      setAiNote(
        err instanceof Error
          ? err.message
          : 'Không thể tự trích xuất chứng từ. Bạn có thể nhập thủ công.',
      );
    } finally {
      setExtractingAi(false);
      e.target.value = '';
    }
  };

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};
    if (foodName.trim().length < 3) {
      nextErrors.foodName = 'Vui lòng nhập tên thực phẩm (tối thiểu 3 ký tự).';
    }
    if (!categoryId) {
      nextErrors.categoryId = 'Vui lòng chọn nhóm thực phẩm.';
    }
    if (!supplierId) {
      nextErrors.supplierId = 'Vui lòng chọn nhà cung cấp.';
    }
    if (!schoolId) {
      nextErrors.schoolId = 'Vui lòng chọn trường tiếp nhận.';
    }
    if (originLocation.trim().length < 3) {
      nextErrors.originLocation = 'Vui lòng nhập địa điểm xuất xứ / vùng trồng.';
    }
    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      nextErrors.quantity = 'Số lượng phải lớn hơn 0.';
    }
    const parsedVal = Number(totalValueVnd);
    if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
      nextErrors.totalValueVnd = 'Giá trị lô hàng phải lớn hơn 0 VND.';
    }
    if (!expiryDate) {
      nextErrors.expiryDate = 'Vui lòng chọn hạn sử dụng.';
    }
    if (certificateNumber.trim().length < 3) {
      nextErrors.certificateNumber = 'Vui lòng nhập mã chứng từ kiểm định / VSATTP.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit({
        foodName: foodName.trim(),
        categoryId,
        supplierId,
        schoolId,
        orderId: orderId || null,
        assignedDeliveryUserId: driverId || null,
        originLocation: originLocation.trim(),
        quantity: Number(quantity),
        unit,
        totalValueVnd: Number(totalValueVnd),
        temperatureC: temperatureC !== '' ? Number(temperatureC) : null,
        expiryDate: new Date(`${expiryDate}T18:00:00`).toISOString(),
        certificateNumber: certificateNumber.trim(),
        attachmentUrl: attachmentUrl || null,
        ocrText: ocrText || undefined,
      });
      if (!editingBatch) {
        setFoodName('');
        setOriginLocation('');
        setQuantity('');
        setTotalValueVnd('');
        setExpiryDate('');
        setCertificateNumber('');
        setAttachmentUrl('');
        setOcrText('');
      }
      setErrors({});
      onOpenChange(false);
    } catch (error) {
      setErrors({
        server: error instanceof Error ? error.message : 'Không thể lưu lô hàng.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeCategory = categories.find((c) => c.id === categoryId);
  const eligibleOrders = orders.filter(
    (o) => o.status === 'APPROVED' || o.status === 'DELIVERING',
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editingBatch ? `Chỉnh sửa lô ${editingBatch.batchCode}` : 'Tạo lô hàng thực phẩm & Đối soát AI'}
      description="Hệ thống tự động kiểm tra ngưỡng nhiệt độ, hạn sử dụng theo danh mục và đối soát chứng từ OCR."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.server ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
            {errors.server}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="foodName" className="block text-xs font-semibold text-slate-700">
              Tên thực phẩm <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="foodName"
              type="text"
              value={foodName}
              onChange={(e) => setFoodName(e.target.value)}
              placeholder="Ví dụ: Ức gà phi lê tươi sạch chuẩn VietGAP"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            {errors.foodName ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.foodName}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="categoryId" className="block text-xs font-semibold text-slate-700">
              Nhóm thực phẩm chuẩn <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="categoryId"
              value={categoryId}
              disabled={Boolean(editingBatch)}
              onChange={(e) => {
                setCategoryId(e.target.value);
                const found = categories.find((c) => c.id === e.target.value);
                if (found) {
                  setUnit(found.defaultUnit);
                  if (found.storageTempMin !== null && found.storageTempMax !== null) {
                    setTemperatureC(
                      String(Math.round(((found.storageTempMin + found.storageTempMax) / 2) * 10) / 10),
                    );
                  }
                }
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {activeCategory ? (
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Chuẩn:{' '}
                {activeCategory.storageTempMin !== null && activeCategory.storageTempMax !== null
                  ? `${activeCategory.storageTempMin}°C..${activeCategory.storageTempMax}°C`
                  : 'Nhiệt độ phòng'}{' '}
                • HSD ≥ {activeCategory.minShelfLifeDays} ngày
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="schoolId" className="block text-xs font-semibold text-slate-700">
              Trường tiếp nhận <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="schoolId"
              value={schoolId}
              disabled={Boolean(editingBatch)}
              onChange={(e) => setSchoolId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="supplierId" className="block text-xs font-semibold text-slate-700">
              Nhà cung cấp <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="supplierId"
              value={supplierId}
              disabled={Boolean(editingBatch)}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} ({sup.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Liên kết Đơn đặt hàng (tùy chọn)
            </label>
            <select
              value={orderId}
              onChange={(e) => {
                const nextOrdId = e.target.value;
                setOrderId(nextOrdId);
                const ord = eligibleOrders.find((o) => o.id === nextOrdId);
                if (ord) {
                  setSchoolId(ord.schoolId);
                  setSupplierId(ord.supplierId);
                }
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">— Xuất lô độc lập —</option>
              {eligibleOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderCode} • {o.schoolName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Phân công Tài xế xe lạnh
            </label>
            <select
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.vehiclePlate ?? 'Xe bảo ôn'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Nhiệt độ xuất kho (°C)
            </label>
            <input
              type="number"
              step="0.1"
              value={temperatureC}
              onChange={(e) => setTemperatureC(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="originLocation" className="block text-xs font-semibold text-slate-700">
              Nguồn gốc / Vùng sản xuất <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="originLocation"
              type="text"
              value={originLocation}
              onChange={(e) => setOriginLocation(e.target.value)}
              placeholder="Ví dụ: Trang trại An Phú, Đông Anh, Hà Nội"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            {errors.originLocation ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.originLocation}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="quantity" className="block text-xs font-semibold text-slate-700">
              Số lượng & Đơn vị <span className="text-[#B91C1C]">*</span>
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="quantity"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900"
              />
              <select
                aria-label="Đơn vị tính"
                value={unit}
                onChange={(e) => setUnit(e.target.value as CreateBatchPayload['unit'])}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
              >
                <option value="kg">kg</option>
                <option value="lít">lít</option>
                <option value="suất">suất</option>
                <option value="lô">lô</option>
              </select>
            </div>
            {errors.quantity ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.quantity}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="totalValueVnd" className="block text-xs font-semibold text-slate-700">
              Tổng giá trị (VND) <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="totalValueVnd"
              type="number"
              min={1000}
              step={1000}
              value={totalValueVnd}
              onChange={(e) => setTotalValueVnd(e.target.value)}
              placeholder="0"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900"
            />
            {errors.totalValueVnd ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.totalValueVnd}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="expiryDate" className="block text-xs font-semibold text-slate-700">
              Hạn sử dụng <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="expiryDate"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900"
            />
            {errors.expiryDate ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.expiryDate}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="certificateNumber"
              className="block text-xs font-semibold text-slate-700"
            >
              Số chứng từ VSATTP / VietGAP <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="certificateNumber"
              type="text"
              value={certificateNumber}
              onChange={(e) => setCertificateNumber(e.target.value)}
              placeholder="VD: KD-TY-2026-99180"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            {errors.certificateNumber ? (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.certificateNumber}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Đính kèm ảnh/PDF chứng từ gốc (hỗ trợ AI OCR tự động)
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                )}
                <span>{uploading ? 'Đang tải lên...' : 'Chọn tệp JPG / PNG / PDF'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-100">
                {extractingAi ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{extractingAi ? 'Đang đọc chứng từ...' : 'Tự điền từ ảnh/PDF (AI)'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
                  onChange={(e) => void handleAiExtract(e)}
                  className="sr-only"
                />
              </label>
              {attachmentUrl ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Đã đính kèm chứng từ ({attachmentUrl.split('/').pop()})</span>
                </span>
              ) : (
                <span className="text-xs text-slate-500">Tối đa 5 MB</span>
              )}
            </div>
            {aiNote ? (
              <p className="mt-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] font-medium text-[#14532D]">
                {aiNote}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting || uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            <span>{isSubmitting ? 'Đang lưu...' : editingBatch ? 'Cập nhật lô hàng' : 'Lưu lô hàng'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
