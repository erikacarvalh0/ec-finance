-- Category icons are emojis now, no longer icon names. Only the "icon" column changes.
ALTER TABLE "Category" ALTER COLUMN "icon" SET DEFAULT '🏷️';

-- By the category's name first: one icon name was used for very different categories.
UPDATE "Category" SET "icon" = COALESCE(
    CASE lower("name")
        WHEN 'alimentação' THEN '🛒'
        WHEN 'casa' THEN '🛋️'
        WHEN 'compras' THEN '🛍️'
        WHEN 'educação' THEN '📚'
        WHEN 'estudos' THEN '📚'
        WHEN 'farmácia' THEN '💊'
        WHEN 'freelance' THEN '💻'
        WHEN 'lazer' THEN '🎉'
        WHEN 'looks' THEN '👗'
        WHEN 'mãe' THEN '👩'
        WHEN 'moradia' THEN '🏠'
        WHEN 'pets' THEN '🐾'
        WHEN 'saúde' THEN '💊'
        WHEN 'streaming' THEN '📺'
        WHEN 'transporte' THEN '🚗'
        WHEN 'viagem' THEN '✈️'
    END,
    CASE "icon"
        WHEN 'shopping-cart' THEN '🛒'
        WHEN 'house' THEN '🏠'
        WHEN 'car-front' THEN '🚗'
        WHEN 'heart' THEN '❤️'
        WHEN 'wallet' THEN '💰'
        WHEN 'briefcase' THEN '💼'
        WHEN 'trending-up' THEN '📈'
        WHEN 'arrow-left-right' THEN '🔁'
        ELSE '🏷️'
    END
);

-- The default categories of new accounts.
CREATE OR REPLACE FUNCTION initialize_finance_categories(owner_id TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    UPDATE "User" SET "categoriesInitializedAt" = CURRENT_TIMESTAMP
    WHERE "id" = owner_id AND "categoriesInitializedAt" IS NULL;
    IF NOT FOUND THEN RETURN; END IF;
    INSERT INTO "Category" ("id", "userId", "type", "name", "icon", "color", "iconBackground", "sortOrder")
    SELECT 'default_' || md5(owner_id || ':' || d.kind || ':' || d.name), owner_id,
           d.kind::"CategoryType", d.name, d.icon, d.color, d.background, d.position
    FROM (VALUES
        ('EXPENSE','Alimentação','🛒','#16C6A2','#D4F7EE', 0),
        ('EXPENSE','Moradia','🏠','#12BCE5','#DDF5FC', 1),
        ('EXPENSE','Transporte','🚗','#9B68E8','#EEE2FC', 2),
        ('EXPENSE','Saúde','💊','#F45AA7','#FFE1EE', 3),
        ('EXPENSE','Outros','🏷️','#929BAA','#EDF0F5', 4),
        ('INCOME','Salário','💰','#16C6A2','#D4F7EE', 0),
        ('INCOME','Freelance','💻','#12BCE5','#DDF5FC', 1),
        ('INCOME','Rendimentos','📈','#9B68E8','#EEE2FC', 2),
        ('INCOME','Reembolsos','🔁','#F45AA7','#FFE1EE', 3),
        ('INCOME','Outros','🏷️','#929BAA','#EDF0F5', 4)
    ) AS d(kind, name, icon, color, background, position)
    ON CONFLICT ("userId", "type", "name") DO NOTHING;
END;
$$;
