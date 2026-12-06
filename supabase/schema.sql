-- Esquema de "Mis gastos". Cada fila pertenece a un usuario y solo ese usuario la ve (RLS).

create table if not exists public.planes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datos jsonb not null,
  activo boolean not null default true,
  creado timestamptz not null default now()
);

create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null references public.planes (id) on delete cascade,
  fecha date not null,
  categoria text not null,
  monto numeric(14, 2) not null check (monto > 0),
  medio text,
  detalle text,
  creado timestamptz not null default now()
);

create table if not exists public.ingresos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null references public.planes (id) on delete cascade,
  fecha date not null,
  concepto text not null,
  monto numeric(14, 2) not null check (monto > 0),
  creado timestamptz not null default now()
);

create table if not exists public.pagos_fijos (
  plan_id uuid not null references public.planes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clave text not null,
  monto numeric(14, 2) not null check (monto > 0),
  fecha date not null,
  primary key (plan_id, clave)
);

create index if not exists planes_user_idx on public.planes (user_id);
create index if not exists gastos_user_idx on public.gastos (user_id);
create index if not exists gastos_plan_idx on public.gastos (plan_id);
create index if not exists ingresos_user_idx on public.ingresos (user_id);
create index if not exists ingresos_plan_idx on public.ingresos (plan_id);
create index if not exists pagos_user_idx on public.pagos_fijos (user_id);

alter table public.planes enable row level security;
alter table public.gastos enable row level security;
alter table public.ingresos enable row level security;
alter table public.pagos_fijos enable row level security;

create policy "planes propios" on public.planes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "gastos propios" on public.gastos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ingresos propios" on public.ingresos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pagos propios" on public.pagos_fijos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Tareas mensuales sin montos (por ejemplo, pagos que se hacen con plata de otra persona).
create table if not exists public.tareas (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  clave text not null,
  hecho_el date not null default current_date,
  primary key (user_id, mes, clave)
);
alter table public.tareas enable row level security;
create policy "tareas propias" on public.tareas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Multiusuario: un gasto, ingreso o pago fijo solo puede colgar de un plan propio.
drop policy if exists "gastos propios" on public.gastos;
create policy "gastos propios" on public.gastos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.planes p where p.id = plan_id and p.user_id = (select auth.uid())));
drop policy if exists "ingresos propios" on public.ingresos;
create policy "ingresos propios" on public.ingresos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.planes p where p.id = plan_id and p.user_id = (select auth.uid())));
drop policy if exists "pagos propios" on public.pagos_fijos;
create policy "pagos propios" on public.pagos_fijos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.planes p where p.id = plan_id and p.user_id = (select auth.uid())));
