import { useCallback, useEffect, useState } from 'react';
import { PackagePlus, PackageSearch, CheckCircle2, Search } from 'lucide-react';
import { api } from '../api';
import type { Product } from '../types';
import ProductCard from '../components/ProductCard';
import ProductForm from '../components/ProductForm';
import StockModal from '../components/StockModal';
import { EmptyState, Modal, Spinner, errText, useToast } from '../ui';

interface Props { mode: 'all' | 'low'; tick: number; onChanged: () => void; onHistory: (p: Product) => void }

export default function Products({ mode, tick, onChanged, onHistory }: Props) {
  const toast = useToast();
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<{ product?: Product } | null>(null);
  const [stock, setStock] = useState<Product | null>(null);
  const [del, setDel] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    try {
      setItems(mode === 'low' ? await api.lowStock() : await api.products(q));
      setError('');
    } catch (e) { setError(errText(e)); }
  }, [mode, q]);
  useEffect(() => { load(); }, [load, tick]);

  async function remove() {
    if (!del) return;
    setDeleting(true);
    try { await api.deleteProduct(del.id); toast('ok', 'Producto eliminado. Su historial se conserva.'); setDel(null); onChanged(); }
    catch (e) { toast('error', errText(e)); } finally { setDeleting(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-900">{mode === 'low' ? 'Stock bajo' : 'Productos'}</h1>
          <p className="text-sm text-slate-500">{mode === 'low' ? 'Productos que necesitan reposición.' : 'Controla las existencias de cada producto.'}</p>
        </div>
        {mode === 'all' && (
          <div className="flex gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" placeholder="Buscar por nombre" aria-label="Buscar productos por nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <button className="btn-primary shrink-0" onClick={() => setForm({})}><PackagePlus size={18} /><span className="hidden sm:inline">Nuevo producto</span><span className="sm:hidden">Nuevo</span></button>
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error} <button className="underline" onClick={load}>Reintentar</button></p>}
      {!items && !error && <Spinner />}
      {items && items.length === 0 && (mode === 'low'
        ? <EmptyState icon={<CheckCircle2 size={40} />} title="Todo en orden" hint="Ningún producto está por debajo de su stock mínimo." />
        : q
          ? <EmptyState icon={<PackageSearch size={40} />} title="Sin resultados" hint={`No hay productos que coincidan con “${q}”.`} />
          : <EmptyState icon={<PackagePlus size={40} />} title="Aún no hay productos" hint="Crea tu primer producto para empezar a controlar su stock." action={<button className="btn-primary" onClick={() => setForm({})}>Crear producto</button>} />)}
      {items && items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} onChanged={() => { onChanged(); }} onAdjust={setStock} onEdit={(x) => setForm({ product: x })} onDelete={setDel} onHistory={onHistory} />
          ))}
        </div>
      )}

      {form && <ProductForm product={form.product} onClose={() => setForm(null)} onSaved={onChanged} />}
      {stock && <StockModal product={stock} onClose={() => setStock(null)} onDone={onChanged} />}
      {del && (
        <Modal title="Eliminar producto" onClose={() => setDel(null)}>
          <p className="text-sm text-slate-600">¿Eliminar <b>{del.name}</b>? Dejará de aparecer en el inventario, pero sus movimientos se conservan en el historial.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setDel(null)}>Cancelar</button>
            <button className="btn-danger" disabled={deleting} onClick={remove}>{deleting ? 'Eliminando…' : 'Eliminar'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
