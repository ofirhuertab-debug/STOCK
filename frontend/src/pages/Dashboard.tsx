import { useCallback, useEffect, useState } from 'react';
import { Boxes, Layers, AlertTriangle, PackageX, Activity } from 'lucide-react';
import { api } from '../api';
import type { Dashboard as Data } from '../types';
import { EmptyState, MovementBadge, Spinner, errText, fmtDate } from '../ui';

export default function Dashboard({ tick, go }: { tick: number; go: (p: 'low' | 'history') => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setD(await api.dashboard()); setError(''); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  if (error && !d) return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error} <button className="underline" onClick={load}>Reintentar</button></p>;
  if (!d) return <Spinner />;

  const cards = [
    { label: 'Productos registrados', value: d.total_products, icon: Boxes, tone: 'bg-brand-50 text-brand-600' },
    { label: 'Unidades disponibles', value: d.total_units, icon: Layers, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Con stock bajo', value: d.low_stock, icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600', onClick: () => go('low') },
    { label: 'Sin stock', value: d.out_of_stock, icon: PackageX, tone: 'bg-red-50 text-red-600', onClick: () => go('low') },
  ];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-extrabold text-brand-900">Panel</h1><p className="text-sm text-slate-500">Resumen del inventario en tiempo real.</p></div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone, onClick }) => (
          <button key={label} onClick={onClick} disabled={!onClick} className={`card p-4 text-left ${onClick ? 'transition hover:border-brand-100 hover:shadow-md' : 'cursor-default'}`}>
            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div>
            <p className="text-3xl font-extrabold text-brand-900">{value.toLocaleString('es-PE')}</p>
            <p className="text-sm text-slate-500">{label}</p>
          </button>
        ))}
      </div>
      <section className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="font-bold text-brand-900">Actividad reciente</h2>
          <button className="text-sm font-semibold text-brand-600 hover:underline" onClick={() => go('history')}>Ver historial completo</button>
        </div>
        {d.recent_movements.length === 0
          ? <div className="p-4"><EmptyState icon={<Activity size={36} />} title="Sin movimientos todavía" hint="Los movimientos aparecerán aquí cuando agregues o retires stock." /></div>
          : <ul className="divide-y divide-slate-100">
              {d.recent_movements.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <MovementBadge type={m.movement_type} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{m.product_name}</p><p className="text-xs text-slate-500">{fmtDate(m.created_at)}</p></div>
                  <p className="text-right text-sm"><span className="font-bold">{m.quantity}</span> <span className="text-slate-400">· {m.previous_stock} → {m.resulting_stock}</span></p>
                </li>
              ))}
            </ul>}
      </section>
    </div>
  );
}
