-- STREETKART first-install schema. Reviewed against an empty public schema.
-- Apply to the hosted project only after explicit user approval.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text unique,
  address text,
  role text not null default 'customer' check (role in ('customer','vendor','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  shop_name text not null,
  owner_name text not null,
  category text not null check (category in ('Food','Fruits','Vegetables','Clothing','Other')),
  products text not null,
  phone text not null,
  address text not null,
  description text,
  opening_time time,
  closing_time time,
  map_url text,
  shop_photo_url text,
  owner_photo_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.favourites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, shop_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (shop_id, user_id)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'phone', ''), case when new.raw_user_meta_data ->> 'role' = 'vendor' then 'vendor' else 'customer' end);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists shops_updated_at on public.shops;
create trigger shops_updated_at before update on public.shops for each row execute function public.set_updated_at();

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin');
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;
revoke all on function public.handle_new_user() from public;
revoke all on function public.set_updated_at() from public;

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.favourites enable row level security;
alter table public.reviews enable row level security;

-- Profiles are private: each user reads and updates their own record.
create policy "Users can read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()) or private.is_admin());
create policy "Users can update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Anyone can read approved shops" on public.shops for select to anon, authenticated using (status = 'approved' or owner_id = (select auth.uid()) or private.is_admin());
create policy "Signed-in users can submit own shops" on public.shops for insert to authenticated with check (owner_id = (select auth.uid()) and status = 'pending');
create policy "Owners can update own pending shops" on public.shops for update to authenticated using (owner_id = (select auth.uid()) and status in ('pending','rejected')) with check (owner_id = (select auth.uid()) and status in ('pending','rejected'));
create policy "Admins can manage shops" on public.shops for all to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "Users can view own favourites" on public.favourites for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can add own favourites" on public.favourites for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users can remove own favourites" on public.favourites for delete to authenticated using (user_id = (select auth.uid()));

create policy "Reviews on approved shops are public" on public.reviews for select to anon, authenticated using (exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved'));
create policy "Users can review approved shops once" on public.reviews for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved'));
create policy "Users can update own reviews" on public.reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can delete own reviews" on public.reviews for delete to authenticated using (user_id = (select auth.uid()));

grant select on public.profiles to authenticated;
grant update (full_name, phone, address, updated_at) on public.profiles to authenticated;
grant select on public.shops to anon, authenticated;
grant insert, update on public.shops to authenticated;
grant select, insert, update, delete on public.favourites to authenticated;
grant select, insert, update, delete on public.reviews to authenticated;
grant select on public.reviews to anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-photos', 'shop-photos', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "Anyone can view shop photos" on storage.objects for select to anon, authenticated using (bucket_id = 'shop-photos');
create policy "Users upload own shop photos" on storage.objects for insert to authenticated with check (bucket_id = 'shop-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users update own shop photos" on storage.objects for update to authenticated using (bucket_id = 'shop-photos' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'shop-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete own shop photos" on storage.objects for delete to authenticated using (bucket_id = 'shop-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

alter publication supabase_realtime add table public.shops;
