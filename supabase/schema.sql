-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Categories table (isolated per user)
create table categories (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  name text not null,
  icon text not null default 'tag',
  color text not null default '#5F7A3A',
  type text not null check (type in ('income', 'expense')) default 'expense',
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

-- Transactions table (isolated per user)
create table transactions (
  id uuid default uuid_generate_v4() primary key,
  user_id text not null default 'matheus',
  type text not null check (type in ('income', 'expense')),
  amount decimal(12,2) not null,
  description text not null,
  category_id uuid references categories(id) on delete set null,
  merchant text,
  date date not null default current_date,
  time time default current_time,
  is_fixed boolean default false,
  is_recurring boolean default false,
  recurrence_interval text check (recurrence_interval in ('daily', 'weekly', 'monthly', 'yearly')),
  recurrence_day integer,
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
  recurrence_interval text not null check (recurrence_interval in ('daily', 'weekly', 'monthly', 'yearly')),
  recurrence_day integer,
  next_date date not null,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Per-user app settings (tree goal)
create table app_settings (
  user_id text primary key,
  tree_goal decimal(12,2) not null default 15000.00,
  updated_at timestamptz default now()
);

insert into app_settings (user_id, tree_goal) values
  ('matheus', 15000.00),
  ('julia', 15000.00);

-- Indexes
create index idx_categories_user on categories(user_id);
create index idx_transactions_user_date on transactions(user_id, date);
create index idx_transactions_type on transactions(type);
create index idx_transactions_category on transactions(category_id);
create index idx_transactions_merchant on transactions(merchant);
create index idx_merchant_categories_user_name on merchant_categories(user_id, merchant_name);
create index idx_recurring_templates_user on recurring_templates(user_id);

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

-- RLS policies
alter table categories enable row level security;
alter table transactions enable row level security;
alter table merchant_categories enable row level security;
alter table recurring_templates enable row level security;
alter table app_settings enable row level security;

-- Allow access via server service role / API (user isolation enforced in API routes)
create policy "Allow all on categories" on categories for all using (true) with check (true);
create policy "Allow all on transactions" on transactions for all using (true) with check (true);
create policy "Allow all on merchant_categories" on merchant_categories for all using (true) with check (true);
create policy "Allow all on recurring_templates" on recurring_templates for all using (true) with check (true);
create policy "Allow all on app_settings" on app_settings for all using (true) with check (true);
