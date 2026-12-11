import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardList } from 'lucide-react';
import { api } from '../api';
import type { MovementPage, Product } from '../types';
import { EmptyState, MovementBadge, Spinner, errText, fmtDate } from '../ui';

export default function History({ tick, initialProductId }: { tick: number; initialProductId?: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState(initialProductId ?? '');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MovementPage | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { api.products().then(setProducts).catch(() => {}); }, [tick]);
  useEffect(() => { setProductId(initialProductId ?? ''); setPage(1); }, [initialProductId]);

  const load = useCallback(async () => {
    try {
      setData(await api.movements({
        product_id: productId, type, page,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : '',
        to: to ? new Date(`${to}T23:59:59.999`).toISOString() : '',
      }));
      setError('');
    } catch (e) { setError(errText(e)); }
  }, [productId, type, from, to, page]);
  useEffect(() => { load(); }, [load, tick]);

  const set = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const filtered = Boolean(productId || type || from || to);

  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-extrabold text-brand-900">Historial</h1><p className="text-sm text-slate-500">Todos los movimientos de inventario, del más reciente al más antiguo.</p></div>
      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className="label" htmlFor="fp">Producto</label>
          <select id="fp" className="input" value={productId} onChange={(e) => set(setProductId)(e.target.value)}>
            <option value="">Todos</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="ft">Tipo de movimiento</label>
          <select id="ft" className="input" value={type} onChange={(e) => set(setType)(e.target.value)}>
            <option value="">Todos</option><option value="ENTRADA">Entrada</option><option value="SALIDA">Salida</option><option value="AJUSTE">Ajuste</option>
          </select></div>
        <div><label className="label" htmlFor="fd">Desde</label><input id="fd" type="date" className="input" value={from} max={to || undefined} onChange={(e) => set(setFrom)(e.target.value)} /></div>
        <div><label className="label" htmlFor="fh">Hasta</label><input id="fh" type="date" className="input" value={to} min={from || undefined} onChange={(e) => set(setTo)(e.target.value)} /></div>
        {filtered && <button className="text-left text-sm font-semibold text-brand-600 hover:underline sm:col-span-2 lg:col-span-4" onClick={() => { setProductId(''); setType(''); setFrom(''); setTo(''); setPage(1); }}>Limpiar filtros</button>}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error} <button className="underline" onClick={load}>Reintentar</button></p>}
      {!data && !error && <Spinner />}
      {data && data.items.length === 0 && <EmptyState icon={<ClipboardList size={40} />} title={filtered ? 'Sin movimientos con esos filtros' : 'Aún no hay movimientos'} hint={filtered ? 'Prueba con otro producto, tipo o rango de fechas.' : 'Cada entrada, salida o ajuste quedará registrado aquí.'} />}
      {data && data.items.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                <tr><th className="px-4 py-3">Fecha y hora</th><th className="px-4 py-3">Producto</th><th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Cantidad</th><th className="px-4 py-3 text-right">Stock anterior</th><th className="px-4 py-3 text-right">Stock resultante</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{fmtDate(m.created_at)}</td>
                    <td className="px-4 py-3 font-semibold">{m.product_name}</td>
                    <td className="px-4 py-3"><MovementBadge type={m.movement_type} /></td>
                    <td className={`px-4 py-3 text-right font-bold ${m.movement_type === 'ENTRADA' ? 'text-emerald-600' : m.movement_type === 'SALIDA' ? 'text-red-600' : 'text-brand-600'}`}>
                      {m.movement_type === 'ENTRADA' ? '+' : m.movement_type === 'SALIDA' ? '−' : '±'}{m.quantity}</td>
                    <td className="px-4 py-3 text-right text-slate-500">{m.previous_stock}</td>
                    <td className="px-4 py-3 text-right font-bold text-brand-900">{m.resulting_stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
            <span>{data.total} movimiento{data.total !== 1 ? 's' : ''}</span>
            <div className="flex items-center gap-2">
              <button className="btn-ghost !px-2 !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={16} /></button>
              <span>Página {page} de {pages}</span>
              <button className="btn-ghost !px-2 !py-1" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Página siguiente"><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
