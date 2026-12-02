-- PETECA Migration v5: Launch/Due Date separation + Casal "Queremos comprar" wishlist
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS due_date date;
CREATE INDEX IF NOT EXISTS idx_transactions_due_date ON transactions(user_id, due_date);

CREATE TABLE IF NOT EXISTS couple_wishlist (
  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
  title text NOT NULL,
  url text,
  image_url text,
  store_name text,
  initial_price decimal(12,2),
  current_price decimal(12,2),
  previous_price decimal(12,2),
  target_price decimal(12,2),
  lowest_price decimal(12,2),
  priority text NOT NULL DEFAULT 'media' CHECK (priority IN ('alta', 'media', 'baixa')),
  notes text,
  added_by text NOT NULL DEFAULT 'matheus',
  status text NOT NULL DEFAULT 'wanted' CHECK (status IN ('wanted', 'bought')),
  bought_at timestamptz,
  shared_group_id uuid,
  last_checked_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_couple_wishlist_status ON couple_wishlist(status, updated_at DESC);

ALTER TABLE couple_wishlist ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'couple_wishlist' AND policyname = 'Allow all for couple_wishlist'
  ) THEN
    CREATE POLICY "Allow all for couple_wishlist"
      ON couple_wishlist FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
