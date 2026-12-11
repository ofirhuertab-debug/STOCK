export type Status = 'NORMAL' | 'STOCK_BAJO' | 'SIN_STOCK';
export type MovementType = 'ENTRADA' | 'SALIDA' | 'AJUSTE';

export interface Product {
  id: string; name: string; description: string | null; image_url: string | null;
  current_stock: number; minimum_stock: number; status: Status; created_at: string; updated_at: string;
}
export interface Movement {
  id: string; product_id: string; product_name: string; movement_type: MovementType;
  quantity: number; previous_stock: number; resulting_stock: number; created_at: string;
}
export interface Dashboard {
  total_products: number; total_units: number; low_stock: number; out_of_stock: number; recent_movements: Movement[];
}
export interface MovementPage { items: Movement[]; total: number; page: number; page_size: number }
export interface ProductInput { name: string; description: string | null; minimum_stock: number; image_url: string | null; initial_stock?: number }
