import { FormEvent, useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { Product } from '../types';
import { Modal, errText, useToast } from '../ui';

const MAX = 2 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function ProductForm({ product, onClose, onSaved }: { product?: Product; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [initial, setInitial] = useState('0');
  const [min, setMin] = useState(String(product?.minimum_stock ?? 5));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(product?.image_url ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!TYPES.includes(f.type)) return setError('Formato no permitido. Usa JPG, PNG o WEBP.');
    if (f.size > MAX) return setError('La imagen supera el máximo de 2 MB.');
    setError(''); setFile(f); setRemoveImage(false); setPreview(URL.createObjectURL(f));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const minimum = Number(min), initialStock = Number(initial);
    if (!name.trim()) return setError('El nombre es obligatorio.');
    if (!Number.isInteger(minimum) || minimum < 0) return setError('El stock mínimo debe ser un entero igual o mayor que 0.');
    if (!product && (!Number.isInteger(initialStock) || initialStock < 0)) return setError('La cantidad inicial debe ser un entero igual o mayor que 0.');
    setError(''); setBusy(true);
    try {
      let image_url = removeImage ? null : product?.image_url ?? null;
      if (file) image_url = (await api.upload(file)).url;
      const body = { name: name.trim(), description: description.trim() || null, minimum_stock: minimum, image_url };
      if (product) await api.updateProduct(product.id, body);
      else await api.createProduct({ ...body, initial_stock: initialStock });
      toast('ok', product ? 'Producto actualizado.' : 'Producto creado.');
      onSaved(); onClose();
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  }

  return (
    <Modal title={product ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="pname">Nombre *</label>
          <input id="pname" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="pdesc">Descripción</label>
          <textarea id="pdesc" className="input" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {!product && (
            <div>
              <label className="label" htmlFor="pinit">Cantidad inicial</label>
              <input id="pinit" className="input" type="number" min={0} step={1} inputMode="numeric" value={initial} onChange={(e) => setInitial(e.target.value)} />
            </div>
          )}
          <div className={product ? 'col-span-2' : ''}>
            <label className="label" htmlFor="pmin">Stock mínimo</label>
            <input id="pmin" className="input" type="number" min={0} step={1} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
          </div>
        </div>
        {product && <p className="-mt-2 text-xs text-slate-500">El stock actual solo cambia con entradas, salidas o ajustes, para mantener el historial.</p>}
        <div>
          <span className="label">Imagen (opcional · JPG, PNG o WEBP · máx. 2 MB)</span>
          <div className="flex items-center gap-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
              {preview && !removeImage ? <img src={preview} alt="Vista previa" className="h-full w-full object-cover" /> : <ImagePlus />}
            </div>
            <div className="flex flex-col gap-2">
              <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>{preview && !removeImage ? 'Cambiar imagen' : 'Elegir imagen'}</button>
              {preview && !removeImage && (
                <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-red-600" onClick={() => { setFile(null); setPreview(null); setRemoveImage(true); }}>
                  <Trash2 size={13} />Quitar imagen
                </button>
              )}
            </div>
          </div>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar producto'}</button>
        </div>
      </form>
    </Modal>
  );
}
