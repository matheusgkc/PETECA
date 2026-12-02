-- Migration v3 (idempotent) for PETECA
-- Adds: wallets.is_active, transactions.is_paid, payment_status, shared_group_id, shared_total_amount

-- 1. Allow disabling/enabling wallets and credit cards
alter table wallets add column if not exists is_active boolean not null default true;

-- 2. Payment status & synchronized couple split fields on transactions
alter table transactions add column if not exists is_paid boolean not null default true;
alter table transactions add column if not exists payment_status text check (payment_status in ('paid', 'overdue', 'upcoming'));
alter table transactions add column if not exists shared_group_id uuid;
alter table transactions add column if not exists shared_total_amount decimal(12,2);

-- Existing future transactions should start as unpaid (A vencer)
update transactions
set is_paid = false
where date > current_date and is_paid = true;

create index if not exists idx_transactions_shared_group on transactions(shared_group_id);
create index if not exists idx_transactions_paid_date on transactions(user_id, is_paid, date);
