-- Flipkart Listing Extension & Online Dashboard Schema (Direct PostgreSQL / Prisma)
-- Target PostgreSQL schema: flipkart_listing_extenstion
-- Safe, idempotent migration script (preserves existing user/template/listing data)

create extension if not exists "pgcrypto";

create schema if not exists flipkart_listing_extenstion;

-- Helper to generate short, human-friendly Template IDs like TPL-7K9M2X
create or replace function flipkart_listing_extenstion.generate_template_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := 'TPL-';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

-- Trigger helper to keep updated_at fresh
create or replace function flipkart_listing_extenstion.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Users (Direct Prisma Auth inside flipkart_listing_extenstion)
create table if not exists flipkart_listing_extenstion.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  username text unique,
  password_hash text not null,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'super_admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Non-destructive column additions for existing databases
alter table flipkart_listing_extenstion.users
  add column if not exists username text;
alter table flipkart_listing_extenstion.users
  add column if not exists role text not null default 'user';
alter table flipkart_listing_extenstion.users
  add column if not exists is_active boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'users_role_check'
      and conrelid = 'flipkart_listing_extenstion.users'::regclass
  ) then
    alter table flipkart_listing_extenstion.users
      add constraint users_role_check check (role in ('user', 'super_admin'));
  end if;
end $$;

create index if not exists idx_users_email
  on flipkart_listing_extenstion.users(email);
create unique index if not exists idx_users_username_unique
  on flipkart_listing_extenstion.users(lower(username))
  where username is not null;

drop trigger if exists trg_users_updated_at on flipkart_listing_extenstion.users;
create trigger trg_users_updated_at
  before update on flipkart_listing_extenstion.users
  for each row execute function flipkart_listing_extenstion.set_updated_at();

-- 2. Seller Accounts (Multiple Flipkart Seller Hub accounts per user)
create table if not exists flipkart_listing_extenstion.seller_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references flipkart_listing_extenstion.users(id) on delete cascade,
  account_name text not null,
  seller_id text not null default '',
  store_email text not null default '',
  marketplace text not null default 'flipkart_in',
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seller_accounts_user_id
  on flipkart_listing_extenstion.seller_accounts(user_id);

drop trigger if exists trg_seller_accounts_updated_at on flipkart_listing_extenstion.seller_accounts;
create trigger trg_seller_accounts_updated_at
  before update on flipkart_listing_extenstion.seller_accounts
  for each row execute function flipkart_listing_extenstion.set_updated_at();

-- 3. Saved Listing Templates (Created via Chrome Extension capture or Web Dashboard)
create table if not exists flipkart_listing_extenstion.listing_templates (
  id uuid primary key default gen_random_uuid(),
  template_code text not null unique default flipkart_listing_extenstion.generate_template_code(),
  user_id uuid not null references flipkart_listing_extenstion.users(id) on delete cascade,
  seller_account_id uuid references flipkart_listing_extenstion.seller_accounts(id) on delete set null,
  name text not null,
  category text not null default '',
  brand text not null default '',
  source_url text not null default '',
  fields jsonb not null default '[]'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  usage_count integer not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_listing_templates_user_id
  on flipkart_listing_extenstion.listing_templates(user_id);
create index if not exists idx_listing_templates_code
  on flipkart_listing_extenstion.listing_templates(template_code);
create index if not exists idx_listing_templates_seller_account
  on flipkart_listing_extenstion.listing_templates(seller_account_id);

drop trigger if exists trg_listing_templates_updated_at on flipkart_listing_extenstion.listing_templates;
create trigger trg_listing_templates_updated_at
  before update on flipkart_listing_extenstion.listing_templates
  for each row execute function flipkart_listing_extenstion.set_updated_at();

-- 4. All Listed & Draft Listings (Tracked whenever a template is reused or manually logged)
create table if not exists flipkart_listing_extenstion.listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references flipkart_listing_extenstion.users(id) on delete cascade,
  seller_account_id uuid references flipkart_listing_extenstion.seller_accounts(id) on delete set null,
  template_id uuid references flipkart_listing_extenstion.listing_templates(id) on delete set null,
  template_code text not null default '',
  flipkart_listing_id text not null default '',
  sku text not null default '',
  product_title text not null,
  category text not null default '',
  mrp numeric(12, 2),
  selling_price numeric(12, 2),
  stock_qty integer,
  status text not null default 'listed' check (status in ('listed', 'draft', 'qc_pending', 'failed', 'archived')),
  listing_url text not null default '',
  applied_fields jsonb not null default '[]'::jsonb,
  notes text not null default '',
  listed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_listings_user_id
  on flipkart_listing_extenstion.listings(user_id);
create index if not exists idx_listings_template_id
  on flipkart_listing_extenstion.listings(template_id);
create index if not exists idx_listings_seller_account
  on flipkart_listing_extenstion.listings(seller_account_id);
create index if not exists idx_listings_status
  on flipkart_listing_extenstion.listings(status);

drop trigger if exists trg_listings_updated_at on flipkart_listing_extenstion.listings;
create trigger trg_listings_updated_at
  before update on flipkart_listing_extenstion.listings
  for each row execute function flipkart_listing_extenstion.set_updated_at();
