import { query } from './db.js';
import {
    encodeUserFromPurchases,
    toVectorLiteral,
} from './vectorEncoding.js';

async function createTables() {
    await query('CREATE EXTENSION IF NOT EXISTS vector;');

    await query(`
        CREATE TABLE IF NOT EXISTS vector_config (
            id boolean PRIMARY KEY DEFAULT true,
            schema jsonb NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT now()
        );
    `);

    await query(`
        CREATE TABLE IF NOT EXISTS products (
            id bigint PRIMARY KEY,
            name text NOT NULL,
            category text NOT NULL,
            price numeric(12, 2) NOT NULL,
            color text NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT now()
        );
    `);

    await query('ALTER TABLE products DROP COLUMN IF EXISTS embedding;');

    await query(`
        CREATE TABLE IF NOT EXISTS product_embeddings (
            product_id bigint PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
            embedding vector NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT now()
        );
    `);

    await query(`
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
    `);

    await query(`
        CREATE OR REPLACE FUNCTION trigger_refresh_product_embeddings()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            PERFORM refresh_product_embeddings();
            RETURN NULL;
        END;
        $$;
    `);

    await query('DROP TRIGGER IF EXISTS products_refresh_embeddings ON products;');
    await query(`
        CREATE TRIGGER products_refresh_embeddings
        AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE
        ON products
        FOR EACH STATEMENT
        EXECUTE FUNCTION trigger_refresh_product_embeddings();
    `);
}

export async function initVectorDatabase() {
    await createTables();
}

export async function rebuildProductEmbeddings() {
    await query('SELECT refresh_product_embeddings();');
    return getStoredSchema();
}

export async function upsertProducts(products) {
    await query('BEGIN');
    try {
        await query('TRUNCATE TABLE products CASCADE;');

        if (products.length) {
            await query(
                `
                    INSERT INTO products (id, name, category, price, color)
                    SELECT
                        x.id,
                        x.name,
                        x.category,
                        x.price,
                        x.color
                    FROM json_to_recordset($1::json) AS x(
                        id bigint,
                        name text,
                        category text,
                        price numeric(12,2),
                        color text
                    );
                `,
                [JSON.stringify(products)]
            );
        }

        await query('SELECT refresh_product_embeddings();');
        await query('COMMIT');

        return getStoredSchema();
    } catch (error) {
        await query('ROLLBACK');
        throw error;
    }
}

export async function getStoredSchema() {
    const { rows } = await query('SELECT schema FROM vector_config WHERE id = true;');
    return rows[0]?.schema ?? null;
}

export async function recommendProducts({ purchases, topK = 5 }) {
    const schema = await getStoredSchema();
    if (!schema) {
        throw new Error('Schema vetorial nao encontrado. Rode /api/products/rebuild-embeddings ou insira produtos no banco.');
    }

    const userVector = encodeUserFromPurchases(purchases, schema);
    const excludedProductIds = purchases.map((purchase) => purchase.id);

    const { rows } = await query(
        `
            SELECT
                p.id::int AS id,
                p.name,
                p.category,
                p.price::float8 AS price,
                p.color,
                1 - (pe.embedding <=> $1::vector) AS score
            FROM products p
            INNER JOIN product_embeddings pe
                ON pe.product_id = p.id
            WHERE NOT (p.id = ANY($2::bigint[]))
            ORDER BY pe.embedding <=> $1::vector
            LIMIT $3;
        `,
        [toVectorLiteral(userVector), excludedProductIds, topK]
    );

    return rows.map((row) => ({
        ...row,
        id: Number(row.id),
    }));
}

export async function getProductsFromDatabase() {
    const { rows } = await query(
        `
            SELECT
                p.id::int AS id,
                p.name,
                p.category,
                p.price::float8 AS price,
                p.color
            FROM products p
            ORDER BY p.id;
        `
    );

    return rows.map((row) => ({
        ...row,
        id: Number(row.id),
    }));
}
