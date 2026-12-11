import { useState } from 'react';
import { Package, Minus, Plus, SlidersHorizontal, Pencil, Trash2, History } from 'lucide-react';
import { api } from '../api';
import type { Product } from '../types';
import { StatusBadge, errText, useToast } from '../ui';

interface Props {
  product: Product;
  onChanged: () => void;
  onAdjust: (p: Product) => void;
  onEdit: (p: Product) => void;
  onDelete: (p: Product) => void;
  onHistory: (p: Product) => void;
}

export default function ProductCard({ product: p, onChanged, onAdjust, onEdit, onDelete, onHistory }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function quick(kind: 'in' | 'out') {
    setBusy(true);
    try {
      await (kind === 'in' ? api.stockIn(p.id, 1) : api.stockOut(p.id, 1));
    } catch (e) { toast('error', errText(e)); } finally { setBusy(false); onChanged(); }
  }

  const bar = p.status === 'SIN_STOCK' ? 'bg-red-500' : p.status === 'STOCK_BAJO' ? 'bg-amber-500' : 'bg-emerald-500';
  const icon = 'rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500';

  return (
    <article className="card flex flex-col overflow-hidden">
      <div className={`h-1 ${bar}`} />
      <div className="flex gap-3 p-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
          {p.image_url ? <img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-cover" /> : <Package size={34} aria-label="Sin imagen" />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-bold text-brand-900" title={p.name}>{p.name}</h3>
          <p className="line-clamp-2 min-h-[2.25rem] text-xs text-slate-500">{p.description || 'Sin descripción'}</p>
          <div className="mt-1"><StatusBadge status={p.status} /></div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
        <div>
          <p className="text-3xl font-extrabold leading-none text-brand-900">{p.current_stock}</p>
          <p className="mt-1 text-xs text-slate-500">Mínimo: {p.minimum_stock}</p>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label={`Retirar una unidad de ${p.name}`} disabled={busy || p.current_stock === 0} onClick={() => quick('out')}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-200 transition hover:bg-red-100 disabled:opacity-40"><Minus size={18} /></button>
          <button aria-label="Modificar una cantidad específica" onClick={() => onAdjust(p)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><SlidersHorizontal size={15} />Cantidad</button>
          <button aria-label={`Agregar una unidad a ${p.name}`} disabled={busy} onClick={() => quick('in')}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 transition hover:bg-emerald-100 disabled:opacity-40"><Plus size={18} /></button>
        </div>
      </div>
      <div className="flex justify-end gap-1 border-t border-slate-100 px-3 py-1.5">
        <button className={icon} aria-label="Ver historial" title="Historial" onClick={() => onHistory(p)}><History size={17} /></button>
        <button className={icon} aria-label="Editar producto" title="Editar" onClick={() => onEdit(p)}><Pencil size={17} /></button>
        <button className={`${icon} hover:!text-red-600`} aria-label="Eliminar producto" title="Eliminar" onClick={() => onDelete(p)}><Trash2 size={17} /></button>
      </div>
    </article>
  );
}
