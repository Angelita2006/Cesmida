CREATE TABLE IF NOT EXISTS recipe_cookings (
  id BIGSERIAL PRIMARY KEY,
  recipe_id BIGINT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  cooked_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  owner_id UUID
);

ALTER TABLE categories ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE products ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE price_observations ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE pantry_stock ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE pantry_movements ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE inventory_counts ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE recipe_ingredients ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE shopping_lists ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE shopping_items ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE finance_categories ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE monthly_budgets ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE savings_goals ADD COLUMN IF NOT EXISTS owner_id UUID;
ALTER TABLE recipe_cookings ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_name_key;
ALTER TABLE stores DROP CONSTRAINT IF EXISTS stores_name_key;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_name_brand_key;
ALTER TABLE finance_categories DROP CONSTRAINT IF EXISTS finance_categories_name_kind_key;

CREATE UNIQUE INDEX IF NOT EXISTS categories_owner_name_uq
  ON categories (owner_id, name) NULLS NOT DISTINCT;
CREATE UNIQUE INDEX IF NOT EXISTS stores_owner_name_uq
  ON stores (owner_id, name) NULLS NOT DISTINCT;
CREATE UNIQUE INDEX IF NOT EXISTS products_owner_name_brand_uq
  ON products (owner_id, name, brand) NULLS NOT DISTINCT;
CREATE UNIQUE INDEX IF NOT EXISTS finance_categories_owner_name_kind_uq
  ON finance_categories (owner_id, name, kind) NULLS NOT DISTINCT;

CREATE OR REPLACE FUNCTION cesmida_set_owner_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_user_id TEXT;
BEGIN
  IF current_setting('app.allow_local_access', true) = 'true' THEN
    IF NEW.owner_id IS NOT NULL THEN
      RAISE EXCEPTION 'Local database rows cannot have an account owner'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  current_user_id := NULLIF(current_setting('app.user_id', true), '');
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'An authenticated account is required'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS NOT NULL AND NEW.owner_id::TEXT <> current_user_id THEN
    RAISE EXCEPTION 'Rows cannot be assigned to another account'
      USING ERRCODE = '42501';
  END IF;
  NEW.owner_id := current_user_id::UUID;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name TEXT;
  scoped_tables TEXT[] := ARRAY[
    'categories', 'stores', 'products', 'price_observations', 'pantry_stock',
    'pantry_movements', 'inventory_counts', 'recipes', 'recipe_ingredients',
    'shopping_lists', 'shopping_items', 'finance_categories',
    'finance_transactions', 'monthly_budgets', 'savings_goals', 'recipe_cookings'
  ];
BEGIN
  FOREACH table_name IN ARRAY scoped_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS cesmida_account_isolation ON %I', table_name);
    EXECUTE format(
      'CREATE POLICY cesmida_account_isolation ON %I USING (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      ) WITH CHECK (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      )',
      table_name
    );
    EXECUTE format('DROP TRIGGER IF EXISTS cesmida_set_owner_id ON %I', table_name);
    EXECUTE format(
      'CREATE TRIGGER cesmida_set_owner_id BEFORE INSERT OR UPDATE OF owner_id ON %I
       FOR EACH ROW EXECUTE FUNCTION cesmida_set_owner_id()',
      table_name
    );
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (owner_id)', table_name || '_owner_id_idx', table_name);
  END LOOP;

  ALTER VIEW pantry_totals SET (security_invoker = true);
  ALTER VIEW pantry_expiring_soon SET (security_invoker = true);
  ALTER VIEW latest_store_prices SET (security_invoker = true);
  ALTER VIEW best_store_prices SET (security_invoker = true);
  ALTER VIEW weekly_shopping_candidates SET (security_invoker = true);
  ALTER VIEW recipe_ingredient_pairs SET (security_invoker = true);
  ALTER VIEW monthly_finance_summary SET (security_invoker = true);

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA public TO authenticated';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
      EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    END IF;
    FOREACH table_name IN ARRAY scoped_tables LOOP
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO authenticated', table_name);
    END LOOP;
    EXECUTE 'GRANT SELECT ON TABLE pantry_totals, pantry_expiring_soon, latest_store_prices,
      best_store_prices, weekly_shopping_candidates, recipe_ingredient_pairs,
      monthly_finance_summary TO authenticated';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION cesmida_set_owner_id() TO authenticated';
  END IF;
END;
$$;
