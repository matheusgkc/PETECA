-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Wallets / Accounts & Credit Cards (isolated per user)
create table wallets (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  name text not null,
  kind text not null check (kind in ('checking', 'cash', 'credit_card', 'savings')) default 'checking',
  color text not null default '#5F7A3A',
  initial_balance decimal(12,2) not null default 0.00,
  closing_day integer,
  due_day integer,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

insert into wallets (user_id, name, kind, color, initial_balance, closing_day, due_day) values
  ('matheus', 'Conta Principal', 'checking', '#5F7A3A', 0.00, null, null),
  ('matheus', 'Cartão de Crédito', 'credit_card', '#7B4A2D', 0.00, 10, 17),
  ('julia', 'Conta Principal', 'checking', '#5F7A3A', 0.00, null, null),
  ('julia', 'Cartão de Crédito', 'credit_card', '#7B4A2D', 0.00, 10, 17);

-- Categories table (isolated per user, with optional monthly budget limit)
create table categories (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  name text not null,
  icon text not null default 'tag',
  color text not null default '#5F7A3A',
  type text not null check (type in ('income', 'expense')) default 'expense',
  monthly_limit decimal(12,2),
  created_at timestamptz default now()
);

-- Seed default categories for matheus and julia (nature palette + lucide icon keys)
insert into categories (user_id, name, icon, color, type) values
  -- Matheus
  ('matheus', 'Alimentação', 'utensils', '#C47A35', 'expense'),
  ('matheus', 'Transporte', 'car', '#4F6D7A', 'expense'),
  ('matheus', 'Moradia', 'home', '#7B4A2D', 'expense'),
  ('matheus', 'Saúde', 'heart-pulse', '#5F7A3A', 'expense'),
  ('matheus', 'Educação', 'book-open', '#D4A359', 'expense'),
  ('matheus', 'Lazer', 'gamepad-2', '#B85D43', 'expense'),
  ('matheus', 'Compras', 'shopping-bag', '#8C6D46', 'expense'),
  ('matheus', 'Assinaturas', 'smartphone', '#6B705C', 'expense'),
  ('matheus', 'Investimentos', 'trending-up', '#3A5A40', 'expense'),
  ('matheus', 'Outros', 'tag', '#9C8B7A', 'expense'),
  ('matheus', 'Salário', 'wallet', '#5F7A3A', 'income'),
  ('matheus', 'Freelance', 'briefcase', '#4F6D7A', 'income'),
  ('matheus', 'Rendimentos', 'sprout', '#3A5A40', 'income'),
  -- Julia
  ('julia', 'Alimentação', 'utensils', '#C47A35', 'expense'),
  ('julia', 'Transporte', 'car', '#4F6D7A', 'expense'),
  ('julia', 'Moradia', 'home', '#7B4A2D', 'expense'),
  ('julia', 'Saúde', 'heart-pulse', '#5F7A3A', 'expense'),
  ('julia', 'Educação', 'book-open', '#D4A359', 'expense'),
  ('julia', 'Lazer', 'gamepad-2', '#B85D43', 'expense'),
  ('julia', 'Compras', 'shopping-bag', '#8C6D46', 'expense'),
  ('julia', 'Assinaturas', 'smartphone', '#6B705C', 'expense'),
  ('julia', 'Investimentos', 'trending-up', '#3A5A40', 'expense'),
  ('julia', 'Outros', 'tag', '#9C8B7A', 'expense'),
  ('julia', 'Salário', 'wallet', '#5F7A3A', 'income'),
  ('julia', 'Freelance', 'briefcase', '#4F6D7A', 'income'),
  ('julia', 'Rendimentos', 'sprout', '#3A5A40', 'income');

-- Transactions table (isolated per user, with installments, wallet, shared mode & review queue)
create table transactions (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  type text not null check (type in ('income', 'expense')),
  amount decimal(12,2) not null,
  description text not null,
  category_id uuid references categories(id) on delete set null,
  wallet_id uuid references wallets(id) on delete set null,
  merchant text,
  date date not null default current_date,
  due_date date,
  time time default current_time,
  is_fixed boolean default false,
  is_recurring boolean default false,
  recurrence_interval text check (recurrence_interval in ('daily', 'weekly', 'monthly', 'yearly')),
  recurrence_day integer,
  installment_group_id uuid,
  installment_number integer,
  installment_total integer,
  is_shared boolean not null default false,
  shared_paid_by text,
  shared_split_ratio decimal(5,4) not null default 0.5000,
  shared_group_id uuid,
  shared_total_amount decimal(12,2),
  is_paid boolean not null default true,
  payment_status text check (payment_status in ('paid', 'overdue', 'upcoming')),
  needs_review boolean not null default false,
  source text default 'manual' check (source in ('manual', 'apple_pay', 'recurring', 'import')),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Merchant category mapping (auto-categorization per user)
create table merchant_categories (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  merchant_name text not null,
  category_id uuid references categories(id) on delete set null,
  usage_count integer default 1,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, merchant_name)
);

-- Recurring templates (isolated per user)
create table recurring_templates (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  type text not null check (type in ('income', 'expense')),
  amount decimal(12,2) not null,
  description text not null,
  category_id uuid references categories(id) on delete set null,
  wallet_id uuid references wallets(id) on delete set null,
  recurrence_interval text not null check (recurrence_interval in ('daily', 'weekly', 'monthly', 'yearly')),
  recurrence_day integer,
  next_date date not null,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Savings goals / Caixinhas (isolated per user)
create table savings_goals (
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

-- Shared monthly settlements (Matheus & Julia)
create table shared_settlements (
  id uuid default uuid_generate_v4() primary key,
  month text not null unique,
  from_user text not null,
  to_user text not null,
  amount decimal(12,2) not null,
  settled_at timestamptz default now()
);

-- Shared couple wishlist ("Queremos comprar")
create table couple_wishlist (
  id uuid default uuid_generate_v4() primary key,
  title text not null,
  url text,
  image_url text,
  store_name text,
  initial_price decimal(12,2),
  current_price decimal(12,2),
  previous_price decimal(12,2),
  target_price decimal(12,2),
  lowest_price decimal(12,2),
  priority text not null default 'media' check (priority in ('alta', 'media', 'baixa')),
  notes text,
  added_by text not null default 'matheus',
  status text not null default 'wanted' check (status in ('wanted', 'bought')),
  bought_at timestamptz,
  shared_group_id uuid,
  last_checked_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Per-user app settings (tree goal + custom password hash)
create table app_settings (
  user_id text primary key,
  tree_goal decimal(12,2) not null default 15000.00,
  password_hash text,
  updated_at timestamptz default now()
);

insert into app_settings (user_id, tree_goal) values
  ('matheus', 15000.00),
  ('julia', 15000.00);

-- Indexes
create index idx_wallets_user on wallets(user_id);
create index idx_categories_user on categories(user_id);
create index idx_transactions_user_date on transactions(user_id, date);
create index idx_transactions_due_date on transactions(user_id, due_date);
create index idx_transactions_type on transactions(type);
create index idx_transactions_category on transactions(category_id);
create index idx_transactions_wallet on transactions(wallet_id);
create index idx_transactions_installment_group on transactions(installment_group_id);
create index idx_transactions_shared on transactions(is_shared, date);
create index idx_transactions_shared_group on transactions(shared_group_id);
create index idx_transactions_paid_date on transactions(user_id, is_paid, date);
create index idx_transactions_review on transactions(user_id, needs_review);
create index idx_transactions_merchant on transactions(merchant);
create index idx_merchant_categories_user_name on merchant_categories(user_id, merchant_name);
create index idx_recurring_templates_user on recurring_templates(user_id);
create index idx_savings_goals_user on savings_goals(user_id);

-- Updated_at trigger
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger transactions_updated_at before update on transactions
  for each row execute function update_updated_at();
create trigger merchant_categories_updated_at before update on merchant_categories
  for each row execute function update_updated_at();
create trigger app_settings_updated_at before update on app_settings
  for each row execute function update_updated_at();
create trigger savings_goals_updated_at before update on savings_goals
  for each row execute function update_updated_at();
create trigger couple_wishlist_updated_at before update on couple_wishlist
  for each row execute function update_updated_at();

-- RLS policies
alter table wallets enable row level security;
alter table categories enable row level security;
alter table transactions enable row level security;
alter table merchant_categories enable row level security;
alter table recurring_templates enable row level security;
alter table savings_goals enable row level security;
alter table shared_settlements enable row level security;
alter table app_settings enable row level security;

-- Allow access via server service role / API (user isolation enforced in API routes)
create policy "Allow all on wallets" on wallets for all using (true) with check (true);
create policy "Allow all on categories" on categories for all using (true) with check (true);
create policy "Allow all on transactions" on transactions for all using (true) with check (true);
create policy "Allow all on merchant_categories" on merchant_categories for all using (true) with check (true);
create policy "Allow all on recurring_templates" on recurring_templates for all using (true) with check (true);
create policy "Allow all on savings_goals" on savings_goals for all using (true) with check (true);
create policy "Allow all on shared_settlements" on shared_settlements for all using (true) with check (true);
create policy "Allow all on app_settings" on app_settings for all using (true) with check (true);
