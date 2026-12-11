-- =====================================================================
-- STOCKPULSE · Esquema completo para Supabase (SQL Editor > New query > Run)
-- Es idempotente: se puede ejecutar más de una vez.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- TABLAS ----------
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  description   text check (description is null or char_length(description) <= 1000),
  image_url     text,
  current_stock integer not null default 0 check (current_stock >= 0),
  minimum_stock integer not null default 0 check (minimum_stock >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create table if not exists public.inventory_movements (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products(id) on delete restrict,
  product_name    text not null,                       -- nombre histórico
  movement_type   text not null check (movement_type in ('ENTRADA','SALIDA','AJUSTE')),
  quantity        integer not null check (quantity > 0),
  previous_stock  integer not null check (previous_stock >= 0),
  resulting_stock integer not null check (resulting_stock >= 0),
  created_at      timestamptz not null default now()
);

-- ---------- ÍNDICES ----------
create index if not exists idx_products_active_name on public.products (lower(name)) where deleted_at is null;
create index if not exists idx_products_deleted_at  on public.products (deleted_at);
create index if not exists idx_movements_created    on public.inventory_movements (created_at desc);
create index if not exists idx_movements_product    on public.inventory_movements (product_id, created_at desc);
create index if not exists idx_movements_type       on public.inventory_movements (movement_type);

-- ---------- updated_at automático ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at before update on public.products
for each row execute function public.set_updated_at();

-- ---------- FUNCIONES ATÓMICAS ----------
-- Cada función corre en una sola transacción. El bloqueo de fila (FOR UPDATE)
-- serializa operaciones simultáneas sobre el mismo producto.

create or replace function public.create_product(
  p_name text, p_description text, p_initial_stock integer,
  p_minimum_stock integer, p_image_url text
) returns public.products
language plpgsql security definer set search_path = public as $$
declare v public.products;
begin
  insert into public.products (name, description, image_url, current_stock, minimum_stock)
  values (btrim(p_name), p_description, p_image_url, p_initial_stock, p_minimum_stock)
  returning * into v;

  if p_initial_stock > 0 then
    insert into public.inventory_movements
      (product_id, product_name, movement_type, quantity, previous_stock, resulting_stock)
    values (v.id, v.name, 'ENTRADA', p_initial_stock, 0, p_initial_stock);
  end if;
  return v;
end $$;

create or replace function public.apply_stock_movement(
  p_product_id uuid, p_type text, p_quantity integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.products; m public.inventory_movements; new_stock integer;
begin
  if p_type not in ('ENTRADA','SALIDA') then raise exception 'TIPO_INVALIDO'; end if;
  if p_quantity is null or p_quantity < 1 then raise exception 'CANTIDAD_INVALIDA'; end if;

  select * into v from public.products where id = p_product_id and deleted_at is null for update;
  if not found then raise exception 'PRODUCTO_NO_ENCONTRADO'; end if;

  if p_type = 'SALIDA' then
    if v.current_stock < p_quantity then raise exception 'STOCK_INSUFICIENTE'; end if;
    new_stock := v.current_stock - p_quantity;
  else
    new_stock := v.current_stock + p_quantity;
  end if;

  update public.products set current_stock = new_stock where id = v.id returning * into v;
  insert into public.inventory_movements
    (product_id, product_name, movement_type, quantity, previous_stock, resulting_stock)
  values (v.id, v.name, p_type, p_quantity, new_stock - case when p_type = 'SALIDA' then -p_quantity else p_quantity end, new_stock)
  returning * into m;

  return jsonb_build_object('product', to_jsonb(v), 'movement', to_jsonb(m));
end $$;

create or replace function public.adjust_stock(
  p_product_id uuid, p_new_stock integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.products; m public.inventory_movements; old_stock integer;
begin
  if p_new_stock is null or p_new_stock < 0 then raise exception 'CANTIDAD_INVALIDA'; end if;

  select * into v from public.products where id = p_product_id and deleted_at is null for update;
  if not found then raise exception 'PRODUCTO_NO_ENCONTRADO'; end if;
  if v.current_stock = p_new_stock then raise exception 'SIN_CAMBIO'; end if;

  old_stock := v.current_stock;
  update public.products set current_stock = p_new_stock where id = v.id returning * into v;
  insert into public.inventory_movements
    (product_id, product_name, movement_type, quantity, previous_stock, resulting_stock)
  values (v.id, v.name, 'AJUSTE', abs(p_new_stock - old_stock), old_stock, p_new_stock)
  returning * into m;

  return jsonb_build_object('product', to_jsonb(v), 'movement', to_jsonb(m));
end $$;

-- ---------- SEGURIDAD ----------
-- RLS activo y SIN políticas: anon/authenticated no pueden leer ni escribir.
-- Solo el backend (service_role, que ignora RLS) accede a los datos.
alter table public.products            enable row level security;
alter table public.inventory_movements enable row level security;
revoke all on public.products, public.inventory_movements from anon, authenticated;

revoke all on function public.create_product(text,text,integer,integer,text) from public, anon, authenticated;
revoke all on function public.apply_stock_movement(uuid,text,integer)        from public, anon, authenticated;
revoke all on function public.adjust_stock(uuid,integer)                     from public, anon, authenticated;
grant execute on function public.create_product(text,text,integer,integer,text) to service_role;
grant execute on function public.apply_stock_movement(uuid,text,integer)        to service_role;
grant execute on function public.adjust_stock(uuid,integer)                     to service_role;

-- ---------- STORAGE (imágenes) ----------
-- Bucket público de solo lectura; las subidas solo las hace el backend (sin políticas de escritura).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg','image/png','image/webp'];
