-- Idempotent migration v2 for existing PETECA Supabase databases
-- Run safely in Supabase SQL Editor (Project -> SQL Editor -> New Query)

create extension if not exists "uuid-ossp";

-- Ensure updated_at helper exists
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- 1. Wallets / Accounts & Credit Cards
create table if not exists wallets (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  name text not null,
  kind text not null check (kind in ('checking', 'cash', 'credit_card', 'savings')) default 'checking',
  color text not null default '#5F7A3A',
  initial_balance decimal(12,2) not null default 0.00,
  closing_day integer,
  due_day integer,
  created_at timestamptz default now()
);

create index if not exists idx_wallets_user on wallets(user_id);

insert into wallets (user_id, name, kind, color, initial_balance, closing_day, due_day)
select 'matheus', 'Conta Principal', 'checking', '#5F7A3A', 0.00, null, null
where not exists (select 1 from wallets where user_id = 'matheus');

insert into wallets (user_id, name, kind, color, initial_balance, closing_day, due_day)
select 'matheus', 'Cartão de Crédito', 'credit_card', '#7B4A2D', 0.00, 10, 17
where not exists (select 1 from wallets where user_id = 'matheus' and kind = 'credit_card');

insert into wallets (user_id, name, kind, color, initial_balance, closing_day, due_day)
select 'julia', 'Conta Principal', 'checking', '#5F7A3A', 0.00, null, null
where not exists (select 1 from wallets where user_id = 'julia');

insert into wallets (user_id, name, kind, color, initial_balance, closing_day, due_day)
select 'julia', 'Cartão de Crédito', 'credit_card', '#7B4A2D', 0.00, 10, 17
where not exists (select 1 from wallets where user_id = 'julia' and kind = 'credit_card');

-- 2. Monthly budget limit on categories
alter table categories add column if not exists monthly_limit decimal(12,2);

-- 3. Installments, wallets, shared expenses & review flag on transactions
alter table transactions add column if not exists wallet_id uuid references wallets(id) on delete set null;
alter table transactions add column if not exists installment_group_id uuid;
alter table transactions add column if not exists installment_number integer;
alter table transactions add column if not exists installment_total integer;
alter table transactions add column if not exists is_shared boolean not null default false;
alter table transactions add column if not exists shared_paid_by text;
alter table transactions add column if not exists shared_split_ratio decimal(5,4) not null default 0.5000;
alter table transactions add column if not exists needs_review boolean not null default false;

create index if not exists idx_transactions_wallet on transactions(wallet_id);
create index if not exists idx_transactions_installment_group on transactions(installment_group_id);
create index if not exists idx_transactions_shared on transactions(is_shared, date);
create index if not exists idx_transactions_review on transactions(user_id, needs_review);

-- 4. Wallet link on recurring templates
alter table recurring_templates add column if not exists wallet_id uuid references wallets(id) on delete set null;

-- 5. Savings goals (Caixinhas)
create table if not exists savings_goals (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  name text not null,
  target_amount decimal(12,2) not null,
  current_amount decimal(12,2) not null default 0.00,
  color text not null default '#5F7A3A',
  icon text not null default 'sprout',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_savings_goals_user on savings_goals(user_id);

drop trigger if exists savings_goals_updated_at on savings_goals;
create trigger savings_goals_updated_at before update on savings_goals
  for each row execute function update_updated_at();

-- 6. Shared monthly settlements (Matheus & Julia)
create table if not exists shared_settlements (
  id uuid default uuid_generate_v4() primary key,
  month text not null unique,
  from_user text not null,
  to_user text not null,
  amount decimal(12,2) not null,
  settled_at timestamptz default now()
);

-- 7. Password hash on app_settings
alter table app_settings add column if not exists password_hash text;

-- 8. RLS policies
alter table wallets enable row level security;
alter table savings_goals enable row level security;
alter table shared_settlements enable row level security;

drop policy if exists "Allow all on wallets" on wallets;
create policy "Allow all on wallets" on wallets for all using (true) with check (true);

drop policy if exists "Allow all on savings_goals" on savings_goals;
create policy "Allow all on savings_goals" on savings_goals for all using (true) with check (true);

drop policy if exists "Allow all on shared_settlements" on shared_settlements;
create policy "Allow all on shared_settlements" on shared_settlements for all using (true) with check (true);
