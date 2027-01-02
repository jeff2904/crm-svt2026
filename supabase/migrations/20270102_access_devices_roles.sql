-- ============================================================================
-- SERVITEC R&J — Acceso en la nube por dispositivo, invitaciones QR y roles
-- Ejecuta este archivo una vez en un proyecto Supabase existente.
-- Requiere pgcrypto (ya está en supabase/schema.sql) y sesiones anónimas
-- habilitadas en Authentication → Providers → Anonymous Sign-Ins.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Roles
--    owner y admin tienen permisos administrativos; technician es operativo.
-- ----------------------------------------------------------------------------

create or replace function public.is_shop_admin(p_shop uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.shop_members
    where shop_id = p_shop
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

grant execute on function public.is_shop_admin(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Dispositivos vinculados e invitaciones QR
-- ----------------------------------------------------------------------------

create table if not exists public.shop_devices (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Dispositivo',
  role text not null default 'technician' check (role in ('admin', 'technician')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  unique (shop_id, user_id)
);

create table if not exists public.device_pairings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  token_hash text not null unique,
  role text not null check (role in ('admin', 'technician')),
  device_name text not null default 'Dispositivo',
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);

create index if not exists device_pairings_active_idx
  on public.device_pairings (shop_id, expires_at)
  where used_at is null;

alter table public.shop_devices enable row level security;
alter table public.device_pairings enable row level security;

-- El acceso directo queda bloqueado; la app usa las funciones de abajo.
drop policy if exists "shop_devices_admin_select" on public.shop_devices;
create policy "shop_devices_admin_select" on public.shop_devices
  for select using (public.is_shop_admin(shop_id));

drop policy if exists "device_pairings_admin_select" on public.device_pairings;
create policy "device_pairings_admin_select" on public.device_pairings
  for select using (public.is_shop_admin(shop_id));

-- ----------------------------------------------------------------------------
-- 3. Crear invitación (solo administrador)
-- ----------------------------------------------------------------------------

create or replace function public.create_device_pairing(
  p_role text,
  p_name text default 'Dispositivo'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop uuid;
  v_token text;
  v_expires timestamptz;
  v_role text := lower(coalesce(nullif(trim(p_role), ''), 'technician'));
  v_name text := coalesce(nullif(trim(p_name), ''), 'Dispositivo');
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para crear una invitación.';
  end if;
  if v_role not in ('admin', 'technician') then
    raise exception 'Rol de dispositivo no válido.';
  end if;

  select shop_id into v_shop
  from public.shop_members
  where user_id = auth.uid()
    and role in ('owner', 'admin')
  order by created_at asc
  limit 1;

  if v_shop is null then
    raise exception 'Solo un administrador del taller puede crear invitaciones.';
  end if;

  v_token := encode(gen_random_bytes(16), 'hex');
  v_expires := now() + interval '10 minutes';

  insert into public.device_pairings (shop_id, token_hash, role, device_name, created_by, expires_at)
  values (v_shop, encode(digest(v_token, 'sha256'), 'hex'), v_role, left(v_name, 80), auth.uid(), v_expires);

  return jsonb_build_object(
    'token', v_token,
    'expires_at', v_expires,
    'shop_id', v_shop,
    'role', v_role
  );
end;
$$;

grant execute on function public.create_device_pairing(text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Canjear invitación (dispositivo nuevo)
--    El dispositivo usa una sesión anónima de Supabase. No crea una cuenta con
--    correo ni recibe la contraseña del administrador.
-- ----------------------------------------------------------------------------

create or replace function public.redeem_device_pairing(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pair public.device_pairings%rowtype;
  v_shop_role text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para vincular este dispositivo.';
  end if;
  if p_token is null or length(trim(p_token)) < 8 then
    raise exception 'Código de invitación inválido.';
  end if;

  select * into v_pair
  from public.device_pairings
  where token_hash = encode(digest(trim(p_token), 'sha256'), 'hex')
    and used_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'La invitación no existe, ya fue usada o venció.';
  end if;

  insert into public.shop_members (shop_id, user_id, role)
  values (v_pair.shop_id, auth.uid(), v_pair.role)
  on conflict (shop_id, user_id) do nothing;

  insert into public.shop_devices (shop_id, user_id, name, role, last_seen_at)
  values (v_pair.shop_id, auth.uid(), v_pair.device_name, v_pair.role, now())
  on conflict (shop_id, user_id) do update
    set name = excluded.name,
        role = excluded.role,
        revoked_at = null,
        last_seen_at = now();

  update public.device_pairings
  set used_at = now(), used_by = auth.uid()
  where id = v_pair.id;

  select role into v_shop_role
  from public.shop_members
  where shop_id = v_pair.shop_id and user_id = auth.uid();

  return jsonb_build_object(
    'shop_id', v_pair.shop_id,
    'role', v_shop_role,
    'name', v_pair.device_name
  );
end;
$$;

grant execute on function public.redeem_device_pairing(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Listar y revocar dispositivos (administrador)
-- ----------------------------------------------------------------------------

create or replace function public.list_shop_devices()
returns table (
  id uuid,
  name text,
  role text,
  created_at timestamptz,
  last_seen_at timestamptz,
  revoked_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d.id, d.name, d.role, d.created_at, d.last_seen_at, d.revoked_at
  from public.shop_devices d
  where public.is_shop_admin(d.shop_id)
    and d.shop_id = (
      select m.shop_id from public.shop_members m
      where m.user_id = auth.uid() and m.role in ('owner', 'admin')
      order by m.created_at asc
      limit 1
    )
  order by d.created_at desc;
$$;

grant execute on function public.list_shop_devices() to authenticated;

create or replace function public.revoke_shop_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_device public.shop_devices%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select * into v_device from public.shop_devices where id = p_device_id for update;
  if not found then
    raise exception 'Dispositivo no encontrado.';
  end if;
  if not public.is_shop_admin(v_device.shop_id) then
    raise exception 'Solo un administrador puede revocar dispositivos.';
  end if;

  update public.shop_devices
  set revoked_at = coalesce(revoked_at, now())
  where id = p_device_id;

  delete from public.shop_members
  where shop_id = v_device.shop_id
    and user_id = v_device.user_id
    and role <> 'owner';

  return true;
end;
$$;

grant execute on function public.revoke_shop_device(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Permisos de sincronización por rol
--    Administrador: todo. Técnico: lectura de su operación y escritura de
--    clientes, equipos, órdenes e informes; no configuración ni finanzas.
-- ----------------------------------------------------------------------------

drop policy if exists "sync_rows_select_member" on public.sync_rows;
create policy "sync_rows_select_member" on public.sync_rows
  for select using (
    public.is_shop_admin(shop_id)
    or (
      public.is_shop_member(shop_id)
      and entity in ('settings', 'clients', 'equipment', 'orders', 'technicalReports', 'transactions')
    )
  );

drop policy if exists "sync_rows_insert_member" on public.sync_rows;
create policy "sync_rows_insert_member" on public.sync_rows
  for insert with check (
    public.is_shop_admin(shop_id)
    or (
      public.is_shop_member(shop_id)
      and entity in ('clients', 'equipment', 'orders', 'technicalReports', 'transactions')
    )
  );

drop policy if exists "sync_rows_update_member" on public.sync_rows;
create policy "sync_rows_update_member" on public.sync_rows
  for update using (
    public.is_shop_admin(shop_id)
    or (
      public.is_shop_member(shop_id)
      and entity in ('clients', 'equipment', 'orders', 'technicalReports', 'transactions')
    )
  )
  with check (
    public.is_shop_admin(shop_id)
    or (
      public.is_shop_member(shop_id)
      and entity in ('clients', 'equipment', 'orders', 'technicalReports', 'transactions')
    )
  );

drop policy if exists "sync_rows_delete_member" on public.sync_rows;
create policy "sync_rows_delete_member" on public.sync_rows
  for delete using (
    public.is_shop_admin(shop_id)
    or (
      public.is_shop_member(shop_id)
      and entity in ('clients', 'equipment', 'orders', 'technicalReports', 'transactions')
    )
  );

