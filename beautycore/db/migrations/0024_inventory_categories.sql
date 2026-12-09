CREATE TABLE IF NOT EXISTS inventory_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  item_type text NOT NULL CHECK (item_type IN ('consumable','equipment')),
  requires_expiration boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS inventory_categories_name_ci_unique
  ON inventory_categories (lower(name));
--> statement-breakpoint
-- Keep the existing reference catalog selectable; legacy product rows are not rewritten.
INSERT INTO inventory_categories(name,item_type,requires_expiration) VALUES
 ('Hair Care and Hair Treatment Products','consumable',false),
 ('Nail Care Products','consumable',false),
 ('Makeup Products','consumable',false),
 ('Skin Care and Facial Products','consumable',false),
 ('Massage and Body Care Products','consumable',false),
 ('Waxing and Hair Removal Products','consumable',false),
 ('Cleaning, Sanitation, and Hygiene Supplies','consumable',false),
 ('Salon Tools and Equipment','equipment',false)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Retain prior inventory categories and infer only their existing majority product type.
INSERT INTO inventory_categories(name,item_type,requires_expiration)
SELECT min(btrim(i.category)),
       CASE WHEN count(*) FILTER (WHERE coalesce(d.item_type,'consumable')='equipment')
                  > count(*) FILTER (WHERE coalesce(d.item_type,'consumable')='consumable')
            THEN 'equipment' ELSE 'consumable' END,
       false
FROM inventory i
LEFT JOIN inventory_details d ON d.inventory_id=i.id
WHERE nullif(btrim(i.category),'') IS NOT NULL
GROUP BY lower(btrim(i.category))
ON CONFLICT DO NOTHING;
