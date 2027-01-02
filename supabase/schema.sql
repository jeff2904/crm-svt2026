-- ============================================================================
-- SERVITEC R&J — Esquema opcional de sincronización (Supabase / PostgreSQL)
-- Ejecuta este script en el SQL Editor de tu proyecto Supabase.
-- La app funciona 100% sin esto. La nube solo espeja las tablas locales.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Talleres y miembros
-- ----------------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key,
  name text not null default 'Mi taller',
  created_at timestamptz not null default now()
);

create table if not exists public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 2. Espejo genérico de filas (una fila por entidad y registro)
--    data = el registro completo tal como vive en IndexedDB.
-- ----------------------------------------------------------------------------
create table if not exists public.sync_rows (
  shop_id uuid not null references public.shops (id) on delete cascade,
  entity text not null,
  row_id text not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  data jsonb not null,
  primary key (shop_id, entity, row_id)
);

create index if not exists sync_rows_shop_updated_idx
  on public.sync_rows (shop_id, updated_at);

create index if not exists sync_rows_tracking_idx
  on public.sync_rows ((data ->> 'trackingToken'))
  where entity = 'orders';

-- ----------------------------------------------------------------------------
-- 3. Seguridad a nivel de fila
-- ----------------------------------------------------------------------------
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.sync_rows enable row level security;

create or replace function public.is_shop_member(p_shop uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.shop_members
    where shop_id = p_shop and user_id = auth.uid()
  );
$$;

-- Contadores atómicos por taller para evitar correlativos duplicados entre navegadores.
create table if not exists public.shop_counters (
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind text not null,
  year integer not null,
  next_number integer not null default 1 check (next_number >= 1),
  primary key (shop_id, kind, year)
);

alter table public.shop_counters enable row level security;

create or replace function public.claim_folio(
  p_shop_id uuid,
  p_kind text,
  p_prefix text,
  p_year integer default null,
  p_padding integer default 4,
  p_start integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_next integer;
  v_year integer := coalesce(p_year, extract(year from now())::int);
  v_prefix text := upper(coalesce(nullif(trim(p_prefix), ''), p_kind));
  v_pad integer := greatest(1, least(8, coalesce(p_padding, 4)));
begin
  if not public.is_shop_member(p_shop_id) then
    raise exception 'No autorizado';
  end if;

  insert into public.shop_counters (shop_id, kind, year, next_number)
  values (p_shop_id, p_kind, v_year, greatest(1, coalesce(p_start, 1)))
  on conflict (shop_id, kind, year)
  do update set next_number = shop_counters.next_number + 1
  returning next_number into v_next;

  return jsonb_build_object(
    'folio', v_prefix || '-' || v_year || '-' || lpad(v_next::text, v_pad, '0'),
    'next', v_next + 1
  );
end;
$$;

grant execute on function public.claim_folio(uuid, text, text, integer, integer, integer) to authenticated;

drop policy if exists "shops_select_member" on public.shops;
create policy "shops_select_member" on public.shops
  for select using (public.is_shop_member(id));

drop policy if exists "shop_members_select_own" on public.shop_members;
create policy "shop_members_select_own" on public.shop_members
  for select using (user_id = auth.uid());

drop policy if exists "sync_rows_select_member" on public.sync_rows;
create policy "sync_rows_select_member" on public.sync_rows
  for select using (public.is_shop_member(shop_id));

drop policy if exists "sync_rows_insert_member" on public.sync_rows;
create policy "sync_rows_insert_member" on public.sync_rows
  for insert with check (public.is_shop_member(shop_id));

drop policy if exists "sync_rows_update_member" on public.sync_rows;
create policy "sync_rows_update_member" on public.sync_rows
  for update using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

drop policy if exists "sync_rows_delete_member" on public.sync_rows;
create policy "sync_rows_delete_member" on public.sync_rows
  for delete using (public.is_shop_member(shop_id));

-- LWW defensivo en el servidor: un upsert atrasado no pisa una fila más nueva.
create or replace function public.sync_rows_lww_guard()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at <= old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_rows_lww on public.sync_rows;
create trigger sync_rows_lww
  before update on public.sync_rows
  for each row execute function public.sync_rows_lww_guard();

-- ----------------------------------------------------------------------------
-- 4. Emparejamiento del taller
--    Cada cuenta de Supabase (email/contraseña) puede ser dueña de un taller.
--    Varios dispositivos que inicien sesión con la misma cuenta comparten datos.
-- ----------------------------------------------------------------------------
create or replace function public.get_or_create_shop(
  p_shop_id uuid,
  p_name text default 'Mi taller'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para sincronizar.';
  end if;

  select shop_id into v_shop
  from public.shop_members
  where user_id = auth.uid()
  order by created_at asc
  limit 1;

  if v_shop is not null then
    return v_shop;
  end if;

  v_shop := coalesce(p_shop_id, gen_random_uuid());
  v_name := coalesce(nullif(trim(p_name), ''), 'Mi taller');

  if exists (select 1 from public.shops where id = v_shop)
     and not public.is_shop_member(v_shop) then
    raise exception 'El identificador de taller ya está en uso.';
  end if;

  insert into public.shops (id, name)
  values (v_shop, v_name)
  on conflict (id) do nothing;

  insert into public.shop_members (shop_id, user_id, role)
  values (v_shop, auth.uid(), 'owner')
  on conflict (shop_id, user_id) do nothing;

  return v_shop;
end;
$$;

grant execute on function public.get_or_create_shop(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Seguimiento público por token (lo usa el QR del cliente)
--    Devuelve solo los datos mínimos del estado del servicio.
-- ----------------------------------------------------------------------------
create or replace function public.public_track(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_settings jsonb;
begin
  if p_token is null or length(trim(p_token)) < 8 then
    return null;
  end if;

  select * into v_order
  from public.sync_rows
  where entity = 'orders'
    and deleted = false
    and data ->> 'trackingToken' = p_token
  limit 1;

  if not found then
    return null;
  end if;

  select data into v_settings
  from public.sync_rows
  where shop_id = v_order.shop_id
    and entity = 'settings'
    and row_id = 'app'
    and deleted = false
  limit 1;

  return jsonb_build_object(
    'folio', v_order.data ->> 'folio',
    'type', v_order.data ->> 'type',
    'status', v_order.data ->> 'status',
    'equipment', trim(concat_ws(' ',
      v_order.data -> 'equipment' ->> 'type',
      v_order.data -> 'equipment' ->> 'brand',
      v_order.data -> 'equipment' ->> 'model'
    )),
    'receivedAt', v_order.data ->> 'createdAt',
    'updatedAt', v_order.data ->> 'updatedAt',
    'deliveredAt', v_order.data ->> 'deliveredAt',
    'estimated', nullif(v_order.data -> 'quote' ->> 'agreedTotal', '')::numeric,
    'businessName', coalesce(v_settings -> 'business' ->> 'name', 'Taller de servicio técnico'),
    'businessPhone', coalesce(v_settings -> 'business' ->> 'phone', ''),
    'businessSchedule', coalesce(v_settings -> 'business' ->> 'schedule', ''),
    'statusHistory', coalesce((
      select jsonb_agg(jsonb_build_object('status', item ->> 'status', 'at', item ->> 'at') order by item ->> 'at')
      from jsonb_array_elements(coalesce(v_order.data -> 'statusHistory', '[]'::jsonb)) as item
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.public_track(text) to anon, authenticated;

-- Seguimiento público por código corto (enlace /s/AB12CD).
create or replace function public.public_track_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_settings jsonb;
begin
  if p_code is null or length(trim(p_code)) < 6 then
    return null;
  end if;

  select * into v_order
  from public.sync_rows
  where entity = 'orders'
    and deleted = false
    and upper(data ->> 'publicCode') = upper(trim(p_code))
  limit 1;

  if not found then
    return null;
  end if;

  select data into v_settings
  from public.sync_rows
  where shop_id = v_order.shop_id
    and entity = 'settings'
    and row_id = 'app'
    and deleted = false
  limit 1;

  return jsonb_build_object(
    'folio', v_order.data ->> 'folio',
    'type', v_order.data ->> 'type',
    'status', v_order.data ->> 'status',
    'equipment', trim(concat_ws(' ',
      v_order.data -> 'equipment' ->> 'type',
      v_order.data -> 'equipment' ->> 'brand',
      v_order.data -> 'equipment' ->> 'model'
    )),
    'receivedAt', v_order.data ->> 'createdAt',
    'updatedAt', v_order.data ->> 'updatedAt',
    'deliveredAt', v_order.data ->> 'deliveredAt',
    'estimated', nullif(v_order.data -> 'quote' ->> 'agreedTotal', '')::numeric,
    'businessName', coalesce(v_settings -> 'business' ->> 'name', 'Taller de servicio técnico'),
    'businessPhone', coalesce(v_settings -> 'business' ->> 'phone', ''),
    'businessSchedule', coalesce(v_settings -> 'business' ->> 'schedule', ''),
    'statusHistory', coalesce((
      select jsonb_agg(jsonb_build_object('status', item ->> 'status', 'at', item ->> 'at') order by item ->> 'at')
      from jsonb_array_elements(coalesce(v_order.data -> 'statusHistory', '[]'::jsonb)) as item
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.public_track_code(text) to anon, authenticated;

-- Ticket de recepción público. Solo devuelve datos mientras está vigente;
-- después del vencimiento devuelve el estado de abandono y la nota legal.
create or replace function public.public_ticket_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_settings jsonb;
  v_expires timestamptz;
  v_outcome text;
  v_has_ticket boolean;
begin
  select * into v_order
  from public.sync_rows
  where entity = 'orders'
    and deleted = false
    and upper(data ->> 'publicCode') = upper(trim(p_code))
  limit 1;

  if not found then return null; end if;
  v_has_ticket := coalesce((v_order.data ->> 'ticketEnabled')::boolean, false);
  if not v_has_ticket then return null; end if;

  select data into v_settings
  from public.sync_rows
  where entity = 'settings' and deleted = false
  order by updated_at desc
  limit 1;

  v_expires := coalesce(
    nullif(v_order.data ->> 'ticketExpiresAt', '')::timestamptz,
    (v_order.data ->> 'createdAt')::timestamptz + interval '30 days'
  );
  v_outcome := case
    when now() >= v_expires
      and v_order.data ->> 'status' in ('entregado', 'cancelado') then v_order.data ->> 'status'
    when now() >= v_expires then 'abandonado'
    else 'vigente'
  end;

  if v_outcome = 'vigente' then
    return jsonb_build_object(
      'expired', false,
      'outcome', 'vigente',
      'expiresAt', v_expires,
      'ticket', jsonb_build_object(
        'folio', v_order.data ->> 'folio',
        'type', v_order.data ->> 'type',
        'status', v_order.data ->> 'status',
        'publicCode', v_order.data ->> 'publicCode',
        'trackingToken', v_order.data ->> 'trackingToken',
        'equipmentCode', v_order.data ->> 'equipmentCode',
        'createdAt', v_order.data ->> 'createdAt',
        'updatedAt', v_order.data ->> 'updatedAt',
        'reentry', coalesce((v_order.data ->> 'reentry')::boolean, false),
        'client', v_order.data -> 'client',
        'equipment', v_order.data -> 'equipment',
        'issue', v_order.data ->> 'issue',
        'accessories', coalesce(v_order.data -> 'accessories', '[]'::jsonb),
        'observations', v_order.data ->> 'observations',
        'checklist', coalesce(v_order.data -> 'checklist', '{}'::jsonb),
        'photoCount', coalesce(jsonb_array_length(v_order.data -> 'photos'), 0),
        'warrantyInfo', v_order.data -> 'warrantyInfo',
        'diagnosis', v_order.data -> 'diagnosis',
        'quote', coalesce(v_order.data -> 'quote', '{"items":[],"labor":0,"discount":0,"agreedTotal":0}'::jsonb),
        'clientSignatureUrl', v_order.data ->> 'clientSignatureUrl',
        'clientSignedAt', v_order.data ->> 'clientSignedAt',
        'acceptedTerms', coalesce((v_order.data ->> 'acceptedTerms')::boolean, false)
      ),
      'settings', jsonb_build_object(
        'business', v_settings -> 'business',
        'branding', v_settings -> 'branding',
        'documents', coalesce(v_settings -> 'documents', '{}'::jsonb)
          || jsonb_build_object(
            'ticketTerms', coalesce(v_order.data ->> 'ticketTermsSnapshot', v_settings -> 'documents' ->> 'ticketTerms', ''),
            'abandonmentNote', coalesce(v_order.data ->> 'ticketAbandonmentNoteSnapshot', v_settings -> 'documents' ->> 'abandonmentNote', '')
          ),
        'operation', jsonb_build_object(
          'abandonmentDays', coalesce((v_settings -> 'operation' ->> 'abandonmentDays')::int, 30)
        ),
        'integrations', jsonb_build_object(
          'shortLinkBase', coalesce(v_settings -> 'integrations' ->> 'shortLinkBase', '')
        )
      )
    );
  end if;

  return jsonb_build_object(
    'expired', true,
    'outcome', v_outcome,
    'expiresAt', v_expires,
    'abandonment', jsonb_build_object(
      'folio', v_order.data ->> 'folio',
      'type', v_order.data ->> 'type',
      'status', v_order.data ->> 'status',
      'publicCode', v_order.data ->> 'publicCode',
      'equipmentCode', v_order.data ->> 'equipmentCode',
      'createdAt', v_order.data ->> 'createdAt',
      'deliveredAt', v_order.data ->> 'deliveredAt',
      'cancelledAt', v_order.data ->> 'cancelledAt',
      'client', v_order.data -> 'client',
      'equipment', v_order.data -> 'equipment',
      'ticketExpiresAt', v_expires
    ),
    'settings', jsonb_build_object(
      'business', v_settings -> 'business',
      'branding', v_settings -> 'branding',
      'documents', coalesce(v_settings -> 'documents', '{}'::jsonb)
        || jsonb_build_object(
          'ticketTerms', coalesce(v_order.data ->> 'ticketTermsSnapshot', v_settings -> 'documents' ->> 'ticketTerms', ''),
          'abandonmentNote', coalesce(v_order.data ->> 'ticketAbandonmentNoteSnapshot', v_settings -> 'documents' ->> 'abandonmentNote', '')
        ),
      'operation', jsonb_build_object(
        'abandonmentDays', coalesce((v_settings -> 'operation' ->> 'abandonmentDays')::int, 30)
      ),
      'integrations', jsonb_build_object(
        'shortLinkBase', coalesce(v_settings -> 'integrations' ->> 'shortLinkBase', '')
      )
    )
  );
end;
$$;

grant execute on function public.public_ticket_code(text) to anon, authenticated;

-- Verificación del documento registrado para habilitar la descarga del PDF.
create or replace function public.public_ticket_verify(p_code text, p_doc text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.sync_rows
    where entity = 'orders'
      and deleted = false
      and coalesce((data ->> 'ticketEnabled')::boolean, false) = true
      and upper(data ->> 'publicCode') = upper(trim(p_code))
      and coalesce(regexp_replace(data -> 'client' ->> 'docNumber', '\D', '', 'g'), '') <> ''
      and regexp_replace(data -> 'client' ->> 'docNumber', '\D', '', 'g')
          = regexp_replace(coalesce(p_doc, ''), '\D', '', 'g')
  );
$$;

grant execute on function public.public_ticket_verify(text, text) to anon, authenticated;

create index if not exists sync_rows_order_public_code_idx
  on public.sync_rows ((data ->> 'publicCode'))
  where entity = 'orders' and deleted = false;

-- ----------------------------------------------------------------------------
-- 6. Realtime para reflejar cambios entre navegadores casi al instante
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'sync_rows'
  ) then
    execute 'alter publication supabase_realtime add table public.sync_rows';
  end if;
exception
  when undefined_object then
    raise notice 'La publicación supabase_realtime no existe; activa Realtime en Supabase.';
end;
$$;

-- ============================================================================
-- Listo. En la app: Ajustes → Integraciones → Sincronización en la nube.
-- Ingresa URL del proyecto, anon key, correo y contraseña, y pulsa Conectar.
-- ============================================================================

﻿-- ============================================================================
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

