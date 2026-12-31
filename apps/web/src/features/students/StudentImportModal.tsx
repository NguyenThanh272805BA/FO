import { Download, Loader2, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { BulkImportResult } from '@/types/api';

interface StudentImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolId: string;
  onImported: () => Promise<void> | void;
}

function downloadCsvTemplate() {
  const bom = '\uFEFF';
  const csv = `${bom}student_code,full_name,class_name,grade_group,allergens,dietary_notes\nHS-DD-0501,Nguyễn Minh Anh,5A1,Khối 1 – 5 (Bán trú),"Hải sản;Đậu phộng",Không dùng tôm cua\nHS-DD-0502,Phạm Hoàng Long,5A2,Khối 1 – 5 (Bán trú),,Ăn bình thường\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mau-import-hoc-sinh-fo.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function parseCsvRows(text: string) {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    return {
      studentCode: cols[0] ?? '',
      fullName: cols[1] ?? '',
      className: cols[2] ?? '',
      gradeGroup: cols[3] || 'Khối Bán trú',
      allergens: (cols[4] ?? '')
        .split(/[;|]/)
        .map((x) => x.trim())
        .filter(Boolean),
      dietaryNotes: cols[5] ?? '',
    };
  });
}

export function StudentImportModal({
  open,
  onOpenChange,
  schoolId,
  onImported,
}: StudentImportModalProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkImportResult | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (rows.length === 0) {
        showToast('Tệp CSV không có dòng dữ liệu hợp lệ.', 'error');
        return;
      }
      const res = await foodSupplyService.importStudents(schoolId, rows);
      setResult(res);
      showToast(`Đã nhập ${res.importedCount} học sinh (bỏ qua ${res.skippedCount}).`);
      await onImported();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi nhập CSV.', 'error');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) setResult(null);
        onOpenChange(next);
      }}
      title="Nhập danh sách học sinh hàng loạt (CSV / Excel)"
      description="Tải tệp mẫu, điền danh sách học sinh & dị ứng (nhiều dị ứng cách nhau dấu chấm phẩy ;) rồi tải lên."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Tải tệp CSV mẫu</span>
          </button>

          <label className="fo-press-fx inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Chọn tệp CSV để nhập</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleFile(e)}
              className="sr-only"
            />
          </label>
        </div>

        {result ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
            <p className="font-bold text-slate-950">
              Kết quả nhập: <span className="text-[#15803D]">{result.importedCount} thành công</span>{' '}
              • <span className="text-[#B45309]">{result.skippedCount} bỏ qua</span>
            </p>
            {result.errors.length > 0 ? (
              <ul className="max-h-32 overflow-y-auto space-y-1 text-[#B91C1C]">
                {result.errors.map((err, i) => (
                  <li key={i}>• {err}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
