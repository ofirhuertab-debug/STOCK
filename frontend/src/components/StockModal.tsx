import { useState } from 'react';
import { api } from '../api';
import type { Product } from '../types';
import { Modal, errText, useToast } from '../ui';

type Mode = 'add' | 'remove' | 'set';
const MODES: { id: Mode; label: string }[] = [
  { id: 'add', label: 'Agregar' }, { id: 'remove', label: 'Retirar' }, { id: 'set', label: 'Corregir' },
];

export default function StockModal({ product, onClose, onDone }: { product: Product; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('add');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');

  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n);
  let error = '';
  let result = product.current_stock;
  let delta = 0;
  if (value.trim() !== '') {
    if (!valid) error = 'Ingresa un número entero.';
    else if (mode === 'set') {
      if (n < 0) error = 'El stock no puede ser negativo.';
      else if (n === product.current_stock) error = 'El nuevo stock es igual al actual.';
      else { result = n; delta = n - product.current_stock; }
    } else if (n < 1) error = 'La cantidad debe ser al menos 1.';
    else if (mode === 'remove' && n > product.current_stock) error = `No puedes retirar más de ${product.current_stock} unidades.`;
    else { delta = mode === 'add' ? n : -n; result = product.current_stock + delta; }
  }
  const ok = value.trim() !== '' && !error;

  async function confirm() {
    setBusy(true); setServerError('');
    try {
      if (mode === 'add') await api.stockIn(product.id, n);
      else if (mode === 'remove') await api.stockOut(product.id, n);
      else await api.adjust(product.id, n);
      toast('ok', 'Stock actualizado.');
      onDone(); onClose();
    } catch (e) { setServerError(errText(e)); onDone(); } finally { setBusy(false); }
  }

  return (
    <Modal title={`Modificar stock · ${product.name}`} onClose={onClose}>
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
        {MODES.map((m) => (
          <button key={m.id} role="tab" aria-selected={mode === m.id} onClick={() => { setMode(m.id); setValue(''); setServerError(''); }}
            className={`rounded-lg py-1.5 text-sm font-semibold transition ${mode === m.id ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500'}`}>{m.label}</button>
        ))}
      </div>
      <label className="label" htmlFor="qty">{mode === 'set' ? 'Stock correcto (conteo real)' : mode === 'add' ? 'Unidades a agregar' : 'Unidades a retirar'}</label>
      <input id="qty" className="input" type="number" min={0} step={1} inputMode="numeric" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Stock actual</p><p className="text-xl font-extrabold text-brand-900">{product.current_stock}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{mode === 'set' ? 'Diferencia' : mode === 'add' ? 'Se agregará' : 'Se retirará'}</p>
          <p className={`text-xl font-extrabold ${delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-red-600' : 'text-slate-400'}`}>{ok ? (delta > 0 ? `+${delta}` : delta) : '—'}</p></div>
        <div className="rounded-xl bg-brand-50 p-3"><p className="text-xs text-slate-500">Stock resultante</p><p className="text-xl font-extrabold text-brand-600">{ok ? result : '—'}</p></div>
      </div>
      {(error || serverError) && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error || serverError}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn-primary" disabled={!ok || busy} onClick={confirm}>{busy ? 'Guardando…' : 'Confirmar'}</button>
      </div>
    </Modal>
  );
}
