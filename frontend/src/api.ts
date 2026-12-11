import type { Dashboard, Movement, MovementPage, Product, ProductInput } from './types';

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, init);
  } catch {
    throw new ApiError('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? 'Ocurrió un error inesperado.', res.status);
  return data as T;
}
const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export interface MovementFilters { product_id?: string; type?: string; from?: string; to?: string; page?: number }
type StockResult = { product: Product; movement: Movement };

export const api = {
  dashboard: () => req<Dashboard>('/api/dashboard'),
  products: (search?: string) => req<Product[]>('/api/products' + (search ? `?search=${encodeURIComponent(search)}` : '')),
  lowStock: () => req<Product[]>('/api/products/low-stock'),
  createProduct: (b: ProductInput) => req<Product>('/api/products', json('POST', b)),
  updateProduct: (id: string, b: ProductInput) => req<Product>(`/api/products/${id}`, json('PUT', b)),
  deleteProduct: (id: string) => req<{ ok: true }>(`/api/products/${id}`, { method: 'DELETE' }),
  stockIn: (id: string, quantity: number) => req<StockResult>(`/api/products/${id}/stock/in`, json('POST', { quantity })),
  stockOut: (id: string, quantity: number) => req<StockResult>(`/api/products/${id}/stock/out`, json('POST', { quantity })),
  adjust: (id: string, new_stock: number) => req<StockResult>(`/api/products/${id}/stock/adjust`, json('POST', { new_stock })),
  movements: (f: MovementFilters) => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
    return req<MovementPage>('/api/movements?' + p.toString());
  },
  upload: (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    return req<{ url: string }>('/api/upload', { method: 'POST', body: fd });
  },
};
