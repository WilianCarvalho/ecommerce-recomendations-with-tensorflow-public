-- ==========================================================
-- E-commerce Recommender - Postgres + pgvector schema
-- ==========================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- Stores dynamic vector metadata (categories, colors, min/max price).
CREATE TABLE IF NOT EXISTS vector_config (
    id boolean PRIMARY KEY DEFAULT true,
    schema jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Business table (no embedding column).
CREATE TABLE IF NOT EXISTS products (
    id bigint PRIMARY KEY,
    name text NOT NULL,
    category text NOT NULL,
    price numeric(12, 2) NOT NULL,
    color text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE products DROP COLUMN IF EXISTS embedding;

-- Vector table separated from products.
CREATE TABLE IF NOT EXISTS product_embeddings (
    product_id bigint PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    embedding vector NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Users and purchases.
CREATE TABLE IF NOT EXISTS users (
    id bigserial PRIMARY KEY,
    name text NOT NULL,
    age int NOT NULL CHECK (age > 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_purchases (
    id bigserial PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id bigint NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_purchases_user_id
ON user_purchases (user_id);

-- Rebuilds all product embeddings and schema metadata.
CREATE OR REPLACE FUNCTION refresh_product_embeddings()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    categories text[];
    colors text[];
    min_price numeric;
    max_price numeric;
BEGIN
    SELECT
        ARRAY(SELECT DISTINCT p.category FROM products p ORDER BY p.category),
        ARRAY(SELECT DISTINCT p.color FROM products p ORDER BY p.color),
        MIN(p.price),
        MAX(p.price)
    INTO categories, colors, min_price, max_price
    FROM products p;

    IF min_price IS NULL OR max_price IS NULL THEN
        DELETE FROM product_embeddings;

        INSERT INTO vector_config (id, schema, updated_at)
        VALUES (
            true,
            jsonb_build_object(
                'categories', '[]'::jsonb,
                'colors', '[]'::jsonb,
                'minPrice', 0,
                'maxPrice', 0
            ),
            now()
        )
        ON CONFLICT (id)
        DO UPDATE SET schema = EXCLUDED.schema, updated_at = now();

        RETURN;
    END IF;

    DELETE FROM product_embeddings pe
    WHERE NOT EXISTS (
        SELECT 1
        FROM products p
        WHERE p.id = pe.product_id
    );

    INSERT INTO product_embeddings (product_id, embedding, updated_at)
    SELECT
        p.id,
        (
            '[' ||
            array_to_string(
                ARRAY[
                    (
                        CASE
                            WHEN max_price = min_price THEN 0
                            ELSE ((p.price - min_price) / NULLIF(max_price - min_price, 0))
                        END
                    )::float8
                ] ||
                ARRAY(
                    SELECT (CASE WHEN c = p.category THEN 1 ELSE 0 END)::float8
                    FROM unnest(categories) AS c
                ) ||
                ARRAY(
                    SELECT (CASE WHEN c = p.color THEN 1 ELSE 0 END)::float8
                    FROM unnest(colors) AS c
                ),
                ','
            ) ||
            ']'
        )::vector,
        now()
    FROM products p
    ON CONFLICT (product_id)
    DO UPDATE SET embedding = EXCLUDED.embedding, updated_at = now();

    INSERT INTO vector_config (id, schema, updated_at)
    VALUES (
        true,
        jsonb_build_object(
            'categories', to_jsonb(categories),
            'colors', to_jsonb(colors),
            'minPrice', min_price,
            'maxPrice', max_price
        ),
        now()
    )
    ON CONFLICT (id)
    DO UPDATE SET schema = EXCLUDED.schema, updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION trigger_refresh_product_embeddings()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM refresh_product_embeddings();
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS products_refresh_embeddings ON products;
CREATE TRIGGER products_refresh_embeddings
AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE
ON products
FOR EACH STATEMENT
EXECUTE FUNCTION trigger_refresh_product_embeddings();

-- Optional first run.
SELECT refresh_product_embeddings();
