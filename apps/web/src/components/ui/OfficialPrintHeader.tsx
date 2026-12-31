import { formatDateVN } from '@/lib/formatters';

interface OfficialPrintHeaderProps {
  title: string;
  subtitle?: string;
  schoolName?: string;
  documentCode?: string;
  reportDate?: string;
}

export function OfficialPrintHeader({
  title,
  subtitle,
  schoolName = 'Trường học Bán trú — Hệ thống Giám sát FO',
  documentCode,
  reportDate,
}: OfficialPrintHeaderProps) {
  const dateLabel = reportDate
    ? formatDateVN(reportDate)
    : formatDateVN(new Date().toISOString());

  return (
    <div className="hidden print:block mb-5 border-b-2 border-slate-800 pb-4 text-slate-950">
      <div className="grid grid-cols-2 gap-4 text-center text-xs">
        <div>
          <p className="font-bold uppercase">{schoolName}</p>
          <p className="mt-0.5 text-[11px]">BỘ PHẬN BẾP ĂN BÁN TRÚ & Y TẾ</p>
          {documentCode ? (
            <p className="mt-1 font-mono text-[11px]">Số: {documentCode}</p>
          ) : null}
        </div>
        <div>
          <p className="font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
          <p className="font-semibold underline underline-offset-4">
            Độc lập - Tự do - Hạnh phúc
          </p>
          <p className="mt-1 italic text-[11px]">Ngày lập biểu mẫu: {dateLabel}</p>
        </div>
      </div>
      <div className="mt-4 text-center">
        <h1 className="text-base font-bold uppercase tracking-wide">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-xs italic">{subtitle}</p> : null}
      </div>
    </div>
  );
}

export function OfficialPrintSignatures() {
  return (
    <div className="hidden print:grid mt-8 grid-cols-3 gap-6 text-center text-xs text-slate-950">
      <div>
        <p className="font-bold uppercase">Bếp trưởng / Người lập</p>
        <p className="mt-1 italic text-[11px]">(Ký và ghi rõ họ tên)</p>
        <div className="h-16" />
      </div>
      <div>
        <p className="font-bold uppercase">Cán bộ Y tế học đường</p>
        <p className="mt-1 italic text-[11px]">(Ký và ghi rõ họ tên)</p>
        <div className="h-16" />
      </div>
      <div>
        <p className="font-bold uppercase">Ban giám hiệu duyệt</p>
        <p className="mt-1 italic text-[11px]">(Ký, ghi rõ họ tên & đóng dấu)</p>
        <div className="h-16" />
      </div>
    </div>
  );
}
