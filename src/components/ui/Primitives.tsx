import React, { Component, createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextValue {
  notify: (type: ToastType, title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastType, title: string, message?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const remove = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => {
          const styles: Record<ToastType, { bg: string; border: string; icon: React.ReactNode }> = {
            success: {
              bg: 'bg-[#FFFFFF]',
              border: 'border-[#16A36A]/30',
              icon: <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />,
            },
            error: {
              bg: 'bg-[#FFFFFF]',
              border: 'border-[#DC5353]/35',
              icon: <AlertCircle className="w-4 h-4 text-[#DC5353] shrink-0 mt-0.5" />,
            },
            warning: {
              bg: 'bg-[#FFFFFF]',
              border: 'border-[#E9A23B]/40',
              icon: <AlertTriangle className="w-4 h-4 text-[#E9A23B] shrink-0 mt-0.5" />,
            },
            info: {
              bg: 'bg-[#FFFFFF]',
              border: 'border-[#635BFF]/30',
              icon: <Info className="w-4 h-4 text-[#635BFF] shrink-0 mt-0.5" />,
            },
          };
          const s = styles[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border ${s.bg} ${s.border} shadow-lg transition-all duration-200`}
            >
              {s.icon}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#182230] leading-tight">{t.title}</p>
                {t.message && <p className="text-xs text-[#667085] mt-1 leading-snug">{t.message}</p>}
              </div>
              <button
                onClick={() => remove(t.id)}
                className="text-[#98A2B3] hover:text-[#182230] p-0.5 rounded"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101828]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-[#E7EAF0] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E7EAF0]">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#182230]">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-[#667085] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:text-[#182230] hover:bg-[#F6F8FC] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white border border-[#E7EAF0] rounded-xl">
      <div className="w-11 h-11 rounded-xl bg-[#F6F8FC] border border-[#E7EAF0] flex items-center justify-center text-[#667085] mb-3.5">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#182230]">{title}</h3>
      <p className="text-xs text-[#667085] max-w-sm mt-1 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function StatusIndicator({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'error' | 'neutral' | 'indigo';
  label: string;
}) {
  const map = {
    success: 'text-[#16A36A]',
    warning: 'text-[#B57514]',
    error: 'text-[#DC5353]',
    neutral: 'text-[#667085]',
    indigo: 'text-[#635BFF]',
  };
  const icons = {
    success: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    warning: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
    error: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
    neutral: <Info className="w-3.5 h-3.5 shrink-0" />,
    indigo: <Info className="w-3.5 h-3.5 shrink-0" />,
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${map[tone]}`}>
      {icons[tone]}
      <span>{label}</span>
    </span>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-[#E7EAF0] rounded-xl p-4 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 bg-[#F6F8FC] rounded-lg animate-pulse" />
      ))}
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // plain string message
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F8FC] p-6">
          <div className="max-w-md w-full bg-white border border-[#E7EAF0] rounded-2xl p-6 text-center">
            <div className="w-11 h-11 rounded-xl bg-[#FDECEC] text-[#DC5353] flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-[#182230]">Something interrupted BizPilot AI</h2>
            <p className="text-xs text-[#667085] mt-1.5 leading-relaxed">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-xs font-medium text-white bg-[#101828] hover:bg-[#16243A] rounded-lg transition-colors"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
