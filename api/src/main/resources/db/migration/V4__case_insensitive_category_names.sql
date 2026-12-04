DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM categories
    GROUP BY organization_id, lower(btrim(name))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce case-insensitive category names: resolve existing duplicate category names first';
  END IF;
END $$;

CREATE UNIQUE INDEX ux_categories_org_name_ci
  ON categories (organization_id, lower(btrim(name)));
