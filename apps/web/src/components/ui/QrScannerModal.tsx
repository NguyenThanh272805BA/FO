import { Camera, QrCode, Search, VideoOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
}

export function extractBatchCodeFromQr(raw: string): string {
  const trimmed = raw.trim();
  const traceMatch = trimmed.match(/\/trace\/([A-Za-z0-9_-]+)/i);
  if (traceMatch?.[1]) {
    return decodeURIComponent(traceMatch[1]).toUpperCase();
  }
  const codeMatch = trimmed.match(/(LO-\d{4}-\d{3,6})/i);
  if (codeMatch?.[1]) {
    return codeMatch[1].toUpperCase();
  }
  return trimmed.toUpperCase();
}

interface QrScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (batchCode: string) => void;
  title?: string;
  description?: string;
}

export function QrScannerModal({
  open,
  onOpenChange,
  onDetected,
  title = 'Quét mã QR lô thực phẩm',
  description = 'Đưa tem QR trên thùng bảo ôn / bao bì vào khung camera hoặc nhập trực tiếp mã lô.',
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [cameraState, setCameraState] = useState<'idle' | 'active' | 'unsupported' | 'error'>(
    'idle',
  );
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleSuccess = useCallback(
    (rawValue: string) => {
      const code = extractBatchCodeFromQr(rawValue);
      if (!code) return;
      stopCamera();
      onDetected(code);
      onOpenChange(false);
    },
    [onDetected, onOpenChange, stopCamera],
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraState('idle');
      setCameraMsg(null);
      setManualCode('');
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('unsupported');
        setCameraMsg('Trình duyệt hiện tại không hỗ trợ truy cập camera. Hãy nhập mã lô bên dưới.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraState('active');

        const win = window as WindowWithBarcodeDetector;
        if (win.BarcodeDetector) {
          const detector = new win.BarcodeDetector({ formats: ['qr_code'] });
          const scanLoop = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              const first = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
              if (first?.rawValue) {
                handleSuccess(first.rawValue);
                return;
              }
            } catch {
              // ignore transient frame decode errors
            }
            rafRef.current = requestAnimationFrame(() => {
              void scanLoop();
            });
          };
          rafRef.current = requestAnimationFrame(() => {
            void scanLoop();
          });
        } else {
          setCameraMsg(
            'Camera đã bật. Trình duyệt này chưa hỗ trợ tự giải mã QR gốc — bạn có thể nhập hoặc dán mã lô trực tiếp bên dưới.',
          );
        }
      } catch {
        if (!cancelled) {
          setCameraState('error');
          setCameraMsg(
            'Không thể mở camera (chưa cấp quyền hoặc thiết bị không có camera). Vui lòng nhập mã lô trực tiếp.',
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, handleSuccess, stopCamera]);

  const handleManualSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleSuccess(manualCode);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 aspect-[4/3] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
          />

          {cameraState === 'active' ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-44 w-44 rounded-2xl border-2 border-[#22C55E] shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 p-5 text-center text-white">
              {cameraState === 'idle' ? (
                <Camera className="h-8 w-8 animate-pulse text-[#22C55E]" aria-hidden="true" />
              ) : (
                <VideoOff className="h-8 w-8 text-amber-300" aria-hidden="true" />
              )}
              <p className="text-xs leading-relaxed text-slate-200">
                {cameraMsg ?? 'Đang kết nối camera quét mã QR...'}
              </p>
            </div>
          )}
        </div>

        {cameraState === 'active' && cameraMsg ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-[#B45309]">
            {cameraMsg}
          </p>
        ) : null}

        <form onSubmit={handleManualSubmit} className="space-y-2.5 border-t border-slate-200 pt-3">
          <label
            htmlFor="manual-qr-code-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
          >
            <QrCode className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <span>Hoặc nhập / dán mã lô QR (hỗ trợ máy quét cầm tay)</span>
          </label>
          <div className="flex gap-2">
            <input
              id="manual-qr-code-input"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="VD: LO-2026-0891 hoặc đường dẫn /trace/..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm font-mono text-slate-900"
            />
            <button
              type="submit"
              className="fo-press-fx inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tra cứu</span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
