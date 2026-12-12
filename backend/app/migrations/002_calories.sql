-- Calorías: kcal por producto, kcal por receta y registro diario de comidas.

-- Kcal por cada 100 g/ml de producto (opcional).
ALTER TABLE products ADD COLUMN IF NOT EXISTS kcal_per_100 NUMERIC(12,2) CHECK(kcal_per_100 IS NULL OR kcal_per_100 >= 0);
-- Kcal totales de la receta completa (calculada como suma de sus ingredientes).
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS total_kcal NUMERIC(12,2) NOT NULL DEFAULT 0;

DO $$ BEGIN
  CREATE TYPE meal_type AS ENUM ('desayuno','almuerzo','comida','merienda','cena','otro');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS calorie_entries (
  id BIGSERIAL PRIMARY KEY,
  eaten_on DATE NOT NULL DEFAULT CURRENT_DATE,
  meal_type meal_type NOT NULL DEFAULT 'comida',
  product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  recipe_id BIGINT REFERENCES recipes(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 1 CHECK(quantity > 0),
  unit TEXT NOT NULL DEFAULT 'ud',
  portion NUMERIC(12,4) NOT NULL DEFAULT 1 CHECK(portion > 0), -- fracción de la receta/alimento completo
  kcal NUMERIC(12,2) NOT NULL CHECK(kcal >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  owner_id UUID,
  CONSTRAINT calorie_entry_source CHECK (
    (product_id IS NOT NULL AND recipe_id IS NULL) OR (product_id IS NULL AND recipe_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS calorie_entries_day_idx ON calorie_entries(eaten_on, meal_type);

DO $$
DECLARE
  table_name TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE calorie_entries TO authenticated';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'cesmida_set_owner_id') THEN
    ALTER TABLE calorie_entries ENABLE ROW LEVEL SECURITY;
    ALTER TABLE calorie_entries FORCE ROW LEVEL SECURITY;
    EXECUTE 'DROP POLICY IF EXISTS cesmida_account_isolation ON calorie_entries';
    EXECUTE 'CREATE POLICY cesmida_account_isolation ON calorie_entries USING (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      ) WITH CHECK (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      )';
    EXECUTE 'DROP TRIGGER IF EXISTS cesmida_set_owner_id ON calorie_entries';
    EXECUTE 'CREATE TRIGGER cesmida_set_owner_id BEFORE INSERT OR UPDATE OF owner_id ON calorie_entries
       FOR EACH ROW EXECUTE FUNCTION cesmida_set_owner_id()';
    EXECUTE 'CREATE INDEX IF NOT EXISTS calorie_entries_owner_id_idx ON calorie_entries (owner_id)';
  END IF;
END;
$$;
