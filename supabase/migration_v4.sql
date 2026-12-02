-- PETECA Migration v4: separate launch date (date) and due date (due_date)
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS due_date date;
CREATE INDEX IF NOT EXISTS idx_transactions_due_date ON transactions(user_id, due_date);
