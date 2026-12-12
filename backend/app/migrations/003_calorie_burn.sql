-- Gasto calórico diario (deporte, actividad física) para calcular el déficit.

CREATE TABLE IF NOT EXISTS calorie_burn (
  id BIGSERIAL PRIMARY KEY,
  burned_on DATE NOT NULL DEFAULT CURRENT_DATE,
  kcal NUMERIC(12,2) NOT NULL CHECK(kcal >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  owner_id UUID,
  UNIQUE(burned_on)
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE calorie_burn TO authenticated';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated';

    ALTER TABLE calorie_burn ENABLE ROW LEVEL SECURITY;
    ALTER TABLE calorie_burn FORCE ROW LEVEL SECURITY;
    EXECUTE 'DROP POLICY IF EXISTS cesmida_account_isolation ON calorie_burn';
    EXECUTE 'CREATE POLICY cesmida_account_isolation ON calorie_burn USING (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      ) WITH CHECK (
        (owner_id IS NOT NULL AND owner_id::TEXT = NULLIF(current_setting(''app.user_id'', true), ''''))
        OR (owner_id IS NULL AND current_setting(''app.allow_local_access'', true) = ''true'')
      )';
    EXECUTE 'DROP TRIGGER IF EXISTS cesmida_set_owner_id ON calorie_burn';
    EXECUTE 'CREATE TRIGGER cesmida_set_owner_id BEFORE INSERT OR UPDATE OF owner_id ON calorie_burn
       FOR EACH ROW EXECUTE FUNCTION cesmida_set_owner_id()';
    EXECUTE 'CREATE INDEX IF NOT EXISTS calorie_burn_owner_id_idx ON calorie_burn (owner_id)';
  END IF;
END;
$$;
