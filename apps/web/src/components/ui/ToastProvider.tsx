import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<readonly ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-3 top-3 z-[80] flex max-w-sm flex-col gap-2 sm:right-5 sm:top-5"
      >
        {items.map((item) => {
          const Icon =
            item.tone === 'error'
              ? AlertCircle
              : item.tone === 'info'
                ? Info
                : CheckCircle2;
          const toneStyle =
            item.tone === 'error'
              ? 'border-red-300 bg-white/95 text-[#991B1B]'
              : item.tone === 'info'
                ? 'border-blue-300 bg-white/95 text-[#1D4ED8]'
                : 'border-[#86EFAC] bg-white/95 text-[#14532D]';

          const barColor =
            item.tone === 'error'
              ? 'bg-[#B91C1C]'
              : item.tone === 'info'
                ? 'bg-[#1D4ED8]'
                : 'bg-[#15803D]';

          return (
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto animate-fo-toast-in relative overflow-hidden flex items-start gap-2.5 rounded-[18px] border px-4 py-3 pb-3.5 text-xs font-semibold shadow-xl backdrop-blur-xl ${toneStyle}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 leading-relaxed text-slate-900">
                {item.message}
              </span>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => dismiss(item.id)}
                className="rounded-full p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                aria-hidden="true"
                className={`animate-fo-toast-progress absolute bottom-0 left-0 right-0 h-[3px] ${barColor}`}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
