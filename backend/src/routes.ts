import { Router, Request, Response, NextFunction, RequestHandler } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { randomUUID } from 'crypto';
import { supabase, BUCKET } from './supabase';

export const router = Router();

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res).catch(next); };

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, any>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message || 'Datos inválidos');
  return r.data;
}

function dbError(error: { message: string; code?: string }): never {
  const m = error.message || '';
  if (m.includes('STOCK_INSUFICIENTE')) throw new HttpError(409, 'No hay stock suficiente para retirar esa cantidad.');
  if (m.includes('PRODUCTO_NO_ENCONTRADO')) throw new HttpError(404, 'Producto no encontrado.');
  if (m.includes('SIN_CAMBIO')) throw new HttpError(400, 'El nuevo stock es igual al actual; no hay nada que ajustar.');
  console.error('Error de base de datos:', error);
  throw new HttpError(500, 'Error al acceder a la base de datos.');
}

const id = z.string().uuid('Identificador de producto inválido');
const int = (label: string) => z.number({ invalid_type_error: `${label} debe ser un número`, required_error: `${label} es obligatorio` })
  .int(`${label} debe ser un número entero`);
const quantity = int('La cantidad').min(1, 'La cantidad debe ser al menos 1').max(1_000_000, 'La cantidad es demasiado grande');
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
const imageUrl = z.string().url('URL de imagen inválida').max(500).nullish().transform((v) => (v ? v : null));

const productCreate = z.object({
  name: z.string({ required_error: 'El nombre es obligatorio' }).trim().min(1, 'El nombre es obligatorio').max(120, 'El nombre es demasiado largo'),
  description: optText(1000),
  initial_stock: int('La cantidad inicial').min(0, 'La cantidad inicial no puede ser negativa').max(1_000_000).default(0),
  minimum_stock: int('El stock mínimo').min(0, 'El stock mínimo no puede ser negativo').max(1_000_000).default(0),
  image_url: imageUrl,
});
const productUpdate = productCreate.omit({ initial_stock: true });

type Status = 'NORMAL' | 'STOCK_BAJO' | 'SIN_STOCK';
interface ProductRow { id: string; current_stock: number; minimum_stock: number; [k: string]: unknown }
const statusOf = (p: ProductRow): Status =>
  p.current_stock === 0 ? 'SIN_STOCK' : p.current_stock <= p.minimum_stock ? 'STOCK_BAJO' : 'NORMAL';
const withStatus = (p: ProductRow) => ({ ...p, status: statusOf(p) });

async function activeProducts(search?: string) {
  let q = supabase.from('products').select('*').is('deleted_at', null).order('name', { ascending: true });
  if (search) q = q.ilike('name', `%${search.replace(/[%_\\]/g, (c) => '\\' + c)}%`);
  const { data, error } = await q;
  if (error) dbError(error);
  return (data as ProductRow[]).map(withStatus);
}

// ---------- PRODUCTOS ----------
router.get('/products', wrap(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : undefined;
  res.json(await activeProducts(search));
}));

// Debe declararse antes de /products/:id
router.get('/products/low-stock', wrap(async (_req, res) => {
  const list = await activeProducts();
  res.json(list.filter((p) => p.status !== 'NORMAL').sort((a, b) => a.current_stock - b.current_stock));
}));

router.get('/products/:id', wrap(async (req, res) => {
  const pid = parse(id, req.params.id);
  const { data, error } = await supabase.from('products').select('*').eq('id', pid).is('deleted_at', null).maybeSingle();
  if (error) dbError(error);
  if (!data) throw new HttpError(404, 'Producto no encontrado.');
  res.json(withStatus(data as ProductRow));
}));

router.post('/products', wrap(async (req, res) => {
  const b = parse(productCreate, req.body);
  const { data, error } = await supabase.rpc('create_product', {
    p_name: b.name, p_description: b.description, p_initial_stock: b.initial_stock,
    p_minimum_stock: b.minimum_stock, p_image_url: b.image_url,
  });
  if (error) dbError(error);
  res.status(201).json(withStatus(data as ProductRow));
}));

router.put('/products/:id', wrap(async (req, res) => {
  const pid = parse(id, req.params.id);
  const b = parse(productUpdate, req.body);
  const { data, error } = await supabase.from('products')
    .update({ name: b.name, description: b.description, image_url: b.image_url, minimum_stock: b.minimum_stock })
    .eq('id', pid).is('deleted_at', null).select().maybeSingle();
  if (error) dbError(error);
  if (!data) throw new HttpError(404, 'Producto no encontrado.');
  res.json(withStatus(data as ProductRow));
}));

// Eliminación lógica: el historial conserva product_id y product_name
router.delete('/products/:id', wrap(async (req, res) => {
  const pid = parse(id, req.params.id);
  const { data, error } = await supabase.from('products')
    .update({ deleted_at: new Date().toISOString() }).eq('id', pid).is('deleted_at', null).select('id').maybeSingle();
  if (error) dbError(error);
  if (!data) throw new HttpError(404, 'Producto no encontrado.');
  res.json({ ok: true });
}));

// ---------- INVENTARIO ----------
const movementBody = z.object({ quantity });
const adjustBody = z.object({ new_stock: int('El nuevo stock').min(0, 'El stock no puede ser negativo').max(1_000_000, 'El stock es demasiado grande') });

const move = (type: 'ENTRADA' | 'SALIDA'): RequestHandler => wrap(async (req, res) => {
  const pid = parse(id, req.params.id);
  const { quantity: q } = parse(movementBody, req.body);
  const { data, error } = await supabase.rpc('apply_stock_movement', { p_product_id: pid, p_type: type, p_quantity: q });
  if (error) dbError(error);
  res.json({ product: withStatus(data.product), movement: data.movement });
});
router.post('/products/:id/stock/in', move('ENTRADA'));
router.post('/products/:id/stock/out', move('SALIDA'));

router.post('/products/:id/stock/adjust', wrap(async (req, res) => {
  const pid = parse(id, req.params.id);
  const { new_stock } = parse(adjustBody, req.body);
  const { data, error } = await supabase.rpc('adjust_stock', { p_product_id: pid, p_new_stock: new_stock });
  if (error) dbError(error);
  res.json({ product: withStatus(data.product), movement: data.movement });
}));

// ---------- HISTORIAL ----------
const movementQuery = z.object({
  type: z.enum(['ENTRADA', 'SALIDA', 'AJUSTE']).optional(),
  product_id: id.optional(),
  from: z.string().datetime({ offset: true, message: 'Fecha inicial inválida' }).optional(),
  to: z.string().datetime({ offset: true, message: 'Fecha final inválida' }).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

async function listMovements(query: unknown, forcedProduct?: string) {
  const f = parse(movementQuery, query);
  const from = (f.page - 1) * f.page_size;
  let q = supabase.from('inventory_movements').select('*', { count: 'exact' })
    .order('created_at', { ascending: false }).range(from, from + f.page_size - 1);
  const pid = forcedProduct ?? f.product_id;
  if (pid) q = q.eq('product_id', pid);
  if (f.type) q = q.eq('movement_type', f.type);
  if (f.from) q = q.gte('created_at', f.from);
  if (f.to) q = q.lte('created_at', f.to);
  const { data, error, count } = await q;
  if (error) dbError(error);
  return { items: data, total: count ?? 0, page: f.page, page_size: f.page_size };
}

router.get('/movements', wrap(async (req, res) => { res.json(await listMovements(req.query)); }));
router.get('/movements/:productId', wrap(async (req, res) => {
  res.json(await listMovements(req.query, parse(id, req.params.productId)));
}));

// ---------- DASHBOARD ----------
router.get('/dashboard', wrap(async (_req, res) => {
  const products = await activeProducts();
  const { data: recent, error } = await supabase.from('inventory_movements').select('*')
    .order('created_at', { ascending: false }).limit(8);
  if (error) dbError(error);
  res.json({
    total_products: products.length,
    total_units: products.reduce((s, p) => s + p.current_stock, 0),
    low_stock: products.filter((p) => p.status === 'STOCK_BAJO').length,
    out_of_stock: products.filter((p) => p.status === 'SIN_STOCK').length,
    recent_movements: recent,
  });
}));

// ---------- IMÁGENES ----------
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE = 2 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE, files: 1 },
  fileFilter: (_req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Formato no permitido. Usa JPG, PNG o WEBP.') as unknown as Error),
});

function realMime(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

router.post('/upload', upload.single('image'), wrap(async (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, 'No se recibió ninguna imagen.');
  const mime = realMime(file.buffer);
  if (!mime) throw new HttpError(400, 'El archivo no es una imagen válida (JPG, PNG o WEBP).');
  const path = `${randomUUID()}.${EXT[mime]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file.buffer, { contentType: mime, upsert: false });
  if (error) { console.error('Error de Storage:', error); throw new HttpError(500, 'No se pudo subir la imagen.'); }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  res.status(201).json({ url: data.publicUrl });
}));

// ---------- ERRORES ----------
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'La imagen supera el máximo de 2 MB.' : 'Error al recibir el archivo.' });
  }
  if (err instanceof SyntaxError) return res.status(400).json({ error: 'El cuerpo de la solicitud no es JSON válido.' });
  if (err instanceof Error && err.message.includes('CORS')) return res.status(403).json({ error: err.message });
  console.error(err);
  return res.status(500).json({ error: 'Error interno del servidor.' });
}
