import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, X, Loader2 } from 'lucide-react';
import type { MovementType, Status } from './types';

// ---------- Notificaciones ----------
interface Toast { id: number; kind: 'ok' | 'error'; text: string }
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, kind, text }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-96" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role="status"
            className={`animate-slide flex items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${t.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
            {t.kind === 'ok' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertTriangle size={18} className="mt-0.5 shrink-0" />}
            <span className="flex-1">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Modal ----------
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="animate-pop max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-brand-900">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const Spinner = ({ label = 'Cargando…' }: { label?: string }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} />{label}</div>
);

export const EmptyState = ({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) => (
  <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
    <div className="text-brand-500">{icon}</div>
    <p className="font-bold text-brand-900">{title}</p>
    {hint && <p className="max-w-sm text-sm text-slate-500">{hint}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
);

// ---------- Estados ----------
const STATUS: Record<Status, { text: string; cls: string }> = {
  NORMAL: { text: 'Normal', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  STOCK_BAJO: { text: 'Stock bajo', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  SIN_STOCK: { text: 'Sin stock', cls: 'bg-red-50 text-red-700 ring-red-200' },
};
export const StatusBadge = ({ status }: { status: Status }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${STATUS[status].cls}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS[status].text}
  </span>
);

const MOVE: Record<MovementType, { text: string; cls: string }> = {
  ENTRADA: { text: 'Entrada', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  SALIDA: { text: 'Salida', cls: 'bg-red-50 text-red-700 ring-red-200' },
  AJUSTE: { text: 'Ajuste', cls: 'bg-brand-50 text-brand-600 ring-brand-100' },
};
export const MovementBadge = ({ type }: { type: MovementType }) => (
  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${MOVE[type].cls}`}>{MOVE[type].text}</span>
);

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
export const errText = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');
